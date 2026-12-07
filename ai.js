// On-device AI features using Chrome's built-in models (Translator, LanguageDetector, Summarizer, LanguageModel).
// Nothing is sent to a server. Chrome only downloads a model after the user says yes: asked once, the first time
// an AI feature needs a download; the answer can be changed in settings → "On-device AI".

hwReady.then(async ctx => {
  if (!ctx || !ctx.isTop) return;
  const { F, card, note, hit, readerTools, colors: { AMBER, GREEN, BLUE } } = ctx;
  const NO_AI = 'This needs the AI built into Chrome (Chrome 138 or newer on a desktop computer with enough memory). Honest Web never sends your text to a server, so without it this feature can’t work.';
  const OFF = 'You chose not to download Chrome’s AI model, so this is off. You can turn it on anytime in Honest Web settings → "On-device AI".';
  const langName = code => { try { return new Intl.DisplayNames([navigator.language], { type: 'language' }).of(code); } catch { return code; } };
  const progress = show => m => m.addEventListener('downloadprogress', e => show(Math.round(e.loaded * 100)));

  // ---------- Permission to download (asked once) ----------
  let { ai: aiChoice } = await chrome.storage.sync.get('ai'); // 'yes' | 'no' | undefined = not asked yet
  chrome.storage.onChanged.addListener(c => { if (c.ai) aiChoice = c.ai.newValue; });
  const decide = yes => { aiChoice = yes ? 'yes' : 'no'; chrome.storage.sync.set({ ai: aiChoice }); return yes; };

  // ask(show) renders the question once and resolves true/false
  const askCard = () => new Promise(resolve => {
    const no = () => { decide(false); card('ai', { title: 'OK — no AI downloads', lines: ['You can change this anytime in Honest Web settings → "On-device AI".'], color: BLUE }); resolve(false); };
    card('ai', {
      title: 'Download Chrome’s AI model?', color: BLUE, onClose: no,
      lines: [HW_AI_QUESTION, 'I’ll only ask this once.'],
      actions: [{ label: 'Yes, download it', onClick: () => { card('ai', null); resolve(decide(true)); } }, { label: 'No thanks', onClick: no }],
    });
  });
  const askInReader = wrap => () => new Promise(resolve => {
    const n = note(wrap, `Download Chrome’s AI model?\n${HW_AI_QUESTION}\nI’ll only ask this once.`);
    for (const [label, yes] of [['Yes, download it', true], ['No thanks', false]]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => { decide(yes); note(wrap, yes ? 'Starting…' : 'OK — no AI downloads. You can change this anytime in Honest Web settings → "On-device AI".'); resolve(yes); };
      n.append(b);
    }
  });
  // Already on this computer → use it. Needs a download → only with permission; ask if never asked.
  async function allowed(avail, ask) {
    if (avail === 'available') return true;
    if (aiChoice) return aiChoice === 'yes';
    return ask();
  }

  // ---------- Translate page ----------
  let originals = null, busy = false;
  if (F.translate) {
    addEventListener('keydown', e => { if (e.altKey && e.shiftKey && e.code === 'KeyT') { e.preventDefault(); translatePage(); } }, true);
    chrome.runtime.onMessage.addListener(m => { if (m.type === 'translate') translatePage(); });
  }
  async function translatePage() {
    if (busy) return;
    if (originals) { // second press: back to the original text
      for (const [n, t] of originals) n.data = t;
      originals = null;
      return card('translate', null);
    }
    if (!('Translator' in self)) return card('translate', { title: 'Translation isn’t available', lines: [NO_AI], color: AMBER });
    busy = true;
    const askedBefore = !!aiChoice;
    const refused = () => askedBefore && card('translate', { title: 'Translation is off', lines: [OFF], color: BLUE });
    try {
      const target = (navigator.language || 'en').split('-')[0];
      let source = (document.documentElement.lang || '').split('-')[0].toLowerCase();
      if ('LanguageDetector' in self) try {
        const da = await LanguageDetector.availability();
        // the page's own language tag is enough when it has one; only download the detector when it doesn't
        if (da !== 'unavailable' && (da === 'available' || (!source && (await allowed(da, askCard))))) {
          const [best] = await (await LanguageDetector.create()).detect(document.body.innerText.slice(0, 3000));
          if (best?.confidence > 0.5 && best.detectedLanguage !== 'und') source = best.detectedLanguage.split('-')[0];
        }
      } catch {}
      if (!source) return aiChoice === 'no' ? refused() : card('translate', { title: 'I couldn’t tell the page’s language', lines: ['The page doesn’t say which language it is in, and Chrome’s language detector isn’t available.'], color: AMBER });
      if (source === target) return card('translate', { title: 'Already in your language', lines: [`This page is in ${langName(source)}.`], color: BLUE });
      const avail = await Translator.availability({ sourceLanguage: source, targetLanguage: target });
      if (avail === 'unavailable') return card('translate', { title: 'Can’t translate this language yet', lines: [`Chrome’s built-in translator can’t do ${langName(source)} → ${langName(target)}.`], color: AMBER });
      if (!(await allowed(avail, askCard))) return refused();
      const status = pct => card('translate', { title: `Translating ${langName(source)} → ${langName(target)}…`, lines: [pct == null ? 'Working on your computer — nothing is sent anywhere.' : `First time: downloading this language pack… ${pct}%`], color: BLUE });
      status(avail === 'available' ? null : 0);
      let translator;
      try {
        translator = await Translator.create({ sourceLanguage: source, targetLanguage: target, monitor: progress(status) });
      } catch { // Chrome wants a click on the page before downloading a language pack
        return card('translate', { title: 'One more click, please', lines: ['Chrome needs you to click on the page before it downloads the translator.'], color: BLUE, actions: [{ label: 'Translate this page', onClick: translatePage }] });
      }
      status(null);
      const nodes = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = w.nextNode());)
        if (/\p{L}{2}/u.test(n.data) && !n.parentElement?.closest('script,style,noscript,code,pre,textarea,[contenteditable],hw-tags,hw-cards,hw-overlay')) nodes.push(n);
      const done = new Map();
      for (let i = 0; i < nodes.length; i += 20) {
        await Promise.all(nodes.slice(i, i + 20).map(async n => {
          const src = n.data, out = await translator.translate(src.trim()).catch(() => null);
          if (out && n.isConnected && n.data === src) { done.set(n, src); n.data = src.match(/^\s*/)[0] + out + src.match(/\s*$/)[0]; }
        }));
      }
      originals = done;
      hit('translate');
      card('translate', { title: `Translated to ${langName(target)}`, lines: [`From ${langName(source)}, on your computer.`], color: GREEN, actions: [{ label: 'Show original', onClick: translatePage }] });
    } catch (e) {
      card('translate', { title: 'Translation stopped', lines: [String(e.message || e)], color: AMBER });
    } finally {
      busy = false;
    }
  }

  // ---------- Summary & plain language (reader view buttons; hidden if the user said no to AI) ----------
  if (!F.plainLanguage || aiChoice === 'no') return;
  readerTools.push({ label: '📝 Summary', onClick: summarize }, { label: '✨ Plain language', onClick: simplify });

  async function summarize(wrap, btn) {
    if (!('Summarizer' in self)) return note(wrap, NO_AI);
    const avail = await Summarizer.availability();
    if (avail === 'unavailable') return note(wrap, NO_AI);
    if (!(await allowed(avail, askInReader(wrap)))) return note(wrap, OFF);
    btn.disabled = true;
    note(wrap, '📝 Writing a summary on your computer…');
    try {
      const s = await Summarizer.create({ type: 'key-points', format: 'plain-text', length: 'medium', monitor: progress(p => note(wrap, `Downloading Chrome’s on-device AI (only this once)… ${p}%`)) });
      const text = [...wrap.querySelectorAll('p,li,h2,h3,blockquote')].map(e => e.innerText.trim()).filter(Boolean).join('\n');
      note(wrap, '📝 Summary\n' + (await s.summarize(text.slice(0, 12000), { context: 'Explain it for a general reader in plain language.' })));
      hit('plainLanguage');
    } catch (e) {
      note(wrap, 'Couldn’t write a summary: ' + (e.message || e));
    } finally {
      btn.disabled = false;
    }
  }

  async function simplify(wrap, btn) {
    if (!('LanguageModel' in self)) return note(wrap, NO_AI);
    // Chrome warns unless the output language is named; it only supports a few, so fall back to English
    const pageLang = (document.documentElement.lang || '').split('-')[0].toLowerCase();
    const lmOpts = { expectedOutputs: [{ type: 'text', languages: [['de', 'en', 'es', 'fr', 'ja'].includes(pageLang) ? pageLang : 'en'] }] };
    const avail = await LanguageModel.availability(lmOpts);
    if (avail === 'unavailable') return note(wrap, NO_AI);
    if (!(await allowed(avail, askInReader(wrap)))) return note(wrap, OFF);
    btn.disabled = true;
    const paras = [...wrap.querySelectorAll('p,li,blockquote')].filter(p => p.textContent.trim().length > 40 && !p.closest('.note'));
    try {
      const base = await LanguageModel.create({
        ...lmOpts,
        initialPrompts: [{ role: 'system', content: 'Rewrite the text the user sends in plain, simple language that a 12-year-old can understand. Keep every fact, number and name. Use short sentences. Reply with only the rewritten text, in the same language as the input.' }],
        monitor: progress(p => note(wrap, `Downloading Chrome’s on-device AI (only this once)… ${p}%`)),
      });
      for (const [i, p] of paras.entries()) {
        note(wrap, `✨ Rewriting in plain language… paragraph ${i + 1} of ${paras.length}`);
        const s = await base.clone(); // fresh context per paragraph so long articles don't overflow it
        p.textContent = (await s.prompt(p.textContent.trim())).trim();
        s.destroy();
      }
      note(wrap, '✨ Rewritten in plain language by Chrome’s on-device AI. AI can make mistakes: check important details against the original page.');
      hit('plainLanguage');
    } catch (e) {
      note(wrap, 'Couldn’t rewrite: ' + (e.message || e));
    } finally {
      btn.disabled = false;
    }
  }
});
