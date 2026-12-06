import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getEtsyCredentials, MISSING_KEY_MESSAGE } from "@/lib/etsy-credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Seed = { name: string; query: string; category: string; angle: string };
type Listing = {
  listing_id: number; shop_id?: number; title?: string; description?: string; url?: string;
  listing_type?: string; num_favorers?: number; views?: number; tags?: string[];
  original_creation_timestamp?: number; creation_timestamp?: number; created_timestamp?: number;
  price?: { amount?: number; divisor?: number; currency_code?: string };
};
type Review = { create_timestamp?: number; created_timestamp?: number };
type Trend = { recent30Reviews: number; previous60Reviews: number; recent90Reviews: number; momentumPercent: number; trendScore: number; trendLabel: "Yükseliyor" | "Stabil" | "Yavaşlıyor" | "Kanıt az" };
type DeepProduct = { id: number; title: string; url: string; imageUrl: string | null; priceUsd: number; reviews: number; recent30Reviews: number; recent90Reviews: number; momentumPercent: number; trendScore: number; trendLabel: Trend["trendLabel"]; favorites: number; views: number; monthlySales: number; monthlyMrrUsd: number };
type NicheResult = {
  rank?: number; name: string; query: string; category: string; opportunityScore: number;
  demandScore: number; competitionEase: number; proofScore: number; confidence: number; trendScore: number; trendLabel: Trend["trendLabel"]; momentumPercent: number;
  estimatedDigitalListings: number; successfulCompetitors: number; provenWinnersInSample: number;
  averagePriceUsd: number; estimatedMonthlyMarketRevenueUsd: number; topMonthlyMrrUsd: number;
  recent30Reviews: number; recent90Reviews: number; sampledDigitalProducts: number; uniqueShops: number;
  competitionLabel: string; verdict: string; angle: string; evidence: string[]; keywords: string[]; products: DeepProduct[];
};
type ResearchState = {
  status: "idle" | "running" | "ready" | "error"; progress: number; total: number;
  stage: string; results: NicheResult[]; startedAt?: string; completedAt?: string;
  error?: string; apiCalls: number; cachedUntil?: string; fxDate?: string;
};

