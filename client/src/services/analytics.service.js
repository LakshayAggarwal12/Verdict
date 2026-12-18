import axios from 'axios';
import { API_ORIGIN, api } from './api.js';

export const analyticsService = {
  async getMetrics() {
    const { data } = await api.get('/metrics');
    return data.data;
  },

  async getHealth() {
    const { data } = await axios.get(`${API_ORIGIN}/health`, { timeout: 10000 });
    return data.data;
  },

  async getReady() {
    const { data } = await axios.get(`${API_ORIGIN}/ready`, { timeout: 10000 });
    return data.data;
  }
};
