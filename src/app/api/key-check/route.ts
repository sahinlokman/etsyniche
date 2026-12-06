import { NextRequest, NextResponse } from "next/server";
import { getEtsyCredentials, serverHasKey } from "@/lib/etsy-credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tells the app whether a usable key exists, and checks it against Etsy's ping endpoint.
export async function GET(request: NextRequest) {
  const credentials = getEtsyCredentials(request);
  if (!credentials) return NextResponse.json({ ok: false, source: null, serverHasKey: false });
  try {
    const response = await fetch("https://openapi.etsy.com/v3/application/openapi-ping", { headers: { "x-api-key": credentials.value }, cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const error = response.ok ? undefined : response.status === 401 || response.status === 403 ? "Etsy bu anahtarı kabul etmedi. Keystring ve Shared Secret değerlerini kontrol et; uygulaman Etsy'de henüz onaylanmamış da olabilir." : `Etsy yanıt vermedi (HTTP ${response.status}).`;
    return NextResponse.json({ ok: response.ok, source: credentials.source, serverHasKey: serverHasKey(), error });
  } catch {
    return NextResponse.json({ ok: false, source: credentials.source, serverHasKey: serverHasKey(), error: "Etsy'ye bağlanılamadı. İnternet bağlantını kontrol et." });
  }
}
