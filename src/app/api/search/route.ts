import { NextRequest, NextResponse } from "next/server";
import { getEtsyCredentials, MISSING_KEY_MESSAGE } from "@/lib/etsy-credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type EtsyListing = {
  listing_id: number; title?: string; description?: string; url?: string;
  listing_type?: string; num_favorers?: number; views?: number; tags?: string[];
  original_creation_timestamp?: number; creation_timestamp?: number; created_timestamp?: number;
  price?: { amount?: number; divisor?: number; currency_code?: string };
};
type EtsyImage = { url_570xN?: string; url_fullxfull?: string; url_170x135?: string };
type EtsyReview = { create_timestamp?: number; created_timestamp?: number; rating?: number };
type Factor = { key: string; label: string; weight: number; signal: number; contribution: number };
type HistoryPoint = { date: string; label: string; sales: number; revenueUsd: number; reviews: number; cumulativeSales: number; cumulativeRevenueUsd: number; cumulativeReviews: number };
type DailyPoint = { date: string; label: string; sales: number; revenueUsd: number; reviews: number };

const REVIEW_RATE = 0.10;
const FAVORITE_PURCHASE_RATE = 0.20;
const DAY = 86_400;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number, digits = 1) => Number(value.toFixed(digits));
const logSignal = (value: number, reference: number) => clamp((Math.log10(value + 1) / Math.log10(reference + 1)) * 100, 0, 100);

function reviewTimestamp(review: EtsyReview) { return review.create_timestamp || review.created_timestamp || 0; }

function numericPrice(price?: EtsyListing["price"]) {
  if (typeof price?.amount !== "number") return null;
  return price.amount / (price.divisor || 100);
}

function monthKey(date: Date) { return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`; }
function monthLabel(date: Date) { return new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit", timeZone: "UTC" }).format(date); }
function monthsBetween(start: Date, end: Date) {
  const dates: Date[] = [];
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const limit = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  while (cursor <= limit) { dates.push(new Date(cursor)); cursor.setUTCMonth(cursor.getUTCMonth() + 1); }
  return dates;
}

async function getUsdRates(currencies: string[]) {
  const unique = [...new Set(currencies.filter((currency) => currency && currency !== "USD"))];
  const rates: Record<string, number> = { USD: 1 };
  let date = new Date().toISOString().slice(0, 10);
  if (!unique.length) return { rates, date };
  const response = await fetch(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=${unique.join(",")}`, { next: { revalidate: 21_600 } });
  if (!response.ok) throw new Error("USD kurları alınamadı.");
  const rows = await response.json() as { date: string; quote: string; rate: number }[];
  for (const row of rows) { rates[row.quote] = row.rate; date = row.date || date; }
  return { rates, date };
}

async function getListingSignals(listingId: number, credentials: string) {
  const headers = { "x-api-key": credentials };
  const [reviewsResponse, imagesResponse] = await Promise.all([
    fetch(`https://openapi.etsy.com/v3/application/listings/${listingId}/reviews?limit=100`, { headers, cache: "no-store", signal: AbortSignal.timeout(12_000) }),
    fetch(`https://openapi.etsy.com/v3/application/listings/${listingId}/images`, { headers, cache: "no-store", signal: AbortSignal.timeout(12_000) }),
  ]);
  let reviews = 0;
  let reviewItems: EtsyReview[] = [];
  let imageUrl: string | null = null;
  if (reviewsResponse.ok) {
    const body = await reviewsResponse.json() as { count?: number; results?: EtsyReview[] };
    reviews = body.count ?? body.results?.length ?? 0;
    reviewItems = body.results ?? [];
  }
  if (imagesResponse.ok) {
    const body = await imagesResponse.json() as { results?: EtsyImage[] };
    const image = body.results?.[0];
    imageUrl = image?.url_570xN || image?.url_fullxfull || image?.url_170x135 || null;
  }
  return { reviews, reviewItems, imageUrl };
}

