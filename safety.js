// Safety features: lookalike sites, lying links, short-link preview, unsubscribe helper, "sign up to read" unblur.

const HW_BRANDS = ['paypal.com', 'apple.com', 'icloud.com', 'google.com', 'gmail.com', 'microsoft.com', 'outlook.com', 'office.com', 'amazon.com', 'facebook.com', 'instagram.com', 'whatsapp.com', 'netflix.com', 'spotify.com', 'ebay.com', 'linkedin.com', 'twitter.com', 'github.com', 'dropbox.com', 'chase.com', 'bankofamerica.com', 'wellsfargo.com', 'citibank.com', 'coinbase.com', 'binance.com', 'kraken.com', 'metamask.io', 'blockchain.com', 'steamcommunity.com', 'steampowered.com', 'roblox.com', 'discord.com', 'yahoo.com', 'adobe.com', 'docusign.com', 'fedex.com', 'usps.com', 'revolut.com', 'booking.com', 'airbnb.com', 'walmart.com', 'target.com', 'bestbuy.com', 'verizon.com', 'tiktok.com', 'telegram.org', 'hsbc.com', 'barclays.co.uk', 'santander.com', 'allegro.pl', 'mbank.pl', 'pkobp.pl', 'aliexpress.com', 'shopify.com', 'stripe.com', 'venmo.com', 'zelle.com', 'cashapp.com'];
// Real sites that happen to look like a brand above.
const HW_LOOKALIKE_OK = ['paypay.ne.jp', 'finance.com', 'discogs.com', 'targets.com'];
const SECOND_LEVEL = /^(co|com|org|net|gov|ac|edu|ne|or|go)$/;
// Brands that are also everyday words: only suspicious next to a scam-style word (apple-id-verify.com, not apple-pie.com).
const WORD_BRANDS = new Set(['apple', 'target', 'booking', 'chase', 'stripe', 'discord', 'kraken', 'telegram', 'office', 'outlook']);
const SCAM_WORDS = new Set(['login', 'signin', 'secure', 'security', 'verify', 'verification', 'account', 'accounts', 'support', 'update', 'auth', 'wallet', 'gift', 'gifts', 'help', 'billing', 'payment', 'pay', 'id', 'confirm', 'service', 'unlock', 'recovery', 'alert', 'refund', 'prize', 'claim', 'reward', 'rewards']);

// "login.paypal.co.uk" → "paypal.co.uk"
function registrable(host) {
  const p = host.toLowerCase().replace(/\.$/, '').split('.');
  if (p.length <= 2) return p.join('.');
  return (p.at(-1).length === 2 && SECOND_LEVEL.test(p.at(-2)) ? p.slice(-3) : p.slice(-2)).join('.');
}
// Letters scammers swap for look-alikes, folded to one form so "paypa1" == "paypal".
const canonical = s => s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/[1i|]/g, 'l').replace(/0/g, 'o').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b').replace(/-/g, '');
function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// → the brand domain this host imitates, or null
function lookalikeOf(host) {
  host = host.toLowerCase();
  const reg = registrable(host), label = reg.split('.')[0];
  if (HW_LOOKALIKE_OK.includes(reg)) return null;
  for (const b of HW_BRANDS) if (reg === b || label === b.split('.')[0]) return null; // the real site or its country version
  const c = canonical(label);
  const parts = host.split(/[.-]/).map(canonical);
  const scammy = host.split(/[.-]/).some(p => SCAM_WORDS.has(p));
  for (const b of HW_BRANDS) {
    const bl = b.split('.')[0], cb = canonical(bl);
    if (c === cb || (cb.length >= 6 && editDistance(c, cb) <= 1)) return b; // paypa1.com, amazom.com
    // brand as one part of the address: paypal.secure-login.com, micros0ft-support.com
    if (parts.includes(cb) && (scammy || !WORD_BRANDS.has(bl))) return b;
  }
  return null;
}

