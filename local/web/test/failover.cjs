// Run from QueryMesh with python on PATH. The test owns its temporary data and subprocesses.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const { once } = require("node:events");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const python = process.env.PYTHON || "python";
const store = mkdtempSync(join(tmpdir(), "querymesh-test-"));
const args = ["-m", "engine", "--store", store];
const port = Number(
  execFileSync(python, [
    "-c",
    "from tools.ports import free_range; print(free_range(4))",
  ]),
);
const server = "http://127.0.0.1:";
const parts = [];
async function stop(p) {
  if (p && p.exitCode === null && p.signalCode === null) {
    const done = once(p, "exit");
    p.kill();
    await done;
  }
}
async function start(i) {
  const p = spawn(
    python,
    [
      ...args,
      ...(i === 3
        ? ["demo", "--connect", "--port", String(port + 3)]
        : ["worker", String(i)]),
      "--base-port",
      String(port),
    ],
    { stdio: "inherit" },
  );
  parts[i] = p;
  for (let n = 0; n < 240; n++) {
    if (p.exitCode !== null) break;
    try {
      if (
        (await fetch(server + (port + i) + (i === 3 ? "/health" : "/ready"))).ok
      )
        return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Server not ready");
}
(async () => {
  let browser;
  try {
    execFileSync(python, [...args, "index"]);
    await Promise.all([0, 1, 2, 3].map(start));
    browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
      args: ["--disable-gpu"],
    });
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(6000);
    const url =
      server + (port + 3) + "/?q=How+do+I+stop+waiting+for+a+slow+coroutine%3F";
    await page.goto(url);
    await page.locator("article h2").waitFor();
    const title = await page.locator("article h2").innerText();
    assert.match(title, /slow coroutine/);
    await stop(parts[1]);
    await page.reload();
    const banner = page.locator("main").getByRole("alert");
    await banner.waitFor();
    assert.match(await banner.innerText(), /Responded 0, 2 .*Missing 1/);
    await start(1);
    await banner.getByRole("button").click();
    await page.locator("article h2").waitFor();
    assert.equal(await banner.count(), 0);
    assert.equal(await page.locator("article h2").innerText(), title);
    await Promise.all(parts.slice(0, 3).map(stop));
    await page.reload();
    await banner.waitFor();
    assert.match(await banner.innerText(), /No workers answered/);
    console.log(
      "Verified full results, missing shard 1, recovery, and all workers offline",
    );
  } finally {
    await browser?.close();
    await Promise.all(parts.map(stop));
    rmSync(store, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
