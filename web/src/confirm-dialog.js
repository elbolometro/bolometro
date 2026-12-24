// Minimal modal confirmation (BOLO-167). Resolves true only on confirm; Cancel, Esc and a click outside resolve false.
import { t } from "./i18n.js";

let nextId = 0;

function element(tag, props) {
  return Object.assign(document.createElement(tag), props);
}

// The dialog's own padding also targets the dialog, so "outside" is decided by the click position.
function isOutside(dialog, { clientX, clientY }) {
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  return clientX < left || clientX > right || clientY < top || clientY > bottom;
}

export function confirmDialog({
  title = t("confirmTitle"),
  message = "",
  confirmLabel = t("confirmAccept"),
  cancelLabel = t("confirmCancel"),
} = {}) {
  const id = `confirm-dialog-${++nextId}`;
  const dialog = element("dialog", { className: "share-dialog" });
  dialog.setAttribute("aria-labelledby", `${id}-title`);
  const form = element("form", { method: "dialog" });
  form.append(element("h2", { id: `${id}-title`, className: "share-dialog-title", textContent: title }));
  if (message) {
    form.append(element("p", { id: `${id}-message`, textContent: message }));
    dialog.setAttribute("aria-describedby", `${id}-message`);
  }
  const actions = element("div", { className: "share-dialog-actions" });
  actions.append(
    element("button", { type: "submit", value: "cancel", textContent: cancelLabel }),
    element("button", { type: "submit", value: "confirm", textContent: confirmLabel }),
  );
  form.append(actions);
  dialog.append(form);

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog && isOutside(dialog, event)) dialog.close("cancel");
  });

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
