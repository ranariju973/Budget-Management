import { useEffect, useState } from 'react'
import api from '../services/api'
import { currentOwner, getOfflineCache } from '../services/syncService'
import type { Tx } from './data'

type Row = {
  id: string
  title: string
  amount: number
  date: string
  type: string
  record_id: string
  record_type: string
  direction: 'credit' | 'debit'
}
type HistoryPage = {
  results: Row[]
  pagination: { total: number; totalPages: number }
}
type Result = { key: string; data: HistoryPage }

const types: Record<string, Tx['type']> = { income: 'income', expense: 'expense', borrow: 'borrowed', lend: 'lent' }
export function historyRow(row: Row): Tx {
  const type = types[row.record_type]
  return {
    id: row.id, recordId: row.record_id, title: row.type === 'lend_repayment' ? 'Repayment from ' + row.title : row.title,
    amount: Number(row.amount), date: row.date, type,
    category: row.type.endsWith('_repayment') ? 'Repayment' : type === 'income' ? 'Income' : type === 'expense' ? 'Expense' : 'Debt',
    repayment: row.type === 'lend_repayment',
    person: row.record_type === 'borrow' || row.record_type === 'lend' ? row.title : undefined,
  }
}

export default function useHistoryPage(filters: Record<string, string | number>) {
  const owner = currentOwner()
  const query = JSON.stringify(filters)
  const key = owner + ':' + query
  const [result, setResult] = useState<Result | null>(null)
  const [problem, setProblem] = useState<{ key: string; message: string } | null>(null)
  const [version, retry] = useState(0)

  useEffect(() => {
    let active = true
    let latest = 0
    const params = JSON.parse(query)
    getOfflineCache('/transactions', params, owner).then(cached => {
      if (active && cached) setResult(current => current?.key === key ? current : { key, data: cached })
    })
    async function fetchPage() {
      const request = ++latest
      setProblem(null)
      try {
        const { data } = await api.get('/transactions', { params })
        if (active && request === latest && owner === currentOwner()) setResult({ key, data })
      } catch (e: any) {
        if (active && request === latest) setProblem({ key, message: e.response?.data?.message || e.message })
      }
    }
    fetchPage()
    window.addEventListener('finance-synced', fetchPage)
    window.addEventListener('online', fetchPage)
    return () => {
      active = false
      window.removeEventListener('finance-synced', fetchPage)
      window.removeEventListener('online', fetchPage)
    }
  }, [key, owner, query, version])

  const error = problem?.key === key ? problem.message : ''
  const data = result?.key === key ? result.data : null
  return { data, error, pending: !data && !error, retry: () => retry(v => v + 1) }
}
