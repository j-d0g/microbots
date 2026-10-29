import { chromium } from "@playwright/test";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
await page.screenshot({ path: "docs/screens/01-mission-control.png" });

// start a hello run, wait for the ask to appear
await page.evaluate(() => fetch("/api/microbots/hello/run", { method: "POST" }));
await page.waitForTimeout(22000);
await page.screenshot({ path: "docs/screens/02-hello-asking.png" });

// answer it, wait for the report
const tasks = await page.evaluate(async () => {
  const s = await (await fetch("/api/state")).json();
  return s.tasks.filter((t) => t.status === "waiting" && t.ask);
});
if (tasks.length) {
  await page.evaluate(async (token) => {
    await fetch("/api/answer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, answer: "English" }),
    });
  }, tasks[0].ask.token);
  await page.waitForTimeout(15000);
}
await page.screenshot({ path: "docs/screens/03-hello-reported.png" });
console.log("errors:", errors.length ? errors : "none");
await browser.close();
