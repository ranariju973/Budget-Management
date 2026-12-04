import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { saveEntry } from '../services/financeService';
import { shiftMonth, monthKey, type Tx, type Goal, type Group, type MetricTotals } from './data';

import { getOfflineCache, getOutboxStatus } from '../services/syncService';
import { nativeAvailable, nativeRequest } from '../services/nativeBridge';
import type { Section } from './store';

const kinds = { income: 'income', expense: 'expense', borrowed: 'borrow', lent: 'lend' } as const;
const paths = { income: '/income-entries', expense: '/expenses', borrowed: '/borrows', lent: '/lends' };
const message = (e: any) => e.response?.data?.message || e.message || 'Please try again';

const paramsFor = (month: string) => ({ month: Number(month.slice(5)), year: Number(month.slice(0, 4)) });
const readTypes = {
  income: 'incomes', expense: 'expenses', borrowed: 'borrows', lent: 'lends',
} as const;
const emptyTotals: MetricTotals = { income: 0, expense: 0, borrowed: 0, lent: 0, remainingBalance: 0 };
const toTx = (type: Tx['type'], r: any): Tx => ({
  revision: r.revision, id: type + ':' + r._id, recordId: r._id, type, amount: Number(r.amount), date: r.date,
  title: r.title || r.reason || r.personName, category: r.category || r.title || 'Debt',
  paidDate: r.paidDate, person: r.personName, status: r.isPaid ? 'repaid' : 'pending', due: r.dueDate,
});
const fromDashboard = (data: any) => Object.entries(readTypes).flatMap(([type, key]) =>
  (data?.[key] || []).map((row: any) => toTx(type as Tx['type'], row)));

