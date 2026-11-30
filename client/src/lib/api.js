import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('sf_token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && localStorage.getItem('sf_token') && !err.config.url.startsWith('/auth/')) {
      localStorage.removeItem('sf_token');
      window.location.href = '/login?expired=1';
    }
    return Promise.reject(err);
  },
);

export const errorMessage = (err) => err?.response?.data?.error || err?.message || 'Something went wrong';
export const errorDetails = (err) => err?.response?.data?.details || {};

/** Opens a protected file (PDF/attachment) in a new tab using the session token. */
export async function openFile(url, download = false, fileName = 'document.pdf') {
  const res = await api.get(url, { responseType: 'blob' });
  const blobUrl = URL.createObjectURL(res.data);
  if (download) {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName;
    a.click();
  } else {
    window.open(blobUrl, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
}

export default api;
