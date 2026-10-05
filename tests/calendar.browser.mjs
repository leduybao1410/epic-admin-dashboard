import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "@playwright/test";

// Isolated component fixture: no auth bypass, WordPress requests, or business mutations.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = await mkdtemp(join(tmpdir(), "epic-calendar-"));
await build({ stdin: { contents: `import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DatePicker } from './src/components/date-picker';
function Fixture() {
 const [from,setFrom] = useState('2026-10-01'); const [to,setTo] = useState('2026-10-05');
 return <main className="content"><div className="page-heading"><div><div className="eyebrow">EPIC · Trung tâm vận hành</div><h1>Kỳ báo cáo</h1><p>Chọn ngày để xem hoạt động kinh doanh.</p></div></div><section className="overview-period card"><form className="period-custom" onSubmit={e=>e.preventDefault()}><label htmlFor="from">Từ ngày</label><DatePicker id="from" label="Từ ngày" value={from} max={to} onChange={setFrom}/><label htmlFor="to">Đến ngày</label><DatePicker id="to" label="Đến ngày" value={to} min={from} onChange={setTo}/><button type="submit" className="quiet-button">Cập nhật</button></form></section></main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);`, resolveDir: root, loader: "tsx" }, outfile: join(output, "fixture.js"), bundle: true, format: "esm", platform: "browser", jsx: "automatic" });
const styles = (await readdir(join(root, ".next/static"), { recursive: true })).filter((path) => path.endsWith(".css"));
const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EPIC calendar preview</title>${styles.map((path) => `<link rel="stylesheet" href="/_next/static/${path}">`).join("")}<body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>`;
const server = createServer(async (req, res) => {
 try {
  if (req.url === "/") { res.setHeader("Content-Type", "text/html"); res.end(html); return; }
  const url = req.url.split("?")[0];
  const path = url.startsWith("/_next/static/") ? join(root, ".next/static", url.slice(14)) : join(output, url.slice(1));
  res.setHeader("Content-Type", url.endsWith(".js") ? "text/javascript" : url.endsWith(".css") ? "text/css" : "application/octet-stream");
  res.end(await readFile(path));
 } catch { res.statusCode = 404; res.end(); }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch();
try {
 for (const theme of ["light", "dark"]) for (const width of [320, 390, 768, 1440]) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  const errors = []; page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, theme);
  await page.getByRole("button", { name: "Từ ngày: 01/10/2026" }).click();
  const dialog = page.getByRole("dialog", { name: "Chọn Từ ngày" });
  await dialog.waitFor(); await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(output, `${theme}-${width}.png`), fullPage: true });
  const bounds = await dialog.boundingBox();
  console.log(theme, width, bounds);
  assert.ok(bounds.x >= 10 && bounds.x + bounds.width <= width - 10, `${theme} ${width}: popup fits viewport`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${theme} ${width}: no horizontal overflow`);
  await dialog.screenshot({ path: join(output, `${theme}-${width}-calendar.png`) });
  assert.equal(await page.getByRole("button", { name: /, 6 tháng 10,/ }).isDisabled(), true);
  await page.getByRole("button", { name: /, 3 tháng 10,/ }).click();
  await page.getByRole("button", { name: "Từ ngày: 03/10/2026" }).waitFor();
  assert.equal(await dialog.count(), 0);
  await page.getByRole("button", { name: "Từ ngày: 03/10/2026" }).click(); await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement.id === "from");
  assert.deepEqual(errors, []); await page.close();
 }
 await writeFile(join(output, "README.txt"), "Calendar component verified in light and dark at 320, 390, 768 and 1440px.\n");
 console.log(`Calendar browser checks passed. Screenshots: ${output}`);
} finally { await browser.close(); await new Promise((resolve) => server.close(resolve)); }
