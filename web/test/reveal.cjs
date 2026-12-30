const assert = require("node:assert/strict");

module.exports = async function checkReveal(browser) {
  const home = process.env.SITE || "http://127.0.0.1:8080/";
  // Hold the animation at known times before hydration, independent of network
  // speed. Check both the desktop and portrait crops of the same SVG.
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  try {
    await page.route("**/*.js", (r) => r.abort());
    await page.route(home, async (r) => {
      const response = await r.fetch();
      const body = (await response.text()).replace(
        "</head>",
        "<style>.logoReveal,.logoReveal *{animation-play-state:paused!important}</style></head>",
      );
      await r.fulfill({ response, body });
    });
    await page.goto(home);
    const reveal = page.locator(".logoReveal");
    assert.equal(await reveal.getAttribute("aria-hidden"), "true");
    assert.equal(
      await reveal.evaluate((e) => getComputedStyle(e).pointerEvents),
      "none",
    );
    assert.equal(
      await reveal.locator("mask image").getAttribute("href"),
      "/querymesh.svg",
    );
    for (const [width, height] of [
      [1366, 768],
      [375, 812],
    ]) {
      await page.setViewportSize({ width, height });
      const frame = async (fraction) =>
        reveal.evaluate((svg, t) => {
          for (const a of svg.getAnimations({ subtree: true })) {
            a.currentTime = a.effect.getTiming().duration * t;
          }
          const img = svg.querySelector(".logoMetal");
          const m = img.getScreenCTM();
          const centre = new DOMPoint(0, 0).matrixTransform(m);
          return {
            x: centre.x,
            y: centre.y,
            scale: m.a,
            opacity: Number(getComputedStyle(img).opacity),
          };
        }, fraction);
      const mark = await frame(0.28);
      const cutout = await frame(0.72);
      for (const point of [mark, cutout]) {
        assert.ok(
          Math.abs(point.x - width / 2) < 1 &&
            Math.abs(point.y - height / 2) < 1,
          "centred logo",
        );
      }
      assert.ok(
        mark.opacity > 0.95 &&
          cutout.opacity < 0.05 &&
          cutout.scale > mark.scale * 2,
      );
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await reveal.isVisible(), false);
  } finally {
    await page.close();
  }
  const live = await browser.newPage({ reducedMotion: "no-preference" });
  try {
    await live.route("https://accounts.google.com/**", (r) => r.abort());
    await live.goto(home);
    await live
      .locator(".logoReveal")
      .waitFor({ state: "detached", timeout: 12000 });
    const input = live.getByRole("combobox");
    await input.fill("two sum");
    await input.press("Enter");
    await live.locator(".reader").waitFor();
    await live.getByLabel("QueryMesh home").click();
    await live.locator(".answerPreview").waitFor();
    assert.equal(await live.locator(".logoReveal").count(), 0);
  } finally {
    await live.close();
  }
  console.log(
    "Logo cutout, centred zoom, reduced motion, cleanup and search navigation passed",
  );
};
