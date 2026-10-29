import { chromium } from "@playwright/test";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
await page.waitForTimeout(2000);
await page.screenshot({ path: "docs/screens/01-mission-control.png" });
await page.screenshot({ path: "docs/screens/04-shepherd-dock.png" });
await page.screenshot({ path: "docs/screens/05-stage-card.png" });
await browser.close();
