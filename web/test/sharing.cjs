const assert = require("node:assert/strict");

module.exports = async function checkSharing(browser) {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  const home = process.env.SITE || "http://127.0.0.1:8080/";
  try {
    await page.route("https://accounts.google.com/**", (route) =>
      route.abort(),
    );
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text) => {
            if (window.blockCopy) throw new Error("Clipboard denied");
            window.copied = text;
          },
        },
      });
    });
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const heading = page.locator(".reader h2");
    const pressed = (i) =>
      page
        .locator("#hit-" + i + '[aria-pressed="true"]')
        .waitFor({ timeout: 10000 });
    for (const search of [
      "?q=git",
      "?q=s3&scope=aws",
      "?q=Python&scope=docs&mode=hybrid",
    ]) {
      await page.goto(home + search);
      await pressed(0);
      const first = await heading.textContent();
      await page.locator("#hit-1").click();
      await page.keyboard.press("ArrowDown");
      await pressed(2);
      const title = await heading.textContent();
      assert.notEqual(title, first);
      const url = page.url();
      assert.ok(new URL(url).searchParams.get("result"));
      await click("Copy result link");
      assert.equal(await page.evaluate(() => window.copied), url);
      await click("Copy search link");
      const plain = new URL(url);
      plain.searchParams.delete("result");
      assert.equal(await page.evaluate(() => window.copied), plain.href);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.reload();
      await pressed(2);
      assert.equal(await heading.textContent(), title);
      console.log("Shared selection restored", url, title);
      if (search === "?q=git") {
        await page.evaluate(() => {
          window.blockCopy = true;
        });
        await click("Copy result link");
        const manual = page.getByLabel("Text to copy");
        assert.equal(await manual.inputValue(), url);
        assert.ok(
          await manual.evaluate(
            (e) => e.selectionStart === 0 && e.selectionEnd === e.value.length,
          ),
        );
        await page.keyboard.press("Escape");
        await click("Saved searches");
        await click("Bookmark this result");
        await click("Bookmark this search");
        await page.keyboard.press("Escape");
        await page.goto(plain.href);
        await pressed(0);
        await click("Saved searches");
        await page.getByRole("link", { name: title, exact: true }).click();
        await pressed(2);
        assert.equal(await heading.textContent(), title);
        await page.goto(plain.href + "&result=obsolete");
        await page.getByText(/linked result is missing/).waitFor();
        await pressed(0);
        await page.locator("#hit-1").click();
        await page
          .getByText(/linked result is missing/)
          .waitFor({ state: "hidden" });
        await page.getByLabel("QueryMesh home").click();
        await page.goBack();
        await pressed(1);
      }
    }
  } finally {
    await page.close();
  }
};
