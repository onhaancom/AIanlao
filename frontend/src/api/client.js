import { useEffect, useRef, useState } from 'react';

const TOKEN_KEY = 'anlao_token';
const OFFLINE_QUEUE_KEY = 'anlao_offline_queue';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? 'https://aianlao-1.onrender.com' : '')
).replace(/\/+$/, '');

export function apiUrl(path) {
  if (!path) return API_BASE_URL;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

function readOfflineQueue() {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function getOfflineQueueCount() {
  return readOfflineQueue().length;
}

export function enqueueOfflineAction(path, method, body = {}) {
  const queue = readOfflineQueue();
  const idempotencyKey = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const entry = {
    path,
    method,
    body: {
      ...body,
      idempotencyKey: body.idempotencyKey || idempotencyKey,
      clientTimestamp: body.clientTimestamp || new Date().toISOString(),
    },
    queuedAt: new Date().toISOString(),
  };
  queue.push(entry);
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  window.dispatchEvent(new Event('anlao:offline-queue-changed'));
  return entry;
}

export async function flushOfflineQueue() {
  if (!navigator.onLine) return { synced: 0, remaining: getOfflineQueueCount() };
  const queue = readOfflineQueue();
  if (queue.length === 0) return { synced: 0, remaining: 0 };

  const remaining = [];
  let synced = 0;
  for (const item of queue) {
    try {
      await apiFetch(item.path, { method: item.method, body: item.body });
      synced++;
    } catch {
      remaining.push(item);
    }
  }
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  window.dispatchEvent(new Event('anlao:offline-queue-changed'));
  return { synced, remaining: remaining.length };
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    flushOfflineQueue().catch(() => {});
  });
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(apiUrl(path), {
    ...options,
    headers,
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Lỗi kết nối (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function useRealtimeStream(onEvent) {
  const [connected, setConnected] = useState(false);
  const cbRef = useRef(onEvent);
  cbRef.current = onEvent;

  useEffect(() => {
    const token = getToken();
    if (!token) return;

    const es = new EventSource(apiUrl(`/api/stream?token=${encodeURIComponent(token)}`));
    const events = [
      'connected',
      'alert:created',
      'alert:updated',
      'safety:updated',
      'meds:updated',
      'vitals:created',
      'calendar:updated',
      'wellness:updated',
      'interaction:created',
      'accounts:updated',
    ];

    const listeners = events.map((evt) => {
      const handler = (e) => {
        if (evt === 'connected') {
          setConnected(true);
          return;
        }
        try {
          const payload = JSON.parse(e.data);
          cbRef.current?.(evt, payload);
        } catch {
          cbRef.current?.(evt, {});
        }
      };
      es.addEventListener(evt, handler);
      return [evt, handler];
    });

    es.onerror = () => {
      setConnected(false);
    };

    return () => {
      listeners.forEach(([evt, handler]) => es.removeEventListener(evt, handler));
      es.close();
      setConnected(false);
    };
  }, []);

  return connected;
}
