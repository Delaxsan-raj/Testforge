import { NextResponse } from 'next/server';
import { buildDiscoveryTree, collectSelectableKeys, normalizeSameOriginUrl } from '../../utils/moduleDiscovery';

export const runtime = 'nodejs';

const USERNAME_SELECTORS = [
  'input[type="email"]',
  'input[name*="email" i]',
  'input[id*="email" i]',
  'input[autocomplete="username"]',
  'input[name*="user" i]',
  'input[id*="user" i]',
  'input[name*="login" i]',
  'input[id*="login" i]',
  'input[type="text"]',
];

const PASSWORD_SELECTORS = [
  'input[type="password"]',
  'input[name*="password" i]',
  'input[id*="password" i]',
];

const SUBMIT_SELECTORS = [
  'button[type="submit"]',
  'input[type="submit"]',
  'button:has-text("Sign in")',
  'button:has-text("Log in")',
  'button:has-text("Login")',
  'button:has-text("Continue")',
  'a:has-text("Sign in")',
  'a:has-text("Log in")',
  'a:has-text("Login")',
];

const LOGIN_ENTRY_SELECTORS = [
  'a:has-text("Sign in")',
  'a:has-text("Log in")',
  'a:has-text("Login")',
  'button:has-text("Sign in")',
  'button:has-text("Log in")',
  'button:has-text("Login")',
];

async function findVisibleLocator(page, selectors) {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();

    try {
      if (await locator.count() && await locator.isVisible()) {
        return locator;
      }
    } catch {
      // Keep trying the next selector.
    }
  }

  return null;
}

async function maybeOpenLogin(page, logs) {
  const passwordField = await findVisibleLocator(page, PASSWORD_SELECTORS);
  if (passwordField) return true;

  const loginEntry = await findVisibleLocator(page, LOGIN_ENTRY_SELECTORS);
  if (!loginEntry) return false;

  logs.push('-> Opening the login form...');
  await Promise.allSettled([
    page.waitForLoadState('networkidle', { timeout: 8000 }),
    loginEntry.click(),
  ]);
  await page.waitForTimeout(1000);

  return Boolean(await findVisibleLocator(page, PASSWORD_SELECTORS));
}

async function maybeLogin(page, username, password, logs) {
  if (!username || !password) {
    logs.push('-> No credentials provided. Crawling the visible pages without logging in.');
    return { attempted: false, loggedIn: false };
  }

  const hasLoginForm = await maybeOpenLogin(page, logs);
  if (!hasLoginForm) {
    logs.push('-> Login form not found automatically. Crawling the current page state.');
    return { attempted: false, loggedIn: false };
  }

  const usernameField = await findVisibleLocator(page, USERNAME_SELECTORS);
  const passwordField = await findVisibleLocator(page, PASSWORD_SELECTORS);

  if (!usernameField || !passwordField) {
    logs.push('-> Login fields were incomplete, so discovery continued without submitting credentials.');
    return { attempted: false, loggedIn: false };
  }

  logs.push('-> Filling the login form...');
  await usernameField.fill(username);
  await passwordField.fill(password);

  const beforeUrl = page.url();
  const submitButton = await findVisibleLocator(page, SUBMIT_SELECTORS);

  if (!submitButton) {
    logs.push('-> Submit button not found automatically. Crawling the current page state.');
    return { attempted: false, loggedIn: false };
  }

  logs.push('-> Submitting credentials and waiting for the post-login page...');
  await Promise.allSettled([
    page.waitForLoadState('networkidle', { timeout: 12000 }),
    submitButton.click(),
  ]);
  await page.waitForTimeout(1500);

  const afterUrl = page.url();
  const stillHasPassword = Boolean(await findVisibleLocator(page, PASSWORD_SELECTORS));
  const loggedIn = afterUrl !== beforeUrl || !stillHasPassword;

  logs.push(loggedIn
    ? '-> Login step completed. Scanning the authenticated pages...'
    : '-> Login may require extra steps such as MFA or custom selectors. Scanning the current page state.');

  return { attempted: true, loggedIn };
}

