// Follow a rumor without an account (BOLO-191): local only, nothing goes to the server.
// Following also adds the band to favorites, so its confirmed concert (and sale phases) reach /ical/favorites.ics.
import { favorites } from "./favorites.js";
import { currentLanguage, t } from "./i18n.js";
import { fetchRumors } from "./api.js";
import { concertPath } from "./shared/paths.ts";
import { navigate } from "./router.js";
import { showToast } from "./toast.js";

export const FOLLOW_KEY = "bolometro.rumor-follows.v1";
const MAX = 100;
const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

/** Stored text -> valid follows [{id, band, notified}] (garbage is dropped). */
export function parseFollows(text) {
  try {
    const items = JSON.parse(text)?.items;
    if (!Array.isArray(items)) return [];
    return items
      .filter((i) => i && SLUG.test(i.id) && SLUG.test(i.band))
      .slice(0, MAX)
      .map((i) => ({ id: i.id, band: i.band, notified: i.notified === true }));
  } catch {
    return [];
  }
}

const storage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};
export const readFollows = () => parseFollows(storage()?.getItem(FOLLOW_KEY) ?? "");
function write(items) {
  try {
    storage().setItem(FOLLOW_KEY, JSON.stringify({ version: 1, items }));
    return true;
  } catch {
    return false;
  }
}

export const isFollowing = (id) => readFollows().some((i) => i.id === id);

/** Follows the rumor and adds its band to favorites. False if it could not be saved. */
export function follow(rumor) {
  const items = readFollows().filter((i) => i.id !== rumor.id);
  if (items.length >= MAX) return false;
  items.push({ id: rumor.id, band: rumor.band, notified: false });
  if (!write(items)) return false;
  if (!favorites.has(rumor.band)) favorites.add(rumor.band);
  return true;
}

/** One click. The band stays in favorites (it may have been one before). */
export function unfollow(id) {
  return write(readFollows().filter((i) => i.id !== id));
}

/** Pure: followed rumors that are confirmed and not yet announced. */
export const confirmedToAnnounce = (follows, rumors) =>
  follows.filter((f) => !f.notified).flatMap((f) => {
    const r = rumors.find((x) => x.id === f.id && x.status === "confirmed");
    return r ? [r] : [];
  });

const titleOf = (r) => r.title?.[currentLanguage()] ?? r.title?.es ?? r.band;

/** Home notice that a followed rumor was confirmed, once per rumor. Fetches only if something is followed and pending. */
export async function announceConfirmed({ fetchFn } = {}) {
  const follows = readFollows();
  if (!follows.some((f) => !f.notified)) return false;
  let rumors;
  try {
    rumors = (await (fetchFn ? fetchFn() : fetchRumors())).rumors;
  } catch {
    return false; // offline: next load
  }
  const confirmed = confirmedToAnnounce(follows, rumors);
  if (!confirmed.length) return false;
  const ids = new Set(confirmed.map((r) => r.id));
  write(readFollows().map((f) => (ids.has(f.id) ? { ...f, notified: true } : f))); // once, even if the toast is missed
  const [first] = confirmed;
  const target = first.confirmed_concert ? concertPath(first.confirmed_concert) : null;
  showToast({
    message: confirmed.length > 1 ? t("rumorFollowConfirmedMany", { count: confirmed.length }) : t("rumorFollowConfirmed", { name: titleOf(first) }),
    actionLabel: target && confirmed.length === 1 ? t("rumorSeeConcert") : t("rumorFollowSeeAll"),
    onAction: () => navigate(target && confirmed.length === 1 ? target : "/rumores"),
    ms: 12000,
  });
  return true;
}
