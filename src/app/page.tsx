"use client";

import { FormEvent, useMemo, useState } from "react";
import NicheFinder from "./NicheFinder";
import KeySettings, { type KeyStatus } from "./KeySettings";
import { etsyHeaders } from "./etsyKey";

type Factor = { key: string; label: string; weight: number; signal: number; contribution: number };
type Point = { date: string; label: string; sales: number; revenueUsd: number; reviews: number };
type HistoryPoint = Point & { cumulativeSales: number; cumulativeRevenueUsd: number; cumulativeReviews: number };
type Listing = {
  id: number; title: string; url: string; imageUrl: string | null; priceUsd: number;
  reviews: number; favorites: number; views: number; score: number; tags: string[]; description: string;
  ageDays: number; monthlyViews: number; favoriteRate: number; monthlyReviews: number;
  recent30Reviews: number; previous60Reviews: number; recent90Reviews: number; momentumPercent: number; trendScore: number; trendLabel: "Yükseliyor" | "Stabil" | "Yavaşlıyor" | "Kanıt az"; estimatedConversionRate: number; estimatedReviewRate: number;
  estimatedMonthlySales: number; estimatedMonthlyRevenueUsd: number;
  estimatedAnnualSales: number; estimatedAnnualRevenueUsd: number;
  estimatedLast12Sales: number; estimatedLast12RevenueUsd: number;
  estimatedLifetimeSales: number; estimatedLifetimeRevenueUsd: number;
  confidence: { score: number; label: string }; factors: Factor[];
  history: HistoryPoint[]; dailyCurrentMonth: Point[];
};
type SearchResponse = {
  listings: Listing[]; scanned: number; candidates: number; query: string;
  methodology: { version: string; reviewRateAssumption: number; fxDate: string; fxSource: string; disclaimer: string };
};
type Range = "month" | "year" | "all";
type Metric = "sales" | "revenueUsd" | "reviews";

const integer = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usdPrice = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

function age(days: number) {
  if (days < 60) return `${days} gün`;
  if (days < 730) return `${Math.round(days / 30.44)} ay`;
  return `${decimal.format(days / 365.25)} yıl`;
}

function ScoreBadge({ score }: { score: number }) {
  const label = score >= 70 ? "Güçlü" : score >= 40 ? "İzlenmeli" : "Yeni fırsat";
  const color = label === "Güçlü" ? "strong" : label === "İzlenmeli" ? "watch" : "new";
  return <span className={`score score-${color}`}>{label} · {score}</span>;
}

function TrendBadge({ label, momentum }: { label: Listing["trendLabel"]; momentum: number }) {
  const color = label === "Yükseliyor" ? "trend-up" : label === "Yavaşlıyor" || label === "Kanıt az" ? "trend-down" : "trend-stable";
  return <span className={`trend-badge ${color}`}>{label}{label !== "Kanıt az" && ` · ${momentum > 0 ? "+" : ""}${momentum}%`}</span>;
}

