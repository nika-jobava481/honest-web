// Money features: real total, subscription traps, fake discounts, price history, fake reviews, cheapest shipping.
// Pure helpers are top-level so test/money.test.js can check them; page code runs once content.js hands over ctx.

const CURRENCY = '[$€£¥₹₩₽]|US\\$|C\\$|A\\$|R\\$|USD|EUR|GBP|CHF|CAD|AUD|PLN|zł|kr|Kč|lei|Ft';
const NUM = '\\d[\\d.,\\u00a0\\u202f]*\\d|\\d';
const PRICE_RE = new RegExp(`(?:(${CURRENCY})\\s?(${NUM}))|(?:(${NUM})\\s?(${CURRENCY}))`, 'i');

// "1,299.99" "1.299,99" "1 299" "12" → number. Three digits after the last separator = thousands.
function parseAmount(s) {
  const n = String(s).replace(/[  \s]/g, '').match(/\d[\d.,]*/)?.[0];
  if (!n) return NaN;
  const t = n.replace(/[.,]$/, '');
  const last = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
  if (last === -1) return +t;
  if (t.length - last - 1 === 3) return +t.replace(/[.,]/g, '');
  return +(t.slice(0, last).replace(/[.,]/g, '') + '.' + t.slice(last + 1));
}

function findPrice(text) {
  const m = String(text).match(PRICE_RE);
  return m ? { amount: parseAmount(m[2] ?? m[3]), sym: m[1] ?? m[4], raw: m[0].trim() } : null;
}

const money = (n, sym = '') => (/^[a-z]/i.test(sym) ? `${n.toFixed(2)} ${sym}` : `${sym}${n.toFixed(2)}`);

const PER_YEAR = { day: 365, week: 52, wk: 52, month: 12, mo: 12, mth: 12, quarter: 4, year: 1, yr: 1, annum: 1 };
const RECURRING_RE = new RegExp(`((?:${CURRENCY})\\s?(?:${NUM})|(?:${NUM})\\s?(?:${CURRENCY}))\\s*(?:\\/|per|a|an|each|every)\\s*(day|week|wk|month|mo|mth|quarter|year|yr|annum)\\b`, 'i');
// "$14.99/month" → { amount: 14.99, sym: '$', per: 'month', yearly: 179.88 }
function recurring(text) {
  const m = String(text).replace(/\s+/g, ' ').match(RECURRING_RE);
  if (!m) return null;
  const p = findPrice(m[1]);
  const per = m[2].toLowerCase();
  return p && { ...p, per, yearly: Math.round(p.amount * PER_YEAR[per] * 100) / 100 };
}

// "7-day free trial" / "free for 1 month" → days
function trialDays(text) {
  const m = text.match(/(\d+)[- ]?(day|week|month)s?[- ](?:free[- ])?trial/i) || text.match(/free (?:for )?(\d+) (day|week|month)s?/i);
  return m ? +m[1] * { day: 1, week: 7, month: 30 }[m[2].toLowerCase()] : null;
}

