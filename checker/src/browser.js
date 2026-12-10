import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';
import { PROFILE_DIR, LOGIN_LOCK, log } from './config.js';

// Your installed Firefox, with a separate profile just for the checker (your normal Firefox is untouched).
const CANDIDATES = [
  process.env.FIREFOX_PATH,
  'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
  'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe',
  `${process.env.LOCALAPPDATA}\\Mozilla Firefox\\firefox.exe`,
].filter(Boolean);

function firefoxPath() {
  const p = CANDIDATES.find((c) => fs.existsSync(c));
  if (!p) throw new Error('Firefox not found. Install Firefox, or set FIREFOX_PATH in checker/.env');
  return p;
}

const PREFS = {
  'dom.webdriver.enabled': false,
  // A Firefox update restarted the checker's hidden window and left it stuck (Dec 2026), locking the
  // profile. Updates are installed by your normal Firefox; the checker's copy never applies them.
  'app.update.auto': false,
  'app.update.background.enabled': false,
  'app.update.staging.enabled': false,
};

const open = (headless) => puppeteer.launch({
  browser: 'firefox',
  executablePath: firefoxPath(),
  headless,
  userDataDir: PROFILE_DIR,
  defaultViewport: { width: 1280, height: 1000 },
  extraPrefsFirefox: PREFS,
});

/**
 * Stops Firefox windows left running on the checker's own profile (never your normal Firefox:
 * only processes started with --profile <checker profile>). Skipped while the login window is open.
 */
export function stopStaleFirefox() {
  if (process.platform !== 'win32' || fs.existsSync(LOGIN_LOCK)) return 0;
  const dir = PROFILE_DIR.replace(/'/g, "''");
  const ps = `$p = Get-CimInstance Win32_Process -Filter "Name='firefox.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${dir}') }; $p | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; ($p | Measure-Object).Count`;
  try {
    return Number(execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8', timeout: 30000 }).trim()) || 0;
  } catch {
    return 0;
  }
}

export async function launch({ headless }) {
  try {
    return await open(headless);
  } catch (e) {
    // Most failures = profile still held by a stuck checker Firefox: stop it and try once more.
    const n = stopStaleFirefox();
    if (n) {
      log(`Stopped ${n} stuck checker Firefox process(es), retrying`);
      await new Promise((r) => setTimeout(r, 3000));
      try { return await open(headless); } catch (e2) { e = e2; }
    }
    if (fs.existsSync(LOGIN_LOCK) || /already running|lock|in use/i.test(e.message)) {
      throw new Error('Browser profile is busy (is the Facebook login window open?)');
    }
    throw new Error(`Could not start Firefox: ${e.message}`);
  }
}

export async function firstPage(browser) {
  const page = (await browser.pages())[0] || (await browser.newPage());
  // Look like a normal browser (automation sets navigator.webdriver = true).
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
  });
  return page;
}

export async function hasFacebookLogin(browser) {
  const cookies = await browser.cookies();
  return cookies.some((c) => c.name === 'c_user' && /facebook\.com$/.test(c.domain.replace(/^\./, '')));
}
