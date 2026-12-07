// Background: per-tab tally (badge + popup report), per-site trust grade, short-link lookups.
importScripts('settings.js');

let queue = Promise.resolve(); // serialise read-modify-write of stored tallies
const run = job => (queue = queue.then(job).catch(() => {}));
const siteOf = url => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : null; } catch { return null; } };

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  const tabId = sender.tab?.id;
  if (m.type === 'expand') { expand(m.url).then(reply); return true; }
  if (m.type === 'options') { chrome.tabs.create({ url: chrome.runtime.getURL('options.html#' + (m.hash || '')) }); return; }
  if (tabId == null) return;
  const site = siteOf(sender.tab.url);

  if (m.type === 'page' && site) run(async () => {
    const { sites = {} } = await chrome.storage.local.get('sites');
    const st = (sites[site] ||= { pages: 0, tricks: {} });
    st.pages++;
    st.last = Date.now();
    const keys = Object.keys(sites);
    if (keys.length > 1500) keys.sort((a, b) => sites[a].last - sites[b].last).slice(0, keys.length - 1500).forEach(k => delete sites[k]);
    await chrome.storage.local.set({ sites });
    await paintBadge(tabId, st);
  });

  if (m.type === 'hit') run(async () => {
    const key = 'tab' + tabId;
    const rep = (await chrome.storage.session.get(key))[key] || {};
    const first = !rep[m.id];
    rep[m.id] = (rep[m.id] || 0) + (m.n || 1);
    await chrome.storage.session.set({ [key]: rep });
    const total = Object.values(rep).reduce((a, b) => a + b, 0);
    await chrome.action.setBadgeText({ tabId, text: String(total) });
    if (!site) return;
    const { sites = {} } = await chrome.storage.local.get('sites');
    const st = (sites[site] ||= { pages: 1, tricks: {}, last: Date.now() });
    if (first && HW_WEIGHT[m.id]) { // a trick counts once per page it appears on
      st.tricks[m.id] = (st.tricks[m.id] || 0) + 1;
      await chrome.storage.local.set({ sites });
    }
    await paintBadge(tabId, st);
  });
});

async function paintBadge(tabId, st) {
  const { features } = await hwLoad();
  const color = features.trustScore ? HW_GRADE_COLOR[hwGrade(st)] : '#16a34a';
  await chrome.action.setBadgeBackgroundColor({ tabId, color });
}

// Follows a short link to its destination. Only for known shorteners: never an arbitrary URL from a page.
async function expand(url) {
  try {
    if (!HW_SHORTENERS.includes(new URL(url).hostname.replace(/^www\./, ''))) return {};
    let r = await fetch(url, { method: 'HEAD', redirect: 'follow', credentials: 'omit' });
    if (r.status === 405 || r.status === 403) r = await fetch(url, { redirect: 'follow', credentials: 'omit' });
    return { url: r.url };
  } catch {
    return {};
  }
}

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status !== 'loading') return;
  run(async () => {
    await chrome.storage.session.remove('tab' + tabId);
    await chrome.action.setBadgeText({ tabId, text: '' });
  });
});
chrome.tabs.onRemoved.addListener(tabId => run(() => chrome.storage.session.remove('tab' + tabId)));
chrome.action.setBadgeBackgroundColor({ color: '#16a34a' });
