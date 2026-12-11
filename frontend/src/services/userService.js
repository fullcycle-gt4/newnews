import axios from 'axios';
import { APP_CONFIG } from '@/utils';
import { useUserStore } from '@/stores/userStore.js';

const AUTH_CREDENTIAL_PATHS = ['/auth/login', '/auth/register'];

/**
 * User Data Service layer.
 * Encapsulates HTTP communication with user and authentication endpoints.
 */
export const api = axios.create({
  baseURL: APP_CONFIG.API_BASE_URL,
  withCredentials: true,
  timeout: 10000,
  headers: { Accept: 'application/json' },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const cleanPath = String(error?.config?.url || '').split('?')[0];
    const isCredentialAttempt = AUTH_CREDENTIAL_PATHS.some((path) => cleanPath.endsWith(path));

    if (status === 401 && !isCredentialAttempt) {
      useUserStore.getState().clearUser();
    }

    return Promise.reject(error);
  },
);

export const userService = {
  /**
   * Sends user login credentials to authentication endpoint.
   * @param {{ email: string, password: string }} credentials
   */
  async login(credentials) {
    const { data: res } = await api.post('/auth/login', credentials);
    return res;
  },

  /**
   * Sends new user registration details to registration endpoint.
   * @param {{ name: string, email: string, password: string }} userData
   */
  async register(userData) {
    const { data: res } = await api.post('/auth/register', userData);
    return res;
  },

  /**
   * Logs out current session and clears HttpOnly auth cookie.
   */
  async logout() {
    const { data: res } = await api.post('/auth/logout');
    return res;
  },

  /**
   * Fetches currently authenticated user profile from HttpOnly cookie session.
   */
  async getMe() {
    const { data: res } = await api.get('/auth/me');
    return res;
  },
};
