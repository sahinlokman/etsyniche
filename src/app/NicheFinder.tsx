"use client";

import { useEffect, useMemo, useState } from "react";
import { etsyHeaders } from "./etsyKey";

type Product = { id: number; title: string; url: string; imageUrl: string | null; priceUsd: number; reviews: number; recent30Reviews: number; recent90Reviews: number; momentumPercent: number; trendLabel: "Yükseliyor" | "Stabil" | "Yavaşlıyor" | "Kanıt az"; favorites: number; views: number; monthlySales: number; monthlyMrrUsd: number };
type Niche = {
  rank: number; name: string; query: string; category: string; opportunityScore: number;
  demandScore: number; competitionEase: number; proofScore: number; confidence: number; trendScore: number; trendLabel: Product["trendLabel"]; momentumPercent: number;
  estimatedDigitalListings: number; successfulCompetitors: number; provenWinnersInSample: number;
  averagePriceUsd: number; estimatedMonthlyMarketRevenueUsd: number; topMonthlyMrrUsd: number;
  recent30Reviews: number; recent90Reviews: number; sampledDigitalProducts: number; uniqueShops: number;
  competitionLabel: string; verdict: string; angle: string; evidence: string[]; keywords: string[]; products: Product[];
};
type State = { status: "idle" | "running" | "ready" | "error"; progress: number; total: number; stage: string; results: Niche[]; startedAt?: string; completedAt?: string; error?: string; apiCalls: number; cachedUntil?: string; fxDate?: string };

const number = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdPrice = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

function Gauge({ label, value, inverse = false }: { label: string; value: number; inverse?: boolean }) {
  const display = inverse ? 100 - value : value;
  return <div className="niche-gauge"><div><span>{label}</span><b>{display}</b></div><div className="niche-track"><i style={{ width: `${display}%` }} /></div></div>;
}

function TrendChip({ label, momentum }: { label: Product["trendLabel"]; momentum: number }) {
  const className = label === "Yükseliyor" ? "up" : label === "Yavaşlıyor" || label === "Kanıt az" ? "down" : "stable";
  const sign = momentum > 0 ? "+" : "";
  return <span className={`trend-chip ${className}`}>{label}{label !== "Kanıt az" && ` · ${sign}${momentum}%`}</span>;
}

