const assert = require("node:assert/strict");
module.exports = async function checkPanels(browser) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const base = process.env.SITE || "http://127.0.0.1:8080/";
  const button = (name) => page.getByRole("button", { name, exact: true });
  const panel = page.locator("dialog[open]");
  page.setDefaultTimeout(13000);
  try {
    await page.route("https://accounts.google.com/**", (route) =>
      route.abort(),
    );
    await page.goto(base, { waitUntil: "networkidle" });
    for (const [width, height, scheme] of [
      [1440, 900, "dark"],
      [320, 568, "light"],
    ]) {
      await page.setViewportSize({ width, height });
      if (scheme === "light") await button("Use light theme").click();
      for (const [name, title] of [
        ["Docs", "Search guide"],
        ["Search performance", "Search performance"],
        ["Saved searches", "Saved searches"],
      ]) {
        await button(name).click();
        await panel
          .getByRole("heading", { name: title, exact: true })
          .waitFor();
        if (name === "Docs") {
          await panel.getByText("How search works").click();
          await panel
            .getByText(/In hybrid mode|AWS reference covers/)
            .waitFor();
          await panel.getByText("How search works").click();
        }
        if (name === "Search performance") {
          await panel.locator(".nodes").waitFor();
          await panel.getByText("No searches yet", { exact: true }).waitFor();
        }
        if (name === "Saved searches") {
          await panel.getByText("No bookmarks yet", { exact: true }).waitFor();
          assert.equal(await panel.getByRole("checkbox").isChecked(), false);
        }
        assert.equal(
          await panel.evaluate((d) => getComputedStyle(d).colorScheme),
          scheme,
        );
        assert.ok(
          await panel.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
          name + " overflow at " + width,
        );
        await page.keyboard.press("Escape");
        await panel.waitFor({ state: "hidden" });
      }
    }
    await button("Docs").click();
    await panel.getByRole("button", { name: /Coding guides/ }).click();
    await page.locator("#hit-0").waitFor({ timeout: 30000 });
    await button("Search performance").click();
    await panel.getByText("1 search in this tab", { exact: true }).waitFor();
    await button("Back to search").click();
    await button("Saved searches").click();
    await button("Bookmark this search").click();
    await button("Bookmark this result").click();
    assert.equal(await panel.locator(".savedItems a").count(), 2);
    await panel
      .getByRole("button", { name: /Remove bookmark for/ })
      .first()
      .click();
    assert.equal(await panel.locator(".savedItems a").count(), 1);
    await panel.locator(".savedItems a").first().click();
    await panel.waitFor({ state: "hidden" });
    await button("Docs").click();
    await panel.getByRole("link", { name: /Developer API/ }).click();
    await page.locator("form").waitFor();
    assert.equal(
      await page.evaluate(
        () => getComputedStyle(document.documentElement).colorScheme,
      ),
      "light",
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page
      .getByRole("link", { name: "Service health", exact: true })
      .click();
    await page.waitForURL("**/api-docs.html#health");
    console.log(
      "Docs examples, performance, saved items and API theme checks passed",
    );
  } finally {
    await page.close();
  }
};
