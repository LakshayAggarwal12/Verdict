import { api } from './api.js';

export const evaluationService = {
  async listSuites() {
    const { data } = await api.get('/evaluations/suites');
    return data.data;
  },

  async createSuite(payload) {
    const { data } = await api.post('/evaluations/suites', payload);
    return data.data;
  },

  async addCases(suiteId, cases) {
    const { data } = await api.post(`/evaluations/suites/${suiteId}/cases`, { cases });
    return data.data;
  },

  async runSuite(suiteId) {
    const { data } = await api.post(`/evaluations/suites/${suiteId}/run`);
    return data.data;
  },

  async getRun(runId) {
    const { data } = await api.get(`/evaluations/runs/${runId}`);
    return data.data;
  },

  async getRunResults(runId) {
    const { data } = await api.get(`/evaluations/runs/${runId}/results`);
    return data.data;
  }
};
