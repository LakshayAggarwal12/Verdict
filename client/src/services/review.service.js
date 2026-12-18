import { api } from './api.js';

export const reviewService = {
  async list(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
    );
    const { data } = await api.get('/reviews', { params: cleanParams });
    return data;
  },

  async assign(reviewId, assignedTo) {
    const { data } = await api.post(`/reviews/${reviewId}/assign`, { assignedTo });
    return data.data;
  },

  async resolve(reviewId, { resolution, reviewerNotes, dismiss = false }) {
    const { data } = await api.post(`/reviews/${reviewId}/resolve`, {
      resolution,
      ...(reviewerNotes ? { reviewerNotes } : {}),
      dismiss
    });
    return data.data;
  },

  async addNote(reviewId, note) {
    const { data } = await api.post(`/reviews/${reviewId}/note`, { note });
    return data.data;
  }
};
