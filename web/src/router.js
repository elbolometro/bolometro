// Minimal History API router. The route is the pathname; filters and anchor stay in search and hash.
import { ACCESSIBILITY_PATH, RUMORS_PATH, CONCERT_SEGMENT, DESIGN_PATH, PRIVACY_PATH, stripLangPrefix, SUGGEST_PATH } from "./shared/paths.ts";

/** pathname -> { name: "home" | "tickets" | "rumors" | "favorites" | "metrics" | "accessibility" | "privacy" } | { name: "band"|"style"|"concert"|"festival", slug } | { name: "notfound" } */
export function parseRoute(pathname) {
  // The /en prefix (English version) changes the language, not the route
  const path = stripLangPrefix(pathname).path.replace(/\/+$/, "");
  if (path === "") return { name: "home" };
  if (path === "/favorites") return { name: "favorites" };
  if (path === "/entradas") return { name: "tickets" };
  if (path === RUMORS_PATH) return { name: "rumors" };
  if (path === "/metrics") return { name: "metrics" };
  if (path === ACCESSIBILITY_PATH) return { name: "accessibility" };
  if (path === DESIGN_PATH) return { name: "design" };
  if (path === SUGGEST_PATH) return { name: "suggest" };
  if (path === PRIVACY_PATH) return { name: "privacy" };
  const match = path.match(new RegExp(`^/(bands|styles|festivals|${CONCERT_SEGMENT})/([^/]+)$`));
  if (!match) return { name: "notfound" };
  let slug;
  try {
    slug = decodeURIComponent(match[2]);
  } catch {
    return { name: "notfound" };
  }
  return { name: { bands: "band", styles: "style", festivals: "festival", [CONCERT_SEGMENT]: "concert" }[match[1]], slug };
}

let listener = null;

// Runs update right away (synchronous listener, as before) and always returns a promise
function syncUpdate(update) {
  try { return Promise.resolve(update()); } catch (e) { return Promise.reject(e); }
}

/** Goes to `path` (pushState) and notifies the listener. */
export function navigate(path, { from = null } = {}) {
  // BOLO-153: the entry being left keeps scroll and row; the new one remembers where it came from (for the back link)
  const href = from?.closest?.("a.concert-link")?.getAttribute("href") ?? null;
  history.replaceState({ ...history.state, scrollY: window.scrollY, href }, "");
  // A language change is the same page: it keeps the origin (history.back() would go to the other language)
  const swapped = stripLangPrefix(path.split(/[?#]/)[0]).path === stripLangPrefix(location.pathname).path;
  history.pushState(swapped ? { from: history.state?.from, swapped } : { from: location.pathname + location.search }, "", path);
  const update = () => listener?.(parseRoute(location.pathname));
  // Same-document transition only for card clicks (`from`); language change, toast and popstate go without it
  // (lazy chunk: if it cannot load, the route still changes without the animation)
  return from ? import("./view-transition.js").then((m) => m.withTransition(update, { from }), () => syncUpdate(update)) : syncUpdate(update);
}

/** Intercepts clicks on a[data-link] of the same origin and listens to popstate. Returns a stop function. */
export function startRouter(onRoute) {
  listener = onRoute;
  history.scrollRestoration = "manual";
  const onClick = (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.("a[data-link]");
    if (!link || (link.target && link.target !== "_self")) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin) return;
    event.preventDefault();
    navigate(url.pathname + url.search + url.hash, { from: link }).catch(() => {}); // no unhandledrejection
  };
  const onPop = () => {
    const state = history.state;
    Promise.resolve(onRoute(parseRoute(location.pathname))).catch(() => {})
      .then(() => state && import("./back-link.js").then((m) => m.restorePosition(state)));
  };
  // F5: keep the position in the current entry
  const onHide = () => history.replaceState({ ...history.state, scrollY: window.scrollY,
    href: document.activeElement?.closest?.("li.concert")?.querySelector("a.concert-link")?.getAttribute("href") ?? null }, "");
  window.addEventListener("pagehide", onHide);
  document.addEventListener("click", onClick);
  window.addEventListener("popstate", onPop);
  return () => {
    document.removeEventListener("click", onClick);
    window.removeEventListener("popstate", onPop);
    window.removeEventListener("pagehide", onHide);
    if (listener === onRoute) listener = null;
  };
}
