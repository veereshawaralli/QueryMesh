const assert = require("node:assert/strict");
// Keep account tests independent of network access or real credentials.
module.exports = async function checkHeader(browser) {
  const test = await browser.newPage();
  try {
    await test.route("https://accounts.google.com/gsi/client", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: 'window.google={accounts:{oauth2:{initTokenClient:({callback})=>({requestAccessToken(){callback({access_token:"test-token"})}})}}};',
      }),
    );
    await test.route(
      "https://openidconnect.googleapis.com/v1/userinfo",
      (route) =>
        route.fulfill({
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Authorization",
          },
          json: { name: "Test User", sub: "example" },
        }),
    );
    await test.goto(process.env.SITE || "http://127.0.0.1:8080/", {
      waitUntil: "networkidle",
    });
    const button = test.getByRole("button", {
      name: "Sign in with Google",
      exact: true,
    });
    await button.waitFor();
    const appearance = () =>
      test.locator(".app").evaluate((el) => ({
        scheme: getComputedStyle(el).colorScheme,
        background: getComputedStyle(el).backgroundImage,
        planet: getComputedStyle(el.querySelector(".orbit")).backgroundImage,
        stars: !!el.querySelector(".nightSky"),
        title: getComputedStyle(el.querySelector("h1 span")).backgroundImage,
      }));
    const night = await appearance();
    assert.equal(night.stars, true);
    assert.match(night.planet, /orbit-night\.webp/);
    const frame = () => test.locator(".orbit").evaluate((el) => el.toDataURL());
    async function checkMotion(reduced) {
      await test.emulateMedia({
        reducedMotion: reduced ? "reduce" : "no-preference",
      });
      await test.waitForTimeout(130);
      const before = await frame();
      await test.waitForTimeout(200);
      assert.equal(
        before === (await frame()),
        reduced,
        "Cosmic Orbit motion preference",
      );
    }
    await checkMotion(false);
    await checkMotion(true);
    assert.match(night.title, /gradient/);
    for (const width of [1440, 961, 801, 701, 621, 500, 390, 375, 320]) {
      await test.setViewportSize({ width, height: 800 });
      assert.ok(
        await test
          .locator(".app")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "Night layout overflow at " + width,
      );
    }
    await test.getByLabel("Use light theme").click();
    const day = await appearance();
    assert.equal(day.scheme, "light");
    assert.equal(day.stars, false);
    assert.notEqual(day.title, night.title);
    assert.notEqual(day.background, night.background);
    assert.match(day.planet, /orbit-day\.webp/);
    await checkMotion(true);
    await checkMotion(false);
    for (const width of [1440, 961, 801, 701, 621, 500, 390, 375, 320]) {
      await test.setViewportSize({ width, height: 800 });
      const rect = await button.boundingBox();
      assert.ok(
        rect &&
          rect.y < 100 &&
          rect.x + rect.width <= width &&
          rect.x > width / 2,
        "Google button in header at " + width,
      );
      assert.ok(
        await test
          .locator("header.nav")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "Header overflow at " + width,
      );
      if (process.env.CAPTURE_HEADER && [1440, 375].includes(width))
        await test.screenshot({
          path: "/tmp/header-" + width + ".png",
          clip: { x: 0, y: 0, width, height: 110 },
        });
    }
    await test.reload({ waitUntil: "networkidle" });
    await test.getByLabel("Use dark theme").waitFor();
    assert.deepEqual(await appearance(), day);
    await test.getByLabel("Use dark theme").click();
    assert.deepEqual(await appearance(), night);
    assert.equal(await test.locator("dialog[open]").count(), 0);
    await button.click();
    await test.getByRole("button", { name: "Account for Test User" }).click();
    await test.getByText("Sign out", { exact: true }).click();
    await button.waitFor();
    await test
      .getByRole("button", { name: "Saved searches", exact: true })
      .click();
    assert.equal(await test.locator("dialog[open] .googleSignIn").count(), 0);
    console.log("Account and header tests passed at nine widths");
  } finally {
    await test.close();
  }
};