const SEEDS: Seed[] = [
  { name: "Wedding Newspaper Template", query: "wedding newspaper template editable", category: "Wedding", angle: "Venue story, itinerary and couple timeline bundle" },
  { name: "Micro Wedding Invitation", query: "micro wedding invitation template", category: "Wedding", angle: "Small ceremony and elopement-specific suite" },
  { name: "Wedding Vendor Guide", query: "wedding vendor guide template canva", category: "Wedding", angle: "Photographer or planner client-facing guide" },
  { name: "Memorial Slideshow Template", query: "memorial slideshow template", category: "Events", angle: "Easy Canva video plus photo checklist" },
  { name: "Funeral Program Template", query: "funeral program template editable", category: "Events", angle: "Modern multi-page celebration-of-life bundle" },
  { name: "Quinceañera Digital Invitation", query: "quinceanera digital invitation template", category: "Events", angle: "Bilingual mobile invitation and RSVP bundle" },
  { name: "Bachelorette Itinerary", query: "bachelorette itinerary template", category: "Events", angle: "Destination-specific editable weekend pack" },
  { name: "Baby Shower Game Bundle", query: "baby shower games printable bundle", category: "Events", angle: "Niche themes and instant answer-key bundle" },
  { name: "Real Estate Buyer Guide", query: "real estate buyer guide template", category: "Business", angle: "Local-agent branded buyer onboarding pack" },
  { name: "Photographer Pricing Guide", query: "photographer pricing guide canva", category: "Business", angle: "Specialty photographer pricing and FAQ kit" },
  { name: "UGC Portfolio Template", query: "ugc creator portfolio template canva", category: "Business", angle: "Mobile-first portfolio plus rate card" },
  { name: "Client Welcome Packet", query: "client welcome packet template canva", category: "Business", angle: "Industry-specific onboarding and workflow pack" },
  { name: "Notion Content Planner", query: "notion content planner template", category: "Business", angle: "Creator workflow with repurposing system" },
  { name: "Bookkeeping Spreadsheet", query: "small business bookkeeping spreadsheet", category: "Business", angle: "Simple dashboard for a specific service niche" },
  { name: "Digital Product Planner", query: "digital product planner canva template", category: "Business", angle: "Idea validation, launch and revenue tracker bundle" },
  { name: "Etsy Seller Spreadsheet", query: "etsy seller spreadsheet profit tracker", category: "Business", angle: "Fees, ads and true profit dashboard" },
  { name: "ADHD Digital Planner", query: "adhd digital planner", category: "Wellness", angle: "Low-friction executive function system" },
  { name: "Therapy Journal Prompts", query: "therapy journal prompts workbook", category: "Wellness", angle: "Topic-specific guided reflection workbook" },
  { name: "Pregnancy Journal Digital", query: "digital pregnancy journal", category: "Wellness", angle: "Tablet journal with appointment and symptom pages" },
  { name: "Debt Payoff Spreadsheet", query: "debt payoff spreadsheet", category: "Finance", angle: "Visual snowball dashboard with scenario planner" },
  { name: "Meal Planner Spreadsheet", query: "meal planner spreadsheet grocery list", category: "Lifestyle", angle: "Automatic grocery list and budget calculator" },
  { name: "Travel Itinerary Template", query: "travel itinerary template canva", category: "Lifestyle", angle: "Destination and group-trip specific mobile pack" },
  { name: "Preschool Busy Book", query: "preschool busy book printable", category: "Education", angle: "Skill-level themed reusable activity pack" },
  { name: "Visual Schedule Autism", query: "visual schedule autism printable", category: "Education", angle: "Home and classroom routine card system" },
  { name: "Speech Therapy Worksheets", query: "speech therapy worksheets printable", category: "Education", angle: "Sound-specific practice and parent guide" },
  { name: "Homeschool Planner", query: "homeschool planner spreadsheet", category: "Education", angle: "Multi-child curriculum and attendance dashboard" },
  { name: "Classroom Newsletter", query: "classroom newsletter template canva", category: "Education", angle: "Seasonal bilingual parent communication set" },
  { name: "ESL Conversation Cards", query: "esl conversation cards printable", category: "Education", angle: "Level and profession-specific speaking deck" },
  { name: "Laser Cut Invitation SVG", query: "laser cut invitation svg bundle", category: "Craft", angle: "Tested machine-ready themed invitation collection" },
  { name: "Stained Glass Pattern", query: "stained glass pattern pdf", category: "Craft", angle: "Beginner pattern with numbered cutting guide" },
  { name: "Embroidery Pattern PDF", query: "modern embroidery pattern pdf", category: "Craft", angle: "Technique-focused pattern and stitch guide" },
  { name: "Sewing Pattern PDF", query: "beginner sewing pattern pdf", category: "Craft", angle: "Inclusive-size beginner garment with video guide" },
  { name: "Procreate Brush Pack", query: "procreate brush pack", category: "Design", angle: "Specific medium simulation with usage guide" },
  { name: "Product Mockup Bundle", query: "canva product mockup bundle", category: "Design", angle: "Industry-specific editable product scenes" },
  { name: "Adult Coloring Pages", query: "adult coloring pages printable", category: "Creative", angle: "Coherent therapeutic theme and difficulty levels" },
  { name: "Printable Escape Room", query: "printable escape room game", category: "Entertainment", angle: "Age and occasion-specific hosted game kit" },
];

const DAY = 86_400;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number, digits = 1) => Number(value.toFixed(digits));
const logScore = (value: number, reference: number) => clamp(Math.log10(value + 1) / Math.log10(reference + 1) * 100, 0, 100);
// One research job per Etsy key, so people using different keys never share quota or results.
type Job = { credentials: string; state: ResearchState; active: Promise<void> | null; cacheTimestamp: number };
const jobs = new Map<string, Job>();
const idleState = (): ResearchState => ({ status: "idle", progress: 0, total: SEEDS.length, stage: "Başlamaya hazır", results: [], apiCalls: 0 });
const CACHE_MS = 2 * 60 * 60 * 1000;

