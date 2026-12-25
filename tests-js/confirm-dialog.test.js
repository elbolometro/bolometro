// @vitest-environment happy-dom
// BOLO-167: modal confirmation. happy-dom does not submit <form method="dialog">, so the helper emulates it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmDialog } from "../web/src/confirm-dialog.js";
import { t } from "../web/src/i18n.js";

const dialog = () => document.querySelector("dialog");
const button = (value) => dialog().querySelector(`button[value="${value}"]`);

// What the browser does natively when a submit button of a dialog form is pressed.
function press(value) {
  const target = button(value);
  expect(target.type).toBe("submit");
  expect(target.closest("form").getAttribute("method")).toBe("dialog");
  dialog().close(value);
}

function clickAt(target, clientX, clientY) {
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX, clientY }));
}

describe("confirmDialog", () => {
  let showModal;

  beforeEach(() => {
    document.body.innerHTML = "";
    showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
  });
  afterEach(() => vi.restoreAllMocks());

  it("opens as a modal and resolves true on confirm", async () => {
    const answer = confirmDialog({ title: "Delete?" });
    expect(showModal).toHaveBeenCalledOnce();
    press("confirm");
    await expect(answer).resolves.toBe(true);
  });

  it("resolves false on cancel", async () => {
    const answer = confirmDialog();
    press("cancel");
    await expect(answer).resolves.toBe(false);
  });

  it("resolves false on Esc, which closes without a return value", async () => {
    const answer = confirmDialog();
    dialog().close();
    await expect(answer).resolves.toBe(false);
  });

  describe("clicks", () => {
    let answer;
    beforeEach(() => {
      answer = confirmDialog({ message: "This cannot be undone" });
      vi.spyOn(dialog(), "getBoundingClientRect").mockReturnValue({ left: 100, right: 300, top: 100, bottom: 200 });
    });

    it.each([
      ["left", 50, 150],
      ["right", 350, 150],
      ["above", 200, 50],
      ["below", 200, 250],
    ])("a click outside (%s) resolves false", async (_side, x, y) => {
      clickAt(dialog(), x, y);
      await expect(answer).resolves.toBe(false);
    });

    it("a click on the dialog padding or on its content does not close it", () => {
      clickAt(dialog(), 105, 105);
      clickAt(dialog().querySelector("p"), 0, 0); // keyboard-made clicks report 0,0
      expect(dialog()?.open).toBe(true);
    });
  });

  it("leaves the DOM when closed", async () => {
    const answer = confirmDialog();
    press("cancel");
    await answer;
    expect(dialog()).toBeNull();
  });

  it("is labelled and described by elements that exist, with unique ids", () => {
    confirmDialog({ title: "One", message: "First" });
    confirmDialog({ title: "Two", message: "Second" });
    const texts = [...document.querySelectorAll("dialog")].map((d) =>
      ["aria-labelledby", "aria-describedby"].map((a) => document.getElementById(d.getAttribute(a))?.textContent));
    expect(texts).toEqual([["One", "First"], ["Two", "Second"]]);
  });

  it("uses the translated texts by default and no description without a message", () => {
    confirmDialog();
    expect(dialog().querySelector("h2").textContent).toBe(t("confirmTitle"));
    expect(button("confirm").textContent).toBe(t("confirmAccept"));
    expect(button("cancel").textContent).toBe(t("confirmCancel"));
    expect(dialog().hasAttribute("aria-describedby")).toBe(false);
  });

  it("writes the message as text, never as HTML", () => {
    confirmDialog({ message: "<img src=x>" });
    expect(dialog().querySelector("img")).toBeNull();
    expect(dialog().querySelector("p").textContent).toBe("<img src=x>");
  });
});
