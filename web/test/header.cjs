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
          .locator("header")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        "Header overflow at " + width,
      );
      if (process.env.CAPTURE_HEADER && [1440, 375].includes(width))
        await test.screenshot({
          path: "/tmp/header-" + width + ".png",
          clip: { x: 0, y: 0, width, height: 110 },
        });
    }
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