function reviewTimestamp(review: Review) { return review.create_timestamp || review.created_timestamp || 0; }

function getTrend(reviews: Review[], reviewCount: number, created: number): Trend {
  const now = Math.floor(Date.now() / 1000);
  const recent30Reviews = reviews.filter((review) => reviewTimestamp(review) >= now - 30 * DAY).length;
  const previous60Reviews = reviews.filter((review) => {
    const timestamp = reviewTimestamp(review);
    return timestamp >= now - 90 * DAY && timestamp < now - 30 * DAY;
  }).length;
  const recent90Reviews = recent30Reviews + previous60Reviews;
  const ageDays = Math.max(30, now - created);
  const lifetimeDaily = reviewCount / ageDays;
  const recentDaily = recent30Reviews / 30;
  const earlierDaily = previous60Reviews / 60;
  const reference = Math.max(0.012, earlierDaily * 0.65 + lifetimeDaily * 0.35);
  const momentumPercent = recent30Reviews === 0 && recent90Reviews === 0 ? -100 : Math.round((recentDaily / reference - 1) * 100);
  const activityScore = logScore(recent30Reviews, 12) * 0.72 + logScore(recent90Reviews, 28) * 0.28;
  const growthScore = clamp(50 + momentumPercent * 0.33, 0, 100);
  const trendScore = Math.round(activityScore * 0.7 + growthScore * 0.3);
  const trendLabel: Trend["trendLabel"] = recent90Reviews === 0 ? "Kanıt az" : momentumPercent >= 30 ? "Yükseliyor" : momentumPercent <= -35 ? "Yavaşlıyor" : "Stabil";
  return { recent30Reviews, previous60Reviews, recent90Reviews, momentumPercent, trendScore, trendLabel };
}

