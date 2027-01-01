// Evaluate the shipped All search end-to-end, using the real MiniLM worker and
// local reference services. No accounts, external search or recorded responses.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const judgments = require("./relevance.json");
const guides = require("../app/snapshot.json").docs;
const titles = new Map(guides.map((d) => [d.id, d.title]));
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ["--no-sandbox"],
  });
  try {
    const p = await browser.newPage({ reducedMotion: "reduce" });
    await p.route("https://accounts.google.com/**", (r) => r.abort());
    await p.goto(process.env.SITE || "http://127.0.0.1:8080/");
    const button = (name) => p.getByRole("button", { name, exact: true });
    await button("All").click();
    const input = p.getByRole("combobox");
    for (const [split, questions] of Object.entries(judgments)) {
      if (process.env.SPLIT && split !== process.env.SPLIT) continue;
      const rows = [];
      for (const [query, ...expected] of questions) {
        const targets = expected.map((id) => titles.get(id) || id);
        await input.fill(query);
        await input.press("Enter");
        await p
          .getByRole("heading", {
            name: "Search results for " + query,
            exact: true,
          })
          .waitFor();
        await p
          .locator(".routeLabel")
          .filter({ hasText: "3 of 3 searched" })
          .waitFor({ timeout: 18000 });
        assert.equal(
          await p.locator(".warning").count(),
          0,
          query + " has a fallback",
        );
        const url = new URL(p.url());
        assert.equal(url.searchParams.get("mode"), "hybrid");
        assert.equal(url.searchParams.get("scope"), "all");
        const results = await p
          .locator(".list li button")
          .evaluateAll((es) => es.map((e) => e.title));
        const ranks = targets.map((t) => results.indexOf(t) + 1);
        const first = Math.min(...ranks.filter(Boolean), Infinity);
        const row = {
          query,
          targets,
          results,
          ranks,
          top: first === 1 ? 1 : 0,
          rr: 1 / first,
          recall: ranks.filter(Boolean).length / ranks.length,
        };
        console.log(JSON.stringify({ split, ...row }));
        rows.push(row);
      }
      const avg = (k) =>
        +(rows.reduce((a, r) => a + r[k], 0) / rows.length).toFixed(4);
      console.error({
        split,
        n: rows.length,
        top1: rows.filter((r) => r.top).length,
        mrr8: avg("rr"),
        recall8: avg("recall"),
      });
    }
  } finally {
    await browser.close();
  }
})();
