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
  const row = page.locator("#concerts li.concert").last();
  await row.scrollIntoViewIfNeeded();
  if (!(await row.locator("a.concert-link:visible").count())) await row.locator(".more-actions").click();
  const link = row.locator("a.concert-link:visible").first();
  const href = await link.getAttribute("href");
  const before = await page.evaluate(() => window.scrollY);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator(".tickets-block")).toBeVisible();
  await expectNoSeriousViolations(page, testInfo);

  await page.locator("a.back-link").click();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(200);

  await expect(nav).toBeVisible();
  if (testInfo.project.use.isMobile) await expect(nav).toHaveCSS("position", "fixed");
});