export default function NicheFinder({ keyReady }: { keyReady: boolean }) {
  const [state, setState] = useState<State>({ status: "idle", progress: 0, total: 36, stage: "Araştırma hazırlanıyor", results: [], apiCalls: 0 });
  const [category, setCategory] = useState("Tümü");
  const [trendFilter, setTrendFilter] = useState<"all" | "up">("up");

  useEffect(() => {
    if (!keyReady) return;
    let mounted = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch("/api/niches", { cache: "no-store", headers: etsyHeaders() });
        const body = await response.json();
        if (!mounted) return;
        setState(body);
        if (body.status === "running" || body.status === "idle") timer = setTimeout(poll, 2500);
      } catch {
        if (mounted) timer = setTimeout(poll, 4000);
      }
    }
    poll();
    return () => { mounted = false; clearTimeout(timer); };
  }, [keyReady]);

  const categories = useMemo(() => ["Tümü", ...new Set(state.results.map((niche) => niche.category))], [state.results]);
  const results = state.results.filter((niche) => (category === "Tümü" || niche.category === category) && (trendFilter === "all" || niche.trendLabel === "Yükseliyor"));
  const progress = state.total ? Math.round(state.progress / state.total * 100) : 0;

  if (state.status !== "ready") return <section className="niche-page">
    <div className="niche-hero"><p className="eyebrow">OTOMATİK TREND ARAŞTIRMASI</p><h1>Niche Finder</h1><p>Etsy dijital ürün pazarını son 30/60/90 gündeki güncel satış kanıtı, ivme ve rekabet sinyalleriyle tarıyor.</p></div>
    {!keyReady ? <div className="niche-error"><strong>Tarama için Etsy anahtarı gerekli.</strong><span>Sağ üstteki anahtar düğmesinden kendi Etsy anahtarını ekle; tarama otomatik başlar.</span></div> : state.status === "error" ? <div className="niche-error"><strong>Araştırma durdu.</strong><span>{state.error}</span></div> : <div className="research-progress">
      <div className="research-orbit"><div /><span>{progress}%</span></div>
      <h2>Derin pazar taraması devam ediyor</h2><p>{state.stage}</p>
      <div className="progress-track"><i style={{ width: `${progress}%` }} /></div>
      <div className="progress-meta"><span>{state.progress}/{state.total} ürün ailesi</span><span>{state.apiCalls} Etsy veri çağrısı</span></div>
      <div className="research-steps"><span className={progress > 5 ? "done" : "active"}>Ürün evreni</span><span className={progress > 30 ? "done" : ""}>Rakip kanıtları</span><span className={progress > 70 ? "done" : ""}>Arz-talep farkı</span><span className={progress === 100 ? "done" : ""}>Fırsat sıralaması</span></div>
      <small>Bu kapsamlı tarama yaklaşık 1–2 dakika sürer. Sekmeyi açık bırakabilirsin.</small>
    </div>}
  </section>;

  return <section className="niche-page">
    <div className="niche-hero ready"><div><p className="eyebrow">NP TREND SCAN · CANLI ETSY VERİSİ</p><h1>Niche Finder</h1><p>Geçmişte parlayanları değil; son 30/60/90 günde yeni satış sinyali veren dijital ürün fırsatlarını bulur.</p></div><div className="scan-badge"><b>{state.results.length}</b><span>yakın dönem fırsatı</span><small>{state.apiCalls} API sinyali · Kur {state.fxDate}</small></div></div>
    <div className="method-banner"><strong>Eski zirveler elenir.</strong><span>Son 30 gün yeni yorum hızı ana sinyaldir; önceki 60 gün ve ürün ömrüyle karşılaştırılır. Yeni kanıtı olmayan ürünlerin geçmiş görüntülenmesi puanı taşımaz.</span></div>
    <div className="category-filter">{categories.map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}<span className="filter-divider" /><button className={trendFilter === "all" ? "active" : ""} onClick={() => setTrendFilter("all")}>Tüm trendler</button><button className={trendFilter === "up" ? "active" : ""} onClick={() => setTrendFilter("up")}>↗ Yalnız yükselen</button></div>
    <div className="niche-list">{results.map((niche) => <article className="niche-card" key={niche.query}>
      <div className="niche-rank"><b>#{niche.rank}</b><span>{niche.category}</span></div>
      <div className="niche-main"><div className="niche-title"><div><p>{niche.verdict}</p><h2>{niche.name}</h2><code>{niche.query}</code></div><div className={`opportunity opportunity-${niche.opportunityScore >= 70 ? "high" : niche.opportunityScore >= 55 ? "mid" : "watch"}`}><b>{niche.opportunityScore}</b><span>Fırsat puanı</span></div></div>
        <div className="niche-trend-row"><TrendChip label={niche.trendLabel} momentum={niche.momentumPercent} /><span>Son 30 gün: <b>{number.format(niche.recent30Reviews)}</b> yeni ürün yorumu</span><span>Son 90 gün: <b>{number.format(niche.recent90Reviews)}</b> yeni ürün yorumu</span></div>
        <div className="niche-metrics"><div><span>Tahmini dijital ürün</span><b>{number.format(niche.estimatedDigitalListings)}</b><small>{niche.competitionLabel} rekabet</small></div><div><span>Yakın dönem ivmesi</span><b>{niche.trendScore}/100</b><small>{niche.trendLabel}</small></div><div><span>En güçlü ürün MRR</span><b>{usd.format(niche.topMonthlyMrrUsd)}</b><small>yakın dönem tahmini</small></div><div><span>Pazar aylık ciro</span><b>{usd.format(niche.estimatedMonthlyMarketRevenueUsd)}</b><small>aktif kanıt kümesi</small></div><div><span>Ortalama fiyat</span><b>{usdPrice.format(niche.averagePriceUsd)}</b><small>tamamı USD</small></div></div>
        <div className="niche-analysis"><div className="gauges"><Gauge label="Güncel talep" value={niche.demandScore} /><Gauge label="Rekabet avantajı" value={niche.competitionEase} /><Gauge label="Yakın dönem kanıtı" value={niche.proofScore} /></div><div className="niche-proof"><h3>Neden listede?</h3>{niche.evidence.map((item) => <p key={item}>✓ {item}</p>)}</div><div className="niche-angle"><h3>Önerilen giriş açısı</h3><p>{niche.angle}</p><div className="niche-tags">{niche.keywords.slice(0, 5).map((keyword) => <span key={keyword}>{keyword}</span>)}</div></div></div>
      </div>
      <aside className="proof-products"><h3>Güncel kanıt ürünleri</h3>{niche.products.filter((product) => product.recent30Reviews > 0).map((product) => <a href={product.url} target="_blank" rel="noreferrer" key={product.id}>{product.imageUrl ? <img src={product.imageUrl} alt="" /> : <div className="proof-image-empty" />}<div><b>{product.title}</b><span>{usdPrice.format(product.priceUsd)} · son 30g {product.recent30Reviews} yorum</span><strong>{usd.format(product.monthlyMrrUsd)} güncel MRR · <TrendChip label={product.trendLabel} momentum={product.momentumPercent} /></strong></div></a>)}</aside>
    </article>)}</div>
    <p className="niche-disclaimer">Fırsat puanı gerçek Etsy arama hacmi değildir. Son 30/60/90 gündeki erişilebilir ürün yorum tarihleri, aktif listing sayısı, fiyat ve etkileşim kullanılarak oluşturulan karşılaştırmalı trend tahminidir. Rakip satış ve ciro rakamları kesin değildir.</p>
  </section>;
}
