// Honest Web content script (isolated world). Owns settings, shared helpers and the core features.
// money.js, focus.js, safety.js and ai.js run in the same world and get the helpers from `hwReady`
// (null when Honest Web is off for this site).
let hwResolve;
const hwReady = new Promise(r => (hwResolve = r));

(async () => {
  const isTop = window === window.top;
  const ao = location.ancestorOrigins;
  const host = isTop || !ao?.length ? location.hostname : new URL(ao[ao.length - 1]).hostname; // frames follow the tab's site
  const site = host.replace(/^www\./, '');
  const [{ features: F, paused }, { zap = {} }] = await Promise.all([hwLoad(), chrome.storage.local.get('zap')]);
  if (paused.includes(host)) return hwResolve(null);

  const html = document.documentElement;
  const RED = '#dc2626', AMBER = '#d97706', GREEN = '#16a34a', BLUE = '#2563eb';
  const domReady = document.readyState === 'loading' ? new Promise(r => addEventListener('DOMContentLoaded', r, { once: true })) : Promise.resolve();
  const ids = new Set(HW_FEATURES.map(f => f.id));
  const hit = (id, n = 1) => { try { chrome.runtime.sendMessage({ type: 'hit', id, n }).catch(() => {}); } catch {} };

  // Page-world features (main-world.js) read these flags and report hits back as events.
  html.dataset.hw = [F.notifications && 'notif', F.leavePrompts && 'unload'].filter(Boolean).join(' ');
  addEventListener('hw-hit', e => ids.has(e.detail) && hit(e.detail));

  // ---------- CSS-only features ----------
  const CHAT = '#intercom-container,.intercom-lightweight-app,.intercom-launcher,#hubspot-messages-iframe-container,#drift-widget-container,#drift-frame-controller,#launcher[title*="chat" i],.zEWidget-launcher,#crisp-chatbox,.crisp-client,#tidio-chat,#fc_frame,.tawk-min-container,iframe[title*="chat widget" i],iframe[title*="messaging window" i]';
  const COMMENTS = '#comments,.comments,.comment-section,.comments-section,#disqus_thread,ytd-comments,#comment-section,section[aria-label*="comment" i],[data-testid*="comments" i]';
  const DARK = 'html{background:#fff!important}img,video,picture,canvas,iframe,embed,object,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}';
  const css = [];
  let siteIsDark = false;
  const render = () => {
    const dark = F.darkMode && !siteIsDark;
    const filters = [dark && 'invert(1) hue-rotate(180deg)', F.grayscale && 'grayscale(1)'].filter(Boolean);
    style.textContent = (filters.length ? `html{filter:${filters.join(' ')}!important}\n` : '') + (dark ? DARK + '\n' : '') + css.join('\n');
  };
  const addCss = rule => { css.push(rule); render(); };
  if (F.dyslexia) css.push("p,li,dd,dt,td,th,blockquote,h1,h2,h3,h4,h5,h6,label,figcaption{font-family:Verdana,Tahoma,'Comic Sans MS',sans-serif!important;letter-spacing:.04em!important;word-spacing:.14em!important;line-height:1.75!important}");
  if (F.copyPaste) css.push('*{-webkit-user-select:text!important;user-select:text!important}');
  if (F.focusRing) css.push(':focus-visible{outline:3px solid #2563eb!important;outline-offset:2px!important}');
  if (F.reduceMotion) css.push('*,*::before,*::after{animation-duration:.001s!important;animation-iteration-count:1!important;transition:none!important;scroll-behavior:auto!important}');
  if (F.fontBoost) css.push('p,li,dd,td,blockquote{font-size:max(1em,17px)!important;line-height:1.6!important}');
  if (F.chatWidgets) css.push(CHAT + '{display:none!important}');
  if (F.comments) css.push(COMMENTS + '{display:none!important}');
  if (F.zapper) for (const sel of zap[host] || []) css.push(sel + '{display:none!important}'); // one rule each: a bad selector can't break the rest
  const style = document.createElement('style');
  render();
  (document.head || html).append(style);

  // ---------- Event-based features (registered at document_start, before page scripts) ----------
  const autoplayed = new WeakSet(), userPlayed = new WeakSet();
  if (F.autoplay) document.addEventListener('play', e => {
    const v = e.target;
    if (!(v instanceof HTMLMediaElement) || userPlayed.has(v)) return;
    if (navigator.userActivation.isActive) return userPlayed.add(v);
    v.pause();
    if (!autoplayed.has(v)) { autoplayed.add(v); hit('autoplay'); }
  }, true);

  if (F.copyPaste) {
    // Stop the page's blockers before they run; editors and canvases keep their own handling.
    const editable = t => (t?.nodeType === 3 ? t.parentElement : t)?.closest?.('[contenteditable=""],[contenteditable=true],textarea,input,canvas,[role=application]');
    for (const type of ['contextmenu', 'copy', 'cut', 'selectstart'])
      addEventListener(type, e => { if (!editable(e.target)) e.stopImmediatePropagation(); }, true);
    addEventListener('paste', e => { if (e.target.matches?.('input[type=password],input[type=email]')) e.stopImmediatePropagation(); }, true);
  }

  const TRACK = /^(utm_\w+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|mc_eid|mc_cid|igshid|igsh|yclid|twclid|ttclid|_hsenc|_hsmi|mkt_tok|oly_anon_id|oly_enc_id|vero_id|li_fat_id)$/i;
  const REDIRECT_PATH = /\/(url|l\.php|redirect|redir|link|out|away|exit|linkfilter)\b/i;
  function cleanUrl(href, unwrap = true) {
    let u;
    try { u = new URL(href, location.href); } catch { return href; }
    if (unwrap && REDIRECT_PATH.test(u.pathname)) {
      for (const k of ['url', 'u', 'q', 'dest', 'destination', 'target', 'to', 'link']) {
        const v = u.searchParams.get(k);
        // only unwrap jumps to another site, so same-site login/redirect flows keep working
        if (v && /^https?:\/\//i.test(v) && new URL(v).hostname !== u.hostname) return cleanUrl(v);
      }
    }
    const tracked = [...u.searchParams.keys()].filter(k => TRACK.test(k));
    tracked.forEach(k => u.searchParams.delete(k));
    return tracked.length ? u.href : href;
  }
  if (F.cleanLinks) {
    if (isTop) {
      const clean = cleanUrl(location.href, false);
      if (clean !== location.href) { history.replaceState(history.state, '', clean); hit('cleanLinks'); }
    }
    const fixLink = e => {
      const a = e.target?.closest?.('a[href]');
      if (!a) return;
      const clean = cleanUrl(a.href);
      if (clean !== a.href) { a.href = clean; hit('cleanLinks'); }
    };
    addEventListener('mousedown', fixLink, true);
    addEventListener('click', fixLink, true);
  }

  if (F.zapper) addEventListener('click', e => {
    if (!(e.altKey && e.shiftKey)) return;
    const el = e.target;
    if (!(el instanceof Element) || el === html || el === document.body) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    el.style.setProperty('display', 'none', 'important');
    hit('zapper');
    const sel = selectorFor(el);
    chrome.storage.local.get('zap').then(({ zap = {} }) => {
      zap[host] = [...new Set([...(zap[host] || []), sel])];
      chrome.storage.local.set({ zap });
    });
  }, true);
  function selectorFor(el) {
    const parts = [];
    for (; el && el !== document.body && el !== html; el = el.parentElement) {
      if (el.id && !/\d/.test(el.id)) { parts.unshift('#' + CSS.escape(el.id)); return parts.join(' > '); } // ids with digits are usually generated
      let i = 1;
      for (let s = el; (s = s.previousElementSibling);) if (s.tagName === el.tagName) i++;
      parts.unshift(`${el.localName}:nth-of-type(${i})`);
    }
    return 'body > ' + parts.join(' > ');
  }

  // ---------- Full-screen overlay (reader view, recipe card) ----------
  let overlayHost = null;
  function closeOverlay() {
    if (!overlayHost) return;
    overlayHost.remove();
    overlayHost = null;
    html.style.removeProperty('overflow');
    speechSynthesis.cancel();
  }
  // tools: [{ label, onClick(wrap, button) }] shown as buttons in the top bar
  function overlay(title, content, tools = []) {
    closeOverlay();
    overlayHost = document.createElement('hw-overlay');
    const root = overlayHost.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{all:initial;position:fixed;inset:0;z-index:2147483647;background:#f8f5ef;overflow:auto}
      .wrap{max-width:68ch;margin:0 auto;padding:72px 24px 120px;font:20px/1.7 Georgia,'Times New Roman',serif;color:#222}
      h1{font:700 34px/1.25 system-ui,sans-serif;margin:0 0 32px} h2{font:700 22px/1.3 system-ui,sans-serif;margin:32px 0 10px}
      img,video,figure,picture,svg{max-width:100%;height:auto}
      a{color:#1d4ed8} pre,code{white-space:pre-wrap;font-size:.85em}
      .bar{position:fixed;top:14px;right:18px;display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
      .bar button{font:14px system-ui,sans-serif;padding:6px 12px;border:1px solid #bbb;border-radius:6px;background:#fff;color:#222;cursor:pointer}
      .note{background:#fff8dc;border-left:4px solid #d97706;padding:10px 14px;margin:0 0 28px;font:16px/1.55 system-ui,sans-serif;border-radius:0 6px 6px 0;white-space:pre-line}
      .meta{font:15px system-ui,sans-serif;color:#555;margin:-20px 0 24px}
      .note button{font:14px system-ui,sans-serif;margin:10px 8px 0 0;padding:5px 12px;border:1px solid #bbb;border-radius:6px;background:#fff;color:#222;cursor:pointer}
      @media (prefers-color-scheme:dark){:host{background:#1c1b19}.wrap{color:#ddd}a{color:#8ab4f8}.note{background:#3a3320}.meta{color:#aaa}}
    </style><div class="bar"></div><div class="wrap"><h1></h1></div>`;
    root.querySelector('h1').textContent = title;
    const wrap = root.querySelector('.wrap');
    wrap.append(content);
    for (const t of [...tools, { label: 'Close (Esc)', onClick: closeOverlay }]) {
      const b = document.createElement('button');
      b.textContent = t.label;
      b.onclick = () => t.onClick(wrap, b);
      root.querySelector('.bar').append(b);
    }
    html.append(overlayHost);
    html.style.setProperty('overflow', 'hidden', 'important');
    return wrap;
  }
  // A highlighted message at the top of the overlay (summaries, AI status).
  function note(wrap, text) {
    let n = wrap.querySelector('.note');
    if (!n) { n = document.createElement('div'); n.className = 'note'; wrap.querySelector('h1').after(n); }
    n.textContent = text;
    return n;
  }
  if (isTop) addEventListener('keydown', e => { if (e.key === 'Escape' && overlayHost) closeOverlay(); }, true);

  const readerTools = []; // ai.js adds Summary / Plain language here
  if (F.readAloud) readerTools.push({
    label: '🔊 Read aloud',
    onClick(wrap, btn) {
      if (speechSynthesis.speaking) { speechSynthesis.cancel(); btn.textContent = '🔊 Read aloud'; return; }
      // one utterance per paragraph: Chrome cuts off very long utterances
      const parts = [...wrap.querySelectorAll('h1,h2,h3,p,li,blockquote')].map(e => e.innerText.trim()).filter(Boolean);
      parts.forEach((text, i) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = html.lang || navigator.language;
        if (i === parts.length - 1) u.onend = () => (btn.textContent = '🔊 Read aloud');
        speechSynthesis.speak(u);
      });
      btn.textContent = '⏹ Stop reading';
    },
  });

  if (F.reader && isTop) {
    addEventListener('keydown', e => { if (e.altKey && e.shiftKey && e.code === 'KeyR') { e.preventDefault(); toggleReader(); } }, true);
    chrome.runtime.onMessage.addListener(m => { if (m.type === 'reader') toggleReader(); });
  }
  function toggleReader() {
    if (overlayHost) return closeOverlay();
    // Pick <article>, else the element holding the most paragraph text.
    let best = document.querySelector('article'), max = 0;
    if (!best) {
      const score = new Map();
      for (const p of document.querySelectorAll('p')) score.set(p.parentElement, (score.get(p.parentElement) || 0) + p.textContent.length);
      for (const [el, s] of score) if (s > max) { max = s; best = el; }
    }
    if (!best) return;
    const clone = best.cloneNode(true);
    clone.querySelectorAll('script,style,link,noscript,iframe,form,button,nav,aside,footer,h1,input,select,[aria-hidden=true]').forEach(n => n.remove());
    clone.querySelectorAll('[style]').forEach(n => n.removeAttribute('style'));
    clone.querySelectorAll('img').forEach(i => { const s = i.dataset.src || i.dataset.lazySrc; if (s) i.src = s; i.loading = 'eager'; });
    overlay(document.querySelector('h1')?.textContent.trim() || document.title, clone, readerTools);
  }

  // ---------- Info cards (bottom-left stack; `top: true` for urgent warnings) ----------
  let cardRoot = null;
  const cards = new Map();
  // card(id, null) removes it. Only the top frame shows cards.
  function card(id, opts) {
    if (!isTop) return null;
    cards.get(id)?.remove();
    cards.delete(id);
    if (!opts) return null;
    if (!cardRoot) {
      const h = document.createElement('hw-cards');
      html.append(h);
      cardRoot = h.attachShadow({ mode: 'closed' });
      cardRoot.innerHTML = `<style>
        .stack{position:fixed;left:16px;bottom:16px;z-index:2147483646;display:flex;flex-direction:column-reverse;gap:8px;width:min(340px,calc(100vw - 32px));font:13px/1.45 system-ui,sans-serif}
        .stack.top{bottom:auto;top:16px;left:50%;transform:translateX(-50%);width:min(560px,calc(100vw - 32px));flex-direction:column}
        .c{background:#fff;color:#1f2937;border-radius:10px;box-shadow:0 4px 18px #0003;border-left:5px solid;padding:10px 30px 10px 12px;position:relative}
        .c b{display:block;margin-bottom:3px;font-size:14px} .c p{margin:2px 0}
        .x{position:absolute;top:4px;right:6px;border:0;background:none;font-size:18px;cursor:pointer;color:#6b7280}
        .a{margin:7px 6px 0 0;padding:4px 10px;border:1px solid #d1d5db;border-radius:6px;background:#f9fafb;color:#1f2937;cursor:pointer;font:inherit}
        .a:hover{background:#eef2f7}
      </style><div class="stack bottom"></div><div class="stack top"></div>`;
    }
    const c = document.createElement('div');
    c.className = 'c';
    c.style.borderColor = opts.color || GREEN;
    c.append(Object.assign(document.createElement('b'), { textContent: opts.title }));
    for (const line of opts.lines || []) if (line) c.append(Object.assign(document.createElement('p'), { textContent: line }));
    for (const a of opts.actions || []) {
      const b = Object.assign(document.createElement('button'), { className: 'a', textContent: a.label });
      b.onclick = a.onClick;
      c.append(b);
    }
    const x = Object.assign(document.createElement('button'), { className: 'x', textContent: '×', title: 'Close' });
    x.onclick = () => { card(id, null); opts.onClose?.(); };
    c.append(x);
    cardRoot.querySelector(opts.top ? '.top' : '.bottom').append(c);
    cards.set(id, c);
    return c;
  }

  // ---------- Structured data the page publishes for search engines (products, recipes, reviews) ----------
  function jsonLd() {
    const out = [];
    const add = x => {
      if (Array.isArray(x)) return x.forEach(add);
      if (!x || typeof x !== 'object') return;
      out.push(x);
      if (x['@graph']) add(x['@graph']);
    };
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) try { add(JSON.parse(s.textContent)); } catch {}
    return out;
  }
  const isType = (x, t) => [].concat(x['@type'] || []).includes(t);

  // ---------- Labels drawn over the page (in a shadow root, so the page's DOM and styles are untouched) ----------
  const tagged = new WeakSet(), tags = [];
  let tagRoot = null, placing = false;
  function tag(el, text, color) {
    if (tagged.has(el)) return false;
    tagged.add(el);
    if (!tagRoot) {
      const h = document.createElement('hw-tags');
      h.style.cssText = 'position:absolute;top:0;left:0;z-index:2147483646;pointer-events:none';
      html.append(h);
      tagRoot = h.attachShadow({ mode: 'closed' });
      tagRoot.innerHTML = '<style>div{position:absolute;box-sizing:border-box;width:max-content;font:600 11px/1.35 system-ui,sans-serif;color:#fff;padding:2px 7px;border-radius:4px;white-space:nowrap;box-shadow:0 1px 3px #0005}</style>';
      addEventListener('scroll', schedulePlace, { passive: true, capture: true });
      addEventListener('resize', schedulePlace);
    }
    el.style.setProperty('outline', `2px dashed ${color}`, 'important');
    el.style.setProperty('outline-offset', '2px', 'important');
    const t = document.createElement('div');
    t.textContent = text;
    t.style.background = color;
    tagRoot.append(t);
    tags.push([el, t]);
    schedulePlace();
    return true;
  }
  function schedulePlace() {
    if (placing) return;
    placing = true;
    requestAnimationFrame(() => {
      placing = false;
      const done = [], range = document.createRange();
      for (const [el, t] of tags) {
        const r = el.getBoundingClientRect();
        const show = el.isConnected && (r.width || r.height);
        t.style.display = show ? '' : 'none';
        if (!show) continue;
        // sit after the end of the text's last line, so the label never covers the page's own words
        range.selectNodeContents(el);
        const own = [...range.getClientRects()].filter(q => q.width);
        const end = own.length ? own[own.length - 1] : r;
        let block = el; // an inline element (like a crossed-out price) may have more text after it on the same line
        while (block.parentElement && getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
        range.selectNodeContents(block);
        const mid = end.top + end.height / 2;
        const lineEnd = Math.max(end.right, ...[...range.getClientRects()].filter(q => q.width && q.top <= mid && q.bottom >= mid).map(q => q.right));
        t.style.whiteSpace = t.style.maxWidth = '';
        let x = lineEnd + 8;
        const room = Math.floor(innerWidth - 4 - x);
        if (t.offsetWidth > room && room >= 140) { t.style.whiteSpace = 'normal'; t.style.maxWidth = room + 'px'; } // wrap into the free space
        const w = t.offsetWidth, h = t.offsetHeight;
        let y = end.top + (end.height - h) / 2;
        if (w > room) { x = r.left; y = r.top - h - 4; } // no room on the right: above
        x = Math.max(0, x);
        for (let i = 0; i < 20 && done.some(d => x < d.x + d.w && d.x < x + w && y < d.y + d.h && d.y < y + h); i++) y += h + 2; // don't stack on another label
        done.push({ x, y, w, h });
        t.style.left = x + scrollX + 'px';
        t.style.top = Math.max(0, y + scrollY) + 'px';
      }
    });
  }

  // ---------- DOM-scanning features (re-run, throttled, as the page changes) ----------
  const SKIP = 'script,style,noscript,textarea,[contenteditable],hw-tags,hw-cards,hw-overlay';
  // Calls fn(el) for each short element whose text matches re.
  function eachText(re, maxLen, fn) {
    if (!document.body) return;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const p = n.parentElement;
      if (!p || tagged.has(p) || n.data.trim().length < 3) continue;
      const t = p.textContent;
      if (t.length <= maxLen && re.test(t) && !p.closest(SKIP)) fn(p);
    }
  }
  const visible = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const shortText = el => (el.innerText || el.value || '').trim();

  const CMP_REJECT = '#onetrust-reject-all-handler,#CybotCookiebotDialogBodyButtonDecline,#CybotCookiebotDialogBodyLevelButtonLevelOptinDeclineAll,#didomi-notice-disagree-button,.didomi-continue-without-agreeing,[data-testid="uc-deny-all-button"],.cky-btn-reject,.cmplz-deny,.fc-cta-do-not-consent,.sp_choice_type_REJECT_ALL,.osano-cm-denyAll,#cookiescript_reject,.iubenda-cs-reject-btn,#axeptio_btn_dismiss,.qc-cmp2-summary-buttons button[mode="secondary"]';
  const REJECT_TEXT = /^(reject|decline|deny|refuse|disagree)( all)?( cookies)?$|^((use|accept|allow) )?(only )?(strictly )?(necessary|essential|required)( cookies)?( only)?$|^continue without (accepting|agreeing)$|^(alle )?ablehnen$|^tout refuser$|^refuser$|^rechazar( todo| todas)?$|^rifiuta( tutto)?$|^alles weigeren$|^odrzuć wszystkie$/i;
  const clicked = new WeakSet();
  const nearCookieText = el => {
    for (let p = el, i = 0; p && i < 5; p = p.parentElement, i++) if (/cookie|consent|gdpr/i.test(p.textContent.slice(0, 4000))) return true;
    return false;
  };
  function rejectCookies() {
    const known = [...document.querySelectorAll(CMP_REJECT)];
    const byText = [...document.querySelectorAll('button,[role=button],a,input[type=button],input[type=submit]')]
      .filter(b => { const t = shortText(b); return t.length < 50 && REJECT_TEXT.test(t) && nearCookieText(b); });
    for (const b of [...known, ...byText]) {
      if (clicked.has(b) || !visible(b)) continue;
      clicked.add(b);
      b.click();
      hit('cookies');
      return; // one per pass; the banner usually goes away
    }
  }

  const POPUP_TEXT = /newsletter|subscribe|sign ?up|join (us|our|the)|\d+ ?% off|discount|coupon|before you go|don'?t miss|exclusive (offers|deals)|special offer|get the app|open in (the )?app|unlock/i;
  const hiddenEls = new WeakSet(), userOpened = new WeakSet();
  const hide = el => { el.style.setProperty('display', 'none', 'important'); hiddenEls.add(el); };
  function killPopups() {
    if (!document.body) return;
    const area = innerWidth * innerHeight;
    let n = 0;
    for (const el of document.querySelectorAll('body > *, body > * > *, body > * > * > *, dialog[open], [role=dialog], [aria-modal=true]')) {
      if (hiddenEls.has(el) || userOpened.has(el)) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') continue;
      if (s.position !== 'fixed' && !el.matches('dialog,[role=dialog],[aria-modal=true]')) continue;
      if (navigator.userActivation.isActive) { userOpened.add(el); continue; } // appeared right after a click: you asked for it
      const r = el.getBoundingClientRect();
      if (r.width * r.height < area * 0.12) continue;
      const text = el.innerText;
      if (text.length > 1500 || el.querySelector('input[type=password]')) continue; // big app shells and login forms stay
      if (!el.querySelector('input[type=email],input[name*=email i],input[placeholder*=email i]') && !POPUP_TEXT.test(text)) continue;
      hide(el);
      n++;
    }
    if (!n) return;
    for (const el of document.querySelectorAll('body > *, body > * > *')) { // the dim backdrop left behind
      if (hiddenEls.has(el) || getComputedStyle(el).position !== 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width * r.height > area * 0.8 && !el.innerText.trim() && !el.querySelector('img,video,canvas,iframe')) hide(el);
    }
    for (const el of [html, document.body]) if (getComputedStyle(el).overflowY === 'hidden') el.style.setProperty('overflow', 'auto', 'important');
    hit('popups', n);
  }

  const unstuck = new WeakSet();
  function unstick() {
    for (const el of document.querySelectorAll('header, nav, [class*=header i], [class*=sticky i], [class*=navbar i], body > *, body > * > *')) {
      if (unstuck.has(el)) continue;
      const pos = getComputedStyle(el).position;
      if (pos !== 'fixed' && pos !== 'sticky') continue;
      const r = el.getBoundingClientRect();
      if (r.top > 10 || r.height > innerHeight * 0.3 || r.width < innerWidth * 0.5) continue;
      unstuck.add(el);
      el.style.setProperty('position', pos === 'fixed' ? 'absolute' : 'static', 'important');
      hit('stickyHeaders');
    }
  }

  const SCARCITY = /\bonly \d+ (left|remaining)|\b\d+ (other )?(people|persons|users|customers|travell?ers|shoppers|guests)( are)? (viewing|looking|watching)|\b\d+ (people )?(bought|booked|purchased|sold)( this)?( in the)? (last|past)|selling (out )?fast|high demand|almost (gone|sold out)|in \d+ (other )?(people'?s )?carts?|limited (stock|time)|last chance|hurry/i;
  const scarcity = () => eachText(SCARCITY, 120, el => tag(el, '⚠ Pressure tactic — often exaggerated', AMBER) && hit('scarcity'));

  const FEES = /\b(service|booking|convenience|processing|resort|facility|cleaning|handling|destination|amenity|platform|admin(istration)?|small order|regulatory|venue|ticketing|delivery) (fee|charge|surcharge)s?\b/i;
  const hiddenFees = () => eachText(FEES, 120, el => tag(el, '💸 Extra fee — is it in the headline price?', AMBER) && hit('hiddenFees'));

  const OPT_IN = /newsletter|subscri|marketing|offers|promotion|promo|partners|third[- ]part|insurance|protection|warranty|donat|round up|upgrade|add-?on|sms|text message|updates|special deals|share my/i;
  const seenBoxes = new WeakSet();
  function prechecked() {
    for (const cb of document.querySelectorAll('input[type=checkbox], [role=checkbox]')) {
      if (seenBoxes.has(cb)) continue;
      seenBoxes.add(cb); // judge each box once, as the site first showed it
      if (!(cb.checked || cb.getAttribute('aria-checked') === 'true')) continue;
      const label = cb.labels?.[0] || cb.closest('label') || cb.parentElement;
      const text = (cb.getAttribute('aria-label') || '') + ' ' + (label?.innerText || '').slice(0, 300);
      if (!OPT_IN.test(text) || /remember|keep me|stay signed|signed in|terms|agree/i.test(text)) continue;
      const unticked = F.autoUntick && (cb.click(), true); // click() so the site's own code sees the change
      tag(label || cb, unticked ? '☑ This was ticked for you — Honest Web unticked it' : '☑ Ticked for you — untick if you don’t want it', unticked ? GREEN : RED);
      if (F.prechecked) hit('prechecked');
      if (unticked) hit('autoUntick');
    }
  }

  const SHAME = /^no,? (thanks|thank you)?,? ?i\b|^no,? i\b|^i don'?t (want|like|need|care)|^i('d| would) rather|^i('ll| will) (pay|miss|stay|keep)|^i prefer (to pay|paying|not)|^i('m| am) not interested in (saving|deals|offers)|^i('m| am) ok(ay)? (with )?(paying|missing)/i;
  const BUTTONS = 'a,button,[role=button],[role=link],input[type=button],input[type=submit]';
  function confirmshaming() {
    for (const b of document.querySelectorAll(BUTTONS)) {
      if (tagged.has(b)) continue;
      const t = shortText(b);
      if (t.length < 12 || t.length > 100 || !SHAME.test(t)) continue;
      tagged.add(b);
      b.title = 'Original text: ' + t;
      if (b instanceof HTMLInputElement) b.value = 'No thanks';
      else {
        const texts = [];
        const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
        for (let n; (n = w.nextNode());) if (n.data.trim()) texts.push(n);
        texts.forEach((n, i) => (n.data = i ? '' : 'No thanks')); // edit text nodes in place so frameworks keep their DOM
      }
      hit('confirmshaming');
    }
  }

  const CANCEL = /\b(cancel|end|stop) (my |your )?(subscription|membership|plan|account|auto[- ]?renew(al)?|trial)|\bunsubscribe\b|\b(delete|close|deactivate) (my |your )?account|turn off auto[- ]?renew/i;
  function cancelFinder() {
    for (const b of document.querySelectorAll(BUTTONS)) {
      if (tagged.has(b)) continue;
      const t = b.textContent.trim();
      if (t.length <= 60 && CANCEL.test(t) && visible(b)) tag(b, '✓ The way out is here', GREEN) && hit('cancelFinder');
    }
  }

  // ---------- Countdown timers ----------
  // A countdown is any short text that parses as a duration AND goes down while we watch.
  // We remember its deadline; if a later visit shows a later deadline, the timer restarted: fake.
  // Formats read (parseTime, tested in test/timer-formats.test.js):
  //   colons     09:59 · 00:09:59 · 1:02:03:04 (d:h:m:s) · 00:09:59.3
  //   units      2h 15m 30s · 2 hrs 15 mins · 15 min 30 sec · 1 hour, 2 minutes · 3 days 4 hours
  //   boxes      "02 Hours 15 Minutes 33 Seconds" where each number/word sits in its own element
  //   mixed      2 days 03:15:33 · 2d 03:15:33
  //   languages  unit words in English, German, French, Spanish, Portuguese, Italian, Dutch, Polish
  const UNITS = [
    [86400, 'days?|d|tagen?|tage|jours?|j|d[ií]as?|giorn[oi]|dagen?|dni|dzie[nń]'],
    [3600, 'hours?|hrs?|h|stunden?|std|heures?|horas?|ore|uur|godz(?:in[ay]?)?'],
    [60, 'minutes?|mins?|m|minuten?|minutos?|minuti|minut[ay]?'],
    [1, 'seconds?|secs?|s|sekunden?|sek|secondes?|segundos?|seg|secondi|seconden|sekund[ay]?'],
  ];
  const UNIT_RE = new RegExp(`(\\d{1,4})\\s*(${UNITS.map(u => u[1]).join('|')})(?!\\p{L})`, 'giu');
  const UNIT_OF = UNITS.map(([s, words]) => [s, new RegExp(`^(?:${words})$`, 'iu')]);
  const COLON = /(\d{1,3})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?(?:\s*:\s*(\d{2}))?/;
  const COLON_MULT = { 2: [60, 1], 3: [3600, 60, 1], 4: [86400, 3600, 60, 1] };
  function parseTime(text) {
    let t = text.replace(/\s+/g, ' '), total = 0, found = false;
    const c = t.match(COLON);
    if (c) {
      const parts = c.slice(1).filter(Boolean).map(Number);
      total = parts.reduce((sum, p, i) => sum + p * COLON_MULT[parts.length][i], 0);
      found = true;
      t = t.replace(c[0], ' ');
    }
    for (const [, n, word] of t.matchAll(UNIT_RE)) {
      total += +n * UNIT_OF.find(([, re]) => re.test(word))[0];
      found = true;
    }
    return found ? total : NaN;
  }
  const secs = el => parseTime(el.textContent);
  function timerCandidates() {
    const found = new Set();
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      if (!/\d/.test(n.data)) continue;
      // climb to the largest short box that still reads as a time, so "02 | Hours | 15 | Minutes" is read whole
      let best = null;
      for (let p = n.parentElement, i = 0; p && i < 5; p = p.parentElement, i++) {
        if (p.textContent.replace(/\s+/g, ' ').trim().length > 80) break;
        if (!isNaN(secs(p))) best = p;
      }
      if (best && !best.closest('script,style,video,audio,time,[contenteditable],hw-tags,hw-cards,hw-overlay')) found.add(best);
    }
    return found;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function findTimers() {
    if (!document.body) return;
    const start = Date.now();
    const first = new Map([...timerCandidates()].map(el => [el, secs(el)]));
    if (!first.size) return;
    const ticking = () => {
      const gone = (Date.now() - start) / 1000;
      const live = [...first.keys()].filter(el => { const d = first.get(el) - secs(el); return el.isConnected && d >= 1 && d <= gone + 61; });
      return live.filter(el => !live.some(o => o !== el && o.contains(el))); // keep the outermost box
    };
    await sleep(2200);
    let live = ticking();
    if (!live.length) { await sleep(63000); live = ticking(); } // timers without seconds ("2h 15m") only move once a minute
    if (!live.length) return;
    const now = Date.now(), key = host + location.pathname;
    const deadline = now + Math.min(...live.map(secs)) * 1000;
    const { timers = {} } = await chrome.storage.local.get('timers');
    const prev = timers[key];
    // previous deadline hadn't passed, yet now it's later; 90s slack covers minute-only displays
    const fake = prev > now - 60000 && deadline > prev + 90000;
    for (const k in timers) if (timers[k] < now - 7 * 864e5) delete timers[k];
    timers[key] = fake ? prev : deadline;
    chrome.storage.local.set({ timers });
    for (const el of live)
      tag(el, fake ? '⚠ Fake timer — it restarted when you came back' : '⏱ Countdown — come back later and I’ll check if it’s real', fake ? RED : AMBER) && hit('fakeTimers');
  }

  const scans = [
    F.cookies && rejectCookies, F.popups && killPopups, F.stickyHeaders && unstick,
    F.scarcity && scarcity, F.hiddenFees && hiddenFees, (F.prechecked || F.autoUntick) && prechecked,
    F.confirmshaming && confirmshaming, F.cancelFinder && cancelFinder,
  ].filter(Boolean); // the other feature files push more scans here

  hwResolve({
    F, host, site, isTop, html, hit, tag, eachText, visible, shortText, card, overlay, note, jsonLd, isType,
    cleanUrl, addCss, scans, readerTools, FEES, domReady, colors: { RED, AMBER, GREEN, BLUE },
  });
  if (isTop) try { chrome.runtime.sendMessage({ type: 'page' }).catch(() => {}); } catch {} // counts visits for the trust grade

  await domReady;

  if (F.darkMode && document.body) {
    // Leave sites that are already dark alone (our filter doesn't change computed colours).
    const lum = el => { const [r, g, b, a = 1] = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []).map(Number); return a === 0 || r == null ? null : (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
    siteIsDark = (lum(document.body) ?? lum(html) ?? 1) < 0.4;
    render();
  }

  let pending = false;
  const run = () => {
    pending = false;
    for (const scan of scans) try { scan(); } catch (e) { console.debug('[Honest Web]', scan.name, e); }
  };
  run();
  new MutationObserver(() => { if (!pending) { pending = true; setTimeout(run, 700); } })
    .observe(html, { childList: true, subtree: true });
  if (F.fakeTimers) for (const ms of [3000, 15000]) // second pass catches timers that render late
    setTimeout(() => findTimers().catch(e => console.debug('[Honest Web] timers', e)), ms);
})();
