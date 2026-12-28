const assert = require("node:assert/strict");
module.exports = async function testSync(browser) {
  const files = [];
  let count = 0;
  const driveScope = "https://www.googleapis.com/auth/drive.appdata";
  const site = process.env.SITE || "http://127.0.0.1:8080/";
  const pages = [];
  async function device(width) {
    const page = await browser.newPage({ viewport: { width, height: 840 } });
    pages.push(page);
    const state = { sub: "one", error: 0 };
    const allow = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Authorization,Content-Type",
    };
    await page.route("https://accounts.google.com/gsi/client", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: `window.google={accounts:{oauth2:{initTokenClient:({scope,callback})=>({requestAccessToken(){callback({access_token:scope.includes("drive.appdata")?"cloud-user-token":"profile-token",scope:window.deny?"openid profile":scope})}})}}};`,
      }),
    );
    await page.route(
      "https://openidconnect.googleapis.com/v1/userinfo",
      (route) =>
        route.fulfill({
          headers: allow,
          json: { name: "User " + state.sub, sub: state.sub },
        }),
    );
    await page.route(
      "https://www.googleapis.com/drive/v3/**",
      async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        const send = (json, status = 200) =>
          route.fulfill({ headers: allow, status, json });
        if (req.method() === "OPTIONS") return send({});
        assert.equal(req.headers().authorization, "Bearer cloud-user-token");
        if (state.error) return send({}, state.error);
        if (req.method() === "GET") {
          assert.equal(url.searchParams.get("spaces"), "appDataFolder");
          const q = url.searchParams.get("q");
          return send({
            files: files.filter((f) => q.includes("'" + f.name + "'")),
          });
        }
        if (req.method() === "POST") {
          const body = req.postDataJSON();
          assert.deepEqual(body.parents, ["appDataFolder"]);
          const id = "mock" + ++count;
          files.push({ ...body, id });
          return send({ id });
        }
        assert.equal(req.method(), "DELETE");
        const i = files.findIndex((f) => url.pathname.endsWith("/" + f.id));
        if (i !== -1) files.splice(i, 1);
        return route.fulfill({ headers: allow, status: 204 });
      },
    );
    await page.goto(site + "?q=git&result=remote", {
      waitUntil: "networkidle",
    });
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click({ timeout: 8000 });
    const see = (name) =>
      page
        .locator("dialog[open]")
        .getByText(name, { exact: true })
        .waitFor({ timeout: 10000 });
    const escape = () => page.keyboard.press("Escape");
    const include = () =>
      page
        .locator("dialog[open]")
        .getByLabel("Remember and sync my last 25 searches")
        .check();
    const logIn = async () => {
      await click("Sign in with Google");
      await click("Saved searches");
      await see("Enable cloud sync");
    };
    return { page, click, see, include, escape, logIn, state };
  }
  try {
    const a = await device(1280);
    await a.click("Saved searches");
    await a.click("Bookmark this search");
    await a.escape();
    await a.logIn();
    await a.click("Bookmark this result");
    a.state.sub = "other";
    await a.click("Enable cloud sync");
    await a.see("Choose the same Google account you used to sign in.");
    assert.equal(files.length, 0);
    a.state.sub = "one";
    await a.page.evaluate(() => (window.deny = true));
    await a.click("Enable cloud sync");
    await a.see(
      "Drive permission was not granted. Your changes stay on this device.",
    );
    await a.page.evaluate(() => (window.deny = false));
    await a.click("Enable cloud sync");
    await a.see("Synced");
    assert.equal(files.length, 1);
    assert.match(JSON.parse(files[0].description).href, /result=remote/);
    await a.include();
    await a.see("Synced");
    await a.escape();
    const search = a.page.getByRole("combobox");
    await search.fill("sql");
    await search.press("Enter");
    await a.page.locator("#hit-0").waitFor();
    await a.click("Saved searches");
    await a.see("Synced");
    assert.equal(files.length, 2);
    const b = await device(375);
    await b.logIn();
    await b.click("Enable cloud sync");
    await b.see("Synced");
    await b.see("Remove saved result");
    assert.equal(await b.page.getByRole("link", { name: "sql" }).count(), 0);
    await b.include();
    await b.see("Synced");
    await b.page.getByRole("link", { name: "sql", exact: true }).waitFor();
    assert.equal(
      await b.page
        .locator("dialog[open]")
        .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
      true,
    );
    await b.click("Clear history");
    await b.see("Synced");
    await b.click("Remove saved result");
    await b.see("Synced");
    assert.equal(files.length, 0);
    await a.click("Sync now");
    await a.see("Synced");
    assert.equal(files.length, 0);
    await a.page
      .locator("dialog[open] a")
      .first()
      .waitFor({ state: "detached", timeout: 5000 });
    a.state.error = 403;
    await a.click("Sync now");
    await a.see("Drive unavailable");
    a.state.error = 503;
    await a.click("Bookmark this search");
    await a.see("Sync paused");
    a.state.error = 401;
    await a.click("Sync now");
    await a.see("Reconnect");
    a.state.error = 0;
    await a.click("Reconnect Google");
    await a.see("Synced");
    assert.equal(files.length, 1);
    await a.escape();
    await a.click("Account for User one");
    await a.click("Sign out");
    await a.click("Saved searches");
    assert.equal(await a.page.getByRole("link", { name: "sql" }).count(), 0);
    await a.page.getByRole("link", { name: "git", exact: true }).waitFor();
    for (const p of pages)
      assert.doesNotMatch(
        await p.evaluate(() => JSON.stringify(localStorage)),
        /cloud-user-token|profile-token/,
      );
    console.log(
      "Two isolated browser sessions passed simulated Google Drive sync tests",
    );
  } finally {
    for (const p of pages) await p.close();
  }
};
