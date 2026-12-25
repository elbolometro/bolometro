// Web Push subscribe / unsubscribe endpoints (BOLO-180). All keys here are obviously synthetic.
import { afterEach, describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { isPushEndpoint, MAX_PUSH_BODY, subscriptionKey, validateSubscription } from "../worker/push.js";

const ORIGIN = "https://bolometro.example";
const ENDPOINT = "https://push.example.com/send/test-device-1";
const P256DH = `B${"A".repeat(86)}`;
const AUTH = "A".repeat(22);
const PUBLIC_KEY = "TEST-PUBLIC-KEY-NOT-REAL";
const PRIVATE_KEY = "TEST-PRIVATE-KEY-NOT-REAL";

function fakeKv() {
  const store = new Map();
  return {
    store,
    put: vi.fn(async (key, value) => void store.set(key, value)),
    delete: vi.fn(async (key) => void store.delete(key)),
  };
}

const makeEnv = (extra = {}) => ({ PUSH_SUBSCRIPTIONS: fakeKv(), VAPID_PUBLIC_KEY: PUBLIC_KEY, VAPID_PRIVATE_KEY: PRIVATE_KEY, ...extra });
const subscription = (extra = {}) => ({ endpoint: ENDPOINT, keys: { p256dh: P256DH, auth: AUTH }, bands: ["band-a", "band-b"], ...extra });

function send(env, method, body, { path = "/api/push/subscribe", headers = {} } = {}) {
  const init = { method, headers: { "content-type": "application/json", ...headers } };
  if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
  return handle(new Request(`${ORIGIN}${path}`, init), env);
}

const stored = async (env) => JSON.parse(env.PUSH_SUBSCRIPTIONS.store.get(await subscriptionKey(ENDPOINT)));

afterEach(() => vi.restoreAllMocks());

describe("POST /api/push/subscribe", () => {
  it("stores the subscription with its bands under a hash of the endpoint", async () => {
    const env = makeEnv();
    const res = await send(env, "POST", subscription({ expirationTime: null }), { headers: { "user-agent": "test-agent", "cf-connecting-ip": "203.0.113.7" } });
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    const [[key]] = env.PUSH_SUBSCRIPTIONS.put.mock.calls;
    expect(key).toMatch(/^sub:[0-9a-f]{64}$/);
    expect(await stored(env)).toEqual({ endpoint: ENDPOINT, p256dh: P256DH, auth: AUTH, bands: ["band-a", "band-b"] });
  });

  it("is idempotent per endpoint and replaces the band list", async () => {
    const env = makeEnv();
    await send(env, "POST", subscription());
    expect((await send(env, "POST", subscription({ bands: [] }))).status).toBe(204);
    expect(env.PUSH_SUBSCRIPTIONS.store.size).toBe(1);
    expect((await stored(env)).bands).toEqual([]);
  });

  it("accepts padded keys and 100 bands", async () => {
    const env = makeEnv();
    const bands = Array.from({ length: 100 }, (_, i) => `${"x".repeat(60)}-${i}`);
    const res = await send(env, "POST", subscription({ keys: { p256dh: `${P256DH}=`, auth: `${AUTH}==` }, bands }));
    expect(res.status).toBe(204);
  });

  it.each([
    ["a non object", []],
    ["null", "null"],
    ["invalid JSON", "{"],
    ["an unknown property", subscription({ email: "x" })],
    ["an unknown key property", subscription({ keys: { p256dh: P256DH, auth: AUTH, extra: "x" } })],
    ["missing keys", subscription({ keys: undefined })],
    ["a short p256dh", subscription({ keys: { p256dh: "BAAA", auth: AUTH } })],
    ["a compressed p256dh", subscription({ keys: { p256dh: `A${"A".repeat(86)}`, auth: AUTH } })],
    ["a non string auth", subscription({ keys: { p256dh: P256DH, auth: 5 } })],
    ["a non base64url auth", subscription({ keys: { p256dh: P256DH, auth: "+".repeat(22) } })],
    ["a text expirationTime", subscription({ expirationTime: "soon" })],
    ["missing bands", subscription({ bands: undefined })],
    ["bands as text", subscription({ bands: "band-a" })],
    ["a non string band", subscription({ bands: [1] })],
    ["an empty band", subscription({ bands: ["band-a", ""] })],
    ["a band with a comma", subscription({ bands: ["band-a,band-b"] })],
    ["an invalid slug", subscription({ bands: ["../etc"] })],
    ["an uppercase slug", subscription({ bands: ["Band-a"] })],
    ["a slug with surrounding spaces", subscription({ bands: [" band-a "] })],
    ["101 bands", subscription({ bands: Array.from({ length: 101 }, (_, i) => `band-${i}`) })],
    ["an http endpoint", subscription({ endpoint: "http://push.example.com/x" })],
  ])("rejects %s with 400 and stores nothing", async (_, body) => {
    const env = makeEnv();
    const res = await send(env, "POST", body);
    expect(res.status).toBe(400);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(env.PUSH_SUBSCRIPTIONS.put).not.toHaveBeenCalled();
  });
});

describe("push endpoint URL", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc:def",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com:443/abc",
  ])("accepts %s", (url) => expect(isPushEndpoint(url)).toBe(true));

  it.each([
    undefined,
    "",
    "not a url",
    "ftp://push.example.com/x",
    "https://user:pass@push.example.com/x",
    "https://push.example.com:8443/x",
    "https://127.0.0.1/x",
    "https://2130706433/x",
    "https://[::1]/x",
    "https://localhost/x",
    "https://localhost./x",
    "https://app.localhost/x",
    "https://intranet/x",
    `https://push.example.com/${"a".repeat(2048)}`,
  ])("rejects %s", (url) => expect(isPushEndpoint(url)).toBe(false));

  it("normalizes the endpoint so one device has one entry", () => {
    const value = validateSubscription(subscription({ endpoint: "https://PUSH.example.com:443/send/test-device-1" })).subscription;
    expect(value.endpoint).toBe(ENDPOINT);
  });
});

