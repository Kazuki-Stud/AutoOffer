export function normalizeText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0400-\u04FF]+/g, ' ')
    .trim();
}

export function isControlVisible(el) {
  if (!el || !el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  return el.getClientRects().length > 0 || Boolean(el.offsetWidth || el.offsetHeight);
}

export function getControlLabelText(el) {
  if (!el) return '';
  if (el.id) {
    try {
      const forLabel = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (forLabel?.textContent?.trim()) return forLabel.textContent.replace(/\s+/g, ' ').trim();
    } catch {}
  }
  const wrapping = el.closest('label');
  if (wrapping?.textContent?.trim()) return wrapping.textContent.replace(/\s+/g, ' ').trim();

  if (el.type === 'radio') {
    const group = el.closest('fieldset, [role="radiogroup"], [class*="field" i], [class*="question" i]');
    const legend = group?.querySelector('legend, label, [class*="label" i], [class*="question" i]');
    if (legend?.textContent?.trim()) return legend.textContent.replace(/\s+/g, ' ').trim();
  }

  return (
    el.getAttribute('aria-label') ||
    el.placeholder ||
    el.name ||
    el.id ||
    ''
  ).replace(/\s+/g, ' ').trim();
}

export function getRadioOptionLabel(radioEl) {
  if (!radioEl) return '';
  if (radioEl.id) {
    try {
      const lbl = document.querySelector(`label[for="${CSS.escape(radioEl.id)}"]`);
      if (lbl?.textContent?.trim()) return lbl.textContent.replace(/\s+/g, ' ').trim();
    } catch {}
  }
  const wrap = radioEl.closest('label');
  if (wrap?.textContent?.trim()) return wrap.textContent.replace(/\s+/g, ' ').trim();
  return radioEl.value || '';
}

export function getControlOptions(el) {
  if (!el) return [];
  const tag = el.tagName.toUpperCase();
  const type = (el.type || '').toLowerCase();

  if (tag === 'SELECT') {
    return Array.from(el.options || [])
      .filter((o) => String(o.value || '').trim() !== '' && !/^select\b|^choose\b|^--/i.test(o.textContent.trim()))
      .slice(0, 30)
      .map((o) => ({ value: o.value, label: o.textContent.replace(/\s+/g, ' ').trim() }));
  }

  if (type === 'radio' && el.name) {
    try {
      const radios = document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`);
      return Array.from(radios).slice(0, 20).map((r) => ({
        value: r.value,
        label: getRadioOptionLabel(r),
      }));
    } catch {
      return [];
    }
  }

  return [];
}

function markFilled(el) {
  el.style.outline = '2px solid #2563eb';
  el.style.outlineOffset = '2px';
  el.setAttribute('data-ao-filled', 'true');
  el.removeAttribute('data-ao-unmapped');
  el.removeAttribute('data-ao-missing-required');
}

export function fillSelectControl(el, targetValue) {
  if (!el || el.tagName.toUpperCase() !== 'SELECT') return false;
  const wanted = normalizeText(targetValue);
  if (!wanted) return false;

  const opts = Array.from(el.options || []);
  let match = opts.find((o) => normalizeText(o.value) === wanted || normalizeText(o.textContent) === wanted);
  if (!match) {
    match = opts.find((o) => {
      const val = normalizeText(o.value);
      const txt = normalizeText(o.textContent);
      return (val && (val.includes(wanted) || wanted.includes(val))) ||
        (txt && (txt.includes(wanted) || wanted.includes(txt)));
    });
  }
  if (!match) return false;

  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')?.set;
  if (setter) setter.call(el, match.value);
  else el.value = match.value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  markFilled(el);
  return true;
}

export function fillRadioGroupControl(radioEl, targetValue) {
  if (!radioEl || (radioEl.type || '').toLowerCase() !== 'radio') return false;
  const wanted = normalizeText(targetValue);
  if (!wanted) return false;

  let group = [radioEl];
  if (radioEl.name) {
    try {
      group = Array.from(document.querySelectorAll(`input[type="radio"][name="${CSS.escape(radioEl.name)}"]`));
    } catch {}
  }

  let match = group.find((r) => {
    const lbl = normalizeText(getRadioOptionLabel(r));
    const val = normalizeText(r.value);
    return lbl === wanted || val === wanted;
  });
  if (!match) {
    match = group.find((r) => {
      const lbl = normalizeText(getRadioOptionLabel(r));
      const val = normalizeText(r.value);
      return (lbl && (lbl.includes(wanted) || wanted.includes(lbl))) ||
        (val && (val.includes(wanted) || wanted.includes(val)));
    });
  }
  if (!match) return false;

  match.checked = true;
  match.dispatchEvent(new Event('input', { bubbles: true }));
  match.dispatchEvent(new Event('change', { bubbles: true }));
  markFilled(match);
  return true;
}

export function fillCheckboxControl(el, targetValue) {
  if (!el || (el.type || '').toLowerCase() !== 'checkbox') return false;
  const norm = normalizeText(targetValue);
  const shouldCheck = targetValue === true || ['true', 'yes', '1', 'check', 'checked', 'agree', 'accept'].includes(norm);
  if (!shouldCheck && !['false', 'no', '0', 'uncheck'].includes(norm)) return false;

  el.checked = shouldCheck;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  markFilled(el);
  return true;
}

export async function fillAriaComboboxControl(el, targetValue) {
  if (!el) return false;
  const wanted = normalizeText(targetValue);
  if (!wanted) return false;

  el.click();
  await new Promise((r) => setTimeout(r, 40));

  const options = Array.from(document.querySelectorAll('[role="option"], [role="listbox"] li'))
    .filter((opt) => isControlVisible(opt));
  if (!options.length) return false;

  let match = options.find((o) => normalizeText(o.textContent) === wanted);
  if (!match) {
    match = options.find((o) => {
      const t = normalizeText(o.textContent);
      return t && (t.includes(wanted) || wanted.includes(t));
    });
  }
  if (!match) return false;

  match.click();
  markFilled(el);
  return true;
}

export function matchCustomAnswer(descriptor, customAnswers = []) {
  const normDesc = normalizeText(descriptor);
  if (!normDesc || !Array.isArray(customAnswers) || !customAnswers.length) return null;

  const exact = customAnswers.find((a) => a.normalized_key && a.normalized_key === normDesc);
  if (exact) return exact;

  const sorted = [...customAnswers]
    .filter((a) => a.normalized_key && a.normalized_key.length >= 3)
    .sort((a, b) => b.normalized_key.length - a.normalized_key.length);

  return sorted.find((a) => normDesc.includes(a.normalized_key) || a.normalized_key.includes(normDesc)) || null;
}

const TERMINAL_SUBMIT_RE = /\b(?:submit(?:\s+application)?|send\s+application|complete\s+application|finish\s+application|confirm\s+and\s+submit|apply\s+now)\b/i;
const WIZARD_NEXT_RE = /\b(?:next|continue|save\s*(?:&|and)\s*continue|proceed|step\s*\d+|next\s*step|review\s*(?:&|and)\s*continue)\b/i;

export function classifyActionButtons(root = document) {
  const candidates = Array.from(
    root.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"]')
  );

  let nextButton = null;
  let terminalSubmitButton = null;

  for (const btn of candidates) {
    if (btn.closest('#ao-autofill-banner, #ao-selector-picker-hud')) continue;
    if (!isControlVisible(btn) || btn.disabled || btn.getAttribute('aria-disabled') === 'true') continue;

    const text = (btn.textContent || btn.value || btn.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    const isTerminal = TERMINAL_SUBMIT_RE.test(text) ||
      (btn.type === 'submit' && /\b(?:submit|apply|send)\b/i.test(text) && !WIZARD_NEXT_RE.test(text));

    if (isTerminal) {
      if (!terminalSubmitButton) terminalSubmitButton = btn;
      continue;
    }

    if (WIZARD_NEXT_RE.test(text)) {
      if (!nextButton) nextButton = btn;
    }
  }

  return { nextButton, terminalSubmitButton };
}

const ATS_HOSTS_RE = /(?:greenhouse\.io|lever\.co|myworkdayjobs\.com|ashbyhq\.com|smartrecruiters\.com|bamboohr\.com|icims\.com|jobvite\.com|workable\.com|recruitee\.com|teamtailor\.com)/i;
const APPLY_CTA_RE = /\b(?:apply\s+now|apply\s+on\s+company|apply\s+for\s+this\s+job|easy\s+apply|start\s+application|apply)\b/i;

export function discoverApplyTarget(root = document, deriveSelectorFn = null) {
  const visibleInputs = Array.from(
    root.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="search"]), textarea, select, input[type="file"]')
  ).filter((el) => !el.closest('#ao-autofill-banner') && isControlVisible(el));

  const hasEmailOrUpload = visibleInputs.some(
    (el) => (el.type || '').toLowerCase() === 'email' ||
      (el.type || '').toLowerCase() === 'file' ||
      /email|first.?name|resume|cv/i.test(`${el.name} ${el.id} ${el.placeholder} ${el.getAttribute('aria-label') || ''}`)
  );

  if (visibleInputs.length >= 2 && hasEmailOrUpload) {
    return { hasFormHere: true, applyUrl: null, clickableSelector: null };
  }

  const links = Array.from(root.querySelectorAll('a[href]')).filter(
    (a) => !a.closest('nav, header, footer, #ao-autofill-banner') && isControlVisible(a)
  );

  for (const a of links) {
    const href = a.href || a.getAttribute('href') || '';
    if (!/^https?:\/\//i.test(href)) continue;
    if (ATS_HOSTS_RE.test(href)) {
      return { hasFormHere: false, applyUrl: href, clickableSelector: null };
    }
  }

  for (const a of links) {
    const text = (a.textContent || a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    const href = a.href || '';
    if (/^https?:\/\//i.test(href) && APPLY_CTA_RE.test(text) && href !== window.location.href) {
      return { hasFormHere: false, applyUrl: href, clickableSelector: null };
    }
  }

  const buttons = Array.from(root.querySelectorAll('button, input[type="button"], input[type="submit"]')).filter(
    (b) => !b.closest('nav, header, footer, #ao-autofill-banner') && isControlVisible(b) && !b.disabled
  );
  for (const b of buttons) {
    const text = (b.textContent || b.value || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    if (APPLY_CTA_RE.test(text)) {
      const sel = typeof deriveSelectorFn === 'function' ? deriveSelectorFn(b) : '';
      return { hasFormHere: false, applyUrl: null, clickableSelector: sel || null };
    }
  }

  return { hasFormHere: visibleInputs.length > 0, applyUrl: null, clickableSelector: null };
}
