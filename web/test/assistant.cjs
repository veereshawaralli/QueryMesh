const assert = require("node:assert/strict");
module.exports = async function assistant(browser) {
  const page = await browser.newPage({
    viewport: { width: 1240, height: 850 },
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  const home = process.env.SITE || "http://127.0.0.1:8080/";
  const button = (name) => page.getByRole("button", { name, exact: true });
  const shot = async (name) => {
    if (process.env.CAPTURE_ASSISTANT)
      await page.screenshot({ path: "/tmp/" + name + "21.jpg" });
  };
  const code = page.getByLabel("Python code");
  const details = page.locator(".coachBody");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.route("https://accounts.google.com/**", (r) => r.abort());
    await page.addInitScript(() =>
      Object.defineProperty(window, "LanguageModel", {
        value: undefined,
        configurable: true,
      }),
    );
    await page.goto(home + "?q=two+sum");
    await button("Use light theme").waitFor();
    await button("Try in Python").click();
    await button("Code assistant").click();
    await button("Explain").waitFor();
    await shot("explain");
    await page
      .locator(".lineHint")
      .filter({ hasText: "earlier number" })
      .click();
    assert.equal(
      await code.evaluate((e) =>
        e.value.slice(e.selectionStart, e.selectionEnd).trim(),
      ),
      "if target - x in seen:",
    );
    await button("Complexity").click();
    assert.match(await details.innerText(), /O\(n\) average/);
    await shot("cost");
    await button("Optimize").click();
    assert.match(await details.innerText(), /complement/);
    await button("Tests").click();
    await page
      .locator(".coachTest")
      .filter({ hasText: "Duplicates" })
      .getByRole("button")
      .click();
    assert.equal(
      await page.getByLabel("Input One line per input()").inputValue(),
      "3 3\n6",
    );
    await button("Reset").click();
    await button("Code assistant").click();
    await page
      .getByLabel("Search Python guides")
      .fill("binary search for a target in a sorted array");
    await button("Match").click();
    await page.locator(".reviewAnswer").waitFor({ timeout: 65000 });
    assert.match(await details.innerText(), /Binary search/);
    await code.fill("if x\n    print(x)");
    await button("Errors").click();
    assert.match(await details.innerText(), /Possible syntax error/);
    assert.equal(await page.locator(".reviewAnswer").count(), 0);
    await code.fill(
      "for i in range(n):\n    for j in range(n):\n        print(i, j)",
    );
    await button("Complexity").click();
    assert.match(await details.innerText(), /Nested loops/);
    assert.doesNotMatch(await details.innerText(), /complement/);
    await button("Reset").click();
    await button("Close playground").click();
    await button("Use light theme").click();
    await button("Try in Python").click();
    await button("Code assistant").click();
    await button("Tests").click();
    for (const width of [375, 320, 768]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(
        await page
          .locator(".pythonLab")
          .evaluate((el) => el.scrollWidth <= el.clientWidth),
      );
      await shot("mobile" + width);
    }
    await button("Close playground").click();
    // Exercise native model integration without downloading a browser model in CI.
    await page.evaluate(() =>
      Object.defineProperty(window, "LanguageModel", {
        value: {
          availability: async () => "available",
          create: async () => ({
            prompt: async (text) =>
              text.includes("two_sum") && text.includes("Explain each")
                ? "Local test review"
                : "missing context",
            destroy: () => {
              window.disposed = true;
            },
          }),
        },
      }),
    );
    await button("Try in Python").click();
    await button("Code assistant").click();
    await button("Ask AI").click();
    await page.getByText("Local test review").waitFor();
    assert.ok(await page.evaluate(() => window.disposed));
    assert.deepEqual(errors, []);
    console.log(
      "Code assistant checks passed, including night default, edited code, MiniLM retrieval and simulated language model",
    );
  } finally {
    await page.close();
  }
};
