import { daysBetween } from "../web/src/shared/dates.ts";
import { isHttps, normalizePrice, normalizeTicketCheck } from "./concerts.js";
import { applyVital, vitalLimitReached } from "./vitals.js";

// Anonymous favorites metrics: validation of incoming events and pure aggregation into counters.
// No visitor identifier exists: every ratio is computed over visits, not over people.
export const EVENT_NAMES = [
  "favorite_added", "favorite_removed", "favorite_undo", "favorites_filter_toggled",
  "favorites_page_viewed", "ticket_click_from_favorites", "visit", "reminder_add", "ticket_click", "quick_filter",
];
// BOLO-154: closed lists, never a slug. SALE_KINDS mirrors SaleKind (web/src/shared/sale-state.ts)
export const PLACEMENTS = ["featured", "rail", "row", "concert", "entradas"];
export const SALE_KINDS = [
  "cancelled", "postponed", "back_on_sale", "sold_out", "presale_open", "registration_open",
  "on_sale_soon", "limited", "on_sale", "free", "door_only", "unknown",
];
export const CHIP_IDS = ["weekend", "on_sale", "soon", "limited", "favorites"];
export const REMINDER_CHANNELS = ["ics", "google", "follow"];
export const REMINDER_MILESTONES = ["registration", "presale", "on_sale"];
export const SOURCES = ["band", "concert", "directory", "favorites"];
export const MAX_BODY = 1024;
export const MAX_FAVORITES = 200;
const BAND_EVENTS = ["favorite_added", "favorite_removed", "favorite_undo"];
const KEYS = ["name", "source", "band_id", "favorites_count", "returning", "undo_of", "channel", "milestone", "placement", "sale_kind", "chip"];

const zeros = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));

export const emptyCounters = () => ({
  visits: 0, visitsWithFavorites: 0, sumFavorites: 0,
  returningWithFavorites: 0, returningWithoutFavorites: 0, visitsWithoutFavorites: 0,
  filterToggled: 0, ticketClicksFromFavorites: 0, favoritesPageViews: 0,
  added: 0, removed: 0, undo: 0,
  reminders: { ics: 0, google: 0, follow: 0, registration: 0, presale: 0, on_sale: 0 }, // BOLO-149, no slug
  clicks: { placement: zeros(PLACEMENTS), kind: zeros(SALE_KINDS) }, // BOLO-154
  chips: zeros(CHIP_IDS),
  bands: {}, // slug -> { added, removed }
});

/** Parsed JSON -> { event } or { error }. `knownSlug(slug)` says whether a band exists. Unknown keys are rejected. */
export async function validateEvent(body, knownSlug) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Invalid event" };
  if (Object.keys(body).some((k) => !KEYS.includes(k))) return { error: "Unknown property" };
  const { name, source, band_id: bandId, favorites_count: count, returning, undo_of: undoOf } = body;
  if (!EVENT_NAMES.includes(name)) return { error: "Invalid name" };
  if (source !== undefined && !SOURCES.includes(source)) return { error: "Invalid source" };
  const event = { name };
  const { channel, milestone } = body;
  if (name === "reminder_add") {
    if (!REMINDER_CHANNELS.includes(channel)) return { error: "Invalid channel" };
    if (!REMINDER_MILESTONES.includes(milestone)) return { error: "Invalid milestone" };
    if (bandId !== undefined || undoOf !== undefined || returning !== undefined) return { error: "Unexpected property" };
    event.channel = channel;
    event.milestone = milestone;
  } else if (channel !== undefined || milestone !== undefined) return { error: "Unexpected property" };
  const { placement, sale_kind: saleKind, chip } = body;
  if (name === "ticket_click") {
    if (!PLACEMENTS.includes(placement)) return { error: "Invalid placement" };
    if (!SALE_KINDS.includes(saleKind)) return { error: "Invalid sale_kind" };
    Object.assign(event, { placement, sale_kind: saleKind });
  } else if (placement !== undefined || saleKind !== undefined) return { error: "Unexpected property" };
  if (name === "quick_filter") {
    if (!CHIP_IDS.includes(chip)) return { error: "Invalid chip" };
    event.chip = chip;
  } else if (chip !== undefined) return { error: "Unexpected property" };
  if (BAND_EVENTS.includes(name)) {
    if (typeof bandId !== "string" || !(await knownSlug(bandId))) return { error: "Invalid band_id" };
    event.band_id = bandId;
    if (name === "favorite_undo") {
      if (undoOf !== "add" && undoOf !== "remove") return { error: "Invalid undo_of" };
      event.undo_of = undoOf;
    }
  } else if (name !== "reminder_add" && (bandId !== undefined || undoOf !== undefined)) return { error: "Unexpected property" };
  // favorites_count is required on visit and optional (but validated) on every other event
  if (name === "visit" || count !== undefined) {
    if (!Number.isInteger(count) || count < 0 || count > MAX_FAVORITES) return { error: "Invalid favorites_count" };
    event.favorites_count = count;
  }
  if (name === "visit") {
    if (typeof returning !== "boolean") return { error: "Invalid returning" };
    event.returning = returning;
  } else if (returning !== undefined) return { error: "Unexpected property" };
  return { event };
}

