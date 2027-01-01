const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await require("./header.cjs")(browser);
    await require("./reveal.cjs")(browser);
    await require("./autocomplete.cjs")(browser);
    await require("./auto.cjs")(browser);
    await require("./unified.cjs")(browser);
    await require("./panels.cjs")(browser);
    await require("./home.cjs")(browser);
    await require("./sharing.cjs")(browser);
    await require("./playground.cjs")(browser);
    await require("./test-suite.cjs")(browser);
    await require("./practice.cjs")(browser);
    await require("./assistant.cjs")(browser);
    await import("./guide-cases.mjs");
    await require("./sync.cjs")(browser);
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.setDefaultTimeout(30000);
    await page.goto(process.env.SITE || "http://127.0.0.1:8080/", {
      waitUntil: "networkidle",
    });
    const input = page.getByRole("combobox");
    await input.fill("git stahs");
    await input.press("ArrowDown");
    await input.press("Enter");
    await page.locator("#hit-0").waitFor();
    assert.equal(await input.inputValue(), "git stash");
    await page.getByLabel("QueryMesh home").click();
    await page.getByText("Async timeout", { exact: true }).click();
    await page.locator(".summary > p button").waitFor();
    const originalCode = await page.locator(".reader code").first().innerText();
    await page.locator("#hit-1").click();
    console.log(await page.locator(".summary").innerText());
    await page.locator(".summary > p button").click();
    assert.ok(
      (await page.locator("dialog[open] p").first().innerText()).includes(
        "wait_for",
      ),
    );
    assert.equal(
      await page.locator("dialog[open] code").innerText(),
      originalCode,
    );
    await page.getByLabel("Close", { exact: true }).click();
    await page.locator(".chat summary").click();
    const follow = page.getByLabel("Follow-up question");
    await follow.fill("What does asyncio.wait_for do?");
    await follow.press("Enter");
    await page.getByLabel("Inspect reference").waitFor();
    assert.doesNotMatch(
      await page.locator(".chat div p").first().innerText(),
      /Answer briefly in plain English/,
    );
    assert.ok(
      (await page.locator(".chat div p").first().innerText()).length > 10,
    );
    await page
      .getByRole("button", { name: "AWS reference", exact: true })
      .click();
    await input.fill("s3 GetObejct");
    await page
      .getByRole("option", { name: "s3 GetObject", exact: true })
      .click();
    await page.locator(".summary > p button").waitFor();
    assert.match(
      await page.locator(".reader h2").innerText(),
      /s3 · GetObject/,
    );
    console.log(await page.locator(".summary").innerText());
    await page.locator(".summary > p button").click();
    assert.match(
      await page.locator("dialog[open] a").getAttribute("href"),
      /botocore.*s3/,
    );
    await page.getByLabel("Close", { exact: true }).click();
    await page.setViewportSize({ width: 375, height: 812 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.getByRole("button", { name: "Search performance" }).click();
    assert.match(
      await page.locator("dialog[open]").innerText(),
      /Last 3 searches/,
    );
    assert.equal(await page.locator(".chart i").count(), 3);
    await page
      .getByText("All three workers online", { exact: false })
      .waitFor();
    assert.equal(await page.locator(".nodes b").count(), 3);
    await page.keyboard.press("Escape");
    await page
      .getByRole("button", { name: "Saved searches", exact: true })
      .click();
    await page.getByText("Bookmark this search", { exact: true }).click();
    await page.getByRole("checkbox").check();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Tech docs", exact: true }).click();
    await input.fill("React useState");
    await input.press("Enter");
    await page.getByText("Open docs ↗").waitFor();
    assert.match(
      await page.getByText("Open docs ↗").getAttribute("href"),
      /react.dev/,
    );
    await page.reload({ waitUntil: "networkidle" });
    await page
      .getByRole("button", { name: "Saved searches", exact: true })
      .click();
    await page
      .getByRole("link", { name: "s3 GetObject", exact: true })
      .waitFor();
    await page
      .getByRole("link", { name: "React useState", exact: true })
      .waitFor();
    await page.getByText("Clear history", { exact: true }).click();
    await page.keyboard.press("Escape");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByLabel("QueryMesh home").click();
    assert.equal(
      await page
        .locator(".orbit")
        .evaluate((e) => getComputedStyle(e).animationName),
      "none",
    );
    await page.getByText("Docs", { exact: true }).click();
    await page.getByText("Developer API", { exact: false }).click();
    await page.getByText("Run", { exact: true }).click();
    await page
      .locator("#response")
      .filter({ hasText: "s3/operation/GetObject" })
      .waitFor();
    assert.deepEqual(errors, []);
    console.log("Browser checks passed");
  } catch (e) {
    console.error(
      (
        await browser.contexts()[0].pages()[0].locator("body").innerText()
      ).slice(0, 850),
    );
    throw e;
  } finally {
    await browser.close();
  }
})();
