const assert = require("node:assert/strict");
const path = require("node:path");

module.exports = async function practice(browser) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const base = process.env.SITE || "http://127.0.0.1:8080/";
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const editor = page.getByLabel("Python 3", { exact: true });
  const status = page.locator(".practiceCheck [role=status]");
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
    await page.goto(base + "?practice=1");
    await page.getByText("0 of 6 solved").waitFor();
    for (const level of ["Hard", "Medium", "Easy"]) {
      await click(level);
      assert.equal(await page.locator(".challengeRow").count(), 2);
      assert.equal(
        await page
          .locator('.challengeRow [data-level="' + level + '"]')
          .count(),
        2,
      );
    }
    const first = page.getByText("Count distinct values", { exact: true });
    await first.click();
    await page.getByText("Show hint").click();
    await page.getByText(/A set contains/).waitFor();
    const wrong = "def solve(nums):\n    return 0";
    await editor.fill(wrong);
    await page.getByRole("timer").filter({ hasNotText: "00:00" }).waitFor();
    await click("Check solution");
    await page.getByText(/Wrong answer/).waitFor({ timeout: 120000 });
    assert.match(
      await page.locator(".practiceFailure pre").innerText(),
      /Expected 3\s+Received 0/,
    );
    await click("Close practice");
    await page.locator(".practice[open]").waitFor({ state: "detached" });
    await click("Interview practice");
    await page.getByText("0 of 6 solved").waitFor();
    await first.click();
    assert.equal(await editor.inputValue(), wrong);
    assert.ok(!(await page.getByRole("timer").innerText()).includes("00:00"));
    await editor.fill("def solve(nums):\n    return len(set(nums))");
    assert.equal(await page.locator(".practiceFailure").count(), 0);
    await editor.press("Control+Enter");
    await status
      .filter({ hasText: "Solved · 5 of 5 passed" })
      .waitFor({ timeout: 120000 });
    await click("View challenges");
    await page.getByText("1 of 6 solved").waitFor();
    const best = await page.locator(".bestTime").innerText();
    assert.notEqual(best, "Best 00:00");
    await page.reload();
    await click("Use light theme");
    await page.setViewportSize({ width: 320, height: 610 });
    await click("Interview practice");
    await page.getByText("1 of 6 solved").waitFor();
    assert.equal(await page.locator(".bestTime").innerText(), best);
    await page.getByText("Smallest covering window").click();
    await editor.waitFor();
    assert.ok(
      await page
        .locator(".practice")
        .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
    );
    await click("Check solution");
    await click("Stop");
    await status.filter({ hasText: "Stopped" }).waitFor();
    await click("Check solution");
    await page.keyboard.press("Escape");
    await page.locator(".practiceRoom").waitFor({ state: "detached" });
    assert.equal(
      await page.locator('iframe[title="Python sandbox"]').count(),
      0,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Interview practice passed including timing, grading, storage, draft recovery, mobile and cancellation",
    );
  } finally {
    await page.close();
  }
};
