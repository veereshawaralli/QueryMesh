const assert = require("node:assert/strict");
module.exports = async function checkAuto(browser) {
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 390, height: 820 },
  });
  const calls = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (["/api/search", "/api/docs"].includes(url.pathname))
      calls.push(url.pathname);
  });
  page.setDefaultTimeout(25000);
  try {
    await page.goto(process.env.SITE || "http://127.0.0.1:8080/", {
      waitUntil: "networkidle",
    });
    const input = page.getByRole("combobox");
    const tab = (name) => page.getByRole("button", { name, exact: true });
    const result = page.locator(".reader h2");
    const search = async (q) => {
      await input.fill(q);
      await input.press("Enter");
      await page.locator(".reader h2,.resultDetail .empty b").first().waitFor();
    };
    for (const [q, route, title] of [
      ["React useState", "Tech docs", /React · useState/],
      ["Upload file to S3", "AWS reference", /s3 · PutObject/],
      ["Python async timeout", "Coding guides", /async|timeout/i],
      [
        "merge two dictionaries in Python",
        "Coding guides",
        /Merge two Python dictionaries/,
      ],
      ["SQL second highest salary", "Coding guides", /second highest/],
      ["debounce search input", "Coding guides", /Debounce/],
      ["how to design a rate limiter", "Coding guides", /rate limiter/],
      ["GraphQL cursor pagination", "Coding guides", /GraphQL/],
      [
        "How do I roll back a database migration?",
        "Coding guides",
        /migration/,
      ],
      ["Reverse linked list", "Coding guides", /singly linked list/],
    ]) {
      await search(q);
      assert.equal(await tab("Auto").getAttribute("aria-pressed"), "true");
      assert.ok(
        (await page.locator(".routeLabel").innerText()).includes(route),
      );
      assert.match(await result.innerText(), title);
      assert.equal(
        await page.locator(".warning").count(),
        0,
        "Unexpected fallback for " + q,
      );
      assert.equal(new URL(page.url()).searchParams.get("scope"), "auto");
    }
    await tab("View source").click();
    assert.match(
      await page.locator("dialog[open] code").innerText(),
      /return prev/,
    );
    await page.keyboard.press("Escape");
    await search("GraphQL subscriptions");
    assert.match(await page.locator(".empty b").innerText(), /GraphQL/);
    assert.equal(await result.count(), 0);
    await page.goBack();
    await result.waitFor();
    assert.match(await result.innerText(), /singly linked list/);
    await tab("Docs").click();
    await page.getByText("Browse all 100 coding guides").click();
    await page
      .getByText("Data structures & algorithms", { exact: false })
      .click();
    await tab("Solve Two Sum with a hash map").click();
    await result.waitFor();
    assert.match(await result.innerText(), /Two Sum/);
    assert.equal(new URL(page.url()).searchParams.get("result"), "two-sum");
    await tab("Auto").click();
    await input.fill("React useState");
    await tab("Coding guides").click();
    assert.equal(await input.inputValue(), "React useState");
    await search("React useState");
    assert.equal(
      await tab("Coding guides").getAttribute("aria-pressed"),
      "true",
    );
    assert.deepEqual(calls, ["/api/docs", "/api/search"]);
    console.log(
      "Auto routing, scoped requests, unsupported queries, source reading and manual override passed",
    );
  } finally {
    await page.close();
  }
};
