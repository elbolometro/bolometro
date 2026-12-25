// Web Push subscriptions (BOLO-180): pure validation and storage key. See docs/push.md
import { parseIds } from "./concerts.js";

export const MAX_PUSH_BODY = 12288;
const MAX_ENDPOINT = 2048;
// base64url: p256dh is an uncompressed P-256 point (65 bytes, so it starts with "B"), auth is 16 bytes
const P256DH = /^B[A-Za-z0-9_-]{86}=?$/;
const AUTH = /^[A-Za-z0-9_-]{22}(==)?$/;

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const onlyKeys = (value, allowed) => Object.keys(value).every((key) => allowed.includes(key));

// Normalized https URL of a public host name, or null. The future sender must also restrict the hosts (SSRF)
function normalizeEndpoint(raw) {
  if (typeof raw !== "string" || raw.length > MAX_ENDPOINT) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  // The URL parser turns every IPv4 spelling into dotted decimal and keeps IPv6 in brackets
  const host = url.hostname.replace(/\.$/, "");
  if (host.startsWith("[") || /^[\d.]+$/.test(host)) return null;
  // A dot is required, which also leaves out "localhost" and intranet names
  if (!host.includes(".") || host.endsWith(".localhost")) return null;
  return url.href.length > MAX_ENDPOINT ? null : url.href;
}

export const isPushEndpoint = (raw) => normalizeEndpoint(raw) !== null;

// Slugs only (format, not existence), same limit as ?bandIds= but stricter: no case or space normalization
const isExactSlug = (slug) => typeof slug === "string" && slug !== "" && !slug.includes(",") && slug === slug.trim().toLowerCase();

function parseBands(bands) {
  if (!Array.isArray(bands) || !bands.every(isExactSlug)) return null;
  return parseIds(bands.join(",")).ids ?? null;
}

// POST body => {subscription} to store, or {error}
export function validateSubscription(body) {
  if (!isObject(body) || !onlyKeys(body, ["endpoint", "expirationTime", "keys", "bands"])) return { error: "Invalid body" };
  const endpoint = normalizeEndpoint(body.endpoint);
  if (!endpoint) return { error: "Invalid endpoint" };
  if (body.expirationTime !== undefined && body.expirationTime !== null && typeof body.expirationTime !== "number") {
    return { error: "Invalid expirationTime" };
  }
  const { keys } = body;
  if (!isObject(keys) || !onlyKeys(keys, ["p256dh", "auth"])) return { error: "Invalid keys" };
  const { p256dh, auth } = keys;
  if (typeof p256dh !== "string" || !P256DH.test(p256dh) || typeof auth !== "string" || !AUTH.test(auth)) return { error: "Invalid keys" };
  const bands = parseBands(body.bands);
  if (!bands) return { error: "Invalid bands" };
  return { subscription: { endpoint, p256dh, auth, bands } };
}

// DELETE body => {endpoint} or {error}
export function validateUnsubscription(body) {
  const endpoint = isObject(body) && onlyKeys(body, ["endpoint"]) ? normalizeEndpoint(body.endpoint) : null;
  return endpoint ? { endpoint } : { error: "Invalid body" };
}

// KV keys are limited to 512 bytes and endpoints can be longer: key by hash
export async function subscriptionKey(endpoint) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return `sub:${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

// Without the store or either VAPID key the endpoints fail closed
export const isPushConfigured = (env) => Boolean(env?.PUSH_SUBSCRIPTIONS && env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
