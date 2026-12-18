import { api, tokenStorage } from './api.js';

export const authService = {
  async registerOrganization({ organizationName, organizationSlug, name, email, password }) {
    const payload = {
      organizationName,
      ...(organizationSlug ? { organizationSlug } : {}),
      name,
      email,
      password
    };
    // Explicitly omit Authorization header on public org registration
    const { data } = await api.post('/auth/register', payload, {
      headers: { Authorization: undefined }
    });
    const result = data.data;
    tokenStorage.setTokens({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken
    });
    return result;
  },

  async inviteUser({ name, email, password, role }) {
    const { data } = await api.post('/auth/register', { name, email, password, role });
    return data.data;
  },

  async login({ email, password, organizationSlug }) {
    const payload = {
      email,
      password,
      ...(organizationSlug ? { organizationSlug } : {})
    };
    const { data } = await api.post('/auth/login', payload);
    const result = data.data;
    tokenStorage.setTokens({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken
    });
    return result;
  },

  async me() {
    const { data } = await api.get('/auth/me');
    return data.data;
  },

  async logout() {
    const refreshToken = tokenStorage.getRefreshToken();
    try {
      await api.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } finally {
      tokenStorage.clear();
    }
  }
};
