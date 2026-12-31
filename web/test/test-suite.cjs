const assert = require("node:assert/strict");
const path = require("node:path");
module.exports = async function checkCases(browser) {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 850 },
    reducedMotion: "reduce",
  });
  const home = process.env.SITE || "http://127.0.0.1:8080/";
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const code = page.getByLabel("Python code");
  const status = page.locator(".suiteTools [role=status]");
  const shot = async (name) => {
    if (process.env.CAPTURE_CASES)
      await page.screenshot({ path: "/tmp/" + name + "23.jpg" });
  };
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.route("https://accounts.google.com/**", (r) => r.abort());
    await page.route("https://cdn.jsdelivr.net/pyodide/v0.27.7/full/*", (r) =>
      r.fulfill({
        path: path.join(
          __dirname,
          "../node_modules/pyodide",
          path.basename(new URL(r.request().url()).pathname),
        ),
        headers: { "Access-Control-Allow-Origin": "*" },
      }),
    );
    await page.goto(home + "?q=two+sum");
    await click("Try in Python");
    const sample = await code.inputValue();
    await click("Code assistant");
    await click("Tests");
    assert.equal(await status.innerText(), "3 test cases");
    await click("+ Add test");
    await page.getByLabel("Test input").fill("2 3\n5");
    await page.getByLabel("Expected output").fill("wrong");
    await click("Add to tests");
    await click("Run all");
    await status
      .filter({ hasText: "3 passed · 1 failed" })
      .waitFor({ timeout: 125000 });
    assert.equal(
      await page
        .locator(".actualOutput")
        .innerText()
        .then((s) => s.trim()),
      "(0, 1)",
    );
    assert.equal(await code.inputValue(), sample);
    await click("First failure");
    assert.equal(
      await page.locator(".coachTest:focus strong").innerText(),
      "Custom 1",
    );
    await shot("batch");
    await click("Remove Custom 1");
    assert.equal(await status.innerText(), "3 test cases");
    await click("Input & output");
    assert.equal(
      await page.getByLabel("Input One line per input()").inputValue(),
      "2 7 11 15\n9",
    );
    await click("Code assistant");
    await click("Tests");
    await code.fill('print("changed")');
    await click("Run all");
    await click("Stop tests");
    await page.locator('[data-verdict="stopped"]').first().waitFor();
    assert.equal(
      await page.locator('iframe[title="Python sandbox"]').count(),
      0,
    );
    await code.fill(sample);
    assert.equal(await page.locator("[data-verdict]").count(), 0);
    await page.setViewportSize({ width: 320, height: 760 });
    await click("+ Add test");
    assert.ok(
      await page
        .getByRole("button", { name: "Run all", exact: true })
        .isDisabled(),
    );
    await shot("custom");
    assert.ok(
      await page
        .locator(".coachBody")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    );
    await click("Cancel new test");
    await click("Run all");
    await page.keyboard.press("Escape");
    await page.locator(".pythonLab").waitFor({ state: "hidden" });
    assert.equal(
      await page.locator('iframe[title="Python sandbox"]').count(),
      0,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Batch results, custom input, editor preservation, cancellation and mobile controls passed",
    );
  } finally {
    await page.close();
  }
};
