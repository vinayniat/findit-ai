const API_BASE = import.meta.env.VITE_API_URL || '/api';

const TOKEN_KEY = 'findit_ai_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || `Request failed with status ${response.status}`);
    err.status = response.status;
    err.details = data.details;
    throw err;
  }
  return data;
}

export const api = {
  getSystemStatus: () => request('/system/status'),

  // Auth
  register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  exchangeFirebase: (payload) =>
    request('/auth/firebase', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/auth/me'),

  // Items
  getCloudinarySignature: (folder) =>
    request('/items/upload-signature', { method: 'POST', body: JSON.stringify({ folder }) }),
  analyzeImages: (payload) =>
    request('/items/analyze-image', {
      method: 'POST',
      body: payload instanceof FormData ? payload : JSON.stringify(payload),
    }),
  createLostItem: (formData) => request('/items/lost', { method: 'POST', body: formData }),
  createFoundItem: (formData) => request('/items/found', { method: 'POST', body: formData }),
  browseItems: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/items/browse${qs ? `?${qs}` : ''}`);
  },
  getMyItems: () => request('/items/mine'),
  getItem: (type, reportId) => request(`/items/${type}/${reportId}`),

  // Matches
  getMatches: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/matches${qs ? `?${qs}` : ''}`);
  },
  getMatch: (matchId) => request(`/matches/${matchId}`),
  recomputeMatches: (type, reportId) =>
    request('/matches/recompute', { method: 'POST', body: JSON.stringify({ type, reportId }) }),

  // Verifications
  startVerification: (matchId) =>
    request('/verifications/start', { method: 'POST', body: JSON.stringify({ matchId }) }),
  getMyVerifications: () => request('/verifications'),
  getVerificationByMatch: (matchId) => request(`/verifications/match/${matchId}`),
  submitVerification: (verificationId, answers) =>
    request(`/verifications/${verificationId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }),

  // Notifications
  getNotifications: () => request('/notifications'),
  markNotificationRead: (notificationId) =>
    request(`/notifications/${notificationId}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => request('/notifications/read-all', { method: 'PATCH' }),

  // Recovery
  getRecoveries: () => request('/recovery'),
  getRecovery: (recoveryId) => request(`/recovery/${recoveryId}`),

  // Analytics
  getPublicStats: () => request('/analytics/public-stats'),
  getDashboard: () => request('/analytics/dashboard'),
  getFullAnalytics: () => request('/analytics/full'),

  // Admin
  getAdminOverview: () => request('/admin/overview'),
  decideVerification: (verificationId, payload) =>
    request(`/admin/verifications/${verificationId}/decision`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateRecoveryStatus: (recoveryId, payload) =>
    request(`/admin/recovery/${recoveryId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  flagItem: (type, reportId, payload) =>
    request(`/admin/items/${type}/${reportId}/flag`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateWeights: (payload) =>
    request('/admin/config/weights', { method: 'PUT', body: JSON.stringify(payload) }),
};