async function inBatches<T, R>(items: T[], size: number, worker: (item: T) => Promise<R>) {
  const output: R[] = [];
  for (let index = 0; index < items.length; index += size) {
    output.push(...await Promise.all(items.slice(index, index + size).map(worker)));
    if (index + size < items.length) await new Promise((resolve) => setTimeout(resolve, 1050));
  }
  return output;
}

function seasonality(month: number, text: string) {
  const value = text.toLowerCase();
  if (/christmas|holiday|xmas|advent/.test(value)) return [0.55,0.45,0.4,0.4,0.4,0.45,0.5,0.65,0.95,1.35,1.8,1.65][month];
  if (/halloween/.test(value)) return [0.45,0.4,0.4,0.4,0.45,0.5,0.65,1.15,1.8,1.55,0.65,0.45][month];
  if (/planner|calendar|new year/.test(value)) return [1.65,0.85,0.65,0.55,0.55,0.55,0.6,0.7,0.85,1.05,1.35,1.7][month];
  if (/valentine/.test(value)) return [1.65,1.75,0.55,0.45,0.45,0.45,0.45,0.5,0.55,0.65,0.8,1.05][month];
  if (/graduation|graduate/.test(value)) return [0.55,0.65,0.95,1.45,1.75,1.5,0.75,0.55,0.5,0.5,0.5,0.5][month];
  if (/wedding|invitation|save the date/.test(value)) return [1.15,1.2,1.25,1.15,1.05,0.95,0.85,0.85,1.05,1.0,0.75,0.8][month];
  return [1.08,1.0,0.98,0.96,0.96,0.94,0.92,0.95,1.02,1.04,1.06,1.09][month];
}

function buildHistory(args: { listing: EtsyListing; reviewCount: number; reviewItems: EtsyReview[]; created: number; lifetimeSales: number; currentMonthlySales: number; usdPrice: number }) {
  const now = new Date();
  const createdDate = new Date(args.created * 1000);
  const months = monthsBetween(createdDate, now);
  const reviewsByMonth = new Map<string, number>();
  for (const review of args.reviewItems) {
    const timestamp = review.create_timestamp || review.created_timestamp;
    if (!timestamp) continue;
    const key = monthKey(new Date(timestamp * 1000));
    reviewsByMonth.set(key, (reviewsByMonth.get(key) ?? 0) + 1);
  }
  const text = `${args.listing.title ?? ""} ${(args.listing.tags ?? []).join(" ")}`;
  const weights = months.map((date, index) => {
    const ramp = 0.45 + 0.75 * (1 - Math.exp(-(index + 1) / 4));
    const longTail = Math.exp(-Math.max(0, index - 18) / 110);
    const reviewAnchor = 1 + Math.min(3.5, (reviewsByMonth.get(monthKey(date)) ?? 0) * 0.8);
    const deterministicNoise = 0.93 + (((args.listing.listing_id + index * 17) % 15) / 100);
    return ramp * longTail * seasonality(date.getUTCMonth(), text) * reviewAnchor * deterministicNoise;
  });

  const currentIndex = weights.length - 1;
  const targetCurrent = months.length === 1
    ? args.lifetimeSales
    : Math.min(args.lifetimeSales * 0.35, Math.max(0, args.currentMonthlySales));
  const priorWeight = weights.slice(0, currentIndex).reduce((sum, value) => sum + value, 0) || 1;
  const priorTotal = Math.max(0, args.lifetimeSales - targetCurrent);
  const salesSeries = months.map((_, index) => round(index === currentIndex ? targetCurrent : priorTotal * weights[index] / priorWeight));
  const capturedReviews = [...reviewsByMonth.values()].reduce((sum, value) => sum + value, 0);
  const missingReviews = Math.max(0, args.reviewCount - capturedReviews);
  const unanchoredSales = salesSeries.reduce((sum, sales, index) => sum + (reviewsByMonth.has(monthKey(months[index])) ? 0 : sales), 0) || 1;
  let cumulativeSales = 0;
  let cumulativeRevenueUsd = 0;
  let cumulativeReviews = 0;
  return months.map((date, index): HistoryPoint => {
    const sales = salesSeries[index];
    const reviews = reviewsByMonth.has(monthKey(date)) ? reviewsByMonth.get(monthKey(date))! : round(missingReviews * sales / unanchoredSales, 1);
    const revenueUsd = round(sales * args.usdPrice, 2);
    cumulativeSales = round(cumulativeSales + sales);
    cumulativeRevenueUsd = round(cumulativeRevenueUsd + revenueUsd, 2);
    cumulativeReviews = round(cumulativeReviews + reviews, 1);
    return { date: monthKey(date), label: monthLabel(date), sales, revenueUsd, reviews, cumulativeSales, cumulativeRevenueUsd, cumulativeReviews };
  });
}

