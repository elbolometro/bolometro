// BOLO-153: return helpers (lazy). Back link on the concert page; when it came from the list it uses history (restores filters, scroll and focus)
import { localHref, t } from "./i18n.js";
import { parseRoute } from "./router.js";
import { stripLangPrefix } from "./shared/paths.ts";

/** The list URL (with filters) in the current language; the query is split off before touching the prefix. */
function relocalize(url) {
  const at = url.includes("?") ? url.indexOf("?") : url.length;
  return localHref(stripLangPrefix(url.slice(0, at)).path) + url.slice(at);
}

export function backLink(link) {
  const from = history.state?.from;
  const origin = typeof from === "string" && from.startsWith("/") && parseRoute(from.split("?")[0]).name === "home" ? from : null;
  const swapped = history.state?.swapped;
  const a = link("/", t("backToList")); // link() localizes: pass unprefixed paths only
  if (origin) a.setAttribute("href", swapped ? relocalize(origin) : origin);
  a.className = "back-link";
  if (origin && !swapped) {
    a.removeAttribute("data-link");
    a.addEventListener("click", (event) => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; // new tab or window
      event.preventDefault();
      history.back();
    });
  }
  return a;
}

/** On return: restore scroll and focus the row that was left (waits until the list is painted). */
export function restorePosition(state, tries = 90) {
  if (typeof state.scrollY !== "number") return;
  const all = state.href ? [...document.querySelectorAll("a.concert-link")].filter((a) => a.getAttribute("href") === state.href) : [];
  if (state.href && !all.length && tries > 0) return void requestAnimationFrame(() => restorePosition(state, tries - 1));
  window.scrollTo(0, state.scrollY);
  const links = [...all.filter((a) => a.closest("#concerts")), ...all.filter((a) => !a.closest("#concerts"))];
  for (const a of links) {
    if (a.closest("[popover]")) continue; // closed menu: not focusable
    a.focus({ preventScroll: true });
    if (document.activeElement === a) return;
  }
  // the link is in the closed menu or hidden at this width: its menu button keeps the place
  links[0]?.closest("li.concert, .featured")?.querySelector(".more-actions")?.focus({ preventScroll: true });
}
