// Run: node test/money-safety.test.js — checks the pure helpers in money.js, safety.js and focus.js.
const fs = require('fs'), path = require('path');
const load = (file, names) => new Function('hwReady', fs.readFileSync(path.join(__dirname, '..', file), 'utf8') + `;return {${names}};`)(Promise.resolve(null));
const { parseAmount, findPrice, recurring, trialDays, reviewSignals } = load('money.js', 'parseAmount, findPrice, recurring, trialDays, reviewSignals');
const { lookalikeOf, registrable, domainInText } = load('safety.js', 'lookalikeOf, registrable, domainInText');
const { isoDuration, recipeSteps } = load('focus.js', 'isoDuration, recipeSteps');

let bad = 0, total = 0;
const eq = (name, got, want) => { total++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log('FAIL', name, 'got', got, 'want', want); } };

// prices
eq('us', parseAmount('$1,299.99'), 1299.99);
eq('eu', parseAmount('1.299,99 €'), 1299.99);
eq('thousands', parseAmount('1,299'), 1299);
eq('space', parseAmount('1 299,00 zł'), 1299);
eq('plain', parseAmount('79'), 79);
eq('find $', findPrice('Service fee: $12.99')?.amount, 12.99);
eq('find suffix', findPrice('Opłata 4,50 zł')?.amount, 4.5);
eq('find none', findPrice('Only 2 left'), null);

// subscriptions
eq('monthly', recurring('then $14.99/month')?.yearly, 179.88);
eq('per week', recurring('just £2.50 per week')?.yearly, 130);
eq('mo', recurring('$9.99/mo after trial')?.yearly, 119.88);
eq('yearly', recurring('€59 a year')?.yearly, 59);
eq('none', recurring('Free shipping over $50'), null);
eq('trial 7d', trialDays('Start your 7-day free trial'), 7);
eq('trial month', trialDays('Free for 1 month, then $9.99/mo'), 30);

// reviews
const fake = Array.from({ length: 10 }, (_, i) => ({ text: i < 6 ? 'Great product, highly recommend to everyone!' : 'ok', rating: 5, date: Date.UTC(2026, 0, 1 + (i % 2)) }));
eq('fake signals', reviewSignals(fake).length, 4);
const real = Array.from({ length: 10 }, (_, i) => ({ text: `Review number ${i}: the battery lasted ${i + 3} hours, the strap broke after ${i} weeks, support was slow.`, rating: (i % 5) + 1, date: Date.UTC(2025, i, 1) }));
eq('real signals', reviewSignals(real), []);
eq('too few', reviewSignals(fake.slice(0, 5)), []);

// lookalikes
eq('digit swap', lookalikeOf('paypa1.com'), 'paypal.com');
eq('zero swap', lookalikeOf('www.amaz0n.com'), 'amazon.com');
eq('subdomain trick', lookalikeOf('paypal.com.secure-login.ru'), 'paypal.com');
eq('hyphen trick', lookalikeOf('amazon-gifts.net'), 'amazon.com');
eq('swap + hyphen', lookalikeOf('micros0ft-support.com'), 'microsoft.com');
eq('one letter off', lookalikeOf('amazom.com'), 'amazon.com');
eq('cyrillic-free typo', lookalikeOf('faceb00k-login.net'), 'facebook.com');
eq('word inside other word', lookalikeOf('applebees.com'), null);
eq('word brand, harmless', lookalikeOf('apple-pie-recipes.com'), null);
eq('word brand, scammy', lookalikeOf('apple-id-verify.com'), 'apple.com');
eq('finance news is not binance', lookalikeOf('finance-news.com'), null);
eq('stripes is not stripe', lookalikeOf('stripes-shop.com'), null);
eq('telegraph is not telegram', lookalikeOf('telegraph.co.uk'), null);
eq('rn→m', lookalikeOf('rnicrosoft.com'), 'microsoft.com');
eq('real', lookalikeOf('www.paypal.com'), null);
eq('real sub', lookalikeOf('login.microsoftonline.com'), null);
eq('country', lookalikeOf('amazon.co.uk'), null);
eq('unrelated', lookalikeOf('github.io'), null);
eq('unrelated2', lookalikeOf('example.org'), null);
eq('safe list', lookalikeOf('discogs.com'), null);
eq('registrable', registrable('a.b.example.co.uk'), 'example.co.uk');

// lying links
eq('domain text', domainInText('www.PayPal.com/login'), 'www.paypal.com');
eq('url text', domainInText('https://bank.example.com'), 'bank.example.com');
eq('not a domain', domainInText('Node.js'), null);
eq('file name', domainInText('README.md'), null);
eq('sentence', domainInText('click here'), null);

// recipes
eq('duration', isoDuration('PT1H30M'), '1 h 30 min');
eq('steps', recipeSteps([{ '@type': 'HowToSection', itemListElement: [{ '@type': 'HowToStep', text: 'Boil' }, { text: 'Stir' }] }, 'Serve']), ['Boil', 'Stir', 'Serve']);

console.log(bad ? `${bad} of ${total} failed` : `all ${total} checks pass`);
process.exit(bad ? 1 : 0);