async function expandNavigationMenus(page) {
  const toggleSelectors = [
    'nav [aria-expanded="false"]',
    'aside [aria-expanded="false"]',
    '[role="navigation"] [aria-expanded="false"]',
    'nav button',
    'aside button',
    '[role="navigation"] button',
  ];

  for (const selector of toggleSelectors) {
    const locator = page.locator(selector);
    const count = await locator.count();

    for (let i = 0; i < Math.min(count, 20); i += 1) {
      const item = locator.nth(i);

      try {
        if (!(await item.isVisible())) continue;

        const expanded = await item.getAttribute('aria-expanded');
        if (expanded === 'true') continue;

        await item.click({ timeout: 1500 });
        await page.waitForTimeout(200);
      } catch {
        // Ignore non-clickable navigation controls.
      }
    }
  }
}

async function collectPageSnapshot(page) {
  return page.evaluate(() => {
    const text = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const isVisible = (node) => {
      if (!node) return false;
      const style = window.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      return Boolean(node.getClientRects().length);
    };
    const links = Array.from(document.querySelectorAll('a[href]'))
      .filter(isVisible)
      .map(link => ({
        href: link.href,
        text: text(link.textContent),
      }))
      .filter(link => link.href);

    const headings = Array.from(document.querySelectorAll('h1, h2, h3, [role="heading"]'))
      .filter(isVisible)
      .map(node => text(node.textContent))
      .filter(Boolean)
      .slice(0, 12);

    const navLabels = Array.from(document.querySelectorAll('nav a, aside a, header a, [role="navigation"] a'))
      .filter(isVisible)
      .map(node => text(node.textContent))
      .filter(Boolean)
      .slice(0, 20);

    const navGroups = Array.from(document.querySelectorAll('nav, aside, [role="navigation"]'))
      .flatMap(container => {
        const groups = [];
        const candidates = Array.from(container.querySelectorAll('li, section, div'))
          .filter(isVisible)
          .slice(0, 80);

        for (const candidate of candidates) {
          const controls = Array.from(candidate.querySelectorAll('button, a'))
            .filter(isVisible)
            .map(node => ({
              label: text(node.textContent),
              href: node.tagName === 'A' ? node.href : '',
            }))
            .filter(item => item.label);

          if (controls.length < 2) continue;

          const parent = controls[0].label;
          const items = controls.slice(1).filter(item => item.label !== parent);
          if (!parent || !items.length) continue;

          groups.push({
            parent,
            items: items.slice(0, 12),
          });
        }

        return groups;
      })
      .slice(0, 24);

    const linkTexts = links.map(link => link.text).filter(Boolean).slice(0, 30);
    const pageHeading = headings[0] || text(document.querySelector('main h1, main h2, section h1, section h2')?.textContent);

    const cardCandidates = Array.from(document.querySelectorAll('main a, main button, main [role="button"], main [onclick], main .card, main [class*="card" i], main [class*="tile" i], main [class*="widget" i]'))
      .filter(isVisible)
      .map(node => {
        const headingNode = node.querySelector('h1, h2, h3, h4, h5, h6, strong, b');
        const label = text(headingNode?.textContent || node.getAttribute('aria-label') || node.textContent);
        const descriptionNode = Array.from(node.querySelectorAll('p, span, small, div'))
          .map(child => text(child.textContent))
          .find(value => value && value !== label);
        const href = node.tagName === 'A' ? node.href : node.querySelector('a[href]')?.href || '';

        return {
          label,
          description: descriptionNode || '',
          href,
        };
      })
      .filter(item => item.label)
      .filter(item => item.label.length <= 60)
      .filter(item => !/logout|sign out|profile|super admin/i.test(item.label));

    const seenCards = new Set();
    const contentCards = cardCandidates.filter(item => {
      const key = `${item.label.toLowerCase()}|${item.href || ''}`;
      if (seenCards.has(key)) return false;
      seenCards.add(key);
      return true;
    }).slice(0, 24);

    return {
      title: document.title || '',
      pageHeading,
      headings,
      navLabels,
      navGroups,
      contentCards,
      linkTexts,
      links,
      formsCount: Array.from(document.querySelectorAll('form')).filter(isVisible).length,
      hasPasswordField: Array.from(document.querySelectorAll('input[type="password"]')).some(isVisible),
      hasSearch: Boolean(
        Array.from(document.querySelectorAll('input[type="search"], [role="search"], input[placeholder*="search" i], form[action*="search" i]')).some(isVisible)
      ),
      hasTable: Array.from(document.querySelectorAll('table, [role="table"], [class*="table" i], [data-testid*="table" i]')).some(isVisible),
      hasFileUpload: Array.from(document.querySelectorAll('input[type="file"], [class*="upload" i], [data-testid*="upload" i]')).some(isVisible),
    };
  });
}

