// BOLO-256: the English catalog is loaded on demand in the app; tests switch languages synchronously.
import { loadLanguage } from "../../web/src/i18n.js";

await loadLanguage("en");
