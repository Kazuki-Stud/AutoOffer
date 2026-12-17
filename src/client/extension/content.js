import {
  classifyActionButtons,
  discoverApplyTarget,
  fillAriaComboboxControl,
  fillCheckboxControl,
  fillRadioGroupControl,
  fillSelectControl,
  getControlLabelText,
  getControlOptions,
  isControlVisible,
  matchCustomAnswer,
  normalizeText,
  queryAllDeep,
} from './formHelpers.js';

function waitForPageReady() {
  return new Promise((resolve) => {
    if (document.readyState === 'complete') resolve();
    else window.addEventListener('load', () => resolve(), { once: true });
  });
}

function observeDomMutationWithTimeout(targetNode = document.body, timeoutMs = 100) {
  return new Promise((resolve) => {
    if (!targetNode) return resolve(false);
    let done = false;
    let timer = null;
    const observer = new MutationObserver(() => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      observer.disconnect();
      resolve(true);
    });
    observer.observe(targetNode, { childList: true, subtree: true });
    timer = setTimeout(() => {
      if (done) return;
      done = true;
      observer.disconnect();
      resolve(false);
    }, timeoutMs);
  });
}

// Auto-pairing handshake with AutoOffer PWA pages (only shares extensionId, never personal data)
(function initPwaDiscoveryBridge() {
  const isAutoOfferPwa = Boolean(document.querySelector('meta[name="autooffer-pwa"]'));
  if (!isAutoOfferPwa) return;

  const announceExtension = () => {
    try {
      window.postMessage(
          { type: 'AUTOOFFER_EXTENSION_AVAILABLE', extensionId: chrome.runtime.id },
          window.location.origin
      );
    } catch {}
  };

  announceExtension();
  window.addEventListener('message', (event) => {
      if (event.source === window && event.data?.type === 'AUTOOFFER_DISCOVER_EXTENSION') {
        announceExtension();
      }
  });
  chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.action === 'autooffer_data_updated') {
        try {
          window.postMessage(
            { type: 'AUTOOFFER_DATA_UPDATED', reason: msg.reason || 'general' },
            window.location.origin
          );
        } catch {}
      }
  });
})();

function deriveOptimalSelector(el, scope) {
  if (!el || el === scope) return '';
  if (el.id && !/[0-9]{4,}/.test(el.id)) return '#' + CSS.escape(el.id);
  const testId = el.getAttribute('data-testid');
  if (testId) return `[data-testid="${testId}"]`;

  const tag = el.tagName.toLowerCase();
  const validClasses = Array.from(el.classList).filter((c) =>
      !/^css-[a-z0-9]+/i.test(c) &&
      !/^[a-z][0-9]{3,}/i.test(c) &&
      !/active|hover|focus|selected|boosted|feature|paid/i.test(c)
  );
  if (validClasses.length > 0) return tag + '.' + CSS.escape(validClasses[0]);

  if (scope && scope.contains(el)) {
    const parent = el.parentElement;
    if (parent && parent !== scope) {
      const parentSel = deriveOptimalSelector(parent, scope);
      return parentSel ? `${parentSel} > ${tag}` : tag;
    }
  }
  return tag;
}

function guessSelectorsHeuristically() {
  const ignoreSelectors = [
    'script', 'style', 'svg', 'noscript', 'iframe', 'canvas', 'link', 'form', 'button', 'input', 'select',
    '[class*="dropdown"]', '[class*="filter"]', '[class*="menu"]', '[class*="nav"]', '[class*="banner"]',
    '[class*="promo"]', '[class*="popup"]', '[class*="modal"]', '[class*="subscribe"]', '[class*="facet"]'
  ].join(',');

  const urlKeywords = /\/(remote-)?jobs?\/[0-9a-zA-Z_-]+|\/careers?\/|[?&](jk|jobId|job_id)=/i;
  const categoryFilter = /\/(categories|category|tags?|locations?|about|faq|login|signup|pricing)\b/i;
  const jobKeywords = /developer|engineer|manager|designer|analyst|remote|specialist|lead|programmer|java|python|react/i;

  const scoredLinks = [];
  for (const a of document.querySelectorAll('a[href]')) {
    if (a.closest(ignoreSelectors)) continue;
    const href = a.getAttribute('href') || '';
    if (categoryFilter.test(href)) continue;
    const text = a.textContent.trim();
    let score = 0;
    if (urlKeywords.test(href)) score += 5;
    if (jobKeywords.test(text) || jobKeywords.test(href)) score += 3;
    if (a.closest('h1, h2, h3, h4, strong') || a.querySelector('h1, h2, h3, h4, strong')) score += 2;
    if (/[0-9]{4,}/.test(href)) score += 2;
    if (score >= 2) scoredLinks.push({ el: a, score });
  }

  scoredLinks.sort((a, b) => b.score - a.score);
  if (scoredLinks.length < 2) return null;

  const cards = [];
  const linkElements = [];
  for (const item of scoredLinks) {
    let card = item.el.parentElement;
    while (card && card !== document.body) {
      const tag = card.tagName.toLowerCase();
      const cls = card.className || '';
      if (tag === 'li' || tag === 'article' || tag === 'tr' || /card|item|listing|result|job/i.test(cls)) break;
      card = card.parentElement;
    }
    if (!card || card === document.body) card = item.el.parentElement;
    if (!cards.includes(card)) {
      cards.push(card);
      linkElements.push(item.el);
      if (cards.length >= 2) break;
    }
  }
  if (cards.length < 2) return null;

  let containerSel = '';
  const [c1, c2] = cards;
  if (c1.tagName === c2.tagName) {
    const sharedClasses = Array.from(c1.classList).filter((c) =>
        c2.classList.contains(c) &&
        !/^css-[a-z0-9]+/i.test(c) &&
        !/^[a-z][0-9]{3,}/i.test(c) &&
        !/active|hover|focus|selected|boosted|feature/i.test(c)
    );
    const tag = c1.tagName.toLowerCase();
    if (sharedClasses.length > 0) {
      containerSel = `${tag}.${CSS.escape(sharedClasses[0])}`;
    } else if (c1.parentElement && c1.parentElement === c2.parentElement) {
      const p = c1.parentElement;
      const pClasses = Array.from(p.classList).filter((c) => !/^css-[a-z0-9]+/i.test(c));
      const pSel = pClasses.length > 0 ? `${p.tagName.toLowerCase()}.${CSS.escape(pClasses[0])}` : p.tagName.toLowerCase();
      containerSel = `${pSel} > ${tag}`;
    } else {
      containerSel = tag;
    }
  } else {
    containerSel = deriveOptimalSelector(c1, document.body);
  }

  if (document.querySelectorAll(containerSel).length < 2) containerSel = c1.tagName.toLowerCase();

  const titleEl = linkElements[0].querySelector('h1, h2, h3, h4, span') || linkElements[0].closest('h1, h2, h3, h4') || linkElements[0];
  const titleSel = deriveOptimalSelector(titleEl, c1);
  const linkSel = deriveOptimalSelector(linkElements[0], c1);
  const searchInputEl = document.querySelector('input#q, input[name="q"], input#search-job-keyword, input[name="search"], input[type="search"], input[name*="search" i], input[placeholder*="Keywords" i], input[type="text"]');

  return {
    container: containerSel,
    title: titleSel || linkSel,
    link: linkSel,
    searchInput: searchInputEl ? deriveOptimalSelector(searchInputEl, document.body) : 'input[type="text"]',
    pagination: '',
    description: 'main, article, [class*="description"], [id*="job-description"]',
  };
}

function validateSelectors(selectors) {
  if (!selectors || !selectors.container || !selectors.title || !selectors.link) {
    return { isValid: false, error: 'Missing required selector properties: container, title, or link.' };
  }
  let cards;
  try {
    cards = document.querySelectorAll(selectors.container);
  } catch (err) {
    return { isValid: false, error: 'Container selector syntax error: ' + err.message };
  }
  if (cards.length < 2) return { isValid: false, error: 'Found ' + cards.length + ' elements. At least 2 required.' };

  let validCount = 0;
  const samples = [];
  for (const card of cards) {
    try {
      const titleEl = card.querySelector(selectors.title);
      const linkEl = card.querySelector(selectors.link);
      if (titleEl && linkEl && linkEl.hasAttribute('href')) {
        validCount++;
        if (samples.length < 3) samples.push({ title: titleEl.textContent.trim(), link: linkEl.getAttribute('href') });
      }
    } catch (err) {
      return { isValid: false, error: 'Evaluation failed inside card: ' + err.message };
    }
  }
  if (validCount / cards.length < 0.4) return { isValid: false, error: 'Low match accuracy: ' + validCount + ' of ' + cards.length + ' matched.' };
  return { isValid: true, count: validCount, samples };
}

