// Goal 20 (API-01): Swagger UI on :8088 lists the endpoints, Authorize takes a JWT, "Try it out" on /api/auth/me
// returns the account; :8080 has no Swagger. Usage: node src/test/e2e/swagger-smoke.cjs <nickname> <password>
const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');

const DOCS = process.env.DOCS_URL || 'http://localhost:8088';
const APP = process.env.APP_URL || 'http://localhost:8080';
const [nickname, password] = process.argv.slice(2);
const shots = path.join(__dirname, 'target', 'e2e');
fs.mkdirSync(shots, { recursive: true });

(async () => {
  if (!nickname || !password) throw new Error('usage: swagger-smoke.cjs <nickname> <password>');
  const login = await fetch(`${DOCS}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname, password }),
  });
  if (login.status !== 200) throw new Error(`login ${login.status}`);
  const { token } = await login.json();

  for (const p of ['/swagger-ui', '/swagger-ui/index.html', '/v3/api-docs']) {
    const r = await fetch(APP + p, { redirect: 'manual' });
    if (r.status !== 404) throw new Error(`API-01 ${APP}${p} gave ${r.status}, expected 404`);
  }

  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(`${DOCS}/swagger-ui`);
  await page.waitForSelector('.opblock-tag-section');
  for (const p of ['/api/auth/login', '/api/auth/register', '/api/auth/me', '/api/admin/devs', '/api/rea/hash']) {
    if (!(await page.locator(`[data-path="${p}"]`).count())) throw new Error(`API-01 ${p} missing from Swagger UI`);
  }
  await page.screenshot({ path: path.join(shots, 'goal20-swagger-list.png'), fullPage: false });

  await page.getByRole('button', { name: /Authorize/ }).first().click();
  await page.locator('.modal-ux input').first().fill(token);
  await page.locator('.modal-ux .auth-btn-wrapper button.authorize').click();
  await page.locator('.modal-ux .auth-btn-wrapper button.btn-done').click();

  const me = page.locator('#operations-Auth-me');
  await me.locator('.opblock-summary').click();
  await me.getByRole('button', { name: 'Try it out' }).click();
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/auth/me')),
    me.getByRole('button', { name: 'Execute' }).click(),
  ]);
  const body = await response.json();
  if (response.status() !== 200 || body.nickname.toLowerCase() !== nickname.toLowerCase()) {
    throw new Error(`API-01 Try it out /api/auth/me gave ${response.status()}`);
  }
  await me.locator('.live-responses-table').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(shots, 'goal20-swagger-me.png'), fullPage: false });
  await browser.close();
  console.log(`swagger-smoke passed: role ${body.role}`);
})().catch((error) => { console.error(error); process.exit(1); });
