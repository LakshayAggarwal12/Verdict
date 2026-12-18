import { api } from './api.js';

export const policyService = {
  async list(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    const { data } = await api.get('/policies', { params: cleanParams });
    return data;
  },

  async getDetail(policyId) {
    const { data } = await api.get(`/policies/${policyId}`);
    return data.data;
  },

  async create(payload) {
    const { data } = await api.post('/policies', payload);
    return data.data;
  },

  async createVersion(policyId, payload) {
    const { data } = await api.post(`/policies/${policyId}/versions`, payload);
    return data.data;
  },

  async publishVersion(policyId, versionId, { allowOverlap = false } = {}) {
    const { data } = await api.post(`/policies/${policyId}/versions/${versionId}/publish`, {
      allowOverlap
    });
    return data.data;
  },

  async listRules(policyId, versionId) {
    const { data } = await api.get(`/policies/${policyId}/versions/${versionId}/rules`);
    return data.data;
  }
};