/** Returns new counters with the event applied (input is not mutated). */
export function applyEvent(counters, event) {
  const c = { ...emptyCounters(), ...counters, bands: { ...counters?.bands }, reminders: { ...emptyCounters().reminders, ...counters?.reminders } };
  c.clicks = {
    placement: { ...emptyCounters().clicks.placement, ...counters?.clicks?.placement },
    kind: { ...emptyCounters().clicks.kind, ...counters?.clicks?.kind },
  };
  c.chips = { ...emptyCounters().chips, ...counters?.chips };
  const band = (slug, key) => {
    c.bands[slug] = { added: 0, removed: 0, ...c.bands[slug] };
    c.bands[slug][key]++;
  };
  switch (event.name) {
    case "favorite_added": c.added++; band(event.band_id, "added"); break;
    case "favorite_removed": c.removed++; band(event.band_id, "removed"); break;
    case "favorite_undo":
      c.undo++;
      // Undoing an add removes the band again, and the other way round
      if (event.undo_of === "add") band(event.band_id, "removed");
      else band(event.band_id, "added");
      break;
    case "favorites_filter_toggled": c.filterToggled++; break;
    case "favorites_page_viewed": c.favoritesPageViews++; break;
    case "ticket_click_from_favorites": c.ticketClicksFromFavorites++; break;
    case "reminder_add": c.reminders[event.channel]++; c.reminders[event.milestone]++; break;
    case "ticket_click": c.clicks.placement[event.placement]++; c.clicks.kind[event.sale_kind]++; break;
    case "quick_filter": c.chips[event.chip]++; break;
    case "visit":
      c.visits++;
      c.sumFavorites += event.favorites_count;
      if (event.favorites_count > 0) {
        c.visitsWithFavorites++;
        if (event.returning) c.returningWithFavorites++;
      } else {
        c.visitsWithoutFavorites++;
        if (event.returning) c.returningWithoutFavorites++;
      }
      break;
  }
  return c;
}

// BOLO-140: visits from social networks (?ref=). Closed list; only a daily counter per ref is stored.
export const REFS = ["instagram"];
const REF_DAYS = 90;
// "Cubot" is an Android phone maker, not a bot.
const NOT_A_PERSON = /(?<!cu)bot|crawl|spider|slurp|preview|facebookexternalhit|headless|curl|wget|python|lighthouse|monitor/i;

/** The ref to count for this page request, or null. Headers are only read here, never stored. */
export function countableRef(request) {
  if (request.method !== "GET") return null;
  const ref = new URL(request.url).searchParams.get("ref");
  if (!REFS.includes(ref)) return null;
  const header = (name) => request.headers.get(name) ?? "";
  const dest = header("sec-fetch-dest");
  // A service worker forwarding a navigation sends dest "empty" but keeps mode "navigate".
  const forwarded = dest === "empty" && header("sec-fetch-mode") === "navigate";
  if (dest ? dest !== "document" && !forwarded : !header("accept").includes("text/html")) return null;
  if (/prefetch|prerender/i.test(`${header("sec-purpose")} ${header("purpose")} ${header("x-moz")}`)) return null;
  const agent = header("user-agent");
  return agent && !NOT_A_PERSON.test(agent) ? ref : null;
}

/** New { day: { ref: n } } with one more visit; days older than REF_DAYS are dropped. */
export function applyRef(store, ref, day) {
  const kept = Object.entries(store).filter(([d]) => daysBetween(d, day) < REF_DAYS);
  const next = Object.fromEntries(kept);
  next[day] = { ...next[day], [ref]: (next[day]?.[ref] ?? 0) + 1 };
  return next;
}

/** Stored days -> { totals, days } (newest first). */
export function buildReferrals(store) {
  const counts = (entry) => Object.fromEntries(REFS.map((ref) => [ref, entry[ref] ?? 0]));
  const days = Object.keys(store).sort().reverse().map((date) => ({ date, ...counts(store[date]) }));
  const totals = Object.fromEntries(REFS.map((ref) => [ref, days.reduce((sum, d) => sum + d[ref], 0)]));
  return { totals, days };
}

const ratio = (a, b) => (b > 0 ? a / b : null);

