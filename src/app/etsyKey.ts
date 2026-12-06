"use client";

// The user's own Etsy key lives only in this browser (localStorage) and is sent
// to this app's own /api routes as headers. It is never written to disk on the server.

export type StoredKey = { keystring: string; sharedSecret: string };
const STORAGE_KEY = "nichepilot.etsyKey";

export function loadKey(): StoredKey | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) as StoredKey : null;
    return parsed?.keystring && parsed?.sharedSecret ? parsed : null;
  } catch { return null; }
}

export function saveKey(key: StoredKey) { localStorage.setItem(STORAGE_KEY, JSON.stringify(key)); }
export function clearKey() { localStorage.removeItem(STORAGE_KEY); }

export function etsyHeaders(): Record<string, string> {
  const key = loadKey();
  return key ? { "x-etsy-keystring": key.keystring, "x-etsy-shared-secret": key.sharedSecret } : {};
}
