const assert = require("node:assert/strict");
module.exports = async function checkHome(browser) {
  const page = await browser.newPage({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  page.setDefaultTimeout(9000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const card = page.getByRole("complementary", { name: "Example answer" });
  const snippet = card.locator("code");
  try {
    await page.clock.install();
    await page.goto(process.env.SITE || "http://127.0.0.1:8080/", {
      waitUntil: "networkidle",
    });
    // Start a fresh rotation interval after hydration. Loading the page may
    // already have consumed part of the first interval on a busy CI runner.
    await button("Show example 1").click();
    await button("Play examples").click();
    await page.mouse.move(1, 1);
    await button("Pause examples").waitFor();
    await page.clock.fastForward(10500);
    await button("Show example 2")
      .and(page.locator("[aria-pressed=true]"))
      .waitFor();
    await button("Pause examples").click();
    await page.mouse.move(1, 1);
    await page.clock.fastForward(10500);
    assert.match(await snippet.textContent(), /DictReader/);
    await button("Play examples").click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.mouse.move(1, 1);
    await page.clock.fastForward(10500);
    assert.match(await snippet.textContent(), /DictReader/);
    await button("Save example").click();
    await button("Remove saved example").waitFor();
    await button("Saved searches").click();
    await page.locator('dialog[open] a[href*="result=csv"]').waitFor();
    const remember = page.getByLabel("Remember my last 25 searches");
    assert.equal(await remember.isChecked(), false);
    await remember.check();
    await button("Close saved searches").click();
    await button("Remove saved example").click();
    for (const [n, pattern] of [
      [1, /git-reset/],
      [2, /csv.DictReader/],
      [3, /git-diff/],
    ]) {
      await button("Show example " + n).click();
      const code = await snippet.textContent();
      assert.match(await card.locator("a").getAttribute("href"), pattern);
      await button("Copy example code").click();
      await page.getByText("Code copied", { exact: true }).waitFor();
      assert.equal(
        await page.evaluate(() => navigator.clipboard.readText()),
        code,
      );
      await button("Try this search").click();
      const result = page.locator(".reader code").first();
      await result.waitFor();
      assert.equal(await result.textContent(), code);
      if (n === 2) await require("./results.cjs")(page);
      await page.getByLabel("QueryMesh home").click();
      await card.waitFor();
    }
    const input = page.getByRole("combobox");
    await input.click();
    await page.getByRole("option").first().waitFor();
    assert.equal(await page.getByRole("option").count(), 3);
    await input.press("ArrowDown");
    await input.press("Enter");
    await page.locator("#hit-0").waitFor();
    assert.match(await input.inputValue(), /staged changes/);
    console.log(
      "Example controls, clipboard, bookmarks, results and recent searches passed",
    );
  } finally {
    await page.close();
  }
};
