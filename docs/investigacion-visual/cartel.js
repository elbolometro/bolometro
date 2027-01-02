const lang = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "es";
const copy = lang === "en" ? globalThis.visualEn : globalThis.visualEs;
const sample = globalThis.visualSample;
const byId = (id) => document.getElementById(id);
const links = [...document.querySelectorAll(".rail a")];
const filterSheet = byId("filter-sheet");
const detailSheet = byId("detail-sheet");
const city = byId("city");
const animate = byId("animate");
const poster = document.querySelector(".poster");

document.documentElement.lang = lang;
const language = byId("language");
const other = lang === "en" ? "es" : "en";
language.lang = other;
language.hreflang = other;
language.textContent = other === "en" ? "English" : "Español";

function translate(root) {
  for (const element of root.querySelectorAll("[data-text]")) {
    element.textContent = copy[element.dataset.text];
  }
}

function showVariant() {
  const active = links.find((link) => link.hash === location.hash) ?? links[0];
  const variant = active.hash.slice(1);
  document.body.dataset.variant = variant;
  byId("variant").textContent = active.textContent;
  byId("description").textContent = copy.descriptions[variant];
  for (const link of links) {
    link.removeAttribute("aria-current");
  }
  active.setAttribute("aria-current", "page");
  animate.hidden = variant !== "mesh";
  poster.classList.remove("playing");
  language.href = `?lang=${other}${active.hash}`;
}

const dateFormat = new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" });
function showDetail(concert, date) {
  byId("artist").textContent = concert.artist;
  byId("when").textContent = [date, concert.time].filter(Boolean).join(" · ");
  byId("where").textContent = `${concert.venue}, ${concert.city}`;
  byId("source").href = "../../" + concert.source;
  detailSheet.showModal();
}

let selectedCity = "";
function renderConcerts() {
  const concerts = sample.filter((concert) => !selectedCity || concert.city === selectedCity);
  const rows = concerts.map((concert) => {
    const row = byId("row").content.cloneNode(true);
    translate(row);
    const date = row.querySelector("time");
    date.dateTime = concert.date;
    date.textContent = dateFormat.format(new Date(concert.date + "T12:00:00Z"));
    row.querySelector("h3").textContent = concert.artist;
    row.querySelector("p").textContent = `${concert.venue}, ${concert.city}`;
    const button = row.querySelector("button");
    button.setAttribute("aria-label", `${copy.details}: ${concert.artist}, ${concert.city}, ${date.textContent}`);
    button.addEventListener("click", () => showDetail(concert, date.textContent));
    return row;
  });
  byId("concerts").replaceChildren(...rows);
  byId("status").textContent = copy.count(concerts.length);
}

city.add(new Option(copy.all, ""));
for (const name of [...new Set(sample.map((concert) => concert.city))].sort((a, b) => a.localeCompare(b, lang))) {
  city.add(new Option(name));
}
byId("filters").addEventListener("click", () => {
  city.value = selectedCity;
  filterSheet.returnValue = "";
  filterSheet.showModal();
});
filterSheet.addEventListener("close", () => {
  if (filterSheet.returnValue === "apply") {
    selectedCity = city.value;
    renderConcerts();
  }
});
animate.addEventListener("click", () => poster.classList.toggle("playing"));
poster.addEventListener("animationend", () => poster.classList.remove("playing"));
window.addEventListener("hashchange", showVariant);
translate(document);
showVariant();
renderConcerts();