function buildDailyCurrentMonth(listingId: number, monthlySales: number, usdPrice: number): DailyPoint[] {
  const now = new Date();
  const days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const raw = Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), index + 1));
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6 ? 1.08 : 0.97;
    return weekend * (0.94 + ((listingId + index * 13) % 13) / 100);
  });
  const total = raw.reduce((sum, value) => sum + value, 0) || 1;
  return raw.map((weight, index) => {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), index + 1));
    const sales = round(monthlySales * weight / total, 2);
    return { date: date.toISOString().slice(0, 10), label: `${index + 1} ${new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: "UTC" }).format(date)}`, sales, revenueUsd: round(sales * usdPrice, 2), reviews: round(sales * REVIEW_RATE, 2) };
  });
}

function estimate(listing: EtsyListing, reviewCount: number, reviewItems: EtsyReview[], usdPrice: number) {
  const now = Math.floor(Date.now() / 1000);
  const created = listing.original_creation_timestamp || listing.creation_timestamp || listing.created_timestamp || now;
  const ageDays = Math.max(1, Math.floor((now - created) / DAY));
  const ageMonths = Math.max(1, ageDays / 30.44);
  const favorites = listing.num_favorers ?? 0;
  const views = listing.views ?? 0;
  const favoriteRate = clamp(favorites / Math.max(views, 1), 0, 0.35);
  const conversionRate = clamp(0.012 + favoriteRate * 0.30, 0.012, 0.035);

  const reviewLifetime = reviewCount / REVIEW_RATE;
  const viewLifetime = views * conversionRate;
  const favoriteLifetime = favorites * FAVORITE_PURCHASE_RATE;
  const weights = reviewCount >= 20 ? [0.5, 0.3, 0.2] : reviewCount >= 5 ? [0.38, 0.4, 0.22] : [0.25, 0.5, 0.25];
  const lifetimeSales = Math.max(reviewCount, Math.round(Math.exp(
    weights[0] * Math.log(reviewLifetime + 1) + weights[1] * Math.log(viewLifetime + 1) + weights[2] * Math.log(favoriteLifetime + 1),
  ) - 1));

  const cutoff30 = now - 30 * DAY;
  const cutoff90 = now - 90 * DAY;
  const recent30Reviews = reviewItems.filter((item) => reviewTimestamp(item) >= cutoff30).length;
  const previous60Reviews = reviewItems.filter((item) => {
    const timestamp = reviewTimestamp(item);
    return timestamp >= cutoff90 && timestamp < cutoff30;
  }).length;
  const recent90Reviews = recent30Reviews + previous60Reviews;
  const lifetimeDailyReviews = reviewCount / Math.max(ageDays, 30);
  const recentDailyReviews = recent30Reviews / 30;
  const priorDailyReviews = previous60Reviews / 60;
  const trendReference = Math.max(0.012, priorDailyReviews * .65 + lifetimeDailyReviews * .35);
  const momentumPercent = recent90Reviews === 0 ? -100 : Math.round((recentDailyReviews / trendReference - 1) * 100);
  const trendScore = Math.round(logSignal(recent30Reviews, 12) * .72 + clamp(50 + momentumPercent * .33, 0, 100) * .28);
  const trendLabel = recent90Reviews === 0 ? "Kanıt az" : momentumPercent >= 30 ? "Yükseliyor" : momentumPercent <= -35 ? "Yavaşlıyor" : "Stabil";
  const recentReviewSales = recent30Reviews / REVIEW_RATE;
  const priorReviewSales = (previous60Reviews / 2) / REVIEW_RATE;
  const viewMonthlySales = (views / ageMonths) * conversionRate;
  const currentMonthlySales = round(recent30Reviews > 0
    ? recentReviewSales * .76 + priorReviewSales * .16 + viewMonthlySales * .08
    : recent90Reviews > 0
      ? priorReviewSales * .52 + viewMonthlySales * .08
      : Math.min(viewMonthlySales * .06, 1.5));

  const history = buildHistory({ listing, reviewCount, reviewItems, created, lifetimeSales, currentMonthlySales, usdPrice });
  const last12 = history.slice(-12);
  const last12Sales = round(last12.reduce((sum, point) => sum + point.sales, 0));
  const last12RevenueUsd = round(last12.reduce((sum, point) => sum + point.revenueUsd, 0), 2);
  const lifetimeRevenueUsd = round(history.reduce((sum, point) => sum + point.revenueUsd, 0), 2);
  const currentMonth = history.at(-1);
  const seasonalForward = Array.from({ length: 12 }, (_, offset) => seasonality((new Date().getUTCMonth() + offset) % 12, `${listing.title ?? ""} ${(listing.tags ?? []).join(" ")}`));
  const seasonalAverage = seasonalForward.reduce((sum, value) => sum + value, 0) / 12;
  const modeledCurrentSales = currentMonth?.sales ?? currentMonthlySales;
  const annualForecastSales = round(modeledCurrentSales * 12 * seasonalAverage);
  const annualForecastRevenueUsd = round(annualForecastSales * usdPrice, 2);

  const monthlyReviews = reviewCount / ageMonths;
  const monthlyViews = views / ageMonths;
  const factorInputs = [
    { key: "recentReviewVelocity", label: "Son 30 gün yorum hızı", weight: 42, signal: logSignal(recent30Reviews, 12) },
    { key: "trendMomentum", label: "Yakın dönem ivmesi", weight: 23, signal: trendScore },
    { key: "recentProof", label: "Son 90 gün satış kanıtı", weight: 17, signal: logSignal(recent90Reviews, 28) },
    { key: "buyerIntent", label: "Favoriye dönüşüm", weight: 10, signal: clamp((favoriteRate / 0.12) * 100, 0, 100) },
    { key: "reviewStrength", label: "Toplam yorum (ikincil)", weight: 5, signal: logSignal(reviewCount, 10_000) },
    { key: "maturity", label: "Veri olgunluğu", weight: 3, signal: clamp((ageDays / 365) * 100, 0, 100) },
  ];
  const factors: Factor[] = factorInputs.map((factor) => ({ ...factor, signal: Math.round(factor.signal), contribution: round(factor.signal * factor.weight / 100) }));
  const score = Math.round(factors.reduce((sum, factor) => sum + factor.contribution, 0));
  const confidenceScore = Math.round(clamp(12 + Math.min(36, reviewCount * 1.6) + Math.min(24, views / 2500) + Math.min(16, favorites / 120) + Math.min(12, ageDays / 60), 0, 100));

  return {
    ageDays, views, monthlyViews: Math.round(monthlyViews), favoriteRate: round(favoriteRate * 100, 2),
    monthlyReviews: round(monthlyReviews, 2), recent30Reviews, previous60Reviews, recent90Reviews, momentumPercent, trendScore, trendLabel,
    estimatedConversionRate: round(conversionRate * 100, 2), estimatedReviewRate: REVIEW_RATE * 100,
    estimatedMonthlySales: currentMonth?.sales ?? currentMonthlySales,
    estimatedMonthlyRevenueUsd: currentMonth?.revenueUsd ?? round(currentMonthlySales * usdPrice, 2),
    estimatedAnnualSales: annualForecastSales, estimatedAnnualRevenueUsd: annualForecastRevenueUsd,
    estimatedLast12Sales: last12Sales, estimatedLast12RevenueUsd: last12RevenueUsd,
    estimatedLifetimeSales: lifetimeSales, estimatedLifetimeRevenueUsd: lifetimeRevenueUsd,
    confidence: { score: confidenceScore, label: confidenceScore >= 75 ? "Yüksek" : confidenceScore >= 45 ? "Orta" : "Düşük" },
    factors, score, history, dailyCurrentMonth: buildDailyCurrentMonth(listing.listing_id, currentMonth?.sales ?? currentMonthlySales, usdPrice),
  };
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("query")?.trim();
  if (!query) return NextResponse.json({ error: "Arama ifadesi yazmalısın." }, { status: 400 });
  const resolved = getEtsyCredentials(request);
  if (!resolved) return NextResponse.json({ error: MISSING_KEY_MESSAGE }, { status: 401 });
  const credentials = resolved.value;
  const params = new URLSearchParams({ keywords: query, limit: "100", offset: "0", sort_on: "score", sort_order: "down" });
  const response = await fetch(`https://openapi.etsy.com/v3/application/listings/active?${params}`, { headers: { "x-api-key": credentials }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!response.ok) return NextResponse.json({ error: response.status === 401 || response.status === 403 ? "Etsy bu API anahtarını kabul etmedi. Sağ üstten anahtarını kontrol et." : "Etsy şu an arama sonucunu döndüremedi." }, { status: response.status });

  const body = await response.json() as { results?: EtsyListing[] };
  const digital = (body.results ?? []).filter((listing) => listing.listing_type === "download" || listing.listing_type === "digital");
  const byEngagement = [...digital].sort((a, b) => ((b.num_favorers ?? 0) * 2 + (b.views ?? 0) / 100) - ((a.num_favorers ?? 0) * 2 + (a.views ?? 0) / 100)).slice(0, 18);
  const byFreshness = [...digital].sort((a, b) => (b.original_creation_timestamp || b.creation_timestamp || 0) - (a.original_creation_timestamp || a.creation_timestamp || 0)).slice(0, 12);
  const candidates = [...byEngagement, ...byFreshness].filter((listing, index, items) => items.findIndex((item) => item.listing_id === listing.listing_id) === index).slice(0, 30);
  const fx = await getUsdRates(candidates.map((listing) => listing.price?.currency_code || "USD"));
  const signals = await inBatches(candidates, 2, (listing) => getListingSignals(listing.listing_id, credentials));

  const listings = candidates.flatMap((listing, index) => {
    const localPrice = numericPrice(listing.price);
    const currency = listing.price?.currency_code || "USD";
    const rate = fx.rates[currency];
    if (localPrice === null || !rate) return [];
    const usdPrice = round(localPrice / rate, 2);
    const reviewCount = signals[index]?.reviews ?? 0;
    return [{
      id: listing.listing_id, title: listing.title || "Başlıksız ürün",
      url: listing.url || `https://www.etsy.com/listing/${listing.listing_id}`,
      imageUrl: signals[index]?.imageUrl ?? null, priceUsd: usdPrice,
      reviews: reviewCount, favorites: listing.num_favorers ?? 0,
      tags: listing.tags || [], description: listing.description || "",
      ...estimate(listing, reviewCount, signals[index]?.reviewItems ?? [], usdPrice),
    }];
  }).filter((listing) => listing.recent90Reviews > 0).sort((a, b) => b.trendScore - a.trendScore || b.estimatedMonthlyRevenueUsd - a.estimatedMonthlyRevenueUsd || b.score - a.score);

  return NextResponse.json({
    listings, scanned: body.results?.length ?? 0, candidates: candidates.length, query,
    methodology: { version: "NP-3.0 · yakın dönem trend", reviewRateAssumption: REVIEW_RATE * 100, fxDate: fx.date, fxSource: "Frankfurter institutional blend", disclaimer: "Sıralama son 30/60/90 gün yorum ivmesine dayanır. Satış ve ciro tahmindir; gerçek rakip siparişi değildir." },
  });
}
