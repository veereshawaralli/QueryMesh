// Start QueryMesh first. Set QM_URL or CHROME_BIN if needed.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.env.QM_URL || "http://127.0.0.1:8000";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ["--disable-gpu"],
  });
  try {
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [320, 680],
      [768, 1024],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        reducedMotion: "reduce",
        permissions: ["clipboard-read", "clipboard-write"],
      });
      const page = await context.newPage();
      page.setDefaultTimeout(5500);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        if (r.status() >= 400) errors.push([r.url(), r.status()]);
      });
      const shot = async (name) => {
        await page.waitForLoadState("networkidle");
        if (process.env.SHOTS)
          await page.screenshot({
            path: process.env.SHOTS + "/" + name + width + ".png",
            fullPage: true,
          });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      };
      await page.goto(base);
      await shot("home");
      await page.keyboard.press("/");
      assert(
        await page
          .locator("input")
          .evaluate((i) => i === document.activeElement),
      );
      await page.keyboard.type("How do I time out a coroutine?");
      await page.keyboard.press("Enter");
      assert.match(page.url(), /q=How/);
      await page.locator("article h2").waitFor();
      await shot("results");
      assert.match(
        await page.locator("article h2").innerText(),
        /slow coroutine/,
      );
      await page.locator("input").focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      assert.match(await page.locator("article h2").innerText(), /socket/);
      await page.keyboard.press("ArrowUp");
      assert.match(
        await page.locator("article h2").innerText(),
        /slow coroutine/,
      );
      await page.getByRole("button", { name: "Copy link" }).click();
      assert.equal(
        await page.evaluate(() => navigator.clipboard.readText()),
        page.url(),
      );
      await page.locator("summary").click();
      await page.getByText("BM25 score", { exact: false }).first().waitFor();
      await page
        .getByRole("button", { name: "View source", exact: true })
        .click();
      await page.getByText("Open reference").waitFor();
      await page.keyboard.press("Escape");
      await page.locator("[aria-label='Copy code']").click();
      assert.match(
        await page.evaluate(() => navigator.clipboard.readText()),
        /wait_for/,
      );
      await page.locator("li button").nth(1).click();
      assert.match(await page.locator("article h2").innerText(), /socket/);
      if (await page.locator(".tabs").count()) {
        await page.locator(".tabs button").last().click();
        await page.locator("summary").click();
        await page.getByText("Cosine similarity", { exact: false }).waitFor();
        assert.match(page.url(), /mode=hybrid/);
        await page.locator(".tabs button").first().click();
        await page.locator("article h2").waitFor();
      }
      await page.locator(".examples button").first().click();
      await page
        .locator("article h2")
        .filter({ hasText: "Undo the last Git commit but keep your changes" })
        .waitFor();
      await page.goBack();
      await page
        .locator("article h2")
        .filter({ hasText: "slow coroutine" })
        .waitFor();
      await page.locator(".theme").click();
      await page.locator(".light").waitFor();
      await page.locator("input").fill("xynopezz");
      await page.keyboard.press("Enter");
      await page.getByText("No matches found.").waitFor();
      await page.getByRole("button", { name: "Docs", exact: true }).click();
      await page.getByText("Search guide").waitFor();
      await page.keyboard.press("Escape");
      await page.locator(".brand").click();
      await page.locator(".home").waitFor();
      if ((await (await page.request.get(base + "/health")).json()).hybrid) {
        await page.goto(base + "/?q=rust+borrow+checker&mode=hybrid");
        await page.getByText("No strong match.", {exact: true}).waitFor();
        await shot("abstain");
        await page.getByRole("button", {name:"Try keyword search"}).click();
        await page.getByText("No matches found.").waitFor();
        await page.goto(base + "/?q=os.getenv&mode=hybrid");
        await page.getByText(/Exact API match/).waitFor();
        assert.match(await page.locator("article h2").innerText(), /environment variable/);
      }
      assert.deepEqual(errors, []);
      console.log(width, "OK");
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
