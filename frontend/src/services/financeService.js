import api from './api';
export const paths = { income: '/income-entries', expense: '/expenses', borrow: '/borrows', lend: '/lends' };
export const getTransactions = params => api.get('/transactions', { params });
export const saveEntry = (kind, data, id) => id ? api.put(`${paths[kind]}/${id}`, data) : api.post(paths[kind], { ...data, clientEntryId: data.clientEntryId || crypto.randomUUID() });
export const todayIndia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
