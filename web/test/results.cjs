const assert = require("node:assert/strict");

// Check the same long question from the homepage on desktop and mobile.
module.exports = async function checkResults(page) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const input = page.getByRole("combobox");
  const question = await input.inputValue();
  assert.match(question, /CSV rows/);
  await page.locator(".summary > p button").waitFor();
  assert.equal(await page.locator(".vortex").count(), 0);
  assert.equal(await page.locator(".queryMirror").innerText(), question);
  const excerpt = await page.locator(".summary > p").innerText();
  assert.ok(
    !(await page.locator(".reader").innerText()).includes(
      excerpt.split(". ")[0],
    ),
  );
  for (const width of [1440, 1024, 800, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "page overflow at " + width,
    );
    const list = await page.locator(".list").boundingBox();
    const answer = await page.locator(".summary").boundingBox();
    const query = await page.locator(".queryMirror").boundingBox();
    assert.ok(
      width > 800
        ? list.x >= answer.x + answer.width
        : list.y + list.height <= answer.y,
      "results position at " + width,
    );
    if (width === 390)
      assert.ok(query.height > 30, "the question wraps on phones");
  }
  await button("Use light theme").click();
  assert.match(
    await page
      .locator(".orbit")
      .evaluate((el) => getComputedStyle(el).backgroundImage),
    /orbit-day\.webp/,
  );
  await button("Use dark theme").click();
  assert.match(
    await page
      .locator(".orbit")
      .evaluate((el) => getComputedStyle(el).backgroundImage),
    /orbit-night\.webp/,
  );
  await button("Save source").click();
  await button("Unsave source").click();
  await input.click();
  assert.equal(await input.inputValue(), question);
  await button("Clear query").click();
  await page.getByRole("option").first().waitFor();
  await input.press("Escape");
  await page.setViewportSize({ width: 1280, height: 720 });
  console.log(
    "Responsive search results, wrapped question, orbit themes and source bookmarks passed",
  );
};
