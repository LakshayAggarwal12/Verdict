import { api } from './api.js';

export const transactionService = {
  async list(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    const { data } = await api.get('/records/transactions', { params: cleanParams });
    return data;
  },

  async importBatch(records) {
    const { data } = await api.post('/records/transactions/import', { records });
    return data.data;
  }
};