async function request(url: string, job: Job) {
  job.state.apiCalls += 1;
  const response = await fetch(url, { headers: { "x-api-key": job.credentials }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`Etsy API ${response.status}`);
  return response.json();
}

async function getUsdRates() {
  const response = await fetch("https://api.frankfurter.dev/v2/rates?base=USD", { next: { revalidate: 21_600 } });
  if (!response.ok) throw new Error("USD kurları alınamadı");
  const rows = await response.json() as { date: string; quote: string; rate: number }[];
  const rates: Record<string, number> = { USD: 1 };
  let date = new Date().toISOString().slice(0, 10);
  for (const row of rows) { rates[row.quote] = row.rate; date = row.date || date; }
  return { rates, date };
}

async function paced<T>(tasks: (() => Promise<T>)[]) {
  const output: T[] = [];
  for (let index = 0; index < tasks.length; index += 4) {
    output.push(...await Promise.all(tasks.slice(index, index + 4).map((task) => task())));
    if (index + 4 < tasks.length) await new Promise((resolve) => setTimeout(resolve, 1050));
  }
  return output;
}

function priceUsd(listing: Listing, rates: Record<string, number>) {
  if (typeof listing.price?.amount !== "number") return 0;
  const currency = listing.price.currency_code || "USD";
  const local = listing.price.amount / (listing.price.divisor || 100);
  return rates[currency] ? local / rates[currency] : 0;
}

function salesEstimate(listing: Listing, reviews: number, reviewItems: Review[], usdPrice: number) {
  const now = Math.floor(Date.now() / 1000);
  const created = listing.original_creation_timestamp || listing.creation_timestamp || listing.created_timestamp || now;
  const ageMonths = Math.max(1, (now - created) / DAY / 30.44);
  const favorites = listing.num_favorers ?? 0;
  const views = listing.views ?? 0;
  const favoriteRate = clamp(favorites / Math.max(views, 1), 0, .35);
  const conversion = clamp(.012 + favoriteRate * .30, .012, .035);
  const reviewLifetime = reviews / .10;
  const viewLifetime = views * conversion;
  const favoriteLifetime = favorites * .20;
  const weights = reviews >= 20 ? [.5,.3,.2] : reviews >= 5 ? [.38,.4,.22] : [.25,.5,.25];
  const lifetime = Math.max(reviews, Math.exp(weights[0] * Math.log(reviewLifetime + 1) + weights[1] * Math.log(viewLifetime + 1) + weights[2] * Math.log(favoriteLifetime + 1)) - 1);
  const trend = getTrend(reviewItems, reviews, created);
  const recentSales = trend.recent30Reviews / .10;
  const average = lifetime / ageMonths;
  // No fresh review means no current-revenue proof: old lifetime views cannot carry the estimate.
  const monthly = trend.recent30Reviews > 0
    ? recentSales * .72 + average * .18 + (views / ageMonths * conversion) * .10
    : trend.recent90Reviews > 0
      ? (trend.recent90Reviews / 3 / .10) * .62 + average * .12
      : Math.min(average * .12, 1.5);
  return { ...trend, monthlySales: round(monthly), monthlyMrrUsd: round(monthly * usdPrice, 2) };
}

async function analyzeSeed(seed: Seed, job: Job, rates: Record<string, number>): Promise<NicheResult | null> {
  const pageTasks = [0].map((offset) => () => request(`https://openapi.etsy.com/v3/application/listings/active?keywords=${encodeURIComponent(seed.query)}&limit=100&offset=${offset}&sort_on=score&sort_order=down`, job));
  const pages = await paced(pageTasks) as { count?: number; results?: Listing[] }[];
  await new Promise((resolve) => setTimeout(resolve, 1050));
  const all = pages.flatMap((page) => page.results ?? []);
  const digital = all.filter((listing) => listing.listing_type === "download" || listing.listing_type === "digital");
  if (digital.length < 8) return null;
  const totalCount = Math.max(...pages.map((page) => page.count ?? 0), all.length);
  const digitalRatio = digital.length / Math.max(all.length, 1);
  const estimatedDigitalListings = Math.max(digital.length, Math.round(totalCount * digitalRatio));
  const byEngagement = [...digital].sort((a, b) => ((b.num_favorers ?? 0) * 2 + (b.views ?? 0) / 100) - ((a.num_favorers ?? 0) * 2 + (a.views ?? 0) / 100)).slice(0, 3);
  const byFreshness = [...digital].sort((a, b) => (b.original_creation_timestamp || b.creation_timestamp || 0) - (a.original_creation_timestamp || a.creation_timestamp || 0)).slice(0, 3);
  const candidates = [...byEngagement, ...byFreshness].filter((listing, index, items) => items.findIndex((item) => item.listing_id === listing.listing_id) === index);

  const reviewBodies = await paced(candidates.map((listing) => () => request(`https://openapi.etsy.com/v3/application/listings/${listing.listing_id}/reviews?limit=100`, job))) as { count?: number; results?: Review[] }[];
  const imageBodies = await paced(candidates.slice(0, 3).map((listing) => () => request(`https://openapi.etsy.com/v3/application/listings/${listing.listing_id}/images`, job))) as { results?: { url_570xN?: string; url_fullxfull?: string }[] }[];
  const products: DeepProduct[] = candidates.map((listing, index) => {
    const reviews = reviewBodies[index]?.count ?? reviewBodies[index]?.results?.length ?? 0;
    const usdPrice = priceUsd(listing, rates);
    const estimate = salesEstimate(listing, reviews, reviewBodies[index]?.results ?? [], usdPrice);
    const image = imageBodies[index]?.results?.[0];
    return { id: listing.listing_id, title: listing.title || "Başlıksız ürün", url: listing.url || `https://www.etsy.com/listing/${listing.listing_id}`, imageUrl: image?.url_570xN || image?.url_fullxfull || null, priceUsd: round(usdPrice, 2), reviews, favorites: listing.num_favorers ?? 0, views: listing.views ?? 0, ...estimate };
  });

  const validProducts = products.filter((product) => product.priceUsd > 0);
  if (!validProducts.length) return null;
  const provenWinners = validProducts.filter((product) => product.reviews >= 8 || product.recent90Reviews >= 2 || product.monthlyMrrUsd >= 75);
  const recent90Reviews = validProducts.reduce((sum, product) => sum + product.recent90Reviews, 0);
  const recent30Reviews = validProducts.reduce((sum, product) => sum + product.recent30Reviews, 0);
  const averageMrr = validProducts.reduce((sum, product) => sum + product.monthlyMrrUsd, 0) / validProducts.length;
  const topMrr = Math.max(...validProducts.map((product) => product.monthlyMrrUsd));
  const averageFavorites = validProducts.reduce((sum, product) => sum + product.favorites, 0) / validProducts.length;
  const averagePrice = validProducts.reduce((sum, product) => sum + product.priceUsd, 0) / validProducts.length;
  const trendScore = Math.round(validProducts.reduce((sum, product) => sum + product.trendScore, 0) / validProducts.length);
  const momentumPercent = Math.round(validProducts.reduce((sum, product) => sum + product.momentumPercent, 0) / validProducts.length);
  const trendLabel: Trend["trendLabel"] = recent30Reviews === 0 ? "Kanıt az" : momentumPercent >= 30 ? "Yükseliyor" : momentumPercent <= -35 ? "Yavaşlıyor" : "Stabil";
  const demandScore = Math.round(logScore(averageMrr, 800) * .24 + logScore(topMrr, 2500) * .18 + logScore(recent30Reviews, 15) * .36 + logScore(averageFavorites, 2500) * .10 + trendScore * .12);
  const listingEase = 100 - logScore(estimatedDigitalListings, 250_000);
  const uniqueShops = new Set(digital.map((listing) => listing.shop_id).filter(Boolean)).size;
  const shopDensityEase = 100 - clamp(uniqueShops / digital.length * 100, 0, 100);
  const competitionEase = Math.round(listingEase * .82 + shopDensityEase * .18);
  const proofScore = Math.round(clamp(provenWinners.length / 4 * 40 + logScore(recent30Reviews, 15) * .38 + logScore(recent90Reviews, 25) * .15 + logScore(validProducts.reduce((sum, product) => sum + product.reviews, 0), 500) * .07, 0, 100));
  const marginScore = clamp((averagePrice / 18) * 100, 20, 100);
  let opportunityScore = Math.round(demandScore * .39 + competitionEase * .27 + proofScore * .22 + trendScore * .09 + marginScore * .03);
  if (provenWinners.length === 0) opportunityScore = Math.min(opportunityScore, 39);
  if (recent30Reviews === 0) opportunityScore = Math.min(opportunityScore, 44);
  if (estimatedDigitalListings > 150_000) opportunityScore -= 8;
  const successfulRatio = digital.filter((listing) => (listing.num_favorers ?? 0) >= 100 || (listing.views ?? 0) >= 5_000).length / digital.length;
  const successfulCompetitors = Math.max(provenWinners.length, Math.round(estimatedDigitalListings * successfulRatio * .28));
  const monthlyMarketRevenue = round(averageMrr * Math.max(successfulCompetitors, provenWinners.length), 0);
  const confidence = Math.round(clamp(25 + Math.min(30, digital.length / 4) + Math.min(25, validProducts.reduce((sum, product) => sum + product.reviews, 0) / 8) + Math.min(20, recent90Reviews * 2), 0, 100));

  const seedWords = new Set(seed.query.toLowerCase().split(/\s+/));
  const tagCounts = new Map<string, number>();
  for (const listing of digital) for (const tag of listing.tags ?? []) { const key = tag.toLowerCase(); if (!seedWords.has(key) && key.length > 3) tagCounts.set(key, (tagCounts.get(key) ?? 0) + 1); }
  const keywords = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([tag]) => tag);
  const competitionLabel = estimatedDigitalListings < 2_500 ? "Düşük" : estimatedDigitalListings < 18_000 ? "Orta" : "Yüksek";
  const verdict = opportunityScore >= 70 ? "Güçlü giriş fırsatı" : opportunityScore >= 55 ? "Doğrulanmış fırsat" : "Yakından izlenmeli";
  const evidence = [
    `${provenWinners.length}/${validProducts.length} derin incelenen üründe yakın dönem kanıtı`,
    `Son 30 günde örnek ürünlerde ${recent30Reviews} yeni yorum · ${trendLabel.toLocaleLowerCase("tr-TR")} trend`,
    `Tahmini ${estimatedDigitalListings.toLocaleString("tr-TR")} aktif dijital listing`,
    `En güçlü ürünün tahmini aylık cirosu $${Math.round(topMrr).toLocaleString("en-US")}`,
  ];
  return { name: seed.name, query: seed.query, category: seed.category, opportunityScore, demandScore, competitionEase, proofScore, confidence, trendScore, trendLabel, momentumPercent, estimatedDigitalListings, successfulCompetitors, provenWinnersInSample: provenWinners.length, averagePriceUsd: round(averagePrice, 2), estimatedMonthlyMarketRevenueUsd: monthlyMarketRevenue, topMonthlyMrrUsd: round(topMrr, 2), recent30Reviews, recent90Reviews, sampledDigitalProducts: digital.length, uniqueShops, competitionLabel, verdict, angle: seed.angle, evidence, keywords, products: validProducts.sort((a, b) => b.trendScore - a.trendScore || b.monthlyMrrUsd - a.monthlyMrrUsd).slice(0, 3) };
}