const COMMON_TLDS = new Set('com org net io co us uk de fr es it pl nl ru cn jp in br au ca eu info biz app dev ai me tv gov edu xyz online site shop store ly gl gg be ch at se no dk fi cz pt gr ie nz za mx ar tr ua kr'.split(' '));
const DOMAIN_TEXT = /^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+([a-z]{2,}))(?:[/?#]\S*)?$/i;
// Visible link text that is itself a web address → its host, else null
function domainInText(text) {
  const m = text.trim().match(DOMAIN_TEXT);
  return m && COMMON_TLDS.has(m[2].toLowerCase()) ? m[1].toLowerCase() : null;
}

hwReady.then(ctx => {
  if (!ctx) return;
  const { F, isTop, tag, hit, card, visible, scans, cleanUrl, colors: { RED, AMBER, BLUE } } = ctx;

  // ---------- Lookalike sites ----------
  if (F.lookalike && isTop && /^https?:$/.test(location.protocol)) ctx.domReady.then(async () => {
    const host = location.hostname;
    const { trustedHosts = [] } = await chrome.storage.local.get('trustedHosts');
    if (trustedHosts.includes(host)) return;
    const trust = { label: 'This site is fine', onClick: async () => { trustedHosts.push(host); await chrome.storage.local.set({ trustedHosts }); card('lookalike', null); } };
    const brand = lookalikeOf(host);
    if (brand) {
      card('lookalike', {
        top: true, color: RED, title: '⚠ This might be a fake site',
        lines: [`This site is ${host} — it is NOT ${brand}.`, 'Scam sites copy famous addresses to steal passwords and card numbers. Don’t type anything private here unless you are sure.'],
        actions: [{ label: `Take me to the real ${brand}`, onClick: () => (location.href = 'https://' + brand) }, trust],
      });
      hit('lookalike');
    } else if (host.split('.').some(p => p.startsWith('xn--'))) {
      card('lookalike', {
        top: true, color: AMBER, title: '❔ This address uses special letters',
        lines: [`The real address is ${host}. It uses international letters that can look exactly like normal ones (for example a Cyrillic "а" instead of "a").`, 'If you expected a well-known site, check the address carefully.'],
        actions: [trust],
      });
      hit('lookalike');
    }
  });

  // ---------- Links that lie ----------
  if (F.linkMismatch) {
    const checked = new WeakSet();
    scans.push(function linkMismatch() {
      for (const a of document.querySelectorAll('a[href]')) {
        if (checked.has(a)) continue;
        checked.add(a);
        const shown = domainInText(a.textContent);
        if (!shown) continue;
        let real;
        try { real = new URL(cleanUrl(a.href)); } catch { continue; }
        if (!/^https?:$/.test(real.protocol) || HW_SHORTENERS.includes(real.hostname.replace(/^www\./, ''))) continue;
        if (registrable(shown) === registrable(real.hostname)) continue;
        tag(a, `⚠ Says ${shown.replace(/^www\./, '')} but really goes to ${real.hostname}`, RED) && hit('linkMismatch');
      }
    });
  }

  // ---------- Short-link preview ----------
  if (F.expandShortLinks) {
    const done = new Set();
    addEventListener('mouseover', e => {
      const a = e.target.closest?.('a[href]');
      if (!a || done.has(a.href)) return;
      let u;
      try { u = new URL(a.href); } catch { return; }
      if (!HW_SHORTENERS.includes(u.hostname.replace(/^www\./, ''))) return;
      const timer = setTimeout(async () => {
        done.add(a.href);
        const r = await chrome.runtime.sendMessage({ type: 'expand', url: a.href }).catch(() => null);
        if (!r?.url || r.url === a.href) return tag(a, '🔗 Couldn’t check where this short link goes', AMBER);
        const dest = new URL(r.url), fake = lookalikeOf(dest.hostname);
        const path = dest.pathname.length > 1 ? dest.pathname.slice(0, 30) + (dest.pathname.length > 30 ? '…' : '') : '';
        tag(a, `🔗 Goes to ${dest.hostname}${path}${fake ? ` — ⚠ looks like a fake ${fake}` : ''}`, fake ? RED : BLUE);
        hit('expandShortLinks');
      }, 500);
      a.addEventListener('mouseleave', () => clearTimeout(timer), { once: true });
    }, true);
  }

  // ---------- Easy unsubscribe in webmail ----------
  const MAIL = /^(mail\.google\.com|outlook\.(live|office|office365)\.com|mail\.yahoo\.com|mail\.proton\.me|mail\.aol\.com|app\.fastmail\.com|mail\.zoho\.(com|eu))$/;
  if (F.unsubscribeHelper && isTop && MAIL.test(location.hostname)) {
    const UNSUB = /^\s*(unsubscribe( here| now| from (this|these|all|our) (list|emails?|mailings?))?|opt[- ]out|manage (your )?(email )?(preferences|subscriptions)|update (your )?(email )?preferences|abmelden|newsletter abbestellen|se d[ée]sabonner|d[ée]sinscri(re|ption)|darse de baja|cancelar suscripci[oó]n|wypisz si[eę]|annulla l'iscrizione)\s*\.?\s*$/i;
    let current = null;
    scans.push(function unsubscribe() {
      const link = [...document.querySelectorAll('a[href]')].find(a => visible(a) && (UNSUB.test(a.textContent)
        || (/^\s*(click )?here\s*$/i.test(a.textContent) && /unsubscribe|opt[- ]out/i.test(a.parentElement?.textContent || ''))));
      if (link === current) return;
      current = link;
      if (!link) return card('unsub', null);
      card('unsub', {
        title: '📭 This email has an unsubscribe link', color: BLUE,
        lines: ['Tired of these emails? Open the sender’s unsubscribe page with one click.', 'Only for companies you know. For spam, just delete it.'],
        actions: [{ label: 'Unsubscribe', onClick: () => link.click() }, { label: 'Show me the link', onClick: () => link.scrollIntoView({ behavior: 'smooth', block: 'center' }) }],
      });
      hit('unsubscribeHelper');
    });
  }

  // ---------- "Sign up to read" blur ----------
  if (F.unblur) {
    const WALL = /(sign|log) ?(up|in) to (continue|read|see|view|keep|unlock)|create (a free )?account to|register to (continue|read|see)|join (now )?to (see|read|continue)|subscribe to (continue|keep) reading|continue reading with a free account/i;
    const seen = new WeakSet();
    scans.push(function unblur() {
      if (!document.body) return;
      const area = innerWidth * innerHeight;
      let n = 0, walled = false;
      for (const el of document.querySelectorAll('body *')) {
        if (seen.has(el)) continue;
        seen.add(el);
        const s = getComputedStyle(el);
        if (s.filter.includes('blur') && el.textContent.length > 100) { el.style.setProperty('filter', 'none', 'important'); n++; }
        if (/fixed|absolute|sticky/.test(s.position) && el.textContent.length < 800 && WALL.test(el.textContent)) {
          const r = el.getBoundingClientRect();
          if (r.width * r.height > area * 0.1) { el.style.setProperty('display', 'none', 'important'); n++; walled = true; }
        }
      }
      if (walled) for (const el of [document.documentElement, document.body]) if (getComputedStyle(el).overflowY === 'hidden') el.style.setProperty('overflow', 'auto', 'important');
      if (n) hit('unblur', n);
    });
  }
});
