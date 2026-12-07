<p align="center"><img src="icons/icon128.png" width="96" alt="Honest Web logo"></p>

# Honest Web: Chrome extension against dark patterns, fake timers and cookie banners

**Honest Web** is a free, open-source Chrome extension that makes every website calmer, more honest and safer. It rejects cookie banners, exposes fake countdown timers and fake discounts, warns about scam lookalike sites and hides pop-ups. It runs on your computer, collects no data, and every one of its 45 features can be switched off.

Website: https://nika-jobava481.github.io/honest-web/ · [Privacy policy](https://nika-jobava481.github.io/honest-web/privacy.html)

## Features

- **Calm:** rejects cookie banners, closes newsletter pop-ups, stops autoplay and notification prompts, hides sponsored results and "get our app" bars, daily time limits.
- **Honest:** labels fake countdown timers, "Only 2 left!" pressure messages, pre-ticked boxes, guilt-trip buttons and hidden fees; finds the cancel link; gives every site a trust grade A–F.
- **Money:** real total at checkout, real-or-fake discount check, price history, subscription-trap warnings, fake-review signs.
- **Safety:** lookalike scam-site warnings (e.g. `paypa1.com`), links whose text lies, short-link previews, one-click unsubscribe in webmail.
- **Control:** re-enables copy/paste/right-click, strips tracking from links, element zapper (Alt+Shift+click), unblurs "sign up to read" text.
- **Readable:** reader view (Alt+Shift+R), jump to recipe, read aloud, dark mode, bigger text, dyslexia-friendly font, private on-device translation (Alt+Shift+T) and summaries.

## Install

Until it is on the Chrome Web Store:

1. Download this repository (Code → Download ZIP) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unzipped folder.

## FAQ

**Is it free?** Yes. No ads, no account, no paid tier.

**Does it collect data?** No. Everything stays in your own Chrome storage. See the [privacy policy](https://nika-jobava481.github.io/honest-web/privacy.html).

**Does it need AI?** No. Translation, summaries and plain language use Chrome's built-in on-device AI only if you agree once.

**Is it an ad blocker?** No. It targets dark patterns, scams and annoyances, and works alongside an ad blocker.

## Feedback

Use **Send feedback / report a bug** in the extension's menu, or [open an issue](https://github.com/nika-jobava481/honest-web/issues).

## Development

`demo.html` is a fake shop with every trick the extension detects. Tests: `node test/timer-formats.test.js`, `node test/money-safety.test.js`, `node test/feedback.test.js`.
