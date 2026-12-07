(async () => {
  const $ = s => document.querySelector(s);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = null;
  try { const u = new URL(tab.url); if (/^https?:$/.test(u.protocol)) host = u.hostname; } catch {}
  const { features, paused } = await hwLoad();
  const { zap = {} } = await chrome.storage.local.get('zap');

  $('#host').textContent = host || 'Browser pages can’t be changed';
  $('#siteRow').hidden = !host;
  $('#siteOn').checked = !paused.includes(host);
  $('#siteOn').onchange = async e => {
    const list = paused.filter(h => h !== host);
    if (!e.target.checked) list.push(host);
    await chrome.storage.sync.set({ paused: list });
    chrome.tabs.reload(tab.id);
    window.close();
  };

  const key = 'tab' + tab.id;
  const rep = (await chrome.storage.session.get(key))[key] || {};
  const done = HW_FEATURES.filter(f => rep[f.id]);
  if (!done.length) $('#report').innerHTML = '<li class="empty">Nothing to fix on this page yet.</li>';
  $('.hint').hidden = !done.length;
  for (const f of done) {
    const li = document.createElement('li');
    li.append(Object.assign(document.createElement('span'), { textContent: f.name }), Object.assign(document.createElement('span'), { textContent: rep[f.id] }));
    li.title = f.desc + ' (click for the full explanation)';
    li.onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('options.html#' + f.id) });
    $('#report').append(li);
  }

  const site = host?.replace(/^www\./, '');
  const { sites = {}, usage = {} } = await chrome.storage.local.get(['sites', 'usage']);
  const st = site && sites[site];
  if (features.trustScore && st) {
    const g = hwGrade(st);
    const tricks = Object.entries(st.tricks).filter(([id]) => HW_WEIGHT[id]).sort((a, b) => b[1] - a[1]);
    $('#grade').textContent = g;
    $('#grade').style.background = HW_GRADE_COLOR[g];
    $('#gradeWhy').textContent = tricks.length
      ? `Over your ${st.pages} visit${st.pages > 1 ? 's' : ''}: ` + tricks.slice(0, 4).map(([id, n]) => `${HW_FEATURES.find(f => f.id === id)?.name.toLowerCase() || id} ×${n}`).join(', ')
      : `No tricks seen in your ${st.pages} visit${st.pages > 1 ? 's' : ''}. Nice.`;
    $('#gradeBox').hidden = false;
    $('#gradeBox').title = 'A = honest … F = full of tricks. Click for details.';
    $('#gradeBox').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('options.html#sites') });
  }

  const secs = site && usage[new Date().toLocaleDateString('en-CA')]?.[site];
  if (features.timeLimits && host) {
    const { limits = {} } = await chrome.storage.sync.get('limits');
    const key = Object.keys(limits).find(k => site === k || site.endsWith('.' + k));
    $('#timeBox').textContent = `Today on this site: ${Math.round((secs || 0) / 60)} min` + (key ? ` (limit ${limits[key].minutes} min) ` : ' ');
    const a = Object.assign(document.createElement('a'), { textContent: key ? 'Change limit' : 'Set a daily limit' });
    a.onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('options.html#limits') });
    $('#timeBox').append(a);
    $('#timeBox').hidden = false;
  }

  const { ai } = await chrome.storage.sync.get('ai');
  $('#translate').hidden = !(host && features.translate && ai !== 'no');
  $('#feedback').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('feedback.html' + (host ? '?url=' + encodeURIComponent(tab.url) : '')) });
  $('#translate').onclick = () => { chrome.tabs.sendMessage(tab.id, { type: 'translate' }).catch(() => {}); window.close(); };

  $('#reader').hidden = !(host && features.reader);
  $('#reader').onclick = () => { chrome.tabs.sendMessage(tab.id, { type: 'reader' }).catch(() => {}); window.close(); };

  $('#unzap').hidden = !zap[host]?.length;
  $('#unzap').onclick = async () => {
    delete zap[host];
    await chrome.storage.local.set({ zap });
    chrome.tabs.reload(tab.id);
    window.close();
  };

  $('#options').onclick = () => chrome.runtime.openOptionsPage();
})();
