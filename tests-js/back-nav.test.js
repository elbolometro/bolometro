// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import i18next from "i18next";
import { localHref } from "../web/src/i18n.js";
import { backLink, restorePosition } from "../web/src/back-link.js";
import { navigate, startRouter } from "../web/src/router.js";

let stop;
afterEach(() => {
  stop?.();
  history.replaceState(null, "", "/");
});

const state = () => history.state;

describe("back without losing the place", () => {
  it("navigating keeps the origin of the entry being left", async () => {
    stop = startRouter(() => {});
    history.replaceState({ from: "/?ciudad=Burgos" }, "", "/conciertos/x");
    const push = vi.spyOn(history, "replaceState");
    await navigate("/bands/y");
    expect(push.mock.calls[0][0]).toMatchObject({ from: "/?ciudad=Burgos", href: null });
    push.mockRestore();
  });

  it("a language change on the concert page keeps the origin", async () => {
    stop = startRouter(() => {});
    history.replaceState({ from: "/?ciudad=Burgos" }, "", "/conciertos/x");
    await navigate("/en/conciertos/x");
    expect(state()).toEqual({ from: "/?ciudad=Burgos", swapped: true });
  });

  it("saves the scroll on pagehide (F5)", () => {
    stop = startRouter(() => {});
    history.replaceState({ from: "/a" }, "", "/");
    vi.spyOn(window, "scrollY", "get").mockReturnValue(300);
    window.dispatchEvent(new Event("pagehide"));
    expect(state()).toEqual({ from: "/a", scrollY: 300, href: null });
  });

  it("focuses the row menu button when the link is in the closed popover", () => {
    window.scrollTo = vi.fn();
    document.body.innerHTML = '<ul id="concerts"><li class="concert"><button class="more-actions">⋯</button><ul popover><li><a class="concert-link" href="/c/x">F</a></li></ul></li></ul>';
    restorePosition({ scrollY: 50, href: "/c/x" });
    expect(window.scrollTo).toHaveBeenCalledWith(0, 50);
    expect(document.activeElement.className).toBe("more-actions");
  });

  it("without a saved row it restores the scroll without waiting", () => {
    window.scrollTo = vi.fn();
    restorePosition({ scrollY: 70, href: null });
    expect(window.scrollTo).toHaveBeenCalledWith(0, 70);
  });

  it("the router sets manual scrollRestoration and saves scroll and row", async () => {
    stop = startRouter(() => {});
    expect(history.scrollRestoration).toBe("manual");
    history.replaceState(null, "", "/?ciudad=Burgos");
    document.body.innerHTML = '<ul><li><a class="concert-link" href="/conciertos/x">Page</a></li></ul>';
    const link = document.querySelector("a");
    vi.spyOn(window, "scrollY", "get").mockReturnValue(420);
    await navigate("/conciertos/x", { from: link });
    expect(location.pathname).toBe("/conciertos/x");
    expect(history.state).toEqual({ from: "/?ciudad=Burgos" });
  });
});

describe("back link in English", () => {
  const link = (href) => {
    const a = document.createElement("a");
    a.setAttribute("href", localHref(href)); // same as link() in app.js
    a.dataset.link = "";
    return a;
  };
  const hrefFor = (lang, state) => {
    vi.spyOn(i18next, "language", "get").mockReturnValue(lang);
    history.replaceState(state, "", "/en/conciertos/x");
    const href = backLink(link).getAttribute("href");
    vi.restoreAllMocks();
    return href;
  };

  it("never doubles the language prefix", () => {
    expect(hrefFor("en", null)).toBe("/en");
    expect(hrefFor("en", { from: "/en?ciudad=X" })).toBe("/en?ciudad=X");
    expect(hrefFor("es", { from: "/en?ciudad=X", swapped: true })).toBe("/?ciudad=X");
    expect(hrefFor("en", { from: "/?ciudad=X", swapped: true })).toBe("/en?ciudad=X");
    expect(hrefFor("en", { from: "/en?ciudad=X", swapped: true })).toBe("/en?ciudad=X");
  });
});
