/**
 * Automated mobile header, drawer, overflow, and touch-target checker.
 * Starts `vite preview` automatically and shuts it down on exit.
 * Requires Playwright:
 *   npm install -D playwright
 *   npx playwright install chromium
 * Run:
 *   npm run check:mobile
 */
import { spawn } from 'node:child_process';

const PORT = 4179;
const BASE_URL = `http://localhost:${PORT}`;
const WIDTHS = [360, 412, 899, 900];

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error(
    'Playwright is not installed. Install it to run automated mobile checks:\n' +
      '  npm install -D playwright\n' +
      '  npx playwright install chromium\n' +
      'Then re-run: npm run check:mobile'
  );
  process.exit(1);
}

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
  stdio: 'ignore',
  shell: process.platform === 'win32',
});

const waitForServer = async () => {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(BASE_URL);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Preview server did not start in time.');
};

let failed = 0;
function report(ok, name, detail = '') {
  if (!ok) failed += 1;
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();

  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: 800 } });
    const page = await context.newPage();
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(`${BASE_URL}/#home`, { waitUntil: 'networkidle' });

    const navState = await page.evaluate(() => {
      const vis = (el) => {
        if (!el) return false;
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      return {
        logo: vis(document.querySelector('.brand-icon')),
        brandFull: vis(document.querySelector('.brand-name-full')),
        brandShort: vis(document.querySelector('.brand-name-short')),
        inlineNav: vis(document.querySelector('.nav-links')),
        themeBtn: vis(document.querySelector('#theme-toggle')),
        paletteBtn: vis(document.querySelector('#accent-toggle')),
        hamburger: vis(document.querySelector('#menu-toggle')),
      };
    });

    const isMobile = width < 900;
    report(
      navState.logo &&
        (isMobile
          ? navState.hamburger && !navState.inlineNav && !navState.themeBtn && !navState.paletteBtn
          : !navState.hamburger && navState.inlineNav && navState.themeBtn && navState.paletteBtn),
      `${width}px header visibility`,
      JSON.stringify(navState)
    );
    report(
      navState.brandFull || navState.brandShort,
      `${width}px brand name visible`,
      `full=${navState.brandFull} short=${navState.brandShort}`
    );

    // Overflow check across all 4 routes
    for (const route of ['#home', '#learn', '#library', '#analysis']) {
      await page.goto(`${BASE_URL}/${route}`, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
      );
      report(!overflow, `${width}px no horizontal overflow on ${route}`);
    }

    if (isMobile) {
      await page.goto(`${BASE_URL}/#home`, { waitUntil: 'networkidle' });
      await page.click('#menu-toggle');
      await page.waitForTimeout(280);

      const drawerOk = await page.evaluate(() => {
        const d = document.getElementById('mobile-drawer');
        return d && !d.hidden && d.classList.contains('is-open');
      });
      report(drawerOk, `${width}px drawer opens`);

      // Theme switch matches actual theme
      const themeMatches = await page.evaluate(() => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        const sw = document.getElementById('drawer-theme-toggle');
        return sw && sw.getAttribute('aria-checked') === String(isDark);
      });
      report(themeMatches, `${width}px drawer theme switch matches theme`);

      // Tap target check inside drawer
      const smallTargets = await page.evaluate(() => {
        const items = [...document.querySelectorAll('#mobile-drawer a, #mobile-drawer button')];
        return items
          .map((el) => ({ text: (el.textContent || el.getAttribute('aria-label') || '').trim(), r: el.getBoundingClientRect() }))
          .filter((x) => x.r.width > 0 && x.r.height > 0 && (x.r.width < 43.5 || x.r.height < 43.5))
          .map((x) => `${x.text} (${Math.round(x.r.width)}x${Math.round(x.r.height)})`);
      });
      report(smallTargets.length === 0, `${width}px drawer tap targets >= 44px`, smallTargets.join(', '));

      // Esc closes drawer
      await page.keyboard.press('Escape');
      await page.waitForTimeout(280);
      const closedOnEsc = await page.evaluate(() => document.getElementById('mobile-drawer')?.hidden === true);
      report(closedOnEsc, `${width}px drawer closes on Esc`);

      // Popover cannot open under 900px
      const popoverClosed = await page.evaluate(() => {
        const pop = document.getElementById('accent-popover');
        return pop && (pop.hidden || getComputedStyle(pop).display === 'none');
      });
      report(popoverClosed, `${width}px accent popover stays closed`);
    }

    report(consoleErrors.length === 0, `${width}px zero console errors`, consoleErrors.join(' | '));
    await context.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}

if (failed > 0) {
  console.error(`\nMobile checks failed: ${failed} failure(s).`);
  process.exit(1);
}
console.log('\nAll mobile checks passed.');
