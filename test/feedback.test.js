// Run: node test/feedback.test.js — checks the feedback report and the links it opens.
const fs = require('fs'), path = require('path');
const { buildReport, feedbackLinks } = new Function(fs.readFileSync(path.join(__dirname, '..', 'feedback.js'), 'utf8') + ';return { buildReport, feedbackLinks };')();

let bad = 0, total = 0;
const ok = (name, cond) => { total++; if (!cond) { bad++; console.log('FAIL', name); } };

const body = buildReport({ type: 'Bug', message: 'Timer label missing\nsteps…', url: 'https://shop.example/item', tech: 'Honest Web 0.2.0' });
ok('report has type, message, url, tech', /^Type: Bug\n\nTimer label missing/.test(body) && body.includes('Page: https://shop.example/item') && body.endsWith('Honest Web 0.2.0'));
ok('url and tech left out when unticked', !buildReport({ type: 'Idea', message: 'x', url: false, tech: false }).includes('Page:'));

const none = feedbackLinks({ email: '', github: '', googleForm: '' }, 's', body);
ok('nothing configured → no buttons', !none.github && !none.email && !none.form);

const all = feedbackLinks({ email: 'dev@example.com', github: 'dev/honest-web', googleForm: 'https://docs.google.com/forms/d/e/abc/viewform', googleFormEntry: 'entry.42' }, 'Subj & more', body);
ok('github link', all.github.startsWith('https://github.com/dev/honest-web/issues/new?title=Subj%20%26%20more&body=Type%3A%20Bug'));
ok('email link', all.email.startsWith('mailto:dev@example.com?subject=Subj%20%26%20more&body='));
ok('form prefilled', all.form === 'https://docs.google.com/forms/d/e/abc/viewform?usp=pp_url&entry.42=' + encodeURIComponent(body));
ok('form without entry', feedbackLinks({ googleForm: 'https://forms.gle/xyz' }, 's', body).form === 'https://forms.gle/xyz');

const bogus = feedbackLinks({ email: 'not an email', github: 'https://github.com/a/b', googleForm: 'https://evil.example/forms/' }, 's', body);
ok('bad config → hidden, never a wrong destination', !bogus.github && !bogus.email && !bogus.form);

const long = feedbackLinks({ email: 'a@b.co' }, 's', 'x'.repeat(10000));
ok('email body cut to fit mail apps', decodeURIComponent(long.email.split('body=')[1]).length < 1600);

console.log(bad ? `${bad} of ${total} failed` : `all ${total} feedback checks pass`);
process.exit(bad ? 1 : 0);
