import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { saveEntry, todayIndia } from '../services/financeService';
import { monthKey, type Tx, type Goal, type Group } from './data';

const kinds = { income: 'income', expense: 'expense', borrowed: 'borrow', lent: 'lend' } as const;
const paths = { income: '/income-entries', expense: '/expenses', borrowed: '/borrows', lent: '/lends' };
const message = (e: any) => e.response?.data?.message || e.message || 'Please try again';

export default function useFinanceStore(user: { _id?: string; id?: string }, month: string) {
  const [txs, updateTxs] = useState<Tx[]>([]);
  const [goals, updateGoals] = useState<Goal[]>([]);
  const [groups, updateGroups] = useState<Group[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [daily, setDaily] = useState<any>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mutation = useRef(false);
  const latest = useRef(0);
  const groupDetails = useRef<Record<string, any>>({});
  const params = { month: Number(month.slice(5)), year: Number(month.slice(0, 4)) };
  const refresh = useCallback(async () => {
    const version = ++latest.current;
    try {
      const [records, dashboard, limits, list] = await Promise.all([
        Promise.all(Object.entries(paths).map(async ([type, path]) => {
          const { data } = await api.get(path);
          return data.map((r: any) => ({
            id: type + ':' + r._id, recordId: r._id, type, amount: Number(r.amount), date: r.date,
            title: r.title || r.reason || r.personName, category: r.category || r.title || 'Debt',
            paidDate: r.paidDate, person: r.personName, status: r.isPaid ? 'repaid' : 'pending', due: r.dueDate,
          }));
        })),
        api.get('/dashboard', { params: { month: Number(month.slice(5)), year: Number(month.slice(0,4)) } }),
        api.get('/budget-goals', { params: { month: Number(month.slice(5)), year: Number(month.slice(0,4)) } }),
        api.get('/split-groups'),
      ]);
      const details = await Promise.all(list.data.map((g: any) => api.get('/split-groups/' + g._id).then(r => r.data)));
      if (version !== latest.current) return;
      updateTxs(records.flat().sort((a,b) => b.date.localeCompare(a.date)));
      updateGoals(limits.data);
      setSummary(dashboard.data.summary);
      setDaily(dashboard.data.dailyActivity);
      updateGroups(details.map((detail: any) => {
        const g = detail.group;
        const names = Object.fromEntries(g.members.map((m: any) => [m.userId, m.userId === (user._id || user.id) ? 'You' : g.members.filter((other: any) => other.name === m.name).length > 1 ? m.name + ' · ' + m.userId.slice(0,4) : m.name]));
        groupDetails.current[g._id] = { ...detail, names };
        return { id: g._id, name: g.name, code: g.inviteToken, members: Object.values(names),
          settled: g.isSettled, expenses: detail.expenses.map((e: any) => ({ id: e._id, title: e.title, amount: Number(e.amount), paidBy: names[e.paidBy], date: e.date })), settlements: [] };
      }));
      setError('');
    } catch (e) { if (version === latest.current) setError(message(e)); }
  }, [month, user._id, user.id]);

  useEffect(() => {
    refresh();
    const resume = () => { if (document.visibilityState === 'visible' && !mutation.current) refresh(); };
    const timer = setInterval(resume, 30000);
    window.addEventListener('finance-synced', resume);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => { latest.current++; clearInterval(timer); window.removeEventListener('finance-synced', resume); window.removeEventListener('focus', resume); document.removeEventListener('visibilitychange', resume); };
  }, [refresh]);

  async function mutate(action: () => Promise<void>) {
    if (mutation.current) return false;
    mutation.current = true;
    setBusy(true);
    latest.current++;
    try { await action(); await refresh(); return true; }
    catch (e) { toast.error(message(e)); await refresh(); return false; }
    finally { mutation.current = false; setBusy(false); }
  }

  const setTxs = (change: React.SetStateAction<Tx[]>) => mutate(async () => {
    const next = typeof change === 'function' ? change(txs) : change;
    for (const old of txs) if (!next.some(t => t.id === old.id)) {
      if (!window.confirm('Delete this entry?')) return;
      await api.delete(paths[old.type] + '/' + (old as any).recordId);
    }
    for (const t of next) {
      const old = txs.find(row => row.id === t.id);
      if (old === t) continue;
      if (old && old.status !== t.status && ['borrowed','lent'].includes(t.type)) {
        if (old.status === 'repaid') throw new Error('This repayment is already recorded.');
        if (!window.confirm('Confirm this repayment and update the debt?')) return;
        await api.patch(paths[t.type] + '/' + (old as any).recordId + '/mark-paid');
        continue;
      }
      if (old && old.type !== t.type) throw new Error('Choose the original entry type when editing.');
      const debt = ['borrowed','lent'].includes(t.type);
      await saveEntry(kinds[t.type], { amount: t.amount, date: t.date.slice(0,10),
        ...(debt ? { personName: t.person, reason: t.title, dueDate: t.due || null } : { title: t.title, category: t.category }),
        clientEntryId: old ? undefined : t.id,
      }, (old as any)?.recordId);
    }
  });

  const setGoals = (change: React.SetStateAction<Goal[]>) => mutate(async () => {
    const next = typeof change === 'function' ? change(goals) : change;
    for (const g of goals) if (!next.some(n => n.category === g.category)) await api.delete('/budget-goals/' + (g as any)._id);
    for (const g of next) if (!goals.some(old => old.category === g.category && old.limit === g.limit)) await api.post('/budget-goals', { ...g, ...params });
  });

  const join = (code: string) => mutate(async () => {
    const token = code.trim().split(/join[=/]/).pop()?.split(/[?#]/)[0];
    await api.post('/split-groups/join/' + encodeURIComponent(token || ''));
  });

  const setGroups = (change: React.SetStateAction<Group[]>) => mutate(async () => {
    const next = typeof change === 'function' ? change(groups) : change;
    for (const g of next) {
      const old = groups.find(o => o.id === g.id);
      if (!old) { await api.post('/split-groups', { name: g.name }); continue; }
      if (g.members.length !== old.members.length) throw new Error('Use the invite link so this person can join with their account.');
      if (g.settlements.length !== old.settlements.length) {
        if (window.confirm('Settle the entire group and close its current balance?')) await api.patch('/split-groups/' + g.id + '/settle');
      }
      for (const e of g.expenses) if (!old.expenses.some(o => o.id === e.id)) {
        const names = groupDetails.current[g.id]?.names || {};
        const paidBy = Object.keys(names).find(id => names[id] === e.paidBy);
        await api.post('/split-groups/' + g.id + '/expenses', { title: e.title, amount: e.amount, paidBy, date: e.date.slice(0,10) });
      }
    }
  });
  const activityTxs = [...txs, ...txs.filter(t => t.type === 'lent' && t.status === 'repaid' && t.paidDate).map(t => ({ ...t, id: 'repayment:' + t.id, title: 'Repayment from ' + t.person, date: t.paidDate!, repayment: true }))].sort((a, b) => b.date.localeCompare(a.date));
  return { txs, activityTxs, goals, groups, setTxs, setGoals, setGroups, summary, daily, busy, error, refresh, join };
}
