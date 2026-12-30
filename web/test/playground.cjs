const assert = require("node:assert/strict");
const path = require("node:path");
module.exports = async function checkPlayground(browser) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 890 },
    reducedMotion: "reduce",
  });
  const home = process.env.SITE || "http://127.0.0.1:8080/";
  const button = (name) => page.getByRole("button", { name, exact: true });
  const code = page.getByLabel("Python code");
  const stdin = page.getByLabel("Input One line per input()");
  const output = page.locator(".labOutput pre");
  const state = async (name) => {
    await page
      .locator('.labOutput pre[data-state="' + name + '"]')
      .waitFor({ timeout: 65000 });
    return (await output.innerText()).trim();
  };
  let downloads = 0,
    offline = true;
  try {
    await page.route("https://accounts.google.com/**", (r) => r.abort());
    await page.route("https://cdn.jsdelivr.net/pyodide/v0.27.7/full/*", (r) => {
      downloads++;
      if (offline) return r.abort();
      const url = new URL(r.request().url());
      assert.equal(url.search, "");
      return r.fulfill({
        path: path.join(
          __dirname,
          "../node_modules/pyodide",
          path.basename(url.pathname),
        ),
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    });
    await page.goto(home + "?q=two+sum");
    await button("Try in Python").click();
    assert.equal(downloads, 0);
    assert.match(await code.inputValue(), /def two_sum/);
    await button("Run").click();
    assert.match(await state("error"), /connection/);
    offline = false;
    await button("Run").click();
    assert.equal(await state("done"), "(0, 1)");
    const loaded = downloads;
    await stdin.fill("3 2 4\n6");
    await code.press("Control+Enter");
    assert.equal(await state("done"), "(1, 2)");
    assert.equal(downloads, loaded);
    await code.fill('print("hello",input())\nprint(1 / 0)');
    await stdin.fill("QueryMesh");
    await button("Run").click();
    assert.match(
      await state("error"),
      /hello QueryMesh[\s\S]*ZeroDivisionError/,
    );
    await button("Explain error").click();
    await button("Go to line 2").click();
    assert.match(
      await page.locator(".coachBody").innerText(),
      /divisor is zero/,
    );
    await button("Input & output").click();
    await code.fill("while True: pass");
    await button("Run").click();
    await state("running");
    assert.equal(
      await page
        .locator('iframe[title="Python sandbox"]')
        .getAttribute("sandbox"),
      "allow-scripts",
    );
    await button("Stop").click();
    await state("stopped");
    assert.equal(
      await page.locator('iframe[title="Python sandbox"]').count(),
      0,
    );
    await button("Run").click();
    assert.match(await state("error"), /5 seconds/);
    await button("Reset").click();
    assert.equal(await stdin.inputValue(), "2 7 11 15\n9");
    assert.match(await code.inputValue(), /def two_sum/);
    await button("Code assistant").click();
    await button("Tests").click();
    await page
      .locator(".coachTest")
      .filter({ hasText: "No pair" })
      .getByRole("button")
      .click();
    await button("Run").click();
    assert.equal(await state("done"), "None");
    await page.getByText("Test passed").waitFor();
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 780 });
      assert.ok(
        await page
          .locator(".pythonLab")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
    }
    await button("Run").click();
    await page.keyboard.press("Escape");
    await page.locator(".pythonLab").waitFor({ state: "hidden" });
    await page.goto(home + "?q=git+reset");
    await page.locator(".reader h2").waitFor();
    assert.equal(await button("Try in Python").count(), 0);
    console.log(
      "Verified Python playground with isolated Pyodide, custom input, retry, errors, stop, timeout and mobile layout",
    );
  } finally {
    await page.close();
  }
};
