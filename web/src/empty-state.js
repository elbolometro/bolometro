// BOLO-153: useful empty state (lazy chunk): one button per active filter, widen dates and the 3 nearest sales
import { activeTags } from "./filter-bar.js";
import { favorites } from "./favorites.js";
import { filterConcerts } from "./filters.js";
import { deadlineMs } from "./ticket-strip.js";
import { saleState } from "./shared/sale-state.ts";
import { t } from "./i18n.js";
import { uniqueAnchors } from "./share.js";

export function fillEmpty({ actions, soonSales, filters, styleName, options, update, view, linkBands, hasConcerts, concertItem, saleInput, shareStatus, el }) {
  const remove = (text, next) => {
    const b = el("button", { type: "button", class: "empty-clear" }, text);
    b.addEventListener("click", () => update(next, "filters-toggle"));
    return b;
  };
  const tags = activeTags(filters, styleName, options);
  const bare = (label) => label.replace(/^«|»$/g, ""); // the text already adds the quotes
  const widen = filters.from ? [remove(t("emptyWiden"), tags.find(([key]) => key === "dates")[2])] : [];
  actions.prepend(...tags.map(([, label, next]) => remove(t("emptyRemove", { filter: bare(label) }), next)), ...widen);
  if (hasConcerts) return;
  const now = new Date();
  // view.concerts is already filtered by style on the server: optionConcerts is the full list
  const all = view.optionConcerts ?? view.concerts;
  const culprits = tags.filter(([key, , without]) => filterConcerts(key === "style" ? all : view.concerts, without, favorites.list(), now).length)
    .map(([, label]) => `«${bare(label)}»`);
  if (tags.length) {
    const text = culprits.length ? t("emptyBlocker", { filters: culprits.join(", ") }) : t("emptyBlockerCombo");
    actions.before(el("p", { class: "empty-blocker" }, text));
  }
  const siblings = all.map(saleInput);
  // any horizon (not only the strip's 14 days): the ones announced to go on sale, soonest first
  const next = all.map((c, i) => ({ concert: c, state: saleState(siblings[i], now, []) }))
    .filter((i) => i.state.kind === "on_sale_soon")
    .sort((a, b) => deadlineMs(a.state) - deadlineMs(b.state)).slice(0, 3);
  if (!next.length) return;
  soonSales.hidden = false;
  const anchors = uniqueAnchors(all); // the real ones, so a shared link finds the concert
  soonSales.append(el("h2", {}, t("stripSoon")), el("ul", { class: "concerts" },
    ...next.map(({ concert: c }, i) => concertItem(c, anchors[all.indexOf(c)], shareStatus, linkBands, true, i + 1, { now, siblings }))));
}
