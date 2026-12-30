const assert = require("node:assert/strict");
module.exports = async function checkAutocomplete(browser) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const requests = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (["/api/search", "/api/docs"].includes(url.pathname))
      requests.push(url.pathname);
  });
  page.setDefaultTimeout(15000);
  try {
    await page.goto(process.env.SITE || "http://127.0.0.1:8080/", {
      waitUntil: "networkidle",
    });
    const input = page.getByRole("combobox");
    const option = (name) => page.getByRole("option", { name, exact: true });
    const options = page.getByRole("option");
    await input.fill("py dup");
    await option("Remove duplicates while preserving input order").waitFor();
    await input.fill("js dup");
    await option("Remove duplicates from a JavaScript array").waitFor();
    assert.equal(
      await option("Remove duplicates while preserving input order").count(),
      0,
    );
    await input.fill("git stahs");
    await option("git stash").waitFor();
    const announcement = page
      .getByRole("status")
      .filter({ hasText: "Use arrow keys" });
    assert.match(await announcement.textContent(), /^1 suggestion\./);
    await input.press("ArrowDown");
    assert.equal(await input.getAttribute("aria-activedescendant"), "choice-0");
    await input.press("Tab");
    assert.equal(await input.inputValue(), "git stash");
    assert.equal(await input.getAttribute("aria-expanded"), "false");
    assert.equal(new URL(page.url()).search, "");
    await input.fill("git re");
    assert.match(await announcement.textContent(), /^[2-5] suggestions\./);
    await input.press("ArrowUp");
    assert.equal(
      await input.getAttribute("aria-activedescendant"),
      "choice-" + ((await options.count()) - 1),
    );
    await input.press("ArrowDown");
    assert.equal(await input.getAttribute("aria-activedescendant"), "choice-0");
    await input.press("Escape");
    assert.equal(await input.inputValue(), "git re");
    assert.equal(await input.getAttribute("aria-expanded"), "false");
    await input.fill("s3 upload file");
    await option("s3 PutObject").waitFor();
    await input.fill("react usesttae");
    await option("React useState").waitFor();
    assert.equal(await option("s3 PutObject").count(), 0);
    assert.deepEqual(requests, []);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 780 });
      const box = await page.getByRole("listbox").boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width);
    }
    await input.press("ArrowDown");
    await input.press("Enter");
    await page
      .getByRole("heading", { name: "React · useState", exact: true })
      .waitFor();
    assert.deepEqual(requests, ["/api/docs"]);
    await input.fill("SQL second salary");
    await option("Find the second highest distinct salary in SQL").click();
    await page
      .getByRole("heading", {
        name: "Find the second highest distinct salary in SQL",
        exact: true,
      })
      .waitFor();
    assert.equal(await input.getAttribute("aria-expanded"), "false");
    assert.deepEqual(requests, ["/api/docs"]);
    console.log(
      "Autocomplete passed on mobile and desktop, including private typing, keyboard navigation and query submission",
    );
  } finally {
    await page.close();
  }
};
