import { api } from './api.js';

export const organizationService = {
  async getCurrentContext() {
    const { data } = await api.get('/auth/me');
    return data.data;
  },

  async inviteTeamMember({ name, email, password, role }) {
    const { data } = await api.post('/auth/register', {
      name,
      email,
      password,
      role
    });
    return data.data;
  }
};
