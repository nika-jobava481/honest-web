(async () => {
  const $ = s => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let { features, paused } = await hwLoad();

  const flash = () => { $('#saved').style.opacity = 1; clearTimeout(flash.t); flash.t = setTimeout(() => ($('#saved').style.opacity = 0), 900); };

  for (const [group, title] of Object.entries(HW_GROUPS)) {
    const fs = el('fieldset', {}, el('legend', { textContent: title }));
    for (const f of HW_FEATURES.filter(f => f.group === group)) {
      const box = el('input', { type: 'checkbox', checked: features[f.id] });
      const state = el('span', { className: 'state' });
      const showState = () => { state.textContent = box.checked ? 'On' : 'Off'; state.classList.toggle('off', !box.checked); };
      box.onchange = async () => { features[f.id] = box.checked; showState(); await chrome.storage.sync.set({ features }); flash(); };
      showState();
      const section = (title, text) => text ? [el('h4', { textContent: title }), el('p', { textContent: text })] : [];
      const more = el('details', {},
        el('summary', { textContent: 'What does this do?' }),
        el('div', { className: 'help' },
          ...section('What it does', f.help.what),
          ...section('What you will see', f.help.example),
          ...section('Good to know', f.help.watch),
          el('p', { className: 'default', textContent: `Default: ${f.on ? 'on' : 'off'}.` })));
      fs.append(el('div', { className: 'row', id: f.id },
        el('label', { className: 'top' }, box, el('div', {}, el('b', {}, f.name, ' ', state), el('small', { textContent: f.desc }))),
        more));
    }
    $('#groups').append(fs);
  }

  // options.html#featureId (from the popup) opens that feature's explanation.
  const target = HW_FEATURES.some(f => '#' + f.id === location.hash) && document.getElementById(location.hash.slice(1));
  if (target) { target.querySelector('details').open = true; target.classList.add('focus'); target.scrollIntoView({ block: 'center' }); }

  $('#expand').onclick = () => {
    const all = [...document.querySelectorAll('details')], open = !all.every(d => d.open);
    all.forEach(d => (d.open = open));
    $('#expand').textContent = open ? 'Hide all explanations' : 'Show all explanations';
  };

  const renderPaused = () => {
    $('#paused').replaceChildren(...(paused.length ? paused.map(h => {
      const btn = el('button', { textContent: 'Turn back on' });
      btn.onclick = async () => { paused = paused.filter(x => x !== h); await chrome.storage.sync.set({ paused }); renderPaused(); flash(); };
      return el('li', {}, h + ' ', btn);
    }) : [el('li', { textContent: 'None. Turn it off for a site from the toolbar popup.' })]));
  };
  renderPaused();

  // ---------- On-device AI permission ----------
  const { ai = '' } = await chrome.storage.sync.get('ai');
  document.querySelector(`input[name=ai][value="${ai}"]`).checked = true;
  for (const r of document.querySelectorAll('input[name=ai]'))
    r.onchange = async () => { r.value ? await chrome.storage.sync.set({ ai: r.value }) : await chrome.storage.sync.remove('ai'); flash(); showAiStatus(); };
  const lmOpts = { expectedOutputs: [{ type: 'text', languages: ['en'] }] }; // Chrome warns without an output language
  async function showAiStatus() {
    const choice = document.querySelector('input[name=ai]:checked').value;
    if (!('LanguageModel' in self) && !('Summarizer' in self)) {
      $('#aiStatus').textContent = 'Status: this Chrome doesn’t have built-in AI (it needs Chrome 138 or newer on a desktop computer). The AI features will say so if you try them.';
      return;
    }
    const avail = await (self.LanguageModel || self.Summarizer).availability(lmOpts).catch(() => 'unavailable');
    $('#aiStatus').textContent = 'Status: ' + ({
      available: 'the AI model is already on this computer and ready ✓',
      downloadable: 'the AI model is not downloaded yet.',
      downloading: 'Chrome is downloading the AI model…',
      unavailable: 'this computer can’t run Chrome’s AI model (not enough memory or disk space).',
    }[avail] || avail);
    $('#aiDownload').hidden = !(avail === 'downloadable' || avail === 'downloading') || choice === 'no';
  }
  $('#aiDownload').onclick = async () => {
    await chrome.storage.sync.set({ ai: 'yes' }); // clicking download is the user's OK
    document.querySelector('input[name=ai][value=yes]').checked = true;
    $('#aiDownload').disabled = true;
    try {
      const m = await (self.LanguageModel || self.Summarizer).create({
        ...lmOpts,
        monitor: mon => mon.addEventListener('downloadprogress', e => ($('#aiStatus').textContent = `Status: downloading… ${Math.round(e.loaded * 100)}%`)),
      });
      m.destroy();
    } catch (e) {
      $('#aiStatus').textContent = 'Download failed: ' + (e.message || e);
      $('#aiDownload').disabled = false;
      return;
    }
    showAiStatus();
  };
  showAiStatus();

  // ---------- Time limits ----------
  let { limits = {} } = await chrome.storage.sync.get('limits');
  const renderLimits = () => {
    $('#limitList').replaceChildren(...Object.entries(limits).map(([s, l]) => {
      const btn = el('button', { textContent: 'Remove' });
      btn.onclick = async () => { delete limits[s]; await chrome.storage.sync.set({ limits }); renderLimits(); flash(); };
      return el('li', {}, `${s}: ${l.minutes} min a day, ${l.hard ? 'block' : 'reminder'} `, btn);
    }));
  };
  renderLimits();
  $('#limitForm').onsubmit = async e => {
    e.preventDefault();
    // accept "https://www.youtube.com/watch…" or "youtube.com"
    const s = $('#limitSite').value.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0];
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(s)) return alert('Please type a site address like youtube.com');
    limits[s] = { minutes: Math.max(1, +$('#limitMin').value || 30), hard: !!$('#limitMode').value };
    await chrome.storage.sync.set({ limits });
    $('#limitSite').value = '';
    renderLimits();
    flash();
  };

  // ---------- Trust grades ----------
  const renderSites = async () => {
    const { sites = {} } = await chrome.storage.local.get('sites');
    const rows = Object.entries(sites).sort((a, b) => b[1].last - a[1].last).slice(0, 300);
    const name = id => HW_FEATURES.find(f => f.id === id)?.name || id;
    $('#siteRows').replaceChildren(...(rows.length ? rows.map(([s, st]) => {
      const g = hwGrade(st);
      const tricks = Object.entries(st.tricks).filter(([id]) => HW_WEIGHT[id]).map(([id, n]) => `${name(id)} ×${n}`).join(', ') || '—';
      return el('tr', {}, el('td', {}, el('span', { className: 'g', textContent: g, style: `background:${HW_GRADE_COLOR[g]}` })), el('td', { textContent: s }), el('td', { textContent: st.pages }), el('td', { textContent: tricks }));
    }) : [el('tr', {}, el('td', { colSpan: 4, textContent: 'No sites graded yet. Browse a bit and come back.' }))]));
  };
  renderSites();
  $('#exportSites').onclick = async () => {
    const { sites = {} } = await chrome.storage.local.get('sites');
    const data = Object.fromEntries(Object.entries(sites).map(([s, st]) => [s, { grade: hwGrade(st), ...st }]));
    const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: 'honest-web-site-grades.json' });
    a.click();
  };
  $('#clearSites').onclick = async () => { if (confirm('Delete all site grades?')) { await chrome.storage.local.remove('sites'); renderSites(); flash(); } };

  $('#reset').onclick = async () => { await chrome.storage.sync.remove('features'); location.reload(); };
  $('#forget').onclick = async () => { await chrome.storage.local.remove(['zap', 'timers', 'trustedHosts']); flash(); };
  $('#forgetPrices').onclick = async () => { if (confirm('Delete all remembered prices?')) { await chrome.storage.local.remove('prices'); flash(); } };

  // options.html#limits / #sites (from the popup) jump to that section
  if (['#limits', '#sites', '#ai'].includes(location.hash)) $(location.hash).scrollIntoView();
})();