async function runResearch(job: Job) {
  try {
    job.state = { status: "running", progress: 0, total: SEEDS.length, stage: "USD kurları hazırlanıyor", results: [], apiCalls: 0, startedAt: new Date().toISOString() };
    const fx = await getUsdRates(); job.state.fxDate = fx.date;
    const results: NicheResult[] = [];
    for (let index = 0; index < SEEDS.length; index++) {
      const seed = SEEDS[index]; job.state.stage = `${seed.category}: ${seed.name} inceleniyor`;
      try { const result = await analyzeSeed(seed, job, fx.rates); if (result) results.push(result); } catch { /* one niche should not cancel the full market scan */ }
      job.state.progress = index + 1;
    }
    const ranked = results.filter((result) => result.provenWinnersInSample > 0 && result.demandScore >= 18 && result.recent30Reviews > 0).sort((a, b) => b.opportunityScore - a.opportunityScore).slice(0, 18).map((result, index) => ({ ...result, rank: index + 1 }));
    if (job.state.apiCalls > 0 && results.length === 0) throw new Error("Etsy hiçbir pazar için veri döndürmedi. Anahtarını veya Etsy kota durumunu kontrol et.");
    job.cacheTimestamp = Date.now();
    job.state = { ...job.state, status: "ready", progress: SEEDS.length, stage: "Araştırma tamamlandı", results: ranked, completedAt: new Date().toISOString(), cachedUntil: new Date(job.cacheTimestamp + CACHE_MS).toISOString() };
  } catch (error) {
    job.state = { ...job.state, status: "error", stage: "Araştırma tamamlanamadı", error: error instanceof Error ? error.message : "Bilinmeyen hata" };
  } finally { job.active = null; }
}

export async function GET(request: NextRequest) {
  const resolved = getEtsyCredentials(request);
  if (!resolved) return NextResponse.json({ status: "error", error: MISSING_KEY_MESSAGE }, { status: 401 });
  const id = createHash("sha256").update(resolved.value).digest("hex");
  let job = jobs.get(id);
  if (!job) { job = { credentials: resolved.value, state: idleState(), active: null, cacheTimestamp: 0 }; jobs.set(id, job); }
  const fresh = job.state.status === "ready" && Date.now() - job.cacheTimestamp < CACHE_MS;
  if (!fresh && !job.active) job.active = runResearch(job);
  return NextResponse.json(job.state);
}