function parsePostedDateToIso(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
  .replace(/\u00a0/g, ' ')
  .replace(/^(?:posted|published|updated|active|date posted)\s*[:\-]?\s*/i, '')
  .trim();
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();
  const now = Date.now();

  if (/\b(?:just posted|just now|today|0\s*days?\s*ago)\b/.test(lower)) {
    return new Date(now).toISOString();
  }
  if (/\byesterday\b/.test(lower)) {
    return new Date(now - 86400000).toISOString();
  }

  const relMatch = lower.match(/(\d+)\s*\+?\s*(?:(minute|min|m)|(hour|hr|h)|(day|d)|(week|wk|w)|(month|mo))s?\s*(?:ago)?\b/);
  if (relMatch && (lower.includes('ago') || /\b\d+\s*\+?\s*(?:min|hr|d|wk|w|h|m)\b/.test(lower))) {
    const n = Number(relMatch[1]);
    if (Number.isFinite(n) && n >= 0 && n <= 3650) {
      let ms = 0;
      if (relMatch[2]) ms = n * 60000;
      else if (relMatch[3]) ms = n * 3600000;
      else if (relMatch[4]) ms = n * 86400000;
      else if (relMatch[5]) ms = n * 7 * 86400000;
      else if (relMatch[6]) ms = n * 30 * 86400000;
      if (ms > 0) return new Date(now - ms).toISOString();
    }
  }

  if (/\d/.test(cleaned)) {
    const parsed = new Date(cleaned);
    const t = parsed.getTime();
    if (!isNaN(t) && parsed.getUTCFullYear() >= 2000 && t <= now + 2 * 86400000) {
      return parsed.toISOString();
    }
  }
  return null;
}

function extractJobPostingJsonLd() {
  const findJobPosting = (node) => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const hit = findJobPosting(item);
        if (hit) return hit;
      }
      return null;
    }
    const typeVal = node['@type'];
    const isJob = typeVal === 'JobPosting' || (Array.isArray(typeVal) && typeVal.includes('JobPosting'));
    if (isJob) return node;
    if (Array.isArray(node['@graph'])) return findJobPosting(node['@graph']);
    return null;
  };

  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const json = JSON.parse(script.textContent || '');
      const job = findJobPosting(json);
      if (job) {
        const companyName = typeof job.hiringOrganization === 'string'
        ? job.hiringOrganization.trim()
        : (job.hiringOrganization?.name ? String(job.hiringOrganization.name).trim() : null);
        const datePosted = job.datePosted ? parsePostedDateToIso(String(job.datePosted)) : null;
        return { companyName: companyName || null, datePosted };
      }
    } catch {}
  }
  return null;
}

function cleanCompanyText(raw) {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text || text.length > 120) return null;
  return text;
}

function extractCompanyFromCard(card, explicitSelector) {
  const queries = [
    explicitSelector,
    '[data-testid="company-name"]',
    '[data-testid="companyName"]',
    '[data-automation="jobCompany"]',
    '[class*="companyName" i]',
    '[class*="company-name" i]',
    'span.company',
    'a[href*="/cmp/"]',
    'a[href*="/company/"]',
    '[class*="company" i]',
    '[class*="employer" i]',
  ].filter(Boolean);

  for (const q of queries) {
    try {
      const el = card.querySelector(q);
      const clean = el ? cleanCompanyText(el.textContent) : null;
      if (clean) return clean;
    } catch {}
  }
  return null;
}

function extractPostedAtFromCard(card) {
  const timeEl = card.querySelector('time');
  if (timeEl) {
    const dt = parsePostedDateToIso(timeEl.getAttribute('datetime') || timeEl.textContent);
    if (dt) return dt;
  }
  const dateQueries = [
    '[data-testid="myJobsStateDate"]',
    '[data-testid*="date" i]',
    '[class*="posted" i]',
    '[class*="date" i]',
  ];
  for (const q of dateQueries) {
    const el = card.querySelector(q);
    if (el) {
      const dt = parsePostedDateToIso(el.getAttribute('datetime') || el.textContent);
      if (dt) return dt;
    }
  }
  const textMatch = (card.innerText || '').match(/\b(?:posted\s+)?(?:\d+\s*\+?\s*(?:minutes?|hours?|days?|weeks?|months?)\s+ago|just posted|today|yesterday)\b/i);
  return textMatch ? parsePostedDateToIso(textMatch[0]) : null;
}

function extractDetailMetadata(explicitCompanySelector) {
  const jsonLd = extractJobPostingJsonLd();
  let companyName = jsonLd?.companyName ? cleanCompanyText(jsonLd.companyName) : null;

  if (!companyName) {
    const companyQueries = [
      explicitCompanySelector,
      '[data-testid="inlineHeader-companyName"]',
      '[data-testid="company-name"]',
      '[data-company-name]',
      '[class*="companyName" i]',
      '[class*="company-name" i]',
      '[class*="employer" i]',
      'a[href*="/cmp/"]',
      'a[href*="/company/"]',
    ].filter(Boolean);
    for (const q of companyQueries) {
      const el = querySelectorSafe(q);
      const clean = el ? cleanCompanyText(el.textContent) : null;
      if (clean) { companyName = clean; break; }
    }
  }
  if (!companyName) {
    const metaCo = document.querySelector('meta[name="company"], meta[property="og:site_name"]');
    if (metaCo?.getAttribute('name') === 'company') {
      companyName = cleanCompanyText(metaCo.getAttribute('content'));
    }
  }

  let postedAt = jsonLd?.datePosted || null;
  if (!postedAt) {
    const metaDate = document.querySelector('meta[property="article:published_time"], meta[name="date"], meta[itemprop="datePosted"]');
    if (metaDate) postedAt = parsePostedDateToIso(metaDate.getAttribute('content'));
  }
  if (!postedAt) {
    for (const q of ['time[datetime]', 'time', '[data-testid="myJobsStateDate"]', '[data-testid*="date" i]', '[class*="posted" i]', '[class*="date" i]']) {
      const el = document.querySelector(q);
      if (el) {
        const dt = parsePostedDateToIso(el.getAttribute('datetime') || el.textContent);
        if (dt) { postedAt = dt; break; }
      }
    }
  }
  return { companyName, postedAt };
}

function extractCardsData(selectors) {
  const items = [];
  for (const card of document.querySelectorAll(selectors.container)) {
    const titleEl = card.querySelector(selectors.title);
    const linkEl = card.querySelector(selectors.link);
    if (!titleEl || !linkEl) continue;
    const rawUrl = linkEl.getAttribute('href');
    if (!rawUrl) continue;
    items.push({
        fullPositionName: titleEl.textContent.trim(),
        url: new URL(rawUrl, window.location.origin).href,
        cardText: (card.innerText || '').trim(),
        companyName: extractCompanyFromCard(card, selectors.company),
        postedAt: extractPostedAtFromCard(card),
    });
  }
  return items;
}

async function executePagination(explicitSelector) {
  let target = null;
  let method = 'none';

  if (explicitSelector) {
    const el = document.querySelector(explicitSelector);
    if (el && el.offsetParent !== null && !el.hasAttribute('disabled')) {
      target = el;
      method = 'explicit_selector';
    }
  }

  if (!target) {
    const loadMoreQueries = [
      'button[data-testid*="load-more"]', 'button[class*="loadMore" i]', 'button[class*="load-more" i]',
      'button[class*="showMore" i]', 'button[class*="show-more" i]', 'a[class*="load-more" i]', 'button[id*="loadMore" i]'
    ];
    for (const q of loadMoreQueries) {
      const btn = document.querySelector(q);
      if (btn && btn.offsetParent !== null && !btn.hasAttribute('disabled')) {
        target = btn;
        method = 'load_more_button';
        break;
      }
    }
  }

  if (!target) {
    const nextNavQueries = [
      'a[rel="next"]', 'a[aria-label*="Next" i]', 'button[aria-label*="Next" i]',
      '[data-testid*="pagination-page-next"]', '[class*="pagination"] a[class*="next" i]',
      '[class*="pagination"] button[class*="next" i]', 'li.next a', 'a.next'
    ];
    for (const q of nextNavQueries) {
      const nextEl = document.querySelector(q);
      if (nextEl && nextEl.offsetParent !== null && !nextEl.hasAttribute('disabled') && !nextEl.getAttribute('aria-disabled')) {
        target = nextEl;
        method = 'next_page_link';
        break;
      }
    }
  }

  if (!target) return { advanced: false, domMutated: false, method: 'none' };

  const mutationPromise = observeDomMutationWithTimeout(document.body, 100);
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.click();
  const domMutated = await mutationPromise;
  return { advanced: true, domMutated, method };
}

