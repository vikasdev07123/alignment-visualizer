/**
 * Dev-only horizontal overflow checker for Alignment Visualizer.
 * Not imported by the app. Requires Playwright:
 *   npm install -D playwright
 *   npx playwright install chromium
 * Run against a running dev/preview server:
 *   node scripts/check-overflow.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = process.env.AV_URL || 'http://localhost:5173';
const WIDTHS = [360, 390, 768, 1024];
const THEMES = ['light', 'dark'];
const OUT_DIR = path.resolve('.overflow-screenshots');

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error(
    'Playwright is not installed. Install it to run automated overflow checks:\n' +
      '  npm install -D playwright\n' +
      '  npx playwright install chromium\n' +
      'Then re-run: node scripts/check-overflow.mjs'
  );
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

async function auditViewport(page, label, width, theme) {
  const report = await page.evaluate(() => {
    const clientWidth = document.documentElement.clientWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const offenders = [];

    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (el.closest('[hidden]')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.right > clientWidth + 1) {
        // Skip elements intentionally inside a horizontally scrolling container
        let parent = el.parentElement;
        let insideScroller = false;
        while (parent && parent !== document.body) {
          const ps = getComputedStyle(parent);
          if (ps.overflowX === 'auto' || ps.overflowX === 'scroll' || ps.overflowX === 'clip') {
            insideScroller = true;
            break;
          }
          parent = parent.parentElement;
        }
        if (!insideScroller) {
          offenders.push({
            tag: el.tagName.toLowerCase(),
            id: el.id || '',
            className: typeof el.className === 'string' ? el.className.slice(0, 60) : '',
            right: Math.round(rect.right),
            clientWidth,
          });
        }
      }
    }

    return {
      clientWidth,
      scrollWidth,
      hasOverflow: scrollWidth > clientWidth + 1,
      offenders: offenders.slice(0, 12),
    };
  });

  const status = report.hasOverflow ? 'OVERFLOW' : 'OK';
  console.log(
    `[${status}] ${label} | ${width}px | ${theme} | scrollWidth=${report.scrollWidth}/${report.clientWidth}`
  );
  if (report.offenders.length > 0) {
    for (const o of report.offenders) {
      console.log(`   -> ${o.tag}#${o.id}.${o.className} right=${o.right} > ${o.clientWidth}`);
    }
  }

  const safeLabel = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  await page.screenshot({
    path: path.join(OUT_DIR, `${safeLabel}-${width}-${theme}.png`),
    fullPage: true,
  });

  return report;
}

const browser = await chromium.launch();
let failures = 0;

try {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width, height: 800 } });
      const page = await context.newPage();

      await page.addInitScript((t) => {
        localStorage.setItem('theme', t);
        localStorage.setItem(
          'av.history.v1',
          JSON.stringify({
            version: 1,
            items: [
              {
                id: 'h1',
                createdAt: Date.now() - 120000,
                seq1: 'GATTACA',
                seq2: 'GATACA',
                algorithm: 'global',
                match: 1,
                mismatch: -1,
                gap: -2,
                score: 4,
                identity: '85.7',
                length: 7,
              },
              {
                id: 'h2',
                createdAt: Date.now() - 360000,
                seq1: 'TGTTACGG',
                seq2: 'GGTTGACTA',
                algorithm: 'local',
                match: 3,
                mismatch: -3,
                gap: -2,
                score: 13,
                identity: '83.3',
                length: 6,
              },
              {
                id: 'h3',
                createdAt: Date.now() - 900000,
                seq1: 'GATTACAGATTACA',
                seq2: 'GATCACAGATTAGA',
                algorithm: 'global',
                match: 1,
                mismatch: -1,
                gap: -2,
                score: 10,
                identity: '85.7',
                length: 14,
              },
            ],
          })
        );
      }, theme);

      await page.goto(`${BASE_URL}/#home`, { waitUntil: 'networkidle' });
      const rHome = await auditViewport(page, 'Home (with 3 history)', width, theme);
      if (rHome.hasOverflow) failures += 1;

      await page.goto(`${BASE_URL}/#library`, { waitUntil: 'networkidle' });
      const rLib = await auditViewport(page, 'Sample Library', width, theme);
      if (rLib.hasOverflow) failures += 1;

      await page.goto(`${BASE_URL}/#learn`, { waitUntil: 'networkidle' });
      const rLearn = await auditViewport(page, 'Learn page', width, theme);
      if (rLearn.hasOverflow) failures += 1;

      await page.goto(`${BASE_URL}/#analysis`, { waitUntil: 'networkidle' });
      const rEmpty = await auditViewport(page, 'New Analysis empty', width, theme);
      if (rEmpty.hasOverflow) failures += 1;

      // GATTACA vs GATACA
      await page.fill('#seq1', 'GATTACA');
      await page.fill('#seq2', 'GATACA');
      await page.selectOption('#algorithm', 'nw');
      await page.click('#align-btn');
      await page.waitForTimeout(300);
      const rShort = await auditViewport(page, 'Analysis GATTACA vs GATACA', width, theme);
      if (rShort.hasOverflow) failures += 1;

      // 14-letter sequences
      await page.fill('#seq1', 'GATTACAGATTACA');
      await page.fill('#seq2', 'GATCACAGATTAGA');
      await page.selectOption('#algorithm', 'nw');
      await page.click('#align-btn');
      await page.waitForTimeout(300);
      const rLong = await auditViewport(page, 'Analysis 14-letter', width, theme);
      if (rLong.hasOverflow) failures += 1;

      // Compare mode: Global vs local
      await page.fill('#seq1', 'TGTTACGG');
      await page.fill('#seq2', 'GGTTGACTA');
      await page.fill('#match', '3');
      await page.fill('#mismatch', '-3');
      await page.fill('#gap', '-2');
      await page.selectOption('#algorithm', 'both');
      await page.click('#align-btn');
      await page.waitForTimeout(300);
      const rCmp = await auditViewport(page, 'Compare Global vs local', width, theme);
      if (rCmp.hasOverflow) failures += 1;

      if (width === 360 || width === 390) {
        await page.goto(`${BASE_URL}/#home`, { waitUntil: 'networkidle' });
        await page.click('#menu-toggle');
        await page.waitForTimeout(280);
        const rDrawer = await auditViewport(page, 'Mobile drawer open', width, theme);
        if (rDrawer.hasOverflow) failures += 1;
        await page.click('#drawer-close');
        await page.waitForTimeout(150);
      }

      await context.close();
    }
  }

  // Accent spot checks: amber in dark mode, violet in light mode at 360px and 1024px
  const accentRuns = [
    { theme: 'dark', accent: 'amber' },
    { theme: 'light', accent: 'violet' },
  ];
  for (const { theme, accent } of accentRuns) {
    for (const width of [360, 1024]) {
      const context = await browser.newContext({ viewport: { width, height: 800 } });
      const page = await context.newPage();
      await page.addInitScript(
        ({ t, a }) => {
          localStorage.setItem('theme', t);
          localStorage.setItem('av.accent', a);
        },
        { t: theme, a: accent }
      );

      for (const route of ['#home', '#learn', '#analysis']) {
        await page.goto(`${BASE_URL}/${route}`, { waitUntil: 'networkidle' });
        const r = await auditViewport(page, `${route.slice(1)} (${accent})`, width, theme);
        if (r.hasOverflow) failures += 1;
      }

      if (width === 360) {
        await page.goto(`${BASE_URL}/#home`, { waitUntil: 'networkidle' });
        await page.click('#menu-toggle');
        await page.waitForTimeout(280);
        const rPop = await auditViewport(page, `Drawer open (${accent})`, width, theme);
        if (rPop.hasOverflow) failures += 1;
        await page.click('#drawer-close');
        await page.waitForTimeout(150);
      }

      await context.close();
    }
  }
} finally {
  await browser.close();
}

if (failures > 0) {
  console.error(`\nFinished with ${failures} overflowing state(s).`);
  process.exit(1);
}
console.log('\nAll checked states passed with zero horizontal overflow.');
