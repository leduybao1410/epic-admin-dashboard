import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "@playwright/test";

// Isolated component fixture for the direct-order address combobox: mocked
// ViettelPost master-data endpoints, no auth bypass, no WordPress requests.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = await mkdtemp(join(tmpdir(), "epic-address-"));
await build({ stdin: { contents: `import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ProvinceSelect, WardSelect } from './src/components/address-select';
function Fixture() {
 const [pid,setPid] = useState(''); const [pname,setPname] = useState('');
 const [wid,setWid] = useState(''); const [wname,setWname] = useState('');
 return <main className="content"><div className="page-heading"><div className="eyebrow">EPIC</div><h1>Tạo đơn trực tiếp</h1></div>
  <section className="card" style={{ padding: 16, display: 'grid', gap: 12, maxWidth: 420 }}>
   <label>Tỉnh/Thành phố *<ProvinceSelect initialName={pname} placeholder="Nhập để tìm tỉnh/thành…" onChange={(id,name)=>{setPid(id);setPname(name);setWid('');setWname('');}}/></label>
   <label>Phường/Xã<WardSelect key={pid} provinceId={pid} initialName={wname} placeholder={pid ? 'Nhập để tìm phường/xã…' : 'Chọn tỉnh/thành trước'} onChange={(id,name)=>{setWid(id);setWname(name);}}/></label>
   <output id="state" aria-live="polite">{JSON.stringify({ pid, pname, wid, wname })}</output>
  </section></main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);`, resolveDir: root, loader: "tsx" }, outfile: join(output, "fixture.js"), bundle: true, format: "esm", platform: "browser", jsx: "automatic" });

const provinces = [
  { id: "79", name: "Thành phố Hồ Chí Minh" },
  { id: "01", name: "Thành phố Hà Nội" },
  { id: "LD", name: "Tỉnh Lâm Đồng" },
];
const wards = {
  LD: [
    { id: "w1", name: "Phường Đà Lạt" },
    { id: "w2", name: "Phường 1" },
    { id: "w3", name: "Xã Lạc Dương" },
  ],
  79: [{ id: "h1", name: "Phường Bến Nghé" }],
};

const styles = (await readdir(join(root, ".next/static"), { recursive: true })).filter((path) => path.endsWith(".css"));
const html = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Address picker</title>${styles.map((path) => `<link rel="stylesheet" href="/_next/static/${path}">`).join("")}<body><div id="root"></div><script type="module" src="/fixture.js"></script></body></html>`;

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    if (url.pathname === "/api/dashboard/address/provinces") { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ items: provinces })); return; }
    if (url.pathname === "/api/dashboard/address/wards") { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify({ items: wards[url.searchParams.get("province_id")] ?? [] })); return; }
    if (url.pathname === "/") { res.setHeader("Content-Type", "text/html"); res.end(html); return; }
    const path = url.pathname.startsWith("/_next/static/") ? join(root, ".next/static", url.pathname.slice(14)) : join(output, url.pathname.slice(1));
    res.setHeader("Content-Type", url.pathname.endsWith(".js") ? "text/javascript" : url.pathname.endsWith(".css") ? "text/css" : "application/octet-stream");
    res.end(await readFile(path));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch();
try {
  for (const theme of ["light", "dark"]) for (const width of [320, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}`, { waitUntil: "networkidle" });
    await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, theme);

    const province = page.getByRole("combobox").nth(0);
    const ward = page.getByRole("combobox").nth(1);
    assert.equal(await ward.isDisabled(), true, `${theme} ${width}: ward disabled before province`);

    // Accent- and case-insensitive province typing commits the exact option.
    await province.click();
    await province.fill("lam dong");
    const provinceOption = page.getByRole("option", { name: "Tỉnh Lâm Đồng" });
    await provinceOption.waitFor();
    await provinceOption.click();
    assert.deepEqual(JSON.parse(await page.locator("#state").textContent()), { pid: "LD", pname: "Tỉnh Lâm Đồng", wid: "", wname: "" });
    assert.equal(await ward.isDisabled(), false, `${theme} ${width}: ward enabled after province`);

    // Ward typing uses the same ranking ("da lat" → "Phường Đà Lạt").
    await ward.fill("da lat");
    const wardOption = page.getByRole("option", { name: "Phường Đà Lạt" });
    await wardOption.waitFor();
    await wardOption.click();
    assert.deepEqual(JSON.parse(await page.locator("#state").textContent()), { pid: "LD", pname: "Tỉnh Lâm Đồng", wid: "w1", wname: "Phường Đà Lạt" });

    // Keyboard selection: reopen, ArrowDown + Enter picks the first suggestion.
    await ward.fill("");
    await ward.fill("phuong");
    await page.keyboard.press("ArrowDown");
    assert.ok(await ward.getAttribute("aria-activedescendant"), `${theme} ${width}: aria-activedescendant set`);
    await page.keyboard.press("Enter");
    const afterKeyboard = JSON.parse(await page.locator("#state").textContent());
    assert.equal(afterKeyboard.pid, "LD");
    assert.ok(afterKeyboard.wid, `${theme} ${width}: keyboard selected a ward`);

    // Empty-state hint, then a half-typed non-match clears the committed selection.
    await ward.fill("zzzz");
    await page.getByRole("listbox", { name: "Không có kết quả" }).waitFor();
    await page.locator(".page-heading").click();
    await page.waitForTimeout(250);
    const cleared = JSON.parse(await page.locator("#state").textContent());
    assert.equal(cleared.wid, "", `${theme} ${width}: unmatched typing clears the ward`);
    assert.equal(cleared.wname, "");

    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${theme} ${width}: no horizontal overflow`);
    await page.screenshot({ path: join(output, `${theme}-${width}.png`), fullPage: true });
    assert.deepEqual(errors, [], `${theme} ${width}: no JavaScript errors`);
    await page.close();
  }
  await writeFile(join(output, "README.txt"), "Address combobox verified: accent-insensitive matching, exact-match commit, ward gating, keyboard selection and clear-on-miss in light/dark at 320 and 1440px.\n");
  console.log(`Address combobox browser checks passed. Screenshots: ${output}`);
} finally { await browser.close(); await new Promise((resolve) => server.close(resolve)); }