function isElementVisible(el) {
  if (!el || !el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
  return el.getClientRects().length > 0;
}

function querySelectorSafe(sel) {
  const trimmed = String(sel || '').trim();
  if (!trimmed) return null;
  try {
    if (/^\s*(\/|\(|\.\/)/.test(trimmed)) {
      const res = document.evaluate(trimmed, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
      return res.singleNodeValue instanceof Element ? res.singleNodeValue : null;
    }
    return document.querySelector(trimmed) || queryAllDeep(trimmed)[0] || null;
  } catch {
    return null;
  }
}

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function settleFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  }

  function setNativeInputValue(el, value) {
    const proto = el.tagName === 'TEXTAREA'
    ? window.HTMLTextAreaElement.prototype
    : el.tagName === 'SELECT'
    ? window.HTMLSelectElement.prototype
    : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    el.style.outline = '2px solid #2563eb';
    el.style.outlineOffset = '2px';
    el.setAttribute('data-ao-filled', 'true');
    el.removeAttribute('data-ao-unmapped');
    el.removeAttribute('data-ao-missing-required');
  }

  function clearAutofillHighlights() {
    document.querySelectorAll('[data-ao-filled], [data-ao-unmapped], [data-ao-missing-required]').forEach((el) => {
        el.style.outline = '';
        el.style.outlineOffset = '';
        el.removeAttribute('data-ao-filled');
        el.removeAttribute('data-ao-unmapped');
        el.removeAttribute('data-ao-missing-required');
    });
  }

  function detectBotChallengeText() {
    const title = document.title || '';
    const body = (document.body?.innerText || '').slice(0, 2000);
    return /\b(?:just a moment\.\.\.|verify you are human|additional verification required|enable javascript and cookies to continue|checking if the site connection is secure)\b/i
      .test(`${title}\n${body}`);
  }

  function isPassiveCaptchaBadge(el) {
    if (!el) return false;
    if (el.closest('.grecaptcha-badge, [class*="grecaptcha-badge" i]')) return true;
    if ((el.getAttribute('data-size') || '').toLowerCase() === 'invisible') return true;
    const src = (el.getAttribute('src') || '').toLowerCase();
    if (el.tagName === 'IFRAME' && src.includes('recaptcha')) {
      if (src.includes('size=invisible')) return true;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 2 || rect.height <= 2) return true;
    }
    if (el.hasAttribute('data-sitekey') && !el.matches('.g-recaptcha, .h-captcha, .cf-turnstile')) {
      const nestedWidget = el.querySelector('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"]');
      if (!nestedWidget || isPassiveCaptchaBadge(nestedWidget)) return true;
    }
    return false;
  }

  function detectCaptcha(customSelector) {
    const queries = [
      customSelector,
      'iframe[src*="recaptcha/api2/bframe"]', 'iframe[src*="recaptcha/enterprise/bframe"]',
      'iframe[src*="recaptcha"]', 'iframe[src*="hcaptcha"]', 'iframe[src*="turnstile"]',
      'iframe[src*="challenges.cloudflare.com"]', 'iframe[title*="captcha" i]',
      '[class*="g-recaptcha"]', '[class*="h-captcha"]', '[class*="cf-turnstile"]',
      'input[name="cf-turnstile-response"]', '[data-sitekey]'
    ].filter(Boolean);
    for (const q of queries) {
      for (const el of queryAllDeep(q)) {
        if (!isPassiveCaptchaBadge(el) && isElementVisible(el)) return true;
      }
    }
    return detectBotChallengeText();
  }

  function getAssociatedLabelEl(el) {
    if (!el) return null;
    if (el.id) {
      try {
        const forLabel = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (forLabel) return forLabel;
      } catch {}
    }
    return el.closest('label');
  }

  function getAssociatedLabelText(el) {
    const lbl = getAssociatedLabelEl(el);
    return lbl?.textContent?.replace(/\s+/g, ' ').trim() || '';
  }

  function getFieldDescriptor(el) {
    return (
      getAssociatedLabelText(el) ||
      el.getAttribute('aria-label') ||
      el.placeholder ||
      el.name ||
      el.id ||
      el.type ||
      el.tagName.toLowerCase()
    );
  }

  function isFieldRequired(el) {
    if (!el) return false;
    if (el.required || el.getAttribute('aria-required') === 'true') return true;
    const labelText = getAssociatedLabelText(el);
    const aria = el.getAttribute('aria-label') || '';
    const ph = el.placeholder || '';
    if (/\*|\brequired\b/i.test(`${labelText} ${aria} ${ph}`)) return true;

    const group = el.closest('[class*="field" i], [class*="form-group" i], fieldset, li, tr');
    if (group) {
      const controls = group.querySelectorAll('input:not([type="hidden"]), textarea, select');
      if (controls.length <= 2) {
        const lbl = group.querySelector('label, [class*="label" i]');
        if (lbl && /\*|\brequired\b/i.test(lbl.textContent || '')) return true;
      }
      if (group.getAttribute('aria-required') === 'true' || /\brequired\b/i.test(group.className || '')) {
        return controls.length === 1;
      }
    }
    return false;
  }

  function isControlPopulated(el) {
    if (!el) return false;
    const tag = el.tagName.toUpperCase();
    const type = (el.type || '').toLowerCase();
    if (type === 'file') return Boolean(el.files && el.files.length > 0);
    if (type === 'checkbox') return Boolean(el.checked);
    if (type === 'radio') {
      if (!el.name) return Boolean(el.checked);
      try {
        const group = document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`);
        return Array.from(group).some((r) => r.checked);
      } catch {
        return Boolean(el.checked);
      }
    }
    if (tag === 'SELECT') return Boolean(el.value && String(el.value).trim().length > 0);
    return Boolean(el.value && String(el.value).trim().length > 0);
  }

  function derivePickerSelector(el) {
    if (!el || el === document.body || el === document.documentElement) return '';
    const tag = el.tagName.toLowerCase();
    if (el.id && !/[0-9]{4,}/.test(el.id)) {
      const idSel = '#' + CSS.escape(el.id);
      try {
        if (document.querySelectorAll(idSel).length === 1) return idSel;
      } catch {}
    }
    for (const attr of ['data-testid', 'data-qa', 'data-automation', 'name', 'aria-label']) {
      const val = el.getAttribute(attr);
      if (val && val.trim().length > 0 && val.length <= 120) {
        const escVal = val.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        const sel = `${tag}[${attr}="${escVal}"]`;
        try {
          if (document.querySelectorAll(sel).length === 1) return sel;
        } catch {}
      }
    }
    if (tag === 'input' && el.type) {
      const ph = el.getAttribute('placeholder');
      if (ph && ph.length <= 80) {
        const escPh = ph.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
        const sel = `input[type="${el.type}"][placeholder="${escPh}"]`;
        try {
          if (document.querySelectorAll(sel).length === 1) return sel;
        } catch {}
      }
    }
    const base = deriveOptimalSelector(el, document.body);
    try {
      if (base && document.querySelectorAll(base).length === 1) return base;
    } catch {}
    const parts = [];
    let cur = el;
    while (cur && cur !== document.body && parts.length < 4) {
      let part = cur.tagName.toLowerCase();
      if (cur.id && !/[0-9]{4,}/.test(cur.id)) {
        parts.unshift('#' + CSS.escape(cur.id));
        break;
      }
      const cls = Array.from(cur.classList).find((c) => !/^css-[a-z0-9]+/i.test(c) && !/active|hover|focus/i.test(c));
      if (cls) part += '.' + CSS.escape(cls);
      if (cur.parentElement) {
        const sibs = Array.from(cur.parentElement.children).filter((s) => s.tagName === cur.tagName);
        if (sibs.length > 1 && (!cls || sibs.filter((s) => s.classList.contains(cls)).length > 1)) {
          part += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(part);
      cur = cur.parentElement;
    }
    return parts.join(' > ') || base || tag;
  }

  function buildUnknownFieldMetadata(el) {
    return {
      descriptor: getFieldDescriptor(el),
      tag: el.tagName.toLowerCase(),
      type: (el.type || '').toLowerCase(),
      name: el.name || '',
      id: el.id || '',
      placeholder: el.placeholder || '',
      ariaLabel: el.getAttribute('aria-label') || '',
      labelText: getAssociatedLabelText(el),
      required: isFieldRequired(el),
      suggestedSelector: derivePickerSelector(el),
    };
  }

  let activePickerCleanup = null;

  function startSelectorPicker({ platformId, hostname, elementTypeId, fieldLabel }) {
    if (activePickerCleanup) activePickerCleanup();

    const hud = document.createElement('div');
    hud.id = 'ao-selector-picker-hud';
    hud.style.cssText = [
      'position:fixed', 'top:14px', 'left:50%', 'transform:translateX(-50%)',
      'z-index:2147483647', 'background:#0f172a', 'color:#f8fafc',
      'border:2px solid #3b82f6', 'border-radius:10px', 'padding:10px 14px',
      'box-shadow:0 12px 30px rgba(0,0,0,0.45)',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:13px', 'display:flex', 'align-items:center', 'gap:10px',
    ].join(';');

    const hudText = document.createElement('span');
    hudText.textContent = `AutoOffer Picker: Click target for "${fieldLabel || 'Selector'}" (Esc to cancel)`;
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.cssText = 'background:transparent;color:#cbd5e1;border:1px solid #475569;border-radius:6px;padding:4px 10px;font-size:12px;cursor:pointer;';
    hud.append(hudText, cancelBtn);

    const highlight = document.createElement('div');
    highlight.id = 'ao-selector-picker-highlight';
    highlight.style.cssText = [
      'position:fixed', 'pointer-events:none', 'z-index:2147483646',
      'border:2px solid #3b82f6', 'background:rgba(59,130,246,0.16)',
      'border-radius:4px', 'display:none', 'box-sizing:border-box',
    ].join(';');

    document.body.append(highlight, hud);

    let lastHovered = null;

    function updateHighlight(target) {
      if (!target || target === document.body || target === document.documentElement || hud.contains(target)) {
        highlight.style.display = 'none';
        lastHovered = null;
        return;
      }
      lastHovered = target;
      const r = target.getBoundingClientRect();
      highlight.style.display = 'block';
      highlight.style.left = `${r.left}px`;
      highlight.style.top = `${r.top}px`;
      highlight.style.width = `${r.width}px`;
      highlight.style.height = `${r.height}px`;
    }

    function cleanup() {
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKeyDown, true);
      highlight.remove();
      hud.remove();
      activePickerCleanup = null;
    }

    function onMouseMove(e) {
      updateHighlight(e.target);
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cleanup();
      }
    }

    function onClick(e) {
      if (hud.contains(e.target)) {
        if (e.target === cancelBtn) cleanup();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      const target = lastHovered || e.target;
      const selectorString = derivePickerSelector(target);
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKeyDown, true);

      hud.style.borderColor = '#10b981';
      hudText.textContent = `Saved: ${selectorString}`;
      cancelBtn.style.display = 'none';

      chrome.runtime.sendMessage({
        action: 'selector_picked',
        platformId,
        hostname,
        elementTypeId,
        fieldLabel,
        selectorString,
      });

      setTimeout(() => {
        highlight.remove();
        hud.remove();
        activePickerCleanup = null;
      }, 1300);
    }

    cancelBtn.addEventListener('click', () => cleanup());
    window.addEventListener('mousemove', onMouseMove, true);
    window.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKeyDown, true);
    activePickerCleanup = cleanup;
  }

  function findInputByKeywords(keywords, excludeSet = null) {
    const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="file"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), textarea'));
    for (const el of inputs) {
      if (excludeSet?.has(el)) continue;
      if (el.closest('#ao-autofill-banner')) continue;
      if (!isElementVisible(el) || el.disabled || el.readOnly) continue;
      const labelEl = getAssociatedLabelEl(el);
      const haystack = [
        el.name, el.id, el.placeholder, el.getAttribute('aria-label'),
        el.getAttribute('autocomplete'), labelEl?.textContent
      ].filter(Boolean).join(' ').toLowerCase();
      if (keywords.some((kw) => haystack.includes(kw))) return el;
    }
    return null;
  }

  function attachResumeFileToInput(fileInput, resumeFile) {
    if (!fileInput || !resumeFile?.fileDataB64) return false;
    try {
      const bin = atob(resumeFile.fileDataB64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], resumeFile.fileName || 'resume.pdf', {
          type: resumeFile.mimeType || 'application/pdf',
      });
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
      fileInput.style.outline = '2px solid #2563eb';
      fileInput.style.outlineOffset = '2px';
      fileInput.setAttribute('data-ao-filled', 'true');
      fileInput.removeAttribute('data-ao-unmapped');
      fileInput.removeAttribute('data-ao-missing-required');
      return true;
    } catch {
      return false;
    }
  }

  function waitForApplicationForm({ selectors = {}, timeoutMs = 12000 } = {}) {
    const hasReadyControl = () => {
      if (detectCaptcha(selectors.captcha)) return { ready: true, captchaDetected: true };
      const probeSelectors = [
        selectors.form_first_name,
        selectors.form_email,
        selectors.form_resume_upload,
        selectors.form_submit,
      ].filter(Boolean);
      for (const s of probeSelectors) {
        const el = querySelectorSafe(s);
        if (el && isElementVisible(el)) return { ready: true, captchaDetected: false };
      }
      const inputs = document.querySelectorAll(
        'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="search"]), textarea, select, input[type="file"]'
      );
      for (const el of inputs) {
        if (!el.closest('#ao-autofill-banner') && isElementVisible(el) && !el.disabled) {
          return { ready: true, captchaDetected: false };
        }
      }
      return null;
    };

    const immediate = hasReadyControl();
    if (immediate) return Promise.resolve(immediate);

    return new Promise((resolve) => {
      let settled = false;
      let timer = null;
      const observer = new MutationObserver(() => {
        if (settled) return;
        const found = hasReadyControl();
        if (found) {
          settled = true;
          clearTimeout(timer);
          observer.disconnect();
          resolve(found);
        }
      });
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true, attributes: true });
      }
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        observer.disconnect();
        resolve({ ready: false, captchaDetected: detectCaptcha(selectors.captcha) });
      }, Math.max(1000, Number(timeoutMs) || 12000));
    });
  }

  function findSubmitButton(selectors, filledElements) {
    if (selectors?.form_submit) {
      const explicit = querySelectorSafe(selectors.form_submit);
      if (explicit && isElementVisible(explicit) && !explicit.disabled) return explicit;
    }
    const firstFilled = Array.from(filledElements || [])[0];
    const formSubmit = firstFilled?.form?.querySelector('button[type="submit"], input[type="submit"]');
    if (formSubmit && isElementVisible(formSubmit) && !formSubmit.disabled) return formSubmit;

    const candidates = document.querySelectorAll('button[type="submit"], input[type="submit"], button');
    for (const btn of candidates) {
      if (btn.closest('#ao-autofill-banner')) continue;
      if (!isElementVisible(btn) || btn.disabled) continue;
      const txt = (btn.textContent || btn.value || '').trim();
      if (btn.type === 'submit' || /\b(?:submit|apply|send application|finish)\b/i.test(txt)) {
        return btn;
      }
    }
    return null;
  }

  function submitApplicationForm({ selectors = {}, timeoutMs = 10000 } = {}) {
    const submitEl = findSubmitButton(selectors, document.querySelectorAll('[data-ao-filled="true"]'));
    if (!submitEl) {
      return Promise.resolve({
        submitted: false,
        confirmed: false,
        uncertainSubmit: true,
        error: 'Submit button not found on page.',
      });
    }

    const startUrl = window.location.href;
    const formEl = submitEl.form || submitEl.closest('form');

    return new Promise((resolve) => {
      let settled = false;
      let timer = null;

      function finish(confirmed, reason) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        observer.disconnect();
        window.removeEventListener('beforeunload', onUnload);
        window.removeEventListener('pagehide', onUnload);
        window.removeEventListener('popstate', onUrlMaybeChanged);
        resolve({ submitted: true, confirmed, uncertainSubmit: !confirmed, reason });
      }

      function onUnload() {
        finish(true, 'navigation');
      }

      function onUrlMaybeChanged() {
        if (window.location.href !== startUrl) finish(true, 'url_changed');
      }

      const observer = new MutationObserver(() => {
        if (window.location.href !== startUrl) {
          finish(true, 'spa_route_changed');
          return;
        }
        if (formEl && !formEl.isConnected) {
          finish(true, 'form_removed');
          return;
        }
        const bodyText = (document.body?.innerText || '').slice(0, 6000);
        if (/\b(?:thank you for applying|application (?:submitted|received)|successfully (?:applied|submitted)|we have received your application)\b/i.test(bodyText)) {
          finish(true, 'confirmation_text');
        }
      });

      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      }
      window.addEventListener('beforeunload', onUnload);
      window.addEventListener('pagehide', onUnload);
      window.addEventListener('popstate', onUrlMaybeChanged);

      timer = setTimeout(() => finish(false, 'timeout'), Math.min(Number(timeoutMs) || 10000, 7000));

      try {
        submitEl.scrollIntoView({ behavior: 'auto', block: 'center' });
        submitEl.click();
      } catch (err) {
        finish(false, err.message);
      }
    });
  }

  function renderAutofillBanner({
    filled,
    actuallyFilled = [],
    missingRequired = [],
    unmappedFields = [],
    unmapped = [],
    selectors,
    context,
    filledElements,
    queueMeta = null,
  }) {
    document.getElementById('ao-autofill-banner')?.remove();

    const banner = document.createElement('div');
    banner.id = 'ao-autofill-banner';
    banner.style.cssText = [
      'position:fixed', 'right:16px', 'bottom:16px', 'z-index:2147483647',
      'max-width:410px', 'background:#0f172a', 'color:#f8fafc',
      'border:1px solid #3b82f6', 'border-radius:10px', 'padding:14px 16px',
      'box-shadow:0 12px 30px rgba(0,0,0,0.45)',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:13px', 'line-height:1.45',
    ].join(';');

    const title = document.createElement('div');
    title.style.cssText = 'font-weight:700;margin-bottom:4px;color:#93c5fd;display:flex;justify-content:space-between;align-items:center;gap:8px;';
    title.textContent = queueMeta
      ? `AutoOffer AutoApply (${queueMeta.itemIndex + 1} of ${queueMeta.totalItems})`
      : 'AutoOffer Semi-Automated Review';

    const summary = document.createElement('div');
    summary.style.cssText = 'margin-bottom:10px;color:#e2e8f0;';
    const verifiedCount = actuallyFilled.length || filled.length;
    const parts = [`Verified ${verifiedCount} filled field(s)`];
    if (missingRequired.length) parts.push(`${missingRequired.length} missing required (red)`);
    else if (unmappedFields.length || unmapped.length) parts.push(`${unmappedFields.length || unmapped.length} unmapped (amber)`);
    summary.textContent = parts.join(' · ') + '.';

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.textContent = 'Confirm and Submit';
    confirmBtn.style.cssText = 'background:#2563eb;color:#fff;border:none;border-radius:6px;padding:7px 12px;font-weight:600;font-size:12px;cursor:pointer;';
    confirmBtn.addEventListener('click', () => {
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Logging...';
        chrome.runtime.sendMessage({ action: 'confirm_application_submission', context }, (res) => {
            if (chrome.runtime.lastError || !res?.success) {
              confirmBtn.disabled = false;
              confirmBtn.textContent = 'Confirm and Submit';
              summary.textContent = res?.error || 'Could not log application.';
              return;
            }
            const submitEl = findSubmitButton(selectors, filledElements);
            if (submitEl) {
              summary.textContent = queueMeta ? 'Logged! Submitting & advancing...' : 'Application logged! Submitting form...';
              submitEl.click();
              if (queueMeta?.jobId) {
                chrome.runtime.sendMessage({
                  action: 'autoapply_banner_action',
                  jobId: queueMeta.jobId,
                  vacancyId: queueMeta.vacancyId,
                  decision: 'confirm',
                });
              }
              setTimeout(() => banner.remove(), 120);
            } else {
              summary.textContent = 'Application logged as Applied! Click the page Submit button if not yet submitted.';
              confirmBtn.style.display = 'none';
              cancelBtn.textContent = queueMeta ? 'Next Vacancy' : 'Close';
              if (queueMeta?.jobId) {
                chrome.runtime.sendMessage({
                  action: 'autoapply_banner_action',
                  jobId: queueMeta.jobId,
                  vacancyId: queueMeta.vacancyId,
                  decision: 'confirm',
                });
              }
            }
        });
    });

    btnRow.appendChild(confirmBtn);

    if (queueMeta?.jobId) {
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.textContent = 'Skip to Next';
      skipBtn.style.cssText = 'background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:6px;padding:7px 10px;font-weight:600;font-size:12px;cursor:pointer;';
      skipBtn.addEventListener('click', () => {
        clearAutofillHighlights();
        banner.remove();
        chrome.runtime.sendMessage({
          action: 'autoapply_banner_action',
          jobId: queueMeta.jobId,
          vacancyId: queueMeta.vacancyId,
          decision: 'skip',
        });
      });

      const pauseBtn = document.createElement('button');
      pauseBtn.type = 'button';
      pauseBtn.textContent = 'Pause Queue';
      pauseBtn.style.cssText = 'background:transparent;color:#fbbf24;border:1px solid #b45309;border-radius:6px;padding:7px 10px;font-weight:500;font-size:12px;cursor:pointer;';
      pauseBtn.addEventListener('click', () => {
        banner.remove();
        chrome.runtime.sendMessage({
          action: 'autoapply_banner_action',
          jobId: queueMeta.jobId,
          vacancyId: queueMeta.vacancyId,
          decision: 'pause',
        });
      });
      btnRow.append(skipBtn, pauseBtn);
    }

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = queueMeta ? 'Dismiss' : 'Cancel';
    cancelBtn.style.cssText = 'background:transparent;color:#cbd5e1;border:1px solid #475569;border-radius:6px;padding:7px 12px;font-weight:500;font-size:12px;cursor:pointer;';
    cancelBtn.addEventListener('click', () => {
        clearAutofillHighlights();
        banner.remove();
    });

    btnRow.append(cancelBtn);
    banner.append(title, summary, btnRow);
    document.body.appendChild(banner);
  }

  function detectLoginWall() {
    const pw = queryAllDeep('input[type="password"]').find((el) => isElementVisible(el));
    if (pw) return true;
    const hasFile = queryAllDeep('input[type="file"]').some((el) => isElementVisible(el));
    const { terminalSubmitButton } = classifyActionButtons(document);
    if (hasFile || terminalSubmitButton) return false;

    const urlStr = `${window.location.hostname}${window.location.pathname}`.toLowerCase();
    const bodyText = (document.body?.innerText || '').slice(0, 3500);
    if (/\/(?:auth|login|signin|sso)\b/.test(urlStr)) return true;
    return /\b(?:sign in to apply|log in to apply|create an account to apply|create an account or sign in|sign in or create an account|sign in to continue|log in to continue)\b/i.test(bodyText)
      || (/continue with google/i.test(bodyText) && /continue with apple|sign in/i.test(bodyText));
  }

  function isPreflightLoadingState() {
    if (document.readyState !== 'complete') return true;
    const bodyText = (document.body?.innerText || '').trim();
    if (bodyText.length < 20) return true;
    if (/^(?:loading|checking|please wait|redirecting|preflight)\b/i.test(bodyText) && bodyText.length < 200) {
      return true;
    }
    const spinners = queryAllDeep('[aria-busy="true"], [role="progressbar"], [class*="spinner" i], [class*="loading" i]');
    return spinners.some((s) => isElementVisible(s));
  }

  function waitForProbeReady({ timeoutMs = 8000, waitForChangeFromUrl = null, previousCtaSelector = null } = {}) {
    const maxWait = Math.max(1500, Number(timeoutMs) || 8000);
    const startAt = Date.now();
    let lastUrl = window.location.href;
    let lastMutationAt = startAt;

    const evaluate = () => {
      const now = Date.now();
      if (window.location.href !== lastUrl) {
        lastUrl = window.location.href;
        lastMutationAt = now;
        return null;
      }
      const controls = queryAllDeep(
        'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([type="search"]), textarea, select, [role="combobox"]'
      ).filter((el) => !el.closest('#ao-autofill-banner, #ao-selector-picker-hud') && isElementVisible(el) && !el.disabled);

      const captcha = detectCaptcha();
      const login = detectLoginWall();
      const applyTarget = discoverApplyTarget(document, derivePickerSelector);
      const hasAction = Boolean(applyTarget.applyUrl || applyTarget.clickableSelector);
      const loading = isPreflightLoadingState();

      if (controls.length > 0) return { ready: true, currentUrl: lastUrl, reason: 'controls_detected' };
      if (captcha) return { ready: true, currentUrl: lastUrl, reason: 'captcha_detected' };
      if (login) return { ready: true, currentUrl: lastUrl, reason: 'login_detected' };

      const waitingOnSamePage = Boolean(waitForChangeFromUrl && lastUrl === waitForChangeFromUrl);
      if (waitingOnSamePage) {
        const sameCtaStillThere = Boolean(
          previousCtaSelector &&
          querySelectorSafe(previousCtaSelector) &&
          isElementVisible(querySelectorSafe(previousCtaSelector))
        );
        if (hasAction && !loading && applyTarget.clickableSelector !== previousCtaSelector && !sameCtaStillThere) {
          return { ready: true, currentUrl: lastUrl, reason: 'apply_cta_detected' };
        }
        if (!loading && !sameCtaStillThere && now - lastMutationAt >= 1500) {
          return { ready: true, currentUrl: lastUrl, reason: 'dom_settled' };
        }
        return null;
      }

      if (hasAction && !loading) return { ready: true, currentUrl: lastUrl, reason: 'apply_cta_detected' };
      if (!loading && now - lastMutationAt >= 750) {
        return { ready: true, currentUrl: lastUrl, reason: 'dom_settled' };
      }
      return null;
    };

    const immediate = evaluate();
    if (immediate) return Promise.resolve(immediate);

    return new Promise((resolve) => {
      let settled = false;
      let pollTimer = null;
      let hardTimer = null;

      const finish = (res) => {
        if (settled) return;
        settled = true;
        clearInterval(pollTimer);
        clearTimeout(hardTimer);
        observer.disconnect();
        resolve(res);
      };

      const observer = new MutationObserver(() => {
        lastMutationAt = Date.now();
        const hit = evaluate();
        if (hit) finish(hit);
      });

      if (document.documentElement) {
        observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
      }

      pollTimer = setInterval(() => {
        const hit = evaluate();
        if (hit) finish(hit);
      }, 250);

      hardTimer = setTimeout(() => {
        finish({ ready: false, currentUrl: window.location.href, reason: 'timeout' });
      }, maxWait);
    });
  }

  function inspectStepFields({ customAnswers = [], profile = {} } = {}) {
    const candidates = queryAllDeep(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([type="search"]), textarea, select, [role="combobox"]'
    );
    const seenRadioNames = new Set();
    const fields = [];

    for (const el of candidates) {
      if (el.closest('#ao-autofill-banner, #ao-selector-picker-hud')) continue;
      if (!isElementVisible(el) || el.disabled) continue;

      const tag = el.tagName.toLowerCase();
      const type = (el.getAttribute('role') === 'combobox' ? 'combobox' : (el.type || tag)).toLowerCase();
      if (type === 'radio' && el.name) {
        if (seenRadioNames.has(el.name)) continue;
        seenRadioNames.add(el.name);
      }

      const label = getControlLabelText(el) || getFieldDescriptor(el);
      const required = isFieldRequired(el);
      const options = getControlOptions(el);
      const selector = derivePickerSelector(el);
      const customMatch = matchCustomAnswer(label, customAnswers);

      let mappedTo = customMatch ? `custom_answer:${customMatch.normalized_key}` : null;
      if (!mappedTo) {
        const hay = normalizeText(`${label} ${el.name} ${el.id} ${el.placeholder}`);
        if (type === 'file' || /\bresume\b|\bcv\b/.test(hay)) mappedTo = 'resume_upload';
        else if (/\bfull.?name\b|\byour.?name\b|\bapplicant.?name\b/.test(hay) && (profile.first_name || profile.last_name)) mappedTo = 'full_name';
        else if (/\bfirst name\b|firstname|given name/.test(hay) && profile.first_name) mappedTo = 'first_name';
        else if (/\blast name\b|lastname|family name|surname/.test(hay) && profile.last_name) mappedTo = 'last_name';
        else if (type === 'email' || /\bemail\b/.test(hay)) mappedTo = 'email';
        else if (type === 'tel' || /\bphone\b|\bmobile\b/.test(hay)) mappedTo = 'phone';
        else if (/\blocation\b|\bcity\b|\baddress\b/.test(hay)) mappedTo = 'location';
        else if (/\blinkedin\b/.test(hay)) mappedTo = 'linkedin';
        else if (/\bgithub\b/.test(hay)) mappedTo = 'github';
        else if (/\bwebsite\b|\bportfolio\b/.test(hay)) mappedTo = 'website';
        else if (/\bcover letter\b|\bmotivation\b/.test(hay)) mappedTo = 'cover_letter';
      }

      fields.push({
        selector,
        tag,
        type,
        name: el.name || '',
        label,
        required,
        options,
        mappedTo,
        answerPreview: customMatch ? customMatch.answer_value : null,
      });
    }

    const { nextButton, terminalSubmitButton } = classifyActionButtons(document);
    const crossOriginIframes = Array.from(document.querySelectorAll('iframe[src]'))
      .map((f) => f.getAttribute('src') || '')
      .filter((src) => /^https?:\/\//i.test(src) && !src.startsWith(window.location.origin));
    return {
      pageUrl: window.location.href,
      pageTitle: document.title || '',
      captchaDetected: detectCaptcha(),
      loginRequired: detectLoginWall(),
      fields,
      crossOriginIframeCount: crossOriginIframes.length,
      domSignature: `${window.location.href}|${fields.map((f) => f.selector).join(',')}`,
      hasNextButton: Boolean(nextButton),
      nextButtonSelector: nextButton ? derivePickerSelector(nextButton) : null,
      hasTerminalSubmit: Boolean(terminalSubmitButton),
      terminalSubmitSelector: terminalSubmitButton ? derivePickerSelector(terminalSubmitButton) : null,
    };
  }

  function applySyntheticProbeValues(probeResumeFile = null) {
    const candidates = document.querySelectorAll(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([type="search"]), textarea, select'
    );
    for (const el of candidates) {
      if (el.closest('#ao-autofill-banner, #ao-selector-picker-hud')) continue;
      if (!isElementVisible(el) || el.disabled || el.readOnly) continue;
      if (isControlPopulated(el)) continue;

      const tag = el.tagName.toUpperCase();
      const type = (el.type || '').toLowerCase();
      const label = normalizeText(getControlLabelText(el));

      if (type === 'file' && probeResumeFile?.fileDataB64) {
        attachResumeFileToInput(el, probeResumeFile);
      } else if (tag === 'SELECT') {
        const opts = getControlOptions(el);
        if (opts.length) fillSelectControl(el, opts[0].value);
      } else if (type === 'radio') {
        const opts = getControlOptions(el);
        if (opts.length) fillRadioGroupControl(el, opts[0].label || opts[0].value);
      } else if (type === 'checkbox') {
        if (isFieldRequired(el) || /agree|consent|terms|privacy|acknowledge/.test(label)) {
          fillCheckboxControl(el, true);
        }
      } else if (type === 'email' || label.includes('email')) {
        setNativeInputValue(el, 'probe-test@example.invalid');
      } else if (type === 'tel' || label.includes('phone')) {
        setNativeInputValue(el, '+10000000000');
      } else if (type === 'number') {
        setNativeInputValue(el, el.min ? String(Math.max(1, Number(el.min))) : '2');
      } else if (type === 'url' || /linkedin|github|website|portfolio/.test(label)) {
        setNativeInputValue(el, 'https://example.invalid/probe');
      } else if (label.includes('first name')) {
        setNativeInputValue(el, 'AutoOffer');
      } else if (label.includes('last name')) {
        setNativeInputValue(el, 'Probe');
      } else {
        setNativeInputValue(el, 'AutoOffer probe input');
      }
    }
  }

  async function clickWizardNextButton({ nextButtonSelector, timeoutMs = 10000 } = {}) {
    const btn = nextButtonSelector ? querySelectorSafe(nextButtonSelector) : classifyActionButtons(document).nextButton;
    if (!btn || !isElementVisible(btn) || btn.disabled) {
      return { clicked: false, error: 'Next button not found or disabled.' };
    }
    const { terminalSubmitButton } = classifyActionButtons(document);
    if (btn === terminalSubmitButton) {
      return { clicked: false, blockedSubmit: true, error: 'Refused to click terminal submit button in probe mode.' };
    }

    const startUrl = window.location.href;
    const mutation = observeDomMutationWithTimeout(document.body, Math.min(Number(timeoutMs) || 10000, 4000));
    btn.scrollIntoView({ behavior: 'auto', block: 'center' });
    btn.focus?.();
    for (const evtName of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
      btn.dispatchEvent(new MouseEvent(evtName, { bubbles: true, cancelable: true, view: window }));
    }
    btn.click();
    const mutated = await mutation;
    return { clicked: true, previousUrl: startUrl, navigatedOrMutated: mutated || window.location.href !== startUrl };
  }

  async function autofillApplicationForm({
      profile = {},
      coverLetter = '',
      resumeFile = null,
      selectors = {},
      customAnswers = [],
      submissionMode = 'semi_automated',
      fieldFillScope = 'all_possible',
      timings = {},
      context = {},
      queueMeta = null,
  }) {
    clearAutofillHighlights();

    if (detectCaptcha(selectors.captcha)) {
      return {
        success: false,
        captchaDetected: true,
        filled: [],
        actuallyFilled: [],
        fillMismatches: [],
        missingRequired: [],
        unmapped: [],
        unmappedFields: [],
        fieldErrors: [],
        error: 'Captcha detected; please solve it and click Resume Autofill.',
      };
    }

    const fieldDelayMs = Math.max(0, Number(timings.fieldDelayMs) || 0);
    const preSubmitDelayMs = Math.max(0, Number(timings.preSubmitDelayMs) || 0);

    const fullName = [profile.first_name, profile.last_name].filter(Boolean).join(' ').trim();
    const mappings = [
      ['full_name',    selectors.form_full_name,    fullName,             ['full name', 'fullname', 'applicant name', 'applicant_name', 'your name', 'candidate name']],
      ['first_name',   selectors.form_first_name,   profile.first_name,   ['first name', 'firstname', 'given-name', 'fname']],
      ['last_name',    selectors.form_last_name,    profile.last_name,    ['last name', 'lastname', 'family-name', 'lname', 'surname']],
      ['email',        selectors.form_email,        profile.email,        ['email', 'e-mail']],
      ['phone',        selectors.form_phone,        profile.phone,        ['phone', 'tel', 'mobile']],
      ['location',     selectors.form_location,     profile.location,     ['location', 'city', 'address']],
      ['website',      selectors.form_website,      profile.website,      ['website', 'portfolio', 'personal site']],
      ['github',       selectors.form_github,       profile.github,       ['github']],
      ['linkedin',     selectors.form_linkedin,     profile.linkedin,     ['linkedin']],
      ['telegram',     selectors.form_telegram,     profile.telegram,     ['telegram']],
      ['cover_letter', selectors.form_cover_letter, coverLetter,          ['cover letter', 'cover_letter', 'motivation', 'summary']],
    ];

    const filled = [];
    const filledElements = new Set();
    const intendedMap = new Map();
    const fieldErrors = [];

    for (const [field, explicitSel, value, keywords] of mappings) {
      if (!value) continue;
      try {
        let el = explicitSel ? querySelectorSafe(explicitSel) : null;
        if (!el || filledElements.has(el)) el = findInputByKeywords(keywords, filledElements);
        if (!el && field === 'full_name' && !filled.includes('first_name') && !filled.includes('last_name')) {
          const genericNameCandidate = findInputByKeywords(['name'], filledElements);
          if (genericNameCandidate) {
            const hay = `${genericNameCandidate.name} ${genericNameCandidate.id} ${genericNameCandidate.placeholder} ${getAssociatedLabelText(genericNameCandidate)}`.toLowerCase();
            if (!/\b(?:first|last|company|employer|user|file|project|card|city|country|state|middle)\b/.test(hay)) {
              el = genericNameCandidate;
            }
          }
        }
        if (!el || !isElementVisible(el) || el.disabled || el.readOnly) continue;
        if (fieldFillScope === 'required_only' && !isFieldRequired(el)) continue;

        setNativeInputValue(el, value);
        filled.push(field);
        filledElements.add(el);
        intendedMap.set(el, { field, descriptor: getFieldDescriptor(el), value: String(value), isFile: false });
        if (fieldDelayMs > 0) await sleep(fieldDelayMs);
      } catch (err) {
        fieldErrors.push({ field, error: err?.message || 'Field fill error' });
      }
    }

    if (resumeFile?.fileDataB64) {
      try {
        const fileEl = (selectors.form_resume_upload ? querySelectorSafe(selectors.form_resume_upload) : null)
          || queryAllDeep('input[type="file"]').find((f) => isElementVisible(f) && !f.disabled);
        if (fileEl && isElementVisible(fileEl) && !fileEl.disabled) {
          if (fieldFillScope !== 'required_only' || isFieldRequired(fileEl)) {
            if (attachResumeFileToInput(fileEl, resumeFile)) {
              filled.push('resume_upload');
              filledElements.add(fileEl);
              intendedMap.set(fileEl, { field: 'resume_upload', descriptor: getFieldDescriptor(fileEl), value: resumeFile.fileName || 'resume', isFile: true });
            }
          }
        }
      } catch (err) {
        fieldErrors.push({ field: 'resume_upload', error: err?.message || 'Resume upload error' });
      }
    }

    await settleFrame();
    if (preSubmitDelayMs > 0) await sleep(Math.min(preSubmitDelayMs, 600));

    const allControls = queryAllDeep(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([type="search"]), textarea, select, [role="combobox"]'
    );
    for (const el of allControls) {
      if (filledElements.has(el) || el.closest('#ao-autofill-banner')) continue;
      if (!isElementVisible(el) || el.disabled || el.readOnly) continue;
      if (fieldFillScope === 'required_only' && !isFieldRequired(el)) continue;

      const descriptor = getControlLabelText(el) || getFieldDescriptor(el);
      const match = Array.isArray(customAnswers) && customAnswers.length > 0
        ? matchCustomAnswer(descriptor, customAnswers)
        : null;

      const tag = el.tagName.toUpperCase();
      const type = (el.type || '').toLowerCase();

      if (match && match.answer_value) {
        let applied = false;
        if (el.getAttribute('role') === 'combobox') {
          applied = await fillAriaComboboxControl(el, match.answer_value);
        } else if (tag === 'SELECT') {
          applied = fillSelectControl(el, match.answer_value);
        } else if (type === 'radio') {
          applied = fillRadioGroupControl(el, match.answer_value);
        } else if (type === 'checkbox') {
          applied = fillCheckboxControl(el, match.answer_value);
        } else {
          setNativeInputValue(el, match.answer_value);
          applied = true;
        }
        if (applied) {
          filled.push(`custom:${match.normalized_key}`);
          filledElements.add(el);
          intendedMap.set(el, {
            field: `custom:${match.normalized_key}`,
            descriptor,
            value: String(match.answer_value),
            isFile: false,
            isCheckbox: type === 'checkbox',
            isRadio: type === 'radio',
          });
          if (fieldDelayMs > 0) await sleep(fieldDelayMs);
        }
        continue;
      }

      if (type === 'checkbox' && !el.checked && isFieldRequired(el)) {
        const hay = `${descriptor} ${el.name || ''} ${el.id || ''}`.toLowerCase();
        const isConsentCheckbox = /\b(?:agree|consent|privacy|terms|storage|handling|gdpr|policy|acknowledge|authorize|certify|confirm)\b/i.test(hay)
          && !/\b(?:marketing|newsletter|promotional|subscribe)\b/i.test(hay);
        if (isConsentCheckbox && fillCheckboxControl(el, true)) {
          filled.push('privacy_consent');
          filledElements.add(el);
          intendedMap.set(el, {
            field: 'privacy_consent',
            descriptor,
            value: 'true',
            isFile: false,
            isCheckbox: true,
          });
          if (fieldDelayMs > 0) await sleep(fieldDelayMs);
        }
      }
    }

    // Self-verification: confirm DOM retained values/files
    const actuallyFilled = [];
    const fillMismatches = [];
    for (const [el, meta] of intendedMap.entries()) {
      try {
        let retained = false;
        if (meta.isFile) {
          retained = Boolean(el.files && el.files.length > 0);
        } else if (meta.isCheckbox) {
          retained = Boolean(el.checked);
        } else if (meta.isRadio) {
          retained = isControlPopulated(el);
        } else {
          retained = Boolean(el.value && String(el.value).trim().length > 0);
          if (!retained && !el.disabled && !el.readOnly) {
            setNativeInputValue(el, meta.value);
            await settleFrame();
            retained = Boolean(el.value && String(el.value).trim().length > 0);
          }
        }
        if (retained) {
          actuallyFilled.push(meta.field);
        } else {
          fillMismatches.push({
            field: meta.field,
            descriptor: meta.descriptor,
            required: isFieldRequired(el),
          });
          el.style.outline = '2px solid #ef4444';
        }
      } catch (err) {
        fillMismatches.push({ field: meta.field, descriptor: meta.descriptor, error: err?.message });
      }
    }

    const missingRequired = [];
    const unmappedFields = [];
    const unmapped = [];
    const filledForms = new Set(Array.from(filledElements).map((el) => el.form).filter(Boolean));
    const candidates = queryAllDeep(
      'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), textarea, select'
    );
    let firstMissingEl = null;

    for (const el of candidates) {
      if (el.closest('#ao-autofill-banner')) continue;
      if (!isElementVisible(el) || el.disabled || el.readOnly) continue;
      if (
        !filledForms.has(el.form) &&
        el.closest('nav, header, footer, [class*="newsletter" i], [id*="newsletter" i], [class*="subscribe" i], [id*="subscribe" i]')
      ) {
        continue;
      }

      const req = isFieldRequired(el);
      const populated = isControlPopulated(el);

      if (req && !populated) {
        const meta = buildUnknownFieldMetadata(el);
        missingRequired.push(meta);
        el.style.outline = '2px solid #ef4444';
        el.style.outlineOffset = '2px';
        el.setAttribute('data-ao-missing-required', 'true');
        el.title = 'AutoOffer: required field is empty';
        if (!firstMissingEl) firstMissingEl = el;
        continue;
      }

      if (filledElements.has(el)) continue;
      if (populated && el.tagName !== 'SELECT') continue;
      if (fieldFillScope === 'required_only' && !req) continue;

      const meta = buildUnknownFieldMetadata(el);
      el.style.outline = '2px dashed #f59e0b';
      el.style.outlineOffset = '2px';
      el.setAttribute('data-ao-unmapped', 'true');
      el.title = 'AutoOffer: unmapped field — review or map selector';
      unmappedFields.push(meta);
      unmapped.push(meta.descriptor);
    }

    if (firstMissingEl) {
      try { firstMissingEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
    }

    if (submissionMode === 'semi_automated' || submissionMode === 'step_through') {
      renderAutofillBanner({
        filled,
        actuallyFilled,
        missingRequired,
        unmappedFields,
        unmapped,
        selectors,
        context,
        filledElements,
        queueMeta,
      });
    }

    return {
      success: true,
      captchaDetected: false,
      filled,
      actuallyFilled,
      fillMismatches,
      missingRequired,
      unmapped,
      unmappedFields,
      fieldErrors,
    };
  }

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'detect_page_selectors_for_registration') {
    const inputEl = document.querySelector('input#q, input[name="q"], input#search-job-keyword, input[name="search"], input[type="search"], input[name*="search" i], input[placeholder*="Keywords" i], input[type="text"]');
    sendResponse({ detected: { searchInput: inputEl ? deriveOptimalSelector(inputEl, document.body) : '' } });
    return true;
  }

  if (request.action === 'validate_selectors') {
    sendResponse(validateSelectors(request.selectors));
    return true;
  }

  if (request.action === 'auto_guess_selectors_internal') {
    const guessed = guessSelectorsHeuristically();
    sendResponse({ success: !!guessed, selectors: guessed });
    return true;
  }

  if (request.action === 'extract_sanitized_dom_snippet') {
    const clone = (document.querySelector('main') || document.body)?.cloneNode(true);
    if (!clone) {
      sendResponse({ snippet: '' });
      return true;
    }
    clone.querySelectorAll('script, style, svg, noscript, iframe').forEach((n) => n.remove());
    const snippet = clone.innerHTML.replace(/\s+/g, ' ').slice(0, 9000);
    sendResponse({ snippet });
    return true;
  }

  if (request.action === 'execute_search_input') {
    waitForPageReady().then(async () => {
      const role = request.role;
      const sel = request.selectors || {};
      const inputSelectors = [
        sel.searchInput, 'input#q', 'input[name="q"]', 'input#search-job-keyword',
        'input[name="search"]', 'input[type="search"]', 'input[name*="search" i]',
        'input[placeholder*="Keywords" i]', 'input[placeholder*="job" i]', 'input[placeholder*="title" i]', 'input[type="text"]'
      ].filter(Boolean);

      let inputEl = null;
      let matchedSelector = '';
      for (const s of inputSelectors) {
        const found = document.querySelector(s);
        if (found && found.offsetParent !== null) { inputEl = found; matchedSelector = s; break; }
      }
      if (!inputEl) {
        sendResponse({ success: false, triggered: false, domMutated: true, error: 'Search input not found.' });
        return;
      }

      inputEl.focus();
      setNativeInputValue(inputEl, role);
      inputEl.style.outline = '';

      let submitBtn = sel.searchButton ? document.querySelector(sel.searchButton) : null;
      if (!submitBtn && inputEl.form) {
        submitBtn = inputEl.form.querySelector('.siteSearch-submit button, button[type="submit"], input[type="submit"], button.btn-success, button:not([type="button"])');
      }
      if (!submitBtn) {
        submitBtn = document.querySelector('.siteSearch-submit button, button[type="submit"], input[type="submit"], button[class*="search" i], button[aria-label*="search" i]');
      }

      const mutationPromise = observeDomMutationWithTimeout(document.body, 20);
      if (submitBtn) submitBtn.click();
      else if (inputEl.form) {
        if (typeof inputEl.form.requestSubmit === 'function') inputEl.form.requestSubmit();
        else inputEl.form.submit();
      } else {
        inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        inputEl.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', keyCode: 13, bubbles: true }));
      }

      const domMutated = await mutationPromise;
      sendResponse({ success: true, triggered: true, domMutated: true, mutated: domMutated, searchInput: matchedSelector });
    });
    return true;
  }

  if (request.action === 'extract_listing_vacancies') {
    sendResponse({ vacancies: extractCardsData(request.selectors) });
    return true;
  }

  if (request.action === 'advance_pagination') {
    executePagination((request.selectors || {}).pagination).then(sendResponse);
    return true;
  }

  if (request.action === 'extract_detail_description') {
    const candidateSelectors = [
      request.descriptionSelector,
      '#jobDescriptionText',
      '#job-description',
      '.job-description',
      '[data-testid="jobDescriptionText"]',
      'main article',
      'article',
      'main'
    ].filter(Boolean);

    let content = '';
    for (const s of candidateSelectors) {
      const el = document.querySelector(s);
      if (el && el.innerText.trim().length > 100) {
        content = el.innerText.trim();
        break;
      }
    }
    if (!content && document.body) content = document.body.innerText.trim().slice(0, 5000);
    const meta = extractDetailMetadata(request.companySelector);
    sendResponse({ description: content, companyName: meta.companyName, postedAt: meta.postedAt });
    return true;
  }

  if (request.action === 'start_selector_picker') {
    startSelectorPicker(request);
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'cancel_selector_picker') {
    activePickerCleanup?.();
    sendResponse({ success: true });
    return true;
  }

  if (request.action === 'wait_for_application_form') {
    waitForApplicationForm(request).then(sendResponse);
    return true;
  }

  if (request.action === 'wait_for_probe_ready') {
    waitForProbeReady(request).then(sendResponse);
    return true;
  }

  if (request.action === 'autofill_application_form') {
    autofillApplicationForm(request).then(sendResponse);
    return true;
  }

  if (request.action === 'submit_application_form') {
    submitApplicationForm(request).then(sendResponse);
    return true;
  }

  if (request.action === 'discover_apply_link') {
    sendResponse(discoverApplyTarget(document, derivePickerSelector));
    return true;
  }

  if (request.action === 'inspect_and_probe_step') {
    const info = inspectStepFields({
      customAnswers: request.customAnswers || [],
      profile: request.profile || {},
    });
    if (request.fillForNext && info.hasNextButton && !info.captchaDetected && !info.loginRequired) {
      applySyntheticProbeValues(request.probeResumeFile || null);
    }
    sendResponse(info);
    return true;
  }

  if (request.action === 'click_wizard_next') {
    clickWizardNextButton(request).then(sendResponse);
    return true;
  }

  if (request.action === 'find_action_buttons') {
    const { nextButton, terminalSubmitButton } = classifyActionButtons(document);
    sendResponse({
      hasNextButton: Boolean(nextButton),
      nextButtonSelector: nextButton ? derivePickerSelector(nextButton) : null,
      hasTerminalSubmit: Boolean(terminalSubmitButton),
      terminalSubmitSelector: terminalSubmitButton ? derivePickerSelector(terminalSubmitButton) : null,
    });
    return true;
  }

  if (request.action === 'auto_guess_selectors') {
    const guessed = guessSelectorsHeuristically();
    sendResponse({ success: !!guessed, message: guessed ? 'Selectors guessed successfully.' : 'Could not detect job listings.' });
    return true;
  }

  if (request.action === 'run_task_with_selectors') {
    if (!request.selectors) { sendResponse({ success: false, error: 'No selectors provided.' }); return true; }
    try {
      const items = extractCardsData(request.selectors);
      if (items.length) {
        chrome.runtime.sendMessage({ action: 'save_scraped_vacancies', hostname: window.location.hostname, vacancies: items });
      }
      sendResponse({ success: true });
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
    return true;
  }
});