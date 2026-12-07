// Feedback page: builds a plain-text report the user can see, then opens GitHub / email / Google Form or copies it.

// Pure: report text from the form's values (tested in test/feedback.test.js).
function buildReport({ type, message, url, tech }) {
  const lines = [`Type: ${type}`, '', message.trim() || '(no message)'];
  if (url) lines.push('', `Page: ${url}`);
  if (tech) lines.push('', '---', tech);
  return lines.join('\n');
}
const subjectOf = (type, message) => `[Honest Web] ${type}: ${message.trim().split('\n')[0].slice(0, 60) || 'feedback'}`;

// Pure: where each button goes, or null when that channel isn't set up (or is set up wrongly).
function feedbackLinks(cfg, subject, body) {
  const enc = encodeURIComponent;
  const cut = (s, n) => (s.length > n ? s.slice(0, n) + '\n…(cut; use "Copy report" for the full text)' : s);
  return {
    github: /^[\w.-]+\/[\w.-]+$/.test(cfg.github || '') ? `https://github.com/${cfg.github}/issues/new?title=${enc(subject)}&body=${enc(cut(body, 6000))}` : null,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.email || '') ? `mailto:${cfg.email}?subject=${enc(subject)}&body=${enc(cut(body, 1500))}` : null, // mail apps choke on long links
    form: /^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)/.test(cfg.googleForm || '')
      ? cfg.googleForm + (/^entry\.\d+$/.test(cfg.googleFormEntry || '') ? `${cfg.googleForm.includes('?') ? '&' : '?'}usp=pp_url&${cfg.googleFormEntry}=${enc(cut(body, 1500))}` : '')
      : null,
  };
}

if (typeof document !== 'undefined') (async () => {
  const $ = s => document.querySelector(s);
  const pageUrl = new URLSearchParams(location.search).get('url') || '';
  $('#url').value = pageUrl;
  $('#useUrl').checked = !!pageUrl;
  $('#urlRow').hidden = false;

  const { features } = await hwLoad();
  const changed = HW_FEATURES.filter(f => features[f.id] !== f.on).map(f => `${f.id}=${features[f.id] ? 'on' : 'off'}`);
  const { ai } = await chrome.storage.sync.get('ai');
  const chrome_ = navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1] || '?';
  const os = navigator.userAgentData?.platform || navigator.platform;
  const tech = [`Honest Web ${chrome.runtime.getManifest().version} · Chrome ${chrome_} · ${os}`, `Settings changed from default: ${changed.join(', ') || 'none'}`, `On-device AI: ${ai || 'not asked yet'}`].join('\n');

  const current = () => {
    const type = document.querySelector('input[name=type]:checked').value, message = $('#msg').value;
    const body = buildReport({ type, message, url: $('#useUrl').checked && $('#url').value.trim(), tech: $('#useTech').checked && tech });
    return { body, subject: subjectOf(type, message) };
  };
  const refresh = () => { $('#preview').textContent = current().body; };
  document.addEventListener('input', refresh);
  refresh();

  const links = () => { const { subject, body } = current(); return feedbackLinks(HW_FEEDBACK, subject, body); };
  const initial = links();
  $('#viaGithub').hidden = !initial.github;
  $('#viaEmail').hidden = !initial.email;
  $('#viaForm').hidden = !initial.form;
  $('#noChannel').hidden = !!(initial.github || initial.email || initial.form);

  const needMessage = () => {
    if ($('#msg').value.trim()) return false;
    $('#msg').focus();
    $('#done').textContent = 'Please write a few words first.';
    return true;
  };
  const copy = async () => { await navigator.clipboard.writeText(current().body); };
  $('#viaGithub').onclick = () => { if (!needMessage()) { window.open(links().github); $('#done').textContent = 'GitHub opened in a new tab — check the text and press "Submit new issue". Thank you!'; } };
  $('#viaEmail').onclick = () => { if (!needMessage()) { location.href = links().email; $('#done').textContent = 'Your email app should open with the report. If nothing happened, use "Copy report" and email it yourself.'; } };
  $('#viaForm').onclick = async () => {
    if (needMessage()) return;
    await copy(); // in case the form isn't pre-filled
    window.open(links().form);
    $('#done').textContent = HW_FEEDBACK.googleFormEntry ? 'The form opened with your report filled in. Thank you!' : 'The form opened in a new tab. Your report is copied: paste it into the form (Ctrl+V).';
  };
  $('#copy').onclick = async () => { if (!needMessage()) { await copy(); $('#done').textContent = 'Copied! Paste it anywhere (Ctrl+V).'; } };
})();