/** Counters -> public report. `nameOf(slug)` gives the band name or null (unknown bands are left out). */
export async function buildReport(counters, nameOf, limit = 10) {
  const c = { ...emptyCounters(), ...counters };
  const ranked = Object.entries(c.bands)
    .map(([slug, { added = 0, removed = 0 }]) => ({ slug, count: Math.max(0, added - removed) }))
    .filter((b) => b.count > 0)
    .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));
  const topBands = [];
  for (const b of ranked) {
    const name = await nameOf(b.slug);
    if (name) topBands.push({ ...b, name });
    if (topBands.length === limit) break;
  }
  return {
    basis: "visits",
    visits: c.visits,
    indicators: {
      visitsWithFavoritesRate: ratio(c.visitsWithFavorites, c.visits),
      averageFavorites: ratio(c.sumFavorites, c.visits),
      returnRateWithFavorites: ratio(c.returningWithFavorites, c.visitsWithFavorites),
      returnRateWithoutFavorites: ratio(c.returningWithoutFavorites, c.visitsWithoutFavorites),
      filterUsageRate: ratio(c.filterToggled, c.visits),
    },
    counts: {
      added: c.added, removed: c.removed, undo: c.undo, filterToggled: c.filterToggled,
      favoritesPageViews: c.favoritesPageViews, ticketClicksFromFavorites: c.ticketClicksFromFavorites,
    },
    reminders: { ...emptyCounters().reminders, ...c.reminders },
    ticketClicks: {
      byPlacement: { ...emptyCounters().clicks.placement, ...c.clicks?.placement },
      byKind: { ...emptyCounters().clicks.kind, ...c.clicks?.kind },
    },
    quickFilters: { ...emptyCounters().chips, ...c.chips },
    topBands,
  };
}

const PRICE_STALE_AFTER_DAYS = 14; // same as PRICE_STALE_AFTER_DAYS en src/ticketing.py
const round4 = (n) => Math.round(n * 1e4) / 1e4;

/**
 * Data coverage of the upcoming concerts (same definition as src/coverage.py): start time, current price
 * (<= 14 days old) and tickets (https link, no broken/mismatch ticket_check). Not user analytics.
 */
export function buildCoverage(concerts, today) {
  const upcomingList = concerts.filter((c) => (c.date_end ?? c.date) >= today);
  const flags = upcomingList.map((c) => {
    const price = normalizePrice(c.price);
    const age = price ? daysBetween(price.checked_on, today) : Infinity;
    const state = normalizeTicketCheck(c.ticket_check)?.state;
    return {
      time: Boolean(c.time),
      price: age <= PRICE_STALE_AFTER_DAYS,
      tickets: isHttps(c.ticket_url) && state !== "broken" && state !== "mismatch",
    };
  });
  const total = flags.length;
  const count = (key) => flags.filter((f) => f[key]).length;
  const out = {
    total, withTime: count("time"), withPrice: count("price"), withTickets: count("tickets"),
    complete: flags.filter((f) => f.time && f.price && f.tickets).length,
  };
  const rate = (n) => (total ? round4(n / total) : 0);
  return { ...out, rates: { withTime: rate(out.withTime), withPrice: rate(out.withPrice), withTickets: rate(out.withTickets), complete: rate(out.complete) } };
}

/**
 * Durable Object: one instance keeps all counters. Only counters are stored: no IP, no user agent, no per-event timestamps.
 * Web Vitals (BOLO-97) go under the "vitals" key (route /vitals): histograms per day bucket, never single values.
 */
export class MetricsDO {
  constructor(state) {
    this.storage = state.storage;
  }

  async fetch(request) {
    if (new URL(request.url).pathname === "/vitals") {
      if (request.method === "POST") {
        const { vital, day } = await request.json();
        const store = (await this.storage.get("vitals")) ?? {};
        if (vitalLimitReached(store, vital, day)) return new Response(null, { status: 429 });
        await this.storage.put("vitals", applyVital(store, vital, day));
        return new Response(null, { status: 204 });
      }
      return Response.json((await this.storage.get("vitals")) ?? {});
    }
    if (new URL(request.url).pathname === "/refs") {
      // Read the body first: nothing but storage may be awaited between get and put, or increments get lost.
      const visit = request.method === "POST" ? await request.json() : null;
      const store = (await this.storage.get("refs")) ?? {};
      if (visit) {
        const { ref, day } = visit;
        await this.storage.put("refs", applyRef(store, ref, day));
        return new Response(null, { status: 204 });
      }
      return Response.json(store);
    }
    const counters = (await this.storage.get("counters")) ?? emptyCounters();
    if (request.method === "POST") {
      await this.storage.put("counters", applyEvent(counters, await request.json()));
      return new Response(null, { status: 204 });
    }
    return Response.json(counters);
  }
}

/** Store backed by the METRICS Durable Object binding, or null if the binding is missing. */
export function durableMetrics(env) {
  if (!env?.METRICS) return null;
  const stub = () => env.METRICS.get(env.METRICS.idFromName("global"));
  return {
    async record(event) {
      await stub().fetch("https://metrics/record", { method: "POST", body: JSON.stringify(event) });
    },
    async counters() {
      return (await stub().fetch("https://metrics/counters")).json();
    },
    async recordVital(vital, day) {
      const res = await stub().fetch("https://metrics/vitals", { method: "POST", body: JSON.stringify({ vital, day }) });
      return res.status !== 429; // false: daily cap reached
    },
    async recordRef(ref, day) {
      await stub().fetch("https://metrics/refs", { method: "POST", body: JSON.stringify({ ref, day }) });
    },
    async refs() {
      return (await stub().fetch("https://metrics/refs")).json();
    },
    async vitals() {
      return (await stub().fetch("https://metrics/vitals")).json();
    },
  };
}
