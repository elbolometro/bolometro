// BOLO-153: back without losing the place, quick chips and useful empty state
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./helpers/test.js";
import { FIXTURE_TARGETS } from "./fixtures/targets.js";

test.use({ viewport: { width: 375, height: 500 }, hasTouch: true, isMobile: true });

for (const way of ["browser back", "back link"]) {
  test(`${way} keeps filters, scroll and focused row`, async ({ page }) => {
    await page.goto("/?from=2026-12-10&to=2027-12-31");
    const link = page.locator("#concerts li.concert a.concert-link:visible").last();
    await expect(page.locator("#concerts li.concert").first()).toBeVisible();
    // on narrow screens the row link may live in the closed menu
    const visible = await link.count();
    const row = page.locator("#concerts li.concert").last();
    await row.scrollIntoViewIfNeeded();
    if (!visible) await row.locator(".more-actions").click();
    const target = row.locator("a.concert-link:visible").first();
    const before = await page.evaluate(() => window.scrollY);
    const href = await target.getAttribute("href");
    await target.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    if (way === "back link") await page.locator("a.back-link").click();
    else await page.goBack();
    await expect(page).toHaveURL(/from=2026-12-10&to=2027-12-31$/);
    await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(200);
    await expect.poll(() => page.evaluate(() => document.activeElement?.closest("li.concert") === [...document.querySelectorAll("#concerts li.concert")].at(-1))).toBe(true);
  });
}

test("a concert opened directly goes back to the agenda", async ({ page }) => {
  await page.goto(`/conciertos/${FIXTURE_TARGETS.concert}`);
  await expect(page.locator("a.back-link")).toHaveAttribute("href", "/");
});

test("chips are one line of 44 px and the empty state removes filters, without axe violations", async ({ page }) => {
  await page.goto("/?q=zzzz&venta=limited");
  const chips = page.locator("#quick-chips .chip");
  await expect(chips).toHaveCount(5);
  const boxes = await chips.evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect()).map((r) => [r.top, r.height]));
  expect(new Set(boxes.map(([top]) => top)).size).toBe(1);
  expect(Math.min(...boxes.map(([, height]) => height))).toBeGreaterThanOrEqual(44);
  await expect(page.locator(".empty-blocker")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Quitar «Últimas entradas»" }).click();
  await page.getByRole("button", { name: "Quitar «zzzz»", exact: true }).click();
  await expect(page.locator("#concerts li.concert").first()).toBeVisible();
});
