// Server-only: resolves which Etsy key a request should use.
// A key the user typed into the app (sent as headers from their own browser) wins;
// otherwise the key in .env.local is used, if the person running the server added one.

export type EtsyCredentials = { value: string; source: "browser" | "server" };

export function serverHasKey() {
  return Boolean(process.env.ETSY_API_KEY && process.env.ETSY_SHARED_SECRET);
}

export function getEtsyCredentials(request: Request): EtsyCredentials | null {
  const key = request.headers.get("x-etsy-keystring")?.trim();
  const secret = request.headers.get("x-etsy-shared-secret")?.trim();
  if (key && secret) return { value: `${key}:${secret}`, source: "browser" };
  if (serverHasKey()) return { value: `${process.env.ETSY_API_KEY}:${process.env.ETSY_SHARED_SECRET}`, source: "server" };
  return null;
}

export const MISSING_KEY_MESSAGE = "Etsy API anahtarı yok. Sağ üstteki “Etsy anahtarı ekle” düğmesinden kendi Keystring ve Shared Secret değerlerini gir.";
