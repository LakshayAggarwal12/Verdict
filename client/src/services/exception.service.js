import { api } from './api.js';

export const exceptionService = {
  async list(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    const { data } = await api.get('/records/exceptions', { params: cleanParams });
    return data;
  },

  async importBatch(records) {
    const { data } = await api.post('/records/exceptions/import', { records });
    return data.data;
  },

  async recordSourceCheck(payload) {
    const { data } = await api.post('/records/sources/check', payload);
    return data.data;
  }
};
