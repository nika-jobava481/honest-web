# Chrome Web Store listing: copy these into the developer dashboard

## Store listing tab

**Name:** Honest Web

**Summary** (from manifest, max 132 chars):
Rejects cookie banners, exposes fake timers, fake discounts and scam sites, hides pop-ups. Private: runs on your computer.

**Category:** Productivity → Tools (or "Privacy & Security" if offered)

**Language:** English

**Description:**

Honest Web makes every website calmer, more honest and safer. It rejects cookie banners, exposes manipulative tricks (dark patterns) like fake countdown timers and fake discounts, warns you about scam sites and hides the pop-ups — all on your own computer, with nothing collected.

Every one of its 45 features has its own on/off switch and a plain-language explanation, and you can pause it on any site with one click.

CALM: REMOVE THE NOISE
• Rejects cookie banners for you
• Closes newsletter and "10% off" pop-ups
• Stops autoplaying videos and "Allow notifications?" prompts
• Hides sponsored search results and "Get our app" bars
• Daily time limits for the sites you choose

HONEST: EXPOSE THE TRICKS
• Labels fake countdown timers that start over when you reload
• Marks "Only 2 left!" and "14 people are viewing this" pressure messages
• Warns about pre-ticked boxes and rewrites guilt-trip buttons
• Highlights hidden fees and the hidden cancel / unsubscribe link
• Gives every site a trust grade from A to F

MONEY: PROTECT YOUR WALLET
• Shows the real total at checkout, with every extra fee
• Checks whether a crossed-out "was" price is real
• Remembers prices you have seen (price history)
• Warns about free trials that auto-renew, with the yearly cost
• Spots signs of fake reviews

SAFETY: SPOT SCAMS
• Warns about lookalike sites like paypa1.com
• Catches links whose text lies about where they go
• Shows where bit.ly-style short links really lead
• One-click unsubscribe in Gmail, Outlook and Yahoo Mail

CONTROL AND READABILITY
• Re-enables copy, paste and right-click
• Removes tracking codes from links
• Hide any annoying element for good (Alt+Shift+click)
• Reader view (Alt+Shift+R), jump to recipe, read aloud
• Dark mode, bigger text, dyslexia-friendly font
• Private translation (Alt+Shift+T) and summaries with Chrome's on-device AI — only if you say yes

PRIVATE BY DESIGN
No account, no ads, no analytics, no server. Everything Honest Web remembers stays in your Chrome. Open source: https://github.com/nika-jobava481/honest-web

**Graphics** (in `store/`): icon `icons/icon128.png`, screenshots `screenshot-1.png`, `screenshot-2.png` (1280×800, taken on `showcase.html`, a made-up shop), small promo tile `promo-440x280.png`.

**Official URL / homepage:** https://nika-jobava481.github.io/honest-web/
**Support URL:** https://github.com/nika-jobava481/honest-web/issues

## Privacy tab

**Single purpose:**
Make websites calmer, more honest and safer by removing annoyances and exposing manipulative design and scams on the pages the user visits.

**Permission justifications:**
- *storage:* saves the user's settings, and locally keeps prices seen, timer deadlines, per-site time and trust grades so features like price history, fake-timer detection and time limits work.
- *Host permission (all sites):* the extension's features run on every page the user visits — rejecting cookie banners, labelling fake timers and pressure messages, warning about scam sites. It also lets the user preview where short links lead. Page content is processed only on the user's computer.
- *Remote code:* No, I am not using remote code. All code is in the package.

**Data usage:** tick **none** of the data types. (Website content is processed locally and never transmitted, so it is not "collected".)
Certify all three: not sold to third parties; not used for unrelated purposes; not used for creditworthiness or lending.

**Privacy policy URL:** https://nika-jobava481.github.io/honest-web/privacy.html
