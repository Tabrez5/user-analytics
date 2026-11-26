const VALID_TYPES = new Set(['page_view', 'click']);

function toFiniteNumber(val) {
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
}

// Strip query string, hash, and trailing slash so /demo.html?a=1 groups with /demo.html
export function normalizePageKey(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const pathname = parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, '') : parsed.pathname;
    return parsed.origin + pathname;
  } catch {
    return null;
  }
}

function parseDimensions(raw) {
  const w = toFiniteNumber(raw?.w);
  const h = toFiniteNumber(raw?.h);
  if (!w || !h || w <= 0 || h <= 0) return undefined;
  return { w: Math.round(w), h: Math.round(h) };
}

export function validateEvent(raw) {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Event payload must be an object' };
  }

  const { session_id, type, page_url, timestamp } = raw;

  if (typeof session_id !== 'string' || !session_id.trim() || session_id.length > 100) {
    return { error: 'Valid session_id is required' };
  }
  if (!VALID_TYPES.has(type)) {
    return { error: 'type must be "page_view" or "click"' };
  }
  if (typeof page_url !== 'string' || page_url.length > 2048) {
    return { error: 'Valid page_url is required' };
  }

  const pageKey = normalizePageKey(page_url);
  if (!pageKey) {
    return { error: 'page_url must be a valid http or https URL' };
  }

  const parsedTime = new Date(timestamp);
  if (Number.isNaN(parsedTime.getTime())) {
    return { error: 'timestamp must be a valid date' };
  }
  if (parsedTime.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    return { error: 'timestamp cannot be in the future' };
  }

  const doc = {
    session_id: session_id.trim(),
    type,
    page_url,
    page_key: pageKey,
    timestamp: parsedTime,
    viewport: parseDimensions(raw.viewport),
    page: parseDimensions(raw.page),
  };

  if (type === 'click') {
    const x = toFiniteNumber(raw.x);
    const y = toFiniteNumber(raw.y);
    if (x === undefined || y === undefined || x < 0 || y < 0) {
      return { error: 'click events require non-negative x and y coordinates' };
    }
    doc.x = Math.round(x);
    doc.y = Math.round(y);
  }

  return { doc };
}
