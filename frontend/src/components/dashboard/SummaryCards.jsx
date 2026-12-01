import { ArrowDownLeft, ArrowUpRight, HandCoins, Wallet, Plus } from 'lucide-react';
import { formatCurrency } from '../../utils/helpers';
const cards = [
  { label: 'Income', field: 'income', kind: 'income', section: 'income', Icon: ArrowDownLeft, color: 'credit' },
  { label: 'Expenses', field: 'totalExpenses', kind: 'expense', section: 'expenses', Icon: ArrowUpRight, color: 'debit' },
  { label: 'Borrowed', field: 'totalBorrowing', kind: 'borrow', section: 'borrowing', Icon: Wallet, color: 'neutral' },
  { label: 'Lent', field: 'totalLent', kind: 'lend', section: 'lending', Icon: HandCoins, color: 'neutral' },
];
export default function SummaryCards({ summary, loading, onAdd, onSelect }) {
  return <div className="finance-summary-grid">{cards.map(({ label, field, kind, section, Icon, color }) => <section className="finance-summary-card" key={kind}>
    <div className="finance-row"><button onClick={() => onSelect(section)} className="finance-summary-label"><span className={`finance-summary-icon ${color}`}><Icon size={17}/></span>{label}</button><button aria-label={`Add ${kind}`} className="finance-icon-button" onClick={() => onAdd(kind)}><Plus size={17}/></button></div>
    <button className="finance-summary-value" onClick={() => onSelect(section)}>{summary ? formatCurrency(summary[field]) : loading ? '…' : '—'}</button><p className="finance-muted finance-small">Selected month</p>
  </section>)}</div>;
}
