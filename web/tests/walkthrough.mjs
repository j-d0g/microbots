import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

await page.goto("http://localhost:3001");
await page.waitForTimeout(1000);

const skip = page.getByTestId("skip-onboarding");
if (await skip.isVisible()) await skip.click();
await page.waitForTimeout(2500);
await page.screenshot({ path: "tests/walkthrough-shots/11-graph-after-fix.png" });

const chatBtn = page.getByRole("button", { name: /chat mode/i });
if (await chatBtn.isVisible()) await chatBtn.click();
await page.waitForTimeout(1000);
await page.screenshot({ path: "tests/walkthrough-shots/12-chat-suggestions.png" });

const tabs = ["integrations", "memory", "workflows", "skills", "wiki"];
for (const t of tabs) {
  const tab = page.getByRole("tab", { name: new RegExp(t, "i") });
  if (await tab.isVisible()) {
    await tab.click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `tests/walkthrough-shots/13-tab-${t}.png` });
  }
}

await browser.close();
console.log("done");
