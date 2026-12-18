import { api } from './api.js';
import { generateIdempotencyKey } from '../utils/formatters.js';

export const caseService = {
  async list(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    const { data } = await api.get('/cases', { params: cleanParams });
    return data;
  },

  async getDetail(caseId) {
    const { data } = await api.get(`/cases/${caseId}`);
    return data.data;
  },

  async create(payload, idempotencyKey = generateIdempotencyKey('case')) {
    const { data } = await api.post('/cases', payload, {
      headers: { 'Idempotency-Key': idempotencyKey }
    });
    return data.data;
  },

  async appendMessage(caseId, payload) {
    const { data } = await api.post(`/cases/${caseId}/messages`, payload);
    return data.data;
  },

  async evaluate(caseId, payload = {}, idempotencyKey = generateIdempotencyKey('eval')) {
    const { data } = await api.post(`/cases/${caseId}/evaluate`, payload, {
      headers: { 'Idempotency-Key': idempotencyKey }
    });
    return data.data;
  },

  async getDecision(caseId) {
    const { data } = await api.get(`/cases/${caseId}/decision`);
    return data.data;
  },

  async getTimeline(caseId) {
    const { data } = await api.get(`/cases/${caseId}/timeline`);
    return data.data;
  }
};
