import api from './api';
export const getIncome = (month, year) => api.get('/income-entries', { params: { month, year } });
export const createIncome = data => api.post('/income-entries', data);
export const updateIncome = (id, data) => api.put(`/income-entries/${id}`, data);
export const deleteIncome = id => api.delete(`/income-entries/${id}`);
