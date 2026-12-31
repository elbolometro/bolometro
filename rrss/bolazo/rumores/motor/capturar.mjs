// Captura la página de rumores de la web real para el plano final. Espera a que el despliegue enseñe el rumor.
// Uso: node capturar.mjs <salida.jpg> <grupo> [minutos de espera]
const { chromium } = await import(process.env.PLAYWRIGHT || "@playwright/test");
const [, , salida, grupo, minutos = "0"] = process.argv;
const nav = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const pag = await nav.newPage({ viewport: { width: 410, height: 860 }, deviceScaleFactor: 2, locale: "es-ES" });
const fin = Date.now() + Number(minutos) * 60_000;
for (;;) {
  await pag.goto("https://elbolometro.es/rumores", { waitUntil: "networkidle", timeout: 45_000 });
  const tarjeta = pag.locator("#listing li, #listing article").filter({ hasText: grupo }).first();
  if (await tarjeta.count()) {
    await tarjeta.evaluate((e) => window.scrollTo(0, (e.querySelector("h2, h3") ?? e).getBoundingClientRect().top + scrollY - 40));
    break;
  }
  if (Date.now() > fin) { console.log(`aviso: ${grupo} aún no sale en la web; se usa la portada de rumores`); break; }
  await new Promise((r) => setTimeout(r, 30_000));
}
await pag.waitForTimeout(600);
await pag.screenshot({ path: salida, type: "jpeg", quality: 90 });
await nav.close();
