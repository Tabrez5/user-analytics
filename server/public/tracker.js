(function () {
  'use strict';

  // Skip tracking when loaded inside the dashboard's heatmap preview iframe
  if (window.name === 'ua-heatmap-preview' || window.__uaTrackerLoaded) return;
  window.__uaTrackerLoaded = true;

  var scriptEl = document.currentScript || document.querySelector('script[src*="tracker.js"]');
  var apiEndpoint =
    (scriptEl && scriptEl.getAttribute('data-api')) ||
    (scriptEl && scriptEl.src ? new URL(scriptEl.src, window.location.href).origin : window.location.origin) +
      '/api/events';

  var STORAGE_KEY = 'ua_session_id';
  var SESSION_TIMEOUT_MS = 30 * 60 * 1000;
  var fallbackSession = null;

  function generateId() {
    if (window.crypto && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function readSession() {
    try {
      var fromStorage = window.localStorage.getItem(STORAGE_KEY);
      if (fromStorage) return fromStorage;
    } catch (_) {}

    var match = document.cookie.match(new RegExp('(?:^|; )' + STORAGE_KEY + '=([^;]*)'));
    if (match) return decodeURIComponent(match[1]);

    return fallbackSession;
  }

  function saveSession(value) {
    fallbackSession = value;
    try {
      window.localStorage.setItem(STORAGE_KEY, value);
    } catch (_) {}
    document.cookie = STORAGE_KEY + '=' + encodeURIComponent(value) + '; path=/; max-age=86400; SameSite=Lax';
  }

  function getSessionId() {
    var now = Date.now();
    var raw = readSession();
    var parts = raw ? raw.split('|') : [];
    var id = parts[0];
    var lastActive = Number(parts[1]) || 0;

    if (!id || now - lastActive > SESSION_TIMEOUT_MS) {
      id = generateId();
    }
    saveSession(id + '|' + now);
    return id;
  }

  function sendEvent(type, extra) {
    var doc = document.documentElement;
    var payload = {
      session_id: getSessionId(),
      type: type,
      page_url: window.location.href,
      timestamp: new Date().toISOString(),
      viewport: { w: window.innerWidth, h: window.innerHeight },
      page: {
        w: Math.max(doc.scrollWidth, doc.clientWidth),
        h: Math.max(doc.scrollHeight, doc.clientHeight),
      },
    };

    if (extra) {
      Object.keys(extra).forEach(function (key) {
        payload[key] = extra[key];
      });
    }

    try {
      fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
        mode: 'cors',
      }).catch(function () {});
    } catch (_) {}
  }

  var lastTrackedUrl = null;
  function trackPageView() {
    if (window.location.href === lastTrackedUrl) return;
    lastTrackedUrl = window.location.href;
    sendEvent('page_view');
  }

  document.addEventListener(
    'click',
    function (e) {
      if (e.detail === 0 && e.clientX === 0 && e.clientY === 0) return;
      sendEvent('click', {
        x: Math.round(e.pageX),
        y: Math.round(e.pageY),
      });
    },
    true
  );

  window.addEventListener('popstate', trackPageView);
  window.addEventListener('hashchange', trackPageView);

  trackPageView();
})();
