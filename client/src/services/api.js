const TOKEN_KEY = 'krikbuzz_token';
const USER_KEY = 'krikbuzz_user';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAuth(token, user) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage quota errors
  }
}

export function clearAuth() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const authToken = token ?? getStoredToken();
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data?.code || 'REQUEST_ERROR';
    err.data = data;
    err.retryAfter = res.headers.get('retry-after');
    throw err;
  }
  return data;
}

export const api = {
  signup: (payload) => apiRequest('/api/auth/signup', { method: 'POST', body: payload }),
  login: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload }),
  me: () => apiRequest('/api/auth/me'),
  getMatch: (id = 'demo') => apiRequest(`/api/matches/${encodeURIComponent(id)}`),
  getBallsSince: (id = 'demo', since = 0) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/balls?since=${encodeURIComponent(since)}`),
  getHistory: (id = 'demo') => apiRequest(`/api/matches/${encodeURIComponent(id)}/history`),
  getLeaderboard: (id = 'demo') => apiRequest(`/api/matches/${encodeURIComponent(id)}/leaderboard`),
  getMyPredictions: (id = 'demo') => apiRequest(`/api/matches/${encodeURIComponent(id)}/predictions/me`),
  submitPrediction: (id, payload) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/predictions`, { method: 'POST', body: payload }),
  getChatHistory: (id = 'demo', limit = 50) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/chat?limit=${limit}`),
  postChat: (id, text) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/chat`, { method: 'POST', body: { text } }),
  askMatch: (id, question) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/ask`, { method: 'POST', body: { question } }),
  simulate: (id, count = 1) =>
    apiRequest(`/api/matches/${encodeURIComponent(id)}/simulate`, { method: 'POST', body: { count } }),
};
