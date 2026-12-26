// BOLO-140: the Worker has already counted ?ref=; take it out of the visible URL, leaving the rest untouched.
export function stripRef(loc = location, hist = history) {
  const params = loc.search.slice(1).split("&");
  const kept = params.filter((p) => p.split("=")[0] !== "ref");
  if (kept.length === params.length) return;
  const query = kept.join("&");
  hist.replaceState(hist.state, "", `${loc.pathname}${query && `?${query}`}${loc.hash}`);
}
