// Page start-up: styles, language, and loading the listing from the API.
import "./styles.css";
import { favorites } from "./favorites.js";
import { whenActivated } from "./prerender.js";
import { refreshRoute, renderRoute } from "./app.js";
import { applyStaticTranslations, initI18n, languageFromPath, loadLanguage, t } from "./i18n.js";
import { mountLanguageSwitcher } from "./language-switcher.js";
import { navigate, parseRoute, startRouter } from "./router.js";
import { initConsent, refreshConsent } from "./consent-banner.js";
import { trackVisit } from "./analytics.js";
import { startVitals } from "./vitals.js";
import { stripRef } from "./ref.js";
import { renderSiteFooter } from "./site-footer.js";
import { mountToast } from "./toast.js";
import { focusSearch, localizeLinks, markCurrentNav, paintCount, refreshSiteNav, renderSiteNav } from "./site-nav.js";
import { placeNav, watchKeyboard } from "./bottom-nav.js";
import { salesThisWeek } from "./ticket-strip.js";
import { updateFavoriteButtons } from "./favorite-button.js";
import { hydrateIslands } from "./islands.js";
import { fetchConcerts } from "./api.js";

const listing = document.getElementById("listing");
const extras = document.getElementById("extras");
const siteFooter = document.getElementById("site-footer");

function start() {
  stripRef(); // BOLO-140: before anything reads the URL
  initI18n();
  applyStaticTranslations();
  mountToast();

  // Header nav: aria-current per route and a text counter (not only colour) for favorites
  const siteNav = document.querySelector(".site-nav");
  renderSiteNav(siteNav);
  placeNav(siteNav);
  watchKeyboard();
  siteNav?.querySelector("#nav-search")?.addEventListener("click", () => focusSearch(navigate));
  const paintFavCount = () => paintCount(document.getElementById("fav-count"), favorites.list().length, "favoritesCount");
  // BOLO-152: sales of the week, computed with the real clock on every repaint (no second timer)
  const paintSalesCount = () => paintCount(document.getElementById("sales-count"), salesThisWeek(siteData?.concerts ?? []), "navSalesWeek");
  paintFavCount();
  favorites.subscribe(paintFavCount);
  let siteData = null; // agenda summary (count, sources, check date) for the stamp and the footer
  const paintStamp = () => {
    const stamp = document.getElementById("stamp");
    if (!stamp) return;
    const n = siteData?.concerts?.length;
    // BOLO-170: until the summary arrives the stamp keeps its box (invisible placeholder), so the masthead does not jump (CLS)
    if (typeof n === "number") {
      stamp.textContent = t("stampText", { n });
      stamp.removeAttribute("data-pending");
      stamp.hidden = false;
    } else if (siteData) stamp.hidden = true;
  };
  const paintFooter = () => renderSiteFooter(siteFooter, undefined, siteData);
  paintFooter();
  fetchConcerts().then((data) => { siteData = data; paintStamp(); paintFooter(); paintSalesCount(); }).catch(() => {});
  const consentBox = document.getElementById("consent");
  whenActivated(() => { initConsent(consentBox); trackVisit(); startVitals(); });
  mountLanguageSwitcher(document.getElementById("lang-switch"), { onChange: () => {
    refreshRoute({ listing, extras });
    paintStamp();
    paintFooter();
    refreshConsent();
    refreshSiteNav(siteNav);
    paintFavCount();
    paintSalesCount();
    updateFavoriteButtons();
  } });

  // Same pathname (hash or filter changes, popstate on an anchor): nothing to reload
  let currentPath = null;
  const show = (route, focus) => {
    if (location.pathname === currentPath) return undefined;
    currentPath = location.pathname;
    localizeLinks(siteNav?.parentElement); // brand and nav in the URL language
    markCurrentNav(siteNav, route);
    paintSalesCount();
    markCurrentNav(siteFooter, route);
    return renderRoute({ listing, extras }, route, undefined, { focus });
  };
  startRouter((route) => show(route, true));
  hydrateIslands(listing); // BOLO-176: hearts on the server HTML, before (or without) the data
  const saved = history.state; // after F5 the entry still has its position
  const first = show(parseRoute(location.pathname), false);
  if (typeof saved?.scrollY === "number") first?.then(() => import("./back-link.js")).then((m) => m?.restorePosition(saved));
  whenActivated(() => import("./language-suggestion.js").then((m) => m.suggestLanguage())); // lazy: only the first visit needs it
  whenActivated(() => import("./rumor-follow.js").then((m) => m.announceConfirmed()).catch(() => {}));
  import("./sw-register.js").then((m) => m.registerServiceWorker()); // lazy: not needed to paint
}

// No top-level await: it would split the entry chunk into many files (BOLO-256)
if (languageFromPath(location.pathname) === "en") loadLanguage("en").catch(() => {}).then(start); // falls back to Spanish
else start();