export default function useFinanceStore(user: { _id?: string; id?: string }, month: string, section: Section) {
  const [serverTxs, updateTxs] = useState<Tx[]>([]);
  const [pendingTxs, setPendingTxs] = useState<Tx[]>([]);
  const [optimistic, setOptimistic] = useState<Tx | null>(null);
  const [freshId, setFreshId] = useState('');
  const [goals, updateGoals] = useState<Goal[]>([]);
  const [groups, updateGroups] = useState<Group[]>([]);
  const [totals, setTotals] = useState<Record<string, MetricTotals>>({});
  const [summary, setSummary] = useState<any>(null);
  const [daily, setDaily] = useState<any>(null);
  const [error, setError] = useState('');
  const [loadedScope, setLoadedScope] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const mutation = useRef(false);
  const latest = useRef(0);
  const groupDetails = useRef<Record<string, any>>({});
  const owner = user._id || user.id;
  const previous = shiftMonth(month, -1);
  const scope = month + ':' + section;
  const params = paramsFor(month);

  const refresh = useCallback(async () => {
    const version = ++latest.current;
    const monthlyParams = paramsFor(month);
    const wantsDetails = ['dashboard', 'income', 'expenses', 'goals', 'analytics'].includes(section);
    const wantsPrevious = ['analytics', 'income', 'expenses'].includes(section);
    const fullTypes = section === 'search' ? Object.keys(paths) : section === 'borrowing' ? ['borrowed'] : section === 'lending' ? ['lent'] : [];
    const wantsGoals = section === 'dashboard' || section === 'goals';
    const get = (path: string, params?: Record<string, number>) => api.get(path, { params }).then(res => res.data);
    const reads = async (read: typeof get) => {
      const [rollups, dashboard, comparison, limits, lists] = await Promise.all([
        read('/summary/months'),
        wantsDetails ? read('/dashboard', monthlyParams) : null,
        wantsPrevious ? read('/dashboard', paramsFor(previous)) : null,
        wantsGoals ? read('/budget-goals', monthlyParams) : [],
        Promise.all(fullTypes.map(type => read(paths[type as Tx['type']]))),
      ]);
      if (!Array.isArray(rollups) || (wantsDetails && !dashboard) || (wantsPrevious && !comparison) ||
          (wantsGoals && !limits) || lists.some(list => !list)) return null;
      return { rollups, dashboard, comparison, limits, lists };
    };
    const commit = (snapshot: NonNullable<Awaited<ReturnType<typeof reads>>>) => {
      const { rollups, dashboard, comparison, limits, lists } = snapshot;
      const records = [...fromDashboard(dashboard), ...fromDashboard(comparison),
        ...lists.flatMap((list, index) => list.map((row: any) => toTx(fullTypes[index] as Tx['type'], row)))];
      updateTxs(records.sort((a,b) => b.date.localeCompare(a.date)));
      updateGoals(limits);
      setTotals(Object.fromEntries(rollups.map((row: MetricTotals & { key: string }) => [row.key, row])));
      setSummary(dashboard?.summary ?? null);
      setDaily(dashboard?.dailyActivity ?? null);
      if (section !== 'split') setLoadedScope(scope);
    };

    let committedNetwork = false;
    if (section !== 'split') {
      void reads((path, params) => getOfflineCache(path, params, owner)).then(snapshot => {
        if (!committedNetwork && snapshot && version === latest.current) commit(snapshot);
      }).catch(() => {});
    }
    try {
      const snapshot = await reads(get);
      if (version !== latest.current) return;
      committedNetwork = true;
      if (snapshot) commit(snapshot);
      if (section === 'split') {
        const list = await get('/split-groups');
        const details = await Promise.all(list.map((g: any) => get('/split-groups/' + g._id)));
        if (version !== latest.current) return;
        updateGroups(details.map((detail: any) => {
          const g = detail.group;
          const names = Object.fromEntries(g.members.map((m: any) => [m.userId, m.userId === owner ? 'You' : g.members.filter((other: any) => other.name === m.name).length > 1 ? m.name + ' · ' + m.userId.slice(0,4) : m.name]));
          groupDetails.current[g._id] = { ...detail, names };
          return { id: g._id, name: g.name, code: g.inviteToken, members: Object.values(names),
            settled: g.isSettled, expenses: detail.expenses.map((e: any) => ({ id: e._id, title: e.title, amount: Number(e.amount), paidBy: names[e.paidBy], date: e.date })), settlements: [] };
        }));
        setLoadedScope(scope);
      }
      setError('');
    } catch (e) { if (version === latest.current) setError(message(e)); }
  }, [month, previous, section, scope, owner]);

  useEffect(() => {
    let active = true;
    const read = async () => {
      try {
        const entries = nativeAvailable()
          ? (await nativeRequest('/native/status') as { entries: any[] }).entries
          : getOutboxStatus().entries;
        if (!active) return;
        const next: Tx[] = [];
        for (const entry of entries) {
          if (entry.state === 'synced') continue;
          const row = entry.payload ?? entry.data;
          const type = entry.kind ? ({ income:'income', expense:'expense', borrow:'borrowed', lend:'lent' } as const)[entry.kind as 'income'] : Object.keys(paths).find(t => entry.url?.startsWith(paths[t as Tx['type']]));
          if (!type || !row) continue;
          const method = row.__method || entry.method || 'post';
          const target = row.__target || entry.url?.split('/').pop();
          const base = row.__base;
          const id = method === 'post' ? 'pending:' + row.clientEntryId : target;
          if (!id) continue;
          const tx = toTx(type as Tx['type'], { ...base, ...row, _id:id });
          next.push({...tx, deleted:method === 'delete', revisionBase:base ? toTx(type as Tx['type'],base) : undefined});
        }
        setPendingTxs(next);
      } catch { /* Offline status must not block entry browsing. */ }
    };
    void read();
    window.addEventListener('outbox-changed', read);
    window.addEventListener('finance-synced', read);
    return () => {
      active = false;
      window.removeEventListener('outbox-changed', read);
      window.removeEventListener('finance-synced', read);
    };
  }, [owner]);
  const pending = useMemo(() => optimistic ? [optimistic, ...pendingTxs.filter(t => t.id !== optimistic.id && t.recordId !== 'pending:' + optimistic.id)] : pendingTxs, [optimistic, pendingTxs]);
  const txs = useMemo(() => {
    const rows = new Map(serverTxs.map(t => [t.id,t]));
    for(const t of pending) {if(t.deleted) rows.delete(t.id); else rows.set(t.id,{...rows.get(t.id),...t});}
    return [...rows.values()];
  }, [pending, serverTxs]);
  const refreshRef = useRef(refresh);
  useEffect(() => { refreshRef.current = refresh }, [refresh]);
  const totalsFor = useCallback((key: string) => {
    const result = { ...(totals[key] ?? emptyTotals) };
    const adjustments = new Map<string, Tx>();
    for(const t of pending) adjustments.set(t.id,t);
    const add = (t:Tx, sign:number) => {
      if(monthKey(t.date)!==key) return;
      result[t.type] += sign*t.amount;
      result.remainingBalance += sign*(t.type === 'income' ? t.amount : t.type === 'expense' || (t.type === 'lent' && t.status !== 'repaid') ? -t.amount : 0);
    };
    for(const t of adjustments.values()) {
      const base = serverTxs.find(r => r.id===t.id) || t.revisionBase;
      if(base) add(base,-1);
      if(!t.deleted) add(t,1);
    }
    return result;
  }, [totals, pending, serverTxs]);

  useEffect(() => {
    refresh();
    let lastResume = Date.now();
    const resume = () => {
      if (document.visibilityState !== 'visible' || mutation.current || Date.now() - lastResume < 1500) return;
      lastResume = Date.now();
      refresh();
    };
    const financeSynced = () => {
      if (mutation.current || document.visibilityState !== 'visible') return;
      lastResume = Date.now();
      refresh();
    };
    const timer = setInterval(resume, 30000);
    window.addEventListener('finance-synced', financeSynced);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    return () => { latest.current++; clearInterval(timer); window.removeEventListener('finance-synced', financeSynced); window.removeEventListener('focus', resume); document.removeEventListener('visibilitychange', resume); };
  }, [refresh]);

  async function mutate(action: () => Promise<void>, showBusy = true) {
    if (mutation.current) return false;
    mutation.current = true;
    if (showBusy) setBusy(true);
    else setSaving(true);
    latest.current++;
    try { await action(); await refreshRef.current(); return true; }
    catch (e) { toast.error(message(e)); if (!showBusy) setOptimistic(null); await refreshRef.current(); return false; }
    finally { mutation.current = false; setBusy(false); setSaving(false); }
  }

  const setTxs = async (change: React.SetStateAction<Tx[]>) => {
    if (mutation.current) return false;
    const next = typeof change === 'function' ? change(txs) : change;
    const additions = next.filter(t => !txs.some(old => old.id === t.id));
    const creating = additions.length === 1;
    if (creating) {
      setOptimistic(additions[0]);
      setFreshId(additions[0].id);
    }
    let actualId = '';
    const ok = await mutate(async () => {
      for (const old of txs) if (!next.some(t => t.id === old.id) && old.recordId) {
        await api.delete(paths[old.type] + '/' + old.recordId, {data:{baseRevision:old.revision, __base:{_id:old.recordId, ...old, personName:old.person, reason:old.title}}});
      }
      for (const t of next) {
        const old = txs.find(row => row.id === t.id);
        if (old === t) continue;
        if (old && old.status !== t.status && ['borrowed','lent'].includes(t.type)) {
          if (old.status === 'repaid') throw new Error('This repayment is already recorded.');
          await api.patch(paths[t.type] + '/' + old.recordId + '/mark-paid');
          continue;
        }
        if (old && old.type !== t.type) throw new Error('Choose the original entry type when editing.');
        const debt = ['borrowed','lent'].includes(t.type);
        const { data } = await saveEntry(kinds[t.type], { amount: t.amount, date: t.date.slice(0,10),
          ...(debt ? { personName: t.person, reason: t.title, dueDate: t.due || null } : { title: t.title, category: t.category }),
          clientEntryId: old ? undefined : t.id,
          ...(old ? {baseRevision:old.revision, __base:{_id:old.recordId,...old,personName:old.person,reason:old.title}} : {}),
        }, old?.recordId);
        if (!old && !data.pending) actualId = t.type + ':' + data._id;

      }
    }, !creating);
    if (creating) {
      setOptimistic(null);
      setFreshId(actualId);
    }
    return ok;
  };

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
        await api.patch('/split-groups/' + g.id + '/settle');
      }
      for (const e of g.expenses) if (!old.expenses.some(o => o.id === e.id)) {
        const names = groupDetails.current[g.id]?.names || {};
        const paidBy = Object.keys(names).find(id => names[id] === e.paidBy);
        await api.post('/split-groups/' + g.id + '/expenses', { title: e.title, amount: e.amount, paidBy, date: e.date.slice(0,10) });
      }
    }
  });
  const activityTxs = useMemo(() => [...txs, ...txs.filter(t => t.type === 'lent' && t.status === 'repaid' && t.paidDate).map(t => ({ ...t, id: 'repayment:' + t.id, title: 'Repayment from ' + t.person, date: t.paidDate!, repayment: true }))].sort((a, b) => b.date.localeCompare(a.date)), [txs]);
  return { loading: loadedScope !== scope && !error, txs, activityTxs, totalsFor, availableMonths: Object.keys(totals), pending, freshId, goals, groups, setTxs, setGoals, setGroups, summary, daily, busy, saving, error, refresh, join };
}