describe("DELETE /api/push/subscribe", () => {
  it("removes the subscription and does not fail when it is already gone", async () => {
    const env = makeEnv();
    await send(env, "POST", subscription());
    expect((await send(env, "DELETE", { endpoint: ENDPOINT })).status).toBe(204);
    expect(env.PUSH_SUBSCRIPTIONS.store.size).toBe(0);
    const again = await send(env, "DELETE", { endpoint: ENDPOINT });
    expect(again.status).toBe(204);
    expect(again.headers.get("cache-control")).toBe("no-store");
  });

  it.each([{}, { endpoint: "http://push.example.com/x" }, { endpoint: ENDPOINT, bands: [] }])("rejects %j with 400", async (body) => {
    const env = makeEnv();
    expect((await send(env, "DELETE", body)).status).toBe(400);
    expect(env.PUSH_SUBSCRIPTIONS.delete).not.toHaveBeenCalled();
  });
});

describe("push request guards", () => {
  it("answers 405 to other methods", async () => {
    const res = await send(makeEnv(), "PUT", subscription());
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST, DELETE");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it.each(["POST", "DELETE"])("refuses cross-site %s", async (method) => {
    const res = await send(makeEnv(), method, subscription(), { headers: { "sec-fetch-site": "cross-site" } });
    expect(res.status).toBe(403);
  });

  it.each(["PUSH_SUBSCRIPTIONS", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"])("fails closed with 503 without %s", async (name) => {
    const env = makeEnv({ [name]: undefined });
    for (const method of ["POST", "DELETE"]) expect((await send(env, method, subscription())).status).toBe(503);
    expect((await send(env, "GET", undefined, { path: "/api/push/vapid-key" })).status).toBe(503);
  });

  it("answers 413 to a body over the limit, declared or not", async () => {
    const env = makeEnv();
    const declared = await send(env, "POST", "{}", { headers: { "content-length": String(MAX_PUSH_BODY + 1) } });
    expect(declared.status).toBe(413);
    expect((await send(env, "POST", " ".repeat(MAX_PUSH_BODY + 1))).status).toBe(413);
  });

  it("answers 415 to a non JSON content type", async () => {
    const res = await send(makeEnv(), "POST", subscription(), { headers: { "content-type": "text/plain" } });
    expect(res.status).toBe(415);
  });

  it.each(["POST", "DELETE"])("answers 503 when the store fails on %s, without logging the endpoint", async (method) => {
    const logs = ["log", "warn", "error"].map((level) => vi.spyOn(console, level).mockImplementation(() => {}));
    const fail = async () => {
      throw new Error(`KV down for ${ENDPOINT}`);
    };
    const env = makeEnv({ PUSH_SUBSCRIPTIONS: { put: fail, delete: fail } });
    const res = await send(env, method, method === "POST" ? subscription() : { endpoint: ENDPOINT });
    expect(res.status).toBe(503);
    for (const spy of logs) expect(spy).not.toHaveBeenCalled();
  });

  it("answers 404 to unknown push routes", async () => {
    expect((await send(makeEnv(), "GET", undefined, { path: "/api/push/other" })).status).toBe(404);
  });
});

describe("GET /api/push/vapid-key", () => {
  const path = "/api/push/vapid-key";

  it("returns only the public key, never cached", async () => {
    const res = await send(makeEnv(), "GET", undefined, { path });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ key: PUBLIC_KEY });
    expect(text).not.toContain(PRIVATE_KEY);
  });

  it("answers HEAD without body and 405 to POST", async () => {
    const head = await send(makeEnv(), "HEAD", undefined, { path });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    const post = await send(makeEnv(), "POST", {}, { path });
    expect(post.status).toBe(405);
    expect(post.headers.get("allow")).toBe("GET, HEAD");
  });
});
