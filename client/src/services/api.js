import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('devswap_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const token = localStorage.getItem('devswap_token');
    const requestUrl = error.config?.url || '';
    const requestToken = String(error.config?.headers?.Authorization || '').replace(/^Bearer\s+/i, '');
    if (error.response?.status === 401 && token && token === requestToken && !requestUrl.includes('/auth/google')) {
      localStorage.removeItem('devswap_token');
      localStorage.removeItem('devswap_user');
      window.dispatchEvent(new Event('devswap:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export default api;
