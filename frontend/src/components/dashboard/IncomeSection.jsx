import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { getIncome, deleteIncome } from '../../services/incomeService';
import { formatCurrency, formatDate } from '../../utils/helpers';
import QuickEntry from '../finance/QuickEntry';
import ConfirmModal from '../common/ConfirmModal';
export default function IncomeSection({ month, year, onDataChange }) {
  const [rows, setRows] = useState([]), [loading, setLoading] = useState(true), [editing, setEditing] = useState(null), [open, setOpen] = useState(false), [deleting, setDeleting] = useState(null), [error, setError] = useState('');
  const load = async () => { try { const r = await getIncome(month, year); setRows(r.data); setError(''); } catch (e) { setError(e.response?.data?.message || 'Could not load income'); } finally { setLoading(false); } };
  useEffect(() => { setLoading(true); load(); }, [month, year]);
  const remove = async () => { try { await deleteIncome(deleting); setDeleting(null); toast.success('Income deleted'); load(); onDataChange(); } catch (e) { toast.error(e.response?.data?.message || 'Could not delete'); } };
  return <section className="finance-panel"><div className="finance-row"><div><h2>Income</h2></div><button className="finance-primary" onClick={() => { setEditing(null); setOpen(true); }}><Plus size={16}/>Add income</button></div>
    {error ? <p className="finance-error">{error}</p> : loading ? <p className="finance-empty">Loading income…</p> : !rows.length ? <p className="finance-empty">Add your first income entry for this month.</p> : rows.map(r => <div className="history-item" key={r._id}><div className="history-description"><strong>{r.title}</strong><p>{formatDate(r.date)}{r.legacyIncomeId ? ' · imported monthly total' : ''}</p></div><strong className="credit">+{formatCurrency(r.amount)}</strong><button className="finance-icon-button" aria-label={`Edit ${r.title}`} onClick={() => { setEditing(r); setOpen(true); }}><Pencil size={16}/></button><button className="finance-icon-button" aria-label={`Delete ${r.title}`} onClick={() => setDeleting(r._id)}><Trash2 size={16}/></button></div>)}
    {open && <QuickEntry initialType="income" entry={editing} onClose={() => setOpen(false)} onSaved={() => { load(); onDataChange(); }}/>}<ConfirmModal isOpen={!!deleting} onClose={() => setDeleting(null)} onConfirm={remove} title="Delete income" message="Remove this income entry from your tracking totals?"/>
  </section>;
}