async function crawlSite(page, origin, logs) {
  const queue = [normalizeSameOriginUrl(page.url(), origin)];
  const visited = new Set();
  const pages = [];

  while (queue.length && pages.length < 12) {
    const target = queue.shift();
    if (!target || visited.has(target)) continue;

    try {
      if (page.url() !== target) {
        await page.goto(target, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.waitForTimeout(800);
      }

      await expandNavigationMenus(page);
      visited.add(target);

      const snapshot = await collectPageSnapshot(page);
      const currentUrl = new URL(page.url());

      pages.push({
        ...snapshot,
        pathname: currentUrl.pathname,
        url: currentUrl.toString(),
      });

      logs.push(`-> Scanned ${currentUrl.pathname || '/'} (${pages.length}/12)`);

      for (const link of snapshot.links) {
        if (/logout|sign out/i.test(link.text)) continue;

        const normalized = normalizeSameOriginUrl(link.href, origin);
        if (!normalized || visited.has(normalized) || queue.includes(normalized)) continue;
        if (queue.length >= 20) break;
        queue.push(normalized);
      }

      for (const group of snapshot.navGroups || []) {
        for (const item of group.items || []) {
          const normalized = normalizeSameOriginUrl(item.href, origin);
          if (!normalized || visited.has(normalized) || queue.includes(normalized)) continue;
          if (queue.length >= 20) break;
          queue.push(normalized);
        }
      }
    } catch (error) {
      logs.push(`-> Skipped ${target} (${error.message})`);
    }
  }

  return pages;
}

export async function POST(request) {
  let browser;

  try {
    const { url, username = '', password = '' } = await request.json();

    if (!url) {
      return NextResponse.json({ error: 'Application URL is required.' }, { status: 400 });
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      return NextResponse.json({ error: 'Please enter a valid URL.' }, { status: 400 });
    }

    let playwright;
    try {
      playwright = await import('playwright');
    } catch {
      return NextResponse.json({
        error: 'Playwright is not installed yet. Run npm install and install the Chromium browser runtime first.',
      }, { status: 503 });
    }

    const logs = [`-> Connecting to ${parsedUrl.origin}...`];
    browser = await playwright.chromium.launch({ headless: true });
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    const page = await context.newPage();

    page.setDefaultTimeout(15000);

    await page.goto(parsedUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 15000 });
    logs.push('-> Initial page loaded.');

    const authState = await maybeLogin(page, username, password, logs);
    const pages = await crawlSite(page, parsedUrl.origin, logs);
    const modules = buildDiscoveryTree(pages);
    const selectableCount = collectSelectableKeys(modules).length;

    logs.push(`-> Discovery complete. Found ${modules.length} modules and ${selectableCount} selectable areas across ${pages.length} pages.`);

    return NextResponse.json({
      logs,
      modules,
      pagesScanned: pages.length,
      attemptedLogin: authState.attempted,
      loggedIn: authState.loggedIn,
    });
  } catch (error) {
    return NextResponse.json({
      error: error.message || 'Module discovery failed.',
    }, { status: 500 });
  } finally {
    await browser?.close();
  }
}
