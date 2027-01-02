const assert = require("node:assert/strict");
module.exports = async function checkUnified(browser) {
  const page = await browser.newPage({
    reducedMotion: "reduce",
    viewport: { width: 1340, height: 850 },
  });
  const home = process.env.SITE || "http://127.0.0.1:8080/";
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const input = page.getByRole("combobox");
  const label = page.locator(".routeLabel");
  const row = (name) =>
    page
      .locator(".list li button")
      .filter({ has: page.getByText(name, { exact: true }) })
      .first();
  const title = page.locator(".reader h2");
  const calls = [],
    errors = [];
  page.setDefaultTimeout(18000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    let u = new URL(r.url());
    if (["/api/docs", "/api/search"].includes(u.pathname))
      calls.push(u.pathname);
  });
  const sizes = async (name) => {
    for (const width of [1340, 1024, 820, 768, 500, 390, 320]) {
      await page.setViewportSize({ width, height: 820 });
      const box = await page.locator(".scope").evaluate((el) => {
        const buttons = Array.from(el.querySelectorAll("button")).map((b) =>
          b.getBoundingClientRect(),
        );
        return [
          buttons[0].left,
          buttons.at(-1).right,
          document.documentElement.scrollWidth,
        ];
      });
      assert.ok(
        box[0] >= 0 && box[1] <= width + 1 && box[2] <= width + 1,
        name + width + JSON.stringify(box),
      );
      if (process.env.CAPTURE_ALL && [1340, 320].includes(width))
        await page.screenshot({ path: "/tmp/" + name + width + ".jpg" });
    }
  };
  try {
    await page.route("https://accounts.google.com/**", (r) => r.abort());
    await page.goto(home + "?scope=all");
    await page
      .locator(".scope button[aria-pressed=true]")
      .filter({ hasText: "All" })
      .waitFor();
    await sizes("allhome");
    await input.fill("Python S3 csv.DictReader");
    assert.deepEqual(calls, []);
    await input.press("Enter");
    await label.filter({ hasText: "3 of 3 searched" }).waitFor();
    assert.deepEqual(calls.sort(), ["/api/docs", "/api/search"]);
    assert.equal(new URL(page.url()).searchParams.get("scope"), "all");
    for (const name of ["Coding guides", "Tech docs", "AWS reference"])
      await row(name).waitFor();
    await sizes("allhits");
    await row("Tech docs").click();
    assert.match(
      await page.locator(".reader a").getAttribute("href"),
      /^https:\/\/docs.python.org/,
    );
    assert.equal(await page.locator(".summary").count(), 0);
    await row("AWS reference").click();
    await click("View source");
    assert.match(
      await page.locator("dialog[open] a").getAttribute("href"),
      /botocore/,
    );
    await page.keyboard.press("Escape");
    await row("Coding guides").click();
    await click("View source");
    assert.match(
      await page.locator("dialog[open] code").innerText(),
      /DictReader/,
    );
    await page.keyboard.press("Escape");
    const url = page.url();
    assert.equal(new URL(url).searchParams.get("result"), "csv");
    await page.reload();
    await title.waitFor();
    assert.match(await title.innerText(), /CSV/);
    await page.setViewportSize({ width: 1100, height: 825 });
    await click("Coding guides");
    await page.getByText(/Browser index/).waitFor();
    assert.equal(new URL(page.url()).searchParams.has("scope"), false);
    await page.route("**/api/docs?*", (r) => r.abort());
    await click("All");
    await page.getByText(/Tech docs unavailable/).waitFor();
    await row("Coding guides").waitFor();
    await row("AWS reference").waitFor();
    assert.equal(await row("Tech docs").count(), 0);
    await page.unroute("**/api/docs?*");
    await click("Retry");
    await label.filter({ hasText: "3 of 3 searched" }).waitFor();
    await row("Tech docs").waitFor();
    await page.goto(home + "?q=S3+GetObject&scope=all&mode=hybrid");
    await title.waitFor({ timeout: 30000 });
    assert.equal(await title.innerText(), "s3 · GetObject");
    for (const [query, expected] of [
      ["React use effect", "React · useEffect"],
      ["Python docs asyncio.wait_for", "Python · asyncio.wait_for"],
    ]) {
      await input.fill(query);
      await input.press("Enter");
      await title.filter({ hasText: expected }).waitFor();
      assert.equal(await title.innerText(), expected);
    }
    await page.locator(".reader .explain summary").click();
    await page.getByText(/You asked for documentation/).waitFor();
    await input.fill("How to read a CSV from S3 in Python");
    await input.press("Enter");
    await page.getByText("From 2 sources").waitFor({ timeout: 30000 });
    const quotes = page.locator(".summary > p");
    assert.equal(await quotes.count(), 2);
    for (const n of [0, 1]) {
      const passage = await quotes
        .nth(n)
        .evaluate((el) => el.firstChild.textContent.trim());
      await quotes.nth(n).getByRole("button").click();
      await page
        .locator("dialog[open]")
        .getByText(passage, { exact: false })
        .first()
        .waitFor();
      await page.keyboard.press("Escape");
    }
    assert.deepEqual(errors, []);
    console.log(
      "Unified search passed mixed results, reader actions, mobile, share links, source loss and retry",
    );
  } catch (e) {
    console.error((await page.locator("body").innerText()).slice(0, 620));
    throw e;
  } finally {
    await page.close();
  }
};
