const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');

async function get(path, params) {
  const qs = params ? '?' + new URLSearchParams(params) : '';
  let res;
  try {
    res = await fetch(`${BASE}/api${path}${qs}`);
  } catch {
    throw new Error(`Cannot reach the API at ${BASE}. Is the server running?`);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const getSessions = () => get('/sessions', { limit: 100 }).then((d) => d.sessions);
export const getSessionEvents = (id) => get(`/sessions/${encodeURIComponent(id)}/events`).then((d) => d.events);
export const getPages = () => get('/pages').then((d) => d.pages);
export const getHeatmap = (url) => get('/heatmap', { url });