function EstimateChart({ points, metric }: { points: Point[]; metric: Metric }) {
  const width = 760, height = 250, left = 48, right = 16, top = 18, bottom = 38;
  const values = points.map((point) => point[metric]);
  const max = Math.max(...values, 1);
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const coordinates = values.map((value, index) => ({
    x: left + (index / Math.max(1, values.length - 1)) * plotWidth,
    y: top + plotHeight - (value / max) * plotHeight,
  }));
  const line = coordinates.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const area = coordinates.length ? `${line} L${coordinates.at(-1)!.x},${top + plotHeight} L${coordinates[0].x},${top + plotHeight} Z` : "";
  const metricLabel = metric === "revenueUsd" ? usd.format(max) : metric === "sales" ? `${decimal.format(max)} satış` : `${decimal.format(max)} yorum`;
  const labelIndexes = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])].filter((index) => index >= 0);

  return <div className="chart-shell">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Tahmini performans grafiği">
      <defs><linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6955df" stopOpacity=".28" /><stop offset="1" stopColor="#6955df" stopOpacity=".02" /></linearGradient></defs>
      {[0, .25, .5, .75, 1].map((ratio) => <line key={ratio} x1={left} y1={top + plotHeight * ratio} x2={width - right} y2={top + plotHeight * ratio} stroke="#ebe8f2" strokeWidth="1" />)}
      {area && <path d={area} fill="url(#chartFill)" />}
      {line && <path d={line} fill="none" stroke="#5f4bdb" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
      {coordinates.length > 0 && <circle cx={coordinates.at(-1)!.x} cy={coordinates.at(-1)!.y} r="4.5" fill="#fff" stroke="#5f4bdb" strokeWidth="3" />}
      <text x="3" y={top + 4} fontSize="11" fill="#777286">{metricLabel}</text>
      <text x="30" y={top + plotHeight + 4} fontSize="11" fill="#a09baa">0</text>
      {labelIndexes.map((index) => <text key={index} x={coordinates[index]?.x ?? left} y={height - 9} textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"} fontSize="10" fill="#8a8595">{points[index]?.label}</text>)}
    </svg>
  </div>;
}

function ListingDetail({ listing, onClose }: { listing: Listing; onClose: () => void }) {
  const [range, setRange] = useState<Range>("year");
  const [metric, setMetric] = useState<Metric>("revenueUsd");
  const points = useMemo(() => range === "month" ? listing.dailyCurrentMonth : range === "year" ? listing.history.slice(-12) : listing.history, [listing, range]);
  const totals = useMemo(() => points.reduce((sum, point) => ({ sales: sum.sales + point.sales, revenue: sum.revenue + point.revenueUsd, reviews: sum.reviews + point.reviews }), { sales: 0, revenue: 0, reviews: 0 }), [points]);

  return <div className="modal-backdrop" onMouseDown={onClose}><section className="detail analytics-detail" onMouseDown={(event) => event.stopPropagation()}>
    <button className="close" onClick={onClose} aria-label="Kapat">×</button>
    <div className="detail-head">{listing.imageUrl && <img src={listing.imageUrl} alt={listing.title} />}<div><div className="detail-badges"><ScoreBadge score={listing.score} /><TrendBadge label={listing.trendLabel} momentum={listing.momentumPercent} /><span className="usd-badge">TÜM TAHMİNLER USD</span></div><h2>{listing.title}</h2><p className="detail-shop">Güncel fiyat {usdPrice.format(listing.priceUsd)} · {age(listing.ageDays)} aktif · %{listing.confidence.score} {listing.confidence.label.toLocaleLowerCase("tr-TR")} güven</p></div></div>

    <div className="forecast-grid">
      <div><span>Bu ay tahmini</span><b>{decimal.format(listing.estimatedMonthlySales)} satış</b><strong>{usd.format(listing.estimatedMonthlyRevenueUsd)} MRR</strong></div>
      <div><span>Önümüzdeki 12 ay</span><b>{integer.format(listing.estimatedAnnualSales)} satış</b><strong>{usd.format(listing.estimatedAnnualRevenueUsd)} ciro</strong></div>
      <div><span>Son 12 ay tahmini</span><b>{integer.format(listing.estimatedLast12Sales)} satış</b><strong>{usd.format(listing.estimatedLast12RevenueUsd)} ciro</strong></div>
      <div><span>Tüm zamanlar</span><b>{integer.format(listing.estimatedLifetimeSales)} satış</b><strong>{usd.format(listing.estimatedLifetimeRevenueUsd)} ciro</strong></div>
    </div>

    <div className="chart-panel">
      <div className="chart-toolbar"><div className="segmented">{([["month","Bu ay"],["year","Son 12 ay"],["all","Tüm zamanlar"]] as [Range,string][]).map(([value,label]) => <button key={value} className={range === value ? "active" : ""} onClick={() => setRange(value)}>{label}</button>)}</div><div className="metric-tabs">{([["sales","Satış"],["revenueUsd","Ciro ($)"],["reviews","Yorum"]] as [Metric,string][]).map(([value,label]) => <button key={value} className={metric === value ? "active" : ""} onClick={() => setMetric(value)}>{label}</button>)}</div></div>
      <div className="range-summary"><div><span>Satış</span><b>{decimal.format(totals.sales)}</b></div><div><span>Ciro</span><b>{usd.format(totals.revenue)}</b></div><div><span>Yorum</span><b>{decimal.format(totals.reviews)}</b></div><p>{range === "month" ? "Ay sonu projeksiyonu" : range === "year" ? "Modelin son 12 ay tahmini" : "Yayın tarihinden bugüne model tahmini"}</p></div>
      <EstimateChart points={points} metric={metric} />
      <p className="chart-disclaimer">Grafik gerçek rakip sipariş geçmişi değildir. Mevcut Etsy sinyalleri, erişilebilen yorum tarihleri, ürün yaşam döngüsü ve mevsimsellik kullanılarak geriye dönük modellenmiştir. Geçmiş fiyatın güncel USD fiyatıyla aynı kaldığı varsayılır.</p>
    </div>

    <h3>Modelin kullandığı canlı sinyaller</h3>
    <div className="signal-summary"><span>{integer.format(listing.views)} görüntülenme</span><span>{integer.format(listing.favorites)} favori</span><span>{integer.format(listing.reviews)} yorum</span><span>Son 30 gün {listing.recent30Reviews} yorum</span><span>Son 90 gün {listing.recent90Reviews} yorum</span><span>%{listing.favoriteRate} favori/görüntülenme</span><span>~%{listing.estimatedConversionRate} dönüşüm</span></div>
    <div className="factor-list">{listing.factors.map((factor) => <div className="factor" key={factor.key}><div><span>{factor.label}</span><small>Ağırlık %{factor.weight} · puana katkı {factor.contribution}</small></div><div className="factor-track"><i style={{ width: `${factor.signal}%` }} /></div><b>{factor.signal}</b></div>)}</div>
    <div className="formula-note"><strong>NP-3.0 nasıl hesaplıyor?</strong><p>Son 30 günlük yeni ürün yorumu ana kanıttır. Bu hız, önceki 60 gün ve ürünün yaşam boyu ortalamasıyla karşılaştırılır; geçmişte zirve yapıp bugün yeni kanıt üretmeyen ürünler sıralamada geri düşer. Satış ve ciro, bu yakın dönem sinyalinden türetilen tahmindir.</p></div>

    <h3>Açıklama</h3><p className="description">{listing.description || "Bu ürün için açıklama bilgisi bulunamadı."}</p>
    <h3>Kullanılan etiketler</h3><div className="tags">{listing.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
    <a className="etsy-button" href={listing.url} target="_blank" rel="noreferrer">Ürünü Etsy’de aç ↗</a>
  </section></div>;
}

export default function Home() {
  const [section, setSection] = useState<"search" | "niches">("search");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<SearchResponse | null>(null);
  const [active, setActive] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyStatus, setKeyStatus] = useState<KeyStatus>("checking");

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const keyword = query.trim(); if (!keyword) return;
    setLoading(true); setError(null); setData(null); setActive(null);
    try { const response = await fetch(`/api/search?query=${encodeURIComponent(keyword)}`, { headers: etsyHeaders() }); const body = await response.json(); if (!response.ok) throw new Error(body.error || "Arama tamamlanamadı."); setData(body); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Arama tamamlanamadı."); }
    finally { setLoading(false); }
  }

  return <main className="shell">
    <header className="topbar"><a className="brand" href="#top" aria-label="NichePilot ana sayfa"><span>n</span>NichePilot</a><nav className="main-nav"><button className={section === "search" ? "active" : ""} onClick={() => setSection("search")}>Ürün Arama</button><button className={section === "niches" ? "active" : ""} onClick={() => setSection("niches")}>Niche Finder</button></nav><KeySettings onStatus={setKeyStatus} /></header>
    {section === "niches" ? <NicheFinder keyReady={keyStatus === "ready"} /> : <>
    <section className="hero" id="top"><p className="eyebrow">DİJİTAL ÜRÜN KEŞFİ · YAKIN DÖNEM TREND</p><h1>Önce fırsatı bul.<br /><em>Sonra ürünü üret.</em></h1><p className="lede">Etsy dijital ürünlerini ara; son 30/60/90 gündeki hareketi, güncel satış potansiyelini ve USD ciro tahminini karşılaştır.</p><form className="search-box" onSubmit={search}><span className="search-icon">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Örn. wedding invitation, Canva planner, baby shower" aria-label="Etsy dijital ürün ara" /><button type="submit" disabled={loading}>{loading ? "İnceleniyor…" : "Dijital ürün ara"}</button></form><p className="hint">Yakın dönemde kanıtı olmayan eski ürünler sonuçlarda geriye atılır. Tüm para birimleri USD’ye çevrilir.</p></section>
    {error && <section className="alert"><strong>Arama başlamadı.</strong> {error}</section>}
    {!data && !loading && !error && <section className="empty-state"><div className="empty-icon">✦</div><h2>Bir ürün fikriyle başla</h2><p>Canlı Etsy verileriyle aylık, yıllık ve tüm zamanlar satış potansiyelini USD cinsinden modelleyelim.</p><div className="suggestions">{["wedding invitation","printable wall art","Canva social media template"].map((item) => <button key={item} onClick={() => setQuery(item)}>{item}</button>)}</div></section>}
    {loading && <section className="loading"><div className="spinner" /><h2>Yakın dönem trendi modelleniyor</h2><p>Son 30/60/90 gün yorum tarihleri, güncel USD kur ve ürün sinyalleri hazırlanıyor. Yaklaşık 20 saniye sürebilir.</p></section>}
    {data && <section className="results"><div className="result-heading"><div><p className="eyebrow">SON 30/60/90 GÜN TRENDİNE GÖRE</p><h2>“{data.query}” için bugün hareketli ürünler</h2></div><p className="scope">{data.scanned} sonuç tarandı<br />{data.candidates} ürün incelendi<br />{data.methodology.version} · Kur {data.methodology.fxDate}</p></div>
      {data.listings.length === 0 ? <div className="no-results">Yakın 90 günde doğrulanabilir yeni yorum sinyali olan dijital ürün bulunamadı. Daha geniş veya İngilizce bir ifade dene.</div> : <div className="listing-grid">{data.listings.map((listing,index) => <article className="listing" key={listing.id}><div className="image-wrap">{listing.imageUrl ? <img src={listing.imageUrl} alt={listing.title} /> : <div className="image-empty">Görsel alınamadı</div>}<span className="rank">#{index+1}</span><span className="confidence">{listing.confidence.label} güven · %{listing.confidence.score}</span></div><div className="listing-body"><div className="listing-title-row"><ScoreBadge score={listing.score} /><span className="price">{usdPrice.format(listing.priceUsd)}</span></div><div className="listing-trend"><TrendBadge label={listing.trendLabel} momentum={listing.momentumPercent} /><span>Son 30 gün <b>{listing.recent30Reviews}</b> yeni yorum</span></div><h3>{listing.title}</h3><div className="estimate-strip"><div><span>Güncel ay tahmini</span><b>~{decimal.format(listing.estimatedMonthlySales)} satış</b><strong>{usd.format(listing.estimatedMonthlyRevenueUsd)} MRR</strong></div><div><span>12 aylık trend tahmini</span><b>~{integer.format(listing.estimatedAnnualSales)} satış</b><strong>{usd.format(listing.estimatedAnnualRevenueUsd)}</strong></div></div><div className="metrics"><span><b>{integer.format(listing.reviews)}</b> toplam yorum</span><span><b>{integer.format(listing.favorites)}</b> favori</span><span><b>{integer.format(listing.views)}</b> görüntüleme</span></div><div className="tags">{listing.tags.slice(0,3).map((tag)=><span key={tag}>{tag}</span>)}</div><div className="card-actions"><button onClick={() => setActive(listing)}>Tahmini incele</button><a href={listing.url} target="_blank" rel="noreferrer">Etsy’de aç ↗</a></div></div></article>)}</div>}
      <p className="method-note"><strong>Bütün tutarlar USD’dir ve tahmindir.</strong> NP-3.0 sıralaması toplam geçmiş performans yerine erişilebilen son 30/60/90 gün ürün-yorum ivmesine dayanır. Gerçek rakip siparişleri Etsy tarafından paylaşılmaz.</p>
    </section>}
    {active && <ListingDetail listing={active} onClose={() => setActive(null)} />}
    </>}
  </main>;
}
