const { supabaseAdmin: db } = require('../config/supabase');
const { allRows } = require('../services/financeData');
const { mapToApi } = require('../utils/supabaseCrudFactory');
const { handleError } = require('../utils/errorHandler');
const { monthRange, validDate } = require('../utils/finance');
const types = { income: 'income_entries', expense: 'expenses', borrow: 'borrows', lend: 'lends' };
async function records(userId, params = {}) {
  const selected = params.type ? String(params.type).split(',').filter(t => types[t]) : Object.keys(types);
  let start, end;
  if (params.date) start = end = params.date;
  else if (params.from || params.to) { start = params.from; end = params.to; }
  else if (params.month) { const r = monthRange(params.month, params.year); start = r.start; end = r.end; }
  else if (params.year) { start = `${params.year}-01-01`; end = `${params.year}-12-31`; }
  if ((start && !validDate(start)) || (end && !validDate(end))) throw Object.assign(new Error('Invalid date filter'), { status: 400 });
  const rows = (await Promise.all(selected.map(async type => {
    const data = await allRows(() => {
      let q = db.from(types[type]).select('*').eq('user_id', userId).order('date', { ascending: false }).order('id');
      if (start) q = q.gte('date', start); if (end) q = q.lte('date', end);
      return q;
    });
    return data.map(r => ({ ...mapToApi(r, { personName: 'person_name', isPaid: 'is_paid', paidDate: 'paid_date' }), _type: type, _label: r.title || r.person_name }));
  }))).flat();
  const term = String(params.q || '').toLowerCase();
  return rows.filter(r => `${r._label} ${r.reason || ''} ${r.date?.slice(0,10) || ''}`.toLowerCase().includes(term));
}
exports.search = async (req, res) => {
  try {
    const results = await records(req.user.id, req.query);
    const sort = { date_desc: (a,b) => b.date.localeCompare(a.date), date_asc: (a,b) => a.date.localeCompare(b.date), amount_desc: (a,b) => b.amount-a.amount, amount_asc: (a,b) => a.amount-b.amount };
    results.sort(sort[req.query.sort] || sort.date_desc);
    const page = Math.max(1, parseInt(req.query.page)||1), limit = Math.min(100, Math.max(1, parseInt(req.query.limit)||20));
    res.json({ results: results.slice((page-1)*limit,page*limit), pagination: { page, limit, total: results.length, totalPages: Math.ceil(results.length/limit) } });
  } catch(e) { handleError(res,e,'Search'); }
};
exports.getSuggestions = async (req,res) => {
  try {
    const counts = new Map();
    for (const r of await records(req.user.id, { q: req.query.q })) {
      if (!r._label.toLowerCase().startsWith(String(req.query.q||'').toLowerCase())) continue;
      const key = `${r._type}:${r._label.toLowerCase()}`;
      const value = counts.get(key) || { label: r._label, type: r._type, count: 0 }; value.count++; counts.set(key,value);
    }
    res.json({ suggestions: [...counts.values()].sort((a,b)=>b.count-a.count).slice(0,Math.min(20,parseInt(req.query.limit)||8)) });
  } catch(e) { handleError(res,e,'Suggestions'); }
};
exports.getRecentTerms = async (req,res) => {
  try { const rows = await records(req.user.id); rows.sort((a,b)=>b.date.localeCompare(a.date));
    const seen = new Set(); res.json({ terms: rows.filter(r=> { const key=r._label.toLowerCase(); if(seen.has(key)) return false; seen.add(key); return true; }).slice(0,10).map(r=>({label:r._label,type:r._type})) });
  } catch(e) { handleError(res,e,'Recent terms'); }
};
