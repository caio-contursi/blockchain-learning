// Serve the front end from a working tree while /api goes to the running backend (Goal 21).
// Usage in a check: await serveWorktree(page, 'C:/path/to/repo');
const fs = require('fs');
const path = require('path');

const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.mp4': 'video/mp4' };

async function serveWorktree(page, root) {
  const staticDir = path.join(root, 'src/main/resources/static');
  await page.route(/^http:\/\/localhost:8080\/(?!api\/|actuator\/)/, async (route) => {
    const url = new URL(route.request().url());
    const file = path.join(staticDir, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (!file.startsWith(staticDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.continue();
    await route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] ?? 'application/octet-stream',
      headers: { 'cache-control': 'no-store' } });
  });
}

module.exports = { serveWorktree };
