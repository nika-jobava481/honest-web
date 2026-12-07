// Focus features: recommendations, sponsored results, app banners, time limits, recipe jump.

// "PT1H30M" → "1 h 30 min"
function isoDuration(s) {
  const m = String(s).match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m) return s;
  const out = [m[1] && `${m[1]} d`, m[2] && `${m[2]} h`, m[3] && `${m[3]} min`].filter(Boolean).join(' ');
  return out || s;
}

// Recipe steps come as strings, HowToStep objects, or HowToSection groups → flat list of plain text.
function recipeSteps(x) {
  if (!x) return [];
  if (typeof x === 'string') return x.split(/\n+/).map(s => s.trim()).filter(Boolean);
  if (Array.isArray(x)) return x.flatMap(recipeSteps);
  if (x.itemListElement) return recipeSteps(x.itemListElement);
  return x.text ? [x.text] : x.name ? [x.name] : [];
}

hwReady.then(ctx => {
  if (!ctx) return;
  const { F, isTop, site, hit, card, overlay, jsonLd, isType, addCss, scans, readerTools, colors: { AMBER, GREEN, BLUE } } = ctx;
  const hide = el => el.style.setProperty('display', 'none', 'important');
  const plain = s => new DOMParser().parseFromString(String(s), 'text/html').body.textContent.trim(); // strips tags, decodes &amp;

  // ---------- Recommendations & autoplay-next ----------
  if (F.recommendations) {
    addCss('[id^="taboola" i],.trc_related_container,.trc_rbox_container,.OUTBRAIN,.ob-widget,[id*="outbrain" i],.ytp-endscreen-content,.ytp-ce-element,.ytp-autonav-endscreen-countdown-overlay,.videowall-endscreen,#related.ytd-watch-flexy,ytd-reel-shelf-renderer,ytd-rich-section-renderer{display:none!important}');
    const RECO = /^(you (may|might) also (like|enjoy)|recommended( for you)?|customers (also|who) (bought|viewed)|frequently bought together|related (products|items|articles|stories|posts|videos)|more (like this|to explore|stories)|trending( now)?|popular (now|right now|today)|sponsored (content|stories)|around the web|promoted (stories|links)|you might be interested in|people also (bought|viewed|watched)|inspired by your)\b/i;
    const seen = new WeakSet();
    scans.push(function hideRecommendations() {
      const main = document.querySelector('main,[role=main]');
      for (const h of document.querySelectorAll('h1,h2,h3,h4,h5,[role=heading]')) {
        if (seen.has(h)) continue;
        seen.add(h);
        if (!RECO.test(h.textContent.trim())) continue;
        const box = h.closest('section,aside') || h.parentElement;
        if (!box || box === document.body || (main && box.contains(main))) continue; // never hide the page's main content
        hide(box);
        hit('recommendations');
      }
      const autoNext = document.querySelector('.ytp-autonav-toggle-button[aria-checked="true"]');
      if (autoNext) { autoNext.click(); hit('recommendations'); }
      document.querySelector('.ytp-autonav-endscreen-upnext-cancel-button')?.click();
    });
  }

  // ---------- Sponsored results ----------
  if (F.sponsored) {
    addCss('#tads,#tadsb,#bottomads,[data-text-ad],.commercial-unit-desktop-top,.commercial-unit-desktop-rhs,.cu-container,.b_ad,.b_adTop,.b_adBottom,li[data-layout="ad"],[data-testid="ad"],.AdHolder,[data-component-type="sp-sponsored-result"],div[cel_widget_id*="sponsored" i],ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-promoted-sparkles-web-renderer,ytd-promoted-video-renderer,ytd-banner-promo-renderer,#masthead-ad,#player-ads,.s-item--ad,shreddit-ad-post,.promotedlink{display:none!important}');
    // Sites that hide ads behind a small "Sponsored" label: remove the whole result around the label.
    const AD_HOSTS = /(^|\.)(google|bing|duckduckgo|amazon|ebay|walmart|etsy|youtube|reddit|x|twitter|linkedin|facebook|instagram|aliexpress|temu|target|bestbuy)\.[a-z.]+$/;
    const LABEL = /^(sponsored|ad|ads|promoted|anzeige|gesponsert|sponsoris[ée]|patrocinado|sponsorowane|sponsorizzato|gesponsord)$/i;
    const RESULT = '.s-result-item,[data-component-type="s-search-result"],.s-item,[data-hveid],[data-testid="cellInnerDiv"],shreddit-post,li,article,[role=article],[role=listitem]';
    if (AD_HOSTS.test(location.hostname)) scans.push(function hideSponsored() {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());) {
        if (!LABEL.test(n.data.trim())) continue;
        const box = n.parentElement?.closest(RESULT);
        if (box && box.style.display !== 'none') { hide(box); hit('sponsored'); }
      }
    });
  }

  // ---------- "Get our app" banners ----------
  if (F.appBanners) {
    addCss('.smartbanner,#smartbanner,.smart-banner,#smart-banner,[class*="app-banner" i],[id*="app-banner" i],[class*="appbanner" i],[class*="download-app" i],[class*="open-in-app" i],[id*="open-in-app" i],#branch-banner-iframe,.branch-banner-iframe,[class*="app-promo" i],xpromo-app-selector{display:none!important}');
    const APP = /open in (the )?app|get the app|download (our|the) app|use the app|continue in (the )?app|install (our|the) app|better (in|on) the app|switch to the app/i;
    const seen = new WeakSet();
    scans.push(function hideAppBanners() {
      for (const el of document.querySelectorAll('body > *, body > * > *, body > * > * > *')) {
        if (seen.has(el)) continue;
        seen.add(el);
        const pos = getComputedStyle(el).position;
        if ((pos === 'fixed' || pos === 'sticky') && el.innerText.length < 300 && APP.test(el.innerText)) { hide(el); hit('appBanners'); }
      }
    });
  }

  // ---------- Daily time limits ----------
  if (F.timeLimits && isTop) {
    const TICK = 15; // seconds
    const today = () => new Date().toLocaleDateString('en-CA'); // yyyy-mm-dd, sorts as text
    let grace = 0, lastReminder = 0, blocker = null;
    setInterval(async () => {
      if (document.visibilityState !== 'visible' || !document.hasFocus()) return;
      const [{ limits = {} }, { usage = {} }] = await Promise.all([chrome.storage.sync.get('limits'), chrome.storage.local.get('usage')]);
      const d = today();
      usage[d] ||= {};
      usage[d][site] = (usage[d][site] || 0) + TICK;
      const weekAgo = new Date(Date.now() - 7 * 864e5).toLocaleDateString('en-CA');
      for (const k of Object.keys(usage)) if (k < weekAgo) delete usage[k];
      await chrome.storage.local.set({ usage });
      const key = Object.keys(limits).find(k => site === k || site.endsWith('.' + k));
      if (!key || blocker) return;
      const minutes = Object.entries(usage[d]).filter(([s]) => s === key || s.endsWith('.' + key)).reduce((a, [, v]) => a + v, 0) / 60;
      const { minutes: max, hard } = limits[key];
      if (minutes < max + grace) return;
      if (hard) return block(key, max);
      if (Date.now() - lastReminder < 10 * 60e3) return;
      lastReminder = Date.now();
      card('timeLimit', { title: `⏰ ${Math.round(minutes)} minutes on ${key} today`, lines: [`Your daily limit is ${max} minutes. Maybe time for a break?`], color: AMBER });
      hit('timeLimits');
    }, TICK * 1000);

    function block(key, max) {
      document.querySelectorAll('video,audio').forEach(v => v.pause());
      blocker = document.createElement('hw-block');
      const root = blocker.attachShadow({ mode: 'closed' });
      root.innerHTML = `<style>
        :host{all:initial;position:fixed;inset:0;z-index:2147483647;background:#111827f2;display:grid;place-items:center;font:18px/1.5 system-ui,sans-serif;color:#fff;text-align:center}
        h1{font-size:34px;margin:0 0 8px} p{margin:0 0 24px;color:#d1d5db}
        button{font:inherit;font-size:15px;padding:8px 16px;margin:0 6px;border-radius:8px;border:1px solid #6b7280;background:#1f2937;color:#fff;cursor:pointer}
      </style><div><h1></h1><p></p><button class="more">5 more minutes</button><button class="opts">Change my limits</button></div>`;
      root.querySelector('h1').textContent = `⏰ Time’s up for ${key} today`;
      root.querySelector('p').textContent = `You chose a limit of ${max} minutes a day. Come back tomorrow!`;
      root.querySelector('.more').onclick = () => { grace += 5; blocker.remove(); blocker = null; };
      root.querySelector('.opts').onclick = () => chrome.runtime.sendMessage({ type: 'options', hash: 'limits' }).catch(() => {});
      document.documentElement.append(blocker);
      hit('timeLimits');
    }
  }

  // ---------- Jump to the recipe ----------
  if (F.recipeJump && isTop) ctx.domReady.then(() => setTimeout(() => {
    const r = jsonLd().find(x => isType(x, 'Recipe'));
    if (!r) return;
    card('recipe', {
      title: '🍳 Recipe found',
      lines: ['Skip the life story and the ads: see just the ingredients and steps.'],
      color: GREEN,
      actions: [{ label: 'Show recipe', onClick: () => showRecipe(r) }],
    });
    hit('recipeJump');
  }, 800));

  function showRecipe(r) {
    const el = (tag, text) => Object.assign(document.createElement(tag), text == null ? {} : { textContent: text });
    const list = (tag, items) => { const l = el(tag); items.forEach(i => l.append(el('li', plain(i)))); return l; };
    const box = el('div');
    const meta = [
      r.recipeYield && `Serves: ${plain([].concat(r.recipeYield)[0])}`,
      r.prepTime && `Prep: ${isoDuration(r.prepTime)}`,
      r.cookTime && `Cook: ${isoDuration(r.cookTime)}`,
      r.totalTime && `Total: ${isoDuration(r.totalTime)}`,
    ].filter(Boolean).join(' · ');
    if (meta) box.append(Object.assign(el('p', meta), { className: 'meta' }));
    box.append(el('h2', 'Ingredients'), list('ul', [].concat(r.recipeIngredient || r.ingredients || [])));
    box.append(el('h2', 'Steps'), list('ol', recipeSteps(r.recipeInstructions)));
    overlay(plain(r.name || document.title), box, readerTools);
  }
});