// reviews: [{ text, rating (0 = unknown), date (ms or null) }] → list of plain-language warning signs
function reviewSignals(reviews) {
  if (reviews.length < 8) return [];
  const out = [], pct = (a, b) => Math.round((a / b) * 100);
  const rated = reviews.filter(r => r.rating > 0);
  if (rated.length >= 8) {
    const five = rated.filter(r => r.rating >= 4.75).length;
    if (five / rated.length >= 0.9) out.push(`${pct(five, rated.length)}% are 5-star. Real products almost always get some bad reviews.`);
  }
  const short = reviews.filter(r => r.text.length < 60).length;
  if (short / reviews.length >= 0.5) out.push(`${pct(short, reviews.length)}% are very short ("Great product!") with no details.`);
  const starts = reviews.map(r => r.text.toLowerCase().replace(/[^\p{L}\d ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40)).filter(t => t.length >= 15);
  const counts = {};
  starts.forEach(t => (counts[t] = (counts[t] || 0) + 1));
  const dup = Object.values(counts).filter(c => c > 1).reduce((a, c) => a + c, 0);
  if (dup / reviews.length >= 0.15) out.push(`${pct(dup, reviews.length)}% start with the same words as another review (copy-paste).`);
  const days = reviews.map(r => r.date).filter(Boolean).map(d => Math.floor(d / 864e5)).sort((a, b) => a - b);
  if (days.length >= 8) {
    let most = 0;
    for (let i = 0, j = 0; j < days.length; j++) { while (days[j] - days[i] > 3) i++; most = Math.max(most, j - i + 1); }
    if (most / days.length >= 0.6) out.push(`${pct(most, days.length)}% were posted within the same few days.`);
  }
  return out;
}

hwReady.then(ctx => {
  if (!ctx || !ctx.isTop) return;
  const { F, tag, hit, card, jsonLd, isType, eachText, scans, FEES, colors: { RED, AMBER, GREEN, BLUE } } = ctx;
  const CHECKOUT = /cart|checkout|basket|\bbag\b|booking|reserv|order|payment|kasse|warenkorb|panier|carrito|koszyk/i;
  const onCheckout = () => CHECKOUT.test(location.pathname + ' ' + document.title);
  const once = new Set(); // features counted once per page
  const hitOnce = id => { if (!once.has(id)) { once.add(id); hit(id); } };
  const day = ts => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const ago = ts => { const d = Math.round((Date.now() - ts) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };

  // ---------- Product price (what the page tells search engines) ----------
  function product() {
    for (const x of jsonLd()) {
      if (!isType(x, 'Product')) continue;
      const o = [].concat(x.offers || [])[0];
      const price = o && (o.price ?? o.lowPrice ?? o.priceSpecification?.price ?? [].concat(o.offers || [])[0]?.price);
      if (price != null && !isNaN(parseAmount(price))) return { name: x.name, price: parseAmount(price), cur: o.priceCurrency || '', ld: x };
    }
    const meta = n => document.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content;
    const ip = document.querySelector('[itemprop=price]');
    const p = meta('product:price:amount') || meta('og:price:amount') || ip?.getAttribute('content') || ip?.textContent;
    if (p && !isNaN(parseAmount(p))) return { name: meta('og:title') || document.title, price: parseAmount(p), cur: meta('product:price:currency') || meta('og:price:currency') || '' };
    return null;
  }
  const fmtFor = cur => n => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur }).format(n); } catch { return n.toFixed(2); } };

  let history = []; // [[timestamp, price]] from earlier visits
  async function trackPrice(p) {
    const key = location.origin + location.pathname;
    const { prices = {} } = await chrome.storage.local.get('prices');
    const rec = prices[key] || { n: p.name, c: p.cur, h: [] };
    history = rec.h.slice();
    const now = Date.now(), last = rec.h.at(-1);
    if (!last || last[1] !== p.price || now - last[0] > 6 * 3600e3) rec.h.push([now, p.price]);
    Object.assign(rec, { n: p.name, c: p.cur, h: rec.h.slice(-60) });
    prices[key] = rec;
    const keys = Object.keys(prices);
    if (keys.length > 3000) keys.sort((a, b) => prices[a].h.at(-1)[0] - prices[b].h.at(-1)[0]).slice(0, keys.length - 3000).forEach(k => delete prices[k]);
    await chrome.storage.local.set({ prices });
  }

  function showHistory(p) {
    if (!history.length) return; // first visit: just start remembering
    const fmt = fmtFor(p.cur);
    const [lastTs, last] = history.at(-1);
    const low = history.reduce((a, x) => (x[1] < a[1] ? x : a));
    const high = Math.max(...history.map(x => x[1]));
    const diff = p.price - last;
    card('priceHistory', {
      title: diff > 0 ? '📈 Price went up since your last visit' : diff < 0 ? '📉 Price dropped since your last visit' : '📊 Price history (from your own visits)',
      lines: [
        `Now: ${fmt(p.price)}`,
        `Last time (${ago(lastTs)}): ${fmt(last)}${diff ? ` (${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))})` : ''}`,
        `Lowest you’ve seen: ${fmt(Math.min(low[1], p.price))}${low[1] < p.price ? ` on ${day(low[0])}` : ''}`,
        high > p.price ? `Highest you’ve seen: ${fmt(high)}` : '',
        `Watching since ${day(history[0][0])} · ${history.length + 1} visits`,
      ],
      color: diff > 0 ? AMBER : diff < 0 ? GREEN : BLUE,
    });
    hitOnce('priceHistory');
  }

  const STRIKE = 'del,s,strike,[class*=strike i],[class*=was-price i],[class*=wasprice i],[class*=old-price i],[class*=oldprice i],[class*=original-price i],[class*=list-price i],[class*=compare-at i],[class*=regular-price i],[data-a-strike=true]';
  function fakeDiscount(p) {
    const fmt = fmtFor(p.cur);
    const tracked = history.length ? (Date.now() - history[0][0]) / 864e5 : 0;
    const maxSeen = Math.max(p.price, ...history.map(x => x[1]));
    for (const el of [...document.querySelectorAll(STRIKE)].slice(0, 40)) {
      const was = findPrice(el.textContent)?.amount ?? parseAmount(el.textContent);
      if (!(was > p.price * 1.03 && was < p.price * 10)) continue;
      if (tracked < 7) tag(el, '❔ "Was" price not checked yet — I’m now tracking this product’s price', AMBER);
      else if (was > maxSeen * 1.03) tag(el, `⚠ Fake discount? In ${Math.round(tracked)} days you never saw it above ${fmt(maxSeen)}`, RED) && hit('fakeDiscount');
      else tag(el, `✓ You did see it at ${fmt(maxSeen)} before — this discount looks real`, GREEN);
    }
  }

  async function productFeatures() {
    const p = product();
    if (!p) return false;
    if (F.priceHistory || F.fakeDiscount) await trackPrice(p);
    if (F.priceHistory) showHistory(p);
    if (F.fakeDiscount) { fakeDiscount(p); setTimeout(() => fakeDiscount(p), 4000); }
    if (F.fakeReviews) ldReviews = [].concat(p.ld?.review || []);
    return true;
  }
  if (F.priceHistory || F.fakeDiscount || F.fakeReviews)
    ctx.domReady.then(async () => { if (!(await productFeatures())) setTimeout(productFeatures, 3000); }); // shops that load data late

  // ---------- Real total ----------
  const TOTAL = /^(order |grand |estimated |final )?total( price| cost| due| to pay| amount)?( \(.*\))?:?$|^(you pay|amount due|to pay)$/i;
  const priceNear = el => {
    for (let p = el, i = 0; p && i < 3; p = p.parentElement, i++) {
      const t = p.textContent.replace(/\s+/g, ' ');
      if (t.length > 200) break;
      const pr = findPrice(t);
      if (pr && pr.amount > 0) return pr;
    }
    return null;
  };
  let lastTotal = '';
  function realTotal() {
    if (!onCheckout() || !document.body) return;
    const fees = new Map();
    let total = null;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      const el = n.parentElement, t = n.data.trim();
      if (!el || !t || el.closest('script,style,hw-tags,hw-cards,hw-overlay')) continue;
      if (FEES.test(t) && t.length < 80) { const pr = priceNear(el); if (pr) fees.set(t.replace(/[:\s]+$/, ''), pr); }
      else if (TOTAL.test(t)) total = priceNear(el) || total;
    }
    const sig = JSON.stringify([...fees, total]);
    if (sig === lastTotal) return;
    lastTotal = sig;
    if (!fees.size) return card('realTotal', null);
    const list = [...fees.values()], sym = list[0].sym || '';
    const extra = list.reduce((a, f) => a + f.amount, 0);
    card('realTotal', {
      title: '🧾 The real cost',
      lines: [
        ...[...fees].map(([label, f]) => `${label}: ${f.raw}`),
        `Fees add ${money(extra, sym)} on top of the item price.`,
        total ? `Total shown: ${total.raw}${total.amount > extra ? ` — about ${Math.round((extra / total.amount) * 100)}% of it is fees.` : ''}` : 'Check the final total before you pay.',
      ],
      color: AMBER,
    });
    hitOnce('realTotal');
  }
  if (F.realTotal) scans.push(realTotal);

  // ---------- Subscription traps ----------
  const SUB = /free trial|trial period|auto(matically)?[- ]?renew|renews? automatically|billed (annually|yearly|monthly|every)|recurring (payment|charge|billing)|until (you )?cancel|\d\s*(\/|per|a|each)\s*(month|mo|year|yr|week|wk)\b/i;
  function subscriptionTrap() {
    eachText(SUB, 250, el => {
      const t = el.textContent.replace(/\s+/g, ' ');
      const r = recurring(t), trial = trialDays(t);
      if (!r && !trial && !/renew|recurring|billed/i.test(t)) return;
      const parts = [];
      if (r) parts.push(PER_YEAR[r.per] === 1 ? `${money(r.yearly, r.sym)} every year` : `≈ ${money(r.yearly, r.sym)} per year`);
      if (trial) parts.push(`first charge around ${day(Date.now() + trial * 864e5)}`);
      if (!parts.length) parts.push('keeps charging until you cancel');
      tag(el, '🔁 Subscription: ' + parts.join(' · '), AMBER) && hit('subscriptionTrap');
    });
  }
  if (F.subscriptionTrap) scans.push(subscriptionTrap);

  // ---------- Fake reviews ----------
  const REVIEW_SEL = '[itemprop=review],[data-hook=review],[data-testid*=review i],[class*=review-item i],[class*=reviewitem i],[class*=review-card i],[class*=reviewcard i],li[class*=review i],article[class*=review i]';
  const DATE_TEXT = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? \d{4}\b|\b\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{4}\b/i;
  let ldReviews = [], reviewCount = 0;
  const reviewText = e => (e.querySelector('[itemprop=reviewBody],[data-hook=review-body],[class*=review-text i],[class*=review-body i],[class*=reviewtext i]')?.innerText || e.innerText).trim();
  const reviewRating = e => {
    const r = e.querySelector('[itemprop=ratingValue]');
    let v = r && parseFloat(r.getAttribute('content') || r.textContent);
    if (!v) {
      const l = e.querySelector('[aria-label*="out of" i],[title*="out of" i],[aria-label*="star" i]');
      const m = ((l?.getAttribute('aria-label') || l?.getAttribute('title') || '') + ' ' + e.textContent).match(/(\d(?:[.,]\d)?)\s*(?:out of|of|\/)\s*5/i);
      v = m && parseFloat(m[1].replace(',', '.'));
    }
    return v || 0;
  };
  const reviewDate = e => {
    const d = e.querySelector('[itemprop=datePublished],time[datetime]');
    const t = Date.parse(d?.getAttribute('content') || d?.getAttribute('datetime') || e.textContent.match(DATE_TEXT)?.[0] || '');
    return isNaN(t) ? null : t;
  };
  function fakeReviews() {
    let els = [...document.querySelectorAll(REVIEW_SEL)].filter(e => { const l = e.innerText.length; return l >= 10 && l <= 4000; }).slice(0, 300);
    els = els.filter(e => !els.some(o => o !== e && o.contains(e))); // one element per review
    let reviews = els.map(e => ({ text: reviewText(e), rating: reviewRating(e), date: reviewDate(e) }));
    if (reviews.length < 8 && ldReviews.length >= 8) reviews = ldReviews.map(r => ({ text: String(r.reviewBody || r.description || ''), rating: parseFloat(r.reviewRating?.ratingValue) || 0, date: Date.parse(r.datePublished) || null }));
    if (reviews.length < 8 || reviews.length === reviewCount) return;
    reviewCount = reviews.length;
    const signals = reviewSignals(reviews);
    if (!signals.length) return card('reviews', null);
    card('reviews', {
      title: signals.length >= 2 ? '⚠ These reviews look suspicious' : '❔ Something is odd about these reviews',
      lines: [`I checked ${reviews.length} reviews on this page:`, ...signals.map(s => '• ' + s), 'Read a few of the negative reviews before you decide.'],
      color: signals.length >= 2 ? RED : AMBER,
      actions: els.length ? [{ label: 'Show me the reviews', onClick: () => els[0].scrollIntoView({ behavior: 'smooth', block: 'center' }) }] : [],
    });
    hitOnce('fakeReviews');
  }
  if (F.fakeReviews) scans.push(fakeReviews);

  // ---------- Cheapest shipping ----------
  const SHIP = /shipping|delivery|postage|versand|lieferung|livraison|env[ií]o|dostawa|spedizione|verzending/i;
  const FREE = /\bfree\b|kostenlos|gratuit|gratis|darmow/i;
  const doneGroups = new Set();
  function cheapestShipping() {
    if (!onCheckout()) return;
    const groups = {};
    for (const r of document.querySelectorAll('input[type=radio]')) if (r.name && !doneGroups.has(r.name)) (groups[r.name] ||= []).push(r);
    for (const [name, radios] of Object.entries(groups)) {
      if (radios.length < 2) continue;
      const opts = radios.map(r => {
        const l = r.labels?.[0] || r.closest('label') || r.parentElement;
        const t = (l?.innerText || '').replace(/\s+/g, ' ');
        return { r, l, cost: FREE.test(t) ? 0 : findPrice(t)?.amount };
      });
      const context = name + ' ' + (radios[0].closest('fieldset,section,form')?.innerText.slice(0, 2000) || '');
      if (!SHIP.test(context) || opts.some(o => o.cost == null || isNaN(o.cost))) continue;
      doneGroups.add(name); // choose once; after that the user's choice wins
      const cheapest = opts.reduce((a, b) => (b.cost < a.cost ? b : a));
      if (cheapest.r.checked) continue;
      cheapest.r.click();
      tag(cheapest.l || cheapest.r, '✓ Honest Web picked the cheapest shipping — change it if you need it faster', GREEN);
      hit('cheapestShipping');
    }
  }
  if (F.cheapestShipping) scans.push(cheapestShipping);
});
