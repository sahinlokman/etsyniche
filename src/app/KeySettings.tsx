"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { clearKey, etsyHeaders, loadKey, saveKey } from "./etsyKey";

type Check = { ok: boolean; source: "browser" | "server" | null; serverHasKey: boolean; error?: string };
export type KeyStatus = "checking" | "ready" | "missing" | "invalid";

async function requestCheck(): Promise<Check> {
  try {
    return await fetch("/api/key-check", { headers: etsyHeaders(), cache: "no-store" }).then((response) => response.json()) as Check;
  } catch {
    return { ok: false, source: null, serverHasKey: false, error: "Uygulama sunucusuna ulaşılamadı." };
  }
}

export default function KeySettings({ onStatus }: { onStatus: (status: KeyStatus) => void }) {
  const [open, setOpen] = useState(false);
  const [check, setCheck] = useState<Check | null>(null);
  const [status, setStatus] = useState<KeyStatus>("checking");
  // Inputs only render inside the modal, which is closed on the server render, so reading localStorage here is safe.
  const [keystring, setKeystring] = useState(() => loadKey()?.keystring ?? "");
  const [sharedSecret, setSharedSecret] = useState(() => loadKey()?.sharedSecret ?? "");
  const [saving, setSaving] = useState(false);

  const apply = useCallback((body: Check) => {
    const next: KeyStatus = body.ok ? "ready" : body.source ? "invalid" : "missing";
    setCheck(body); setStatus(next); onStatus(next);
    if (next !== "ready") setOpen(true);
    return body;
  }, [onStatus]);

  const verify = useCallback(() => requestCheck().then(apply), [apply]);

  useEffect(() => {
    let mounted = true;
    requestCheck().then((body) => { if (mounted) apply(body); });
    return () => { mounted = false; };
  }, [apply]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!keystring.trim() || !sharedSecret.trim()) return;
    setSaving(true); setStatus("checking"); onStatus("checking");
    saveKey({ keystring: keystring.trim(), sharedSecret: sharedSecret.trim() });
    const result = await verify();
    setSaving(false);
    if (result.ok) setOpen(false);
  }

  async function remove() {
    clearKey(); setKeystring(""); setSharedSecret(""); setStatus("checking"); onStatus("checking");
    await verify();
  }

  const usingOwn = check?.source === "browser";
  const pillText = status === "checking" ? "Anahtar kontrol ediliyor…" : status === "ready" ? (usingOwn ? "Kendi Etsy anahtarın" : "Sunucu anahtarı") : status === "invalid" ? "Anahtar geçersiz" : "Etsy anahtarı ekle";

  return <>
    <button type="button" className={`api-pill key-pill ${status === "ready" ? "connected" : status === "checking" ? "" : "warn"}`} onClick={() => setOpen(true)}><i /> {pillText}</button>
    {open && <div className="modal-backdrop" onClick={() => status === "ready" && setOpen(false)}>
      <form className="key-modal" onSubmit={submit} onClick={(event) => event.stopPropagation()}>
        {status === "ready" && <button type="button" className="close" onClick={() => setOpen(false)} aria-label="Kapat">×</button>}
        <p className="eyebrow">ETSY API ANAHTARI</p>
        <h2>Kendi Etsy anahtarını bağla</h2>
        <p className="key-lede">Bu uygulama verileri Etsy’nin resmi API’sinden çeker. Her kullanıcı kendi ücretsiz anahtarını kullanır. Anahtarın sadece bu tarayıcıda saklanır.</p>
        <ol className="key-steps">
          <li><a href="https://www.etsy.com/developers/register" target="_blank" rel="noreferrer">etsy.com/developers/register</a> adresinde Etsy hesabınla bir uygulama oluştur.</li>
          <li><a href="https://www.etsy.com/developers/your-apps" target="_blank" rel="noreferrer">Your Apps</a> sayfasında <b>Keystring</b> ve <b>Shared Secret</b> değerlerini kopyala.</li>
          <li>İkisini aşağıya yapıştırıp kaydet.</li>
        </ol>
        <label>Keystring<input value={keystring} onChange={(event) => setKeystring(event.target.value)} autoComplete="off" spellCheck={false} placeholder="örn. 1aa2bb33c44d5ee6f7g8h9i0" /></label>
        <label>Shared Secret<input value={sharedSecret} onChange={(event) => setSharedSecret(event.target.value)} type="password" autoComplete="off" spellCheck={false} placeholder="••••••••••" /></label>
        {check?.error && <div className="key-error">{check.error}</div>}
        {!usingOwn && check?.serverHasKey && status === "ready" && <div className="key-note">Şu an bu bilgisayardaki <code>.env.local</code> anahtarı kullanılıyor. Kendi anahtarını girersen o kullanılır.</div>}
        <div className="key-actions">
          {loadKey() && <button type="button" className="key-secondary" onClick={remove}>Anahtarı sil</button>}
          <button type="submit" disabled={saving || !keystring.trim() || !sharedSecret.trim()}>{saving ? "Kontrol ediliyor…" : "Kaydet ve doğrula"}</button>
        </div>
      </form>
    </div>}
  </>;
}
