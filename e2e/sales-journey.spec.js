// BOLO-154: whole «tickets first» journey (4 projects: light/dark x desktop/mobile), fixture data and FIXED_NOW.
import { expectNoSeriousViolations } from "./helpers/axe.js";
import { expect, test } from "./helpers/test.js";

test("home strip, remind me, /entradas, concert page, back in place and nav bar", async ({ page }, testInfo) => {
  await page.goto("/");
  const remind = page.locator(".ticket-strip button.strip-action").first();
  await expect(remind).toBeVisible();
  await expectNoSeriousViolations(page, testInfo);

  await remind.click();
  const sheet = page.locator("dialog[open]");
  await expect(sheet).toBeVisible();
  await expectNoSeriousViolations(page, testInfo, "dialog[open]");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  const nav = page.locator("nav.site-nav");
  await nav.locator('a[href="/entradas"]').click();
  await expect(page).toHaveURL(/\/entradas$/);
  await expect(page.locator(".ticket-strip .strip-card").first()).toBeVisible();
  await expectNoSeriousViolations(page, testInfo);

  await nav.locator('a[href="/"]').click();
  await expect(page).toHaveURL(/\/$/);
  const row = page.locator("#concerts li.concert").last();
  await row.scrollIntoViewIfNeeded();
  if (!(await row.locator("a.concert-link:visible").count())) await row.locator(".more-actions").click();
  const link = row.locator("a.concert-link:visible").first();
  const href = await link.getAttribute("href");
  // Centred: at the edge of the viewport the sticky month heading can cover the link and swallow the click
  await link.evaluate((n) => n.scrollIntoView({ block: "center" }));
  // Where the row is on screen at the click itself (Playwright may still scroll to reach the link)
  await page.evaluate(() => document.addEventListener("click", () => {
    const rows = document.querySelectorAll("#concerts li.concert");
    window.__leftAt = rows[rows.length - 1].getBoundingClientRect().top;
  }, { capture: true, once: true }));
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator(".tickets-block")).toBeVisible();
  await expectNoSeriousViolations(page, testInfo);

  const before = await page.evaluate(() => window.__leftAt);
  await page.locator("a.back-link").click();
  await expect(page).toHaveURL(/\/$/);
  // Screen position, not scrollY: content painted above the row after the restore moves scrollY, not what is seen
  await expect.poll(async () => Math.abs((await row.evaluate((n) => n.getBoundingClientRect().top)) - before)).toBeLessThan(200);

  await expect(nav).toBeVisible();
  if (testInfo.project.use.isMobile) await expect(nav).toHaveCSS("position", "fixed");
});
