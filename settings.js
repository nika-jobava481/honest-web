// Shared by content script, popup and options page: the feature list and how settings are stored.
// Each feature: desc = one-line summary; help = the full plain-language explanation shown under "What does this do?".
//   help.what = what it does, help.example = what you'll see, help.watch = possible side effects (optional).
const HW_GROUPS = {
  calm: 'Calm — remove the noise',
  honest: 'Honest — expose the tricks',
  money: 'Money — protect your wallet',
  safety: 'Safety — spot scams',
  control: 'Control — the page works for you',
  readable: 'Readable — easier on the eyes',
};

// ===== Where feedback goes. Fill in any of these; each one adds a "send" button on the feedback page. =====
const HW_FEEDBACK = {
  email: 'jobavanika481@gmail.com', // opens the user's email app with the report filled in
  github: 'nika-jobava481/honest-web', // opens a pre-filled "New issue" page (the repo must exist and be public)
  googleForm: '',     // e.g. 'https://docs.google.com/forms/d/e/XXXX/viewform'
  googleFormEntry: '', // optional, e.g. 'entry.123456789': the form's long-answer question, so the report is pre-filled
};

// The one-time question before Chrome downloads its AI model (used on pages and in settings).
const HW_AI_QUESTION = 'To do this, Chrome needs to download its built-in AI once. It is free and private: it runs on your own computer and no text is ever sent anywhere. It takes a few gigabytes of disk space (translation language packs are much smaller).';

// Link shorteners whose real destination Honest Web may look up (background.js only fetches these).
const HW_SHORTENERS = ['bit.ly', 't.co', 'tinyurl.com', 'goo.gl', 'ow.ly', 'buff.ly', 'is.gd', 'rebrand.ly', 'cutt.ly', 'shorturl.at', 't.ly', 'lnkd.in', 's.id', 'tiny.cc', 'rb.gy', 'bl.ink', 'v.gd', 'qr.ae', 'trib.al', 'dlvr.it', 'amzn.to', 'fb.me', 'spoti.fi'];

// Trust grade: how bad each trick is. Score = sum(weight × pages it appeared on) / pages visited.
const HW_WEIGHT = {
  cookies: 0.5, popups: 1, autoplay: 0.5, notifications: 0.5, leavePrompts: 1, fakeTimers: 3, scarcity: 1,
  prechecked: 3, confirmshaming: 2, hiddenFees: 2, subscriptionTrap: 1.5, fakeDiscount: 3, fakeReviews: 3,
  appBanners: 0.5, unblur: 1, lookalike: 10, linkMismatch: 2,
};
const hwGrade = st => {
  const s = Object.entries(st.tricks || {}).reduce((a, [id, n]) => a + (HW_WEIGHT[id] || 0) * n, 0) / Math.max(st.pages || 0, 1);
  return s < 0.3 ? 'A' : s < 1 ? 'B' : s < 2.5 ? 'C' : s < 5 ? 'D' : 'F';
};
const HW_GRADE_COLOR = { A: '#16a34a', B: '#65a30d', C: '#ca8a04', D: '#ea580c', F: '#dc2626' };

const HW_FEATURES = [
  {
    id: 'cookies', group: 'calm', on: true, name: 'Reject cookie banners',
    desc: 'Answers cookie pop-ups with "Reject" for you.',
    help: {
      what: 'Many sites show a box asking if they may use cookies (small files that track what you do). The "Accept" button is usually big and bright and "Reject" is hidden. This setting finds the Reject / "Only necessary" button and clicks it for you, as soon as the box appears.',
      example: 'You open a news site. The cookie box flashes for a moment and closes by itself. The site was told "no" to tracking cookies.',
      watch: 'If a site has no Reject button at all, the box stays and you answer it yourself. Rejecting cookies never breaks logins or shopping carts: those use "necessary" cookies, which are still allowed.',
    },
  },
  {
    id: 'popups', group: 'calm', on: true, name: 'Close newsletter & discount pop-ups',
    desc: 'Hides "Subscribe / 10% off / Before you go" boxes that cover the page.',
    help: {
      what: 'Hides boxes that pop up over the page asking for your email, offering a discount code, or begging you to stay. It also removes the dark layer behind them and lets you scroll again.',
      example: 'You are reading an article and "Wait! Get 10% off — join our newsletter" covers the screen. With this on, it disappears and you keep reading.',
      watch: 'A pop-up that opens right after you click something is left alone, because you asked for it. Login boxes (with a password field) are never hidden.',
    },
  },
  {
    id: 'autoplay', group: 'calm', on: true, name: 'Stop autoplaying videos',
    desc: 'Videos only play when you press play.',
    help: {
      what: 'Stops videos and audio that start playing on their own when a page loads. They stay paused until you press play yourself.',
      example: 'A news article has a video that normally starts talking in the corner. Now it sits there paused.',
      watch: 'Silent background videos (moving pictures at the top of some sites) will also be paused and look like still images.',
    },
  },
  {
    id: 'notifications', group: 'calm', on: true, name: 'Block "Allow notifications?" prompts',
    desc: 'Sites get an automatic "no" when they ask to send you notifications.',
    help: {
      what: 'Lots of sites ask "Show notifications?" the moment you arrive, so they can send you pop-up messages later. This answers "no" for you without showing the question.',
      example: 'You visit a recipe site. The usual "recipes.com wants to show notifications" box never appears.',
      watch: 'Sites you have already allowed (for example your email or chat app) keep sending notifications as before. To allow a new site, turn this setting off, allow it, then turn it back on.',
    },
  },
  {
    id: 'leavePrompts', group: 'calm', on: false, name: 'Block "Leave site?" dialogs',
    desc: 'Stops sites from asking "Are you sure you want to leave?" when you close the tab.',
    help: {
      what: 'Some sites try to keep you from leaving by showing a "Leave site? Changes may not be saved" box when you close the tab or go back. This stops that box from appearing.',
      example: 'You close a shopping tab and it closes straight away, without arguing.',
      watch: 'OFF by default for a reason: the same box is also used for honest warnings, like "you have an unsent email". With this on, you would not be warned and could lose what you typed.',
    },
  },
  {
    id: 'stickyHeaders', group: 'calm', on: false, name: 'Unstick headers',
    desc: 'Menus and bars that follow you down the page scroll away instead.',
    help: {
      what: 'Many sites pin their menu bar to the top of the screen, so it follows you as you scroll and takes up space. This makes those bars stay at the top of the page, so they scroll out of view like normal content.',
      example: 'On a news site with a big header, you scroll down and the header goes away, giving you more room to read.',
      watch: 'To reach the menu again you scroll back up. On a few sites the layout can shift slightly.',
    },
  },
  {
    id: 'chatWidgets', group: 'calm', on: false, name: 'Hide chat bubbles',
    desc: 'Hides the "Chat with us!" bubble in the corner of sites.',
    help: {
      what: 'Hides the round chat buttons and "Hi! Any questions?" messages that many company sites put in the bottom corner (Intercom, Drift, HubSpot, Zendesk, Crisp, Tawk and similar).',
      example: 'The bubble in the bottom-right corner that kept bouncing is gone.',
      watch: 'If you actually need to contact support through that chat, turn this off or turn Honest Web off for that site from the toolbar button.',
    },
  },
  {
    id: 'comments', group: 'calm', on: false, name: 'Hide comment sections',
    desc: 'Hides comments under videos, articles and blog posts.',
    help: {
      what: 'Hides the comment section on YouTube, news sites and blogs, so you only see the content itself.',
      example: 'Under a YouTube video, the comments are gone; the video, description and suggestions stay.',
      watch: 'Works on most popular sites, but not every site, because each one builds its comments differently.',
    },
  },
  {
    id: 'fakeTimers', group: 'honest', on: true, name: 'Expose fake countdown timers',
    desc: 'Marks countdown timers and tells you when one is fake.',
    help: {
      what: 'Shops show timers like "Deal ends in 09:59" to rush you. Many are fake: they start again from the beginning every time you come back. This setting marks every countdown it sees and remembers when it should end. If you come back and the timer has started over, it is labelled "Fake timer".',
      example: 'First visit: an orange label "Countdown — come back later and I\'ll check if it\'s real". You reload the page: if it shows 09:59 again, the label turns red: "Fake timer — it restarted when you came back".',
      watch: 'Understands timers written as 09:59, 00:09:59, 1:02:03:04, "2 days 03:15:33", "2h 15m 30s", "15 min 30 sec", "02 Hours 15 Minutes" and similar. Timers that only change once a minute take about a minute to be recognised.',
    },
  },
  {
    id: 'scarcity', group: 'honest', on: true, name: 'Label pressure messages',
    desc: 'Marks "Only 2 left!" and "14 people are viewing this" messages.',
    help: {
      what: 'Shops and booking sites show messages meant to make you panic and buy fast: "Only 2 left", "14 people are looking at this", "Selling fast", "In high demand". These are often exaggerated or made up. This puts an orange label on them so you notice the trick.',
      example: 'Next to "Only 1 room left at this price!" you see an orange label: "Pressure tactic — often exaggerated".',
      watch: 'The message might sometimes be true. The label just reminds you to decide calmly.',
    },
  },
  {
    id: 'prechecked', group: 'honest', on: true, name: 'Warn about pre-checked boxes',
    desc: 'Highlights boxes the site already ticked for you (newsletters, insurance, add-ons).',
    help: {
      what: 'At checkout, sites often tick boxes for you, hoping you won\'t notice: "Add travel insurance", "Sign me up for offers", "Donate $1". This puts a red label on every box that was already ticked for something extra, so you can untick it before paying.',
      example: 'A red label "Ticked for you — untick if you don\'t want it" appears next to "Add protection plan (+$19)".',
      watch: 'Harmless boxes like "Remember me" are not marked. Honest Web never unticks anything itself: you decide.',
    },
  },
  {
    id: 'confirmshaming', group: 'honest', on: true, name: 'Rewrite guilt-trip buttons',
    desc: 'Changes "No thanks, I hate saving money" into a plain "No thanks".',
    help: {
      what: 'Some sites write the "no" button to make you feel stupid, like "No thanks, I don\'t like free stuff" or "I\'d rather pay full price". This replaces that text with a plain "No thanks". The button still works the same.',
      example: '"No, I don\'t want to save 20%" now reads "No thanks". Hover over it to see the original text.',
    },
  },
  {
    id: 'hiddenFees', group: 'honest', on: true, name: 'Highlight extra fees',
    desc: 'Marks service, booking, resort and other add-on fees.',
    help: {
      what: 'Many sites show a low price first and add fees later: service fee, booking fee, resort fee, convenience fee, processing fee. This puts an orange label on every fee it finds, so you notice them and compare the real total.',
      example: 'At a ticket checkout, "Service fee: $12.99" gets a label: "Extra fee — is it in the headline price?".',
      watch: 'Some fees are fair (like delivery). The label is a reminder to check the full price, not a claim that the fee is wrong.',
    },
  },
  {
    id: 'cancelFinder', group: 'honest', on: true, name: 'Find the cancel / unsubscribe link',
    desc: 'Highlights cancel, unsubscribe and delete-account links that sites hide.',
    help: {
      what: 'Sites make it easy to sign up and hard to leave: the cancel link is often tiny, grey, and at the bottom. This puts a green label on any "Cancel subscription", "Unsubscribe", "Delete account" or "Turn off auto-renew" link on the page.',
      example: 'On your account page, a tiny link at the bottom gets a green label: "The way out is here".',
    },
  },
  {
    id: 'copyPaste', group: 'control', on: true, name: 'Allow copy, paste and right-click',
    desc: 'Lets you select text, copy, right-click and paste on sites that block it.',
    help: {
      what: 'Some sites stop you from selecting text, copying it, right-clicking, or pasting into password and email fields. This undoes that, so the page behaves like a normal page. It also stops sites from adding "Read more at…" to text you copy.',
      example: 'On a recipe site that blocks copying, you can now select the ingredients and copy them. In a "confirm password" box, pasting from your password manager works again.',
      watch: 'Web apps with their own right-click menu (for example a file list in an online drive) may show the normal browser menu instead. If that bothers you, turn Honest Web off for that site.',
    },
  },
  {
    id: 'cleanLinks', group: 'control', on: true, name: 'Remove tracking from links',
    desc: 'Removes tracking codes from links and skips redirect pages.',
    help: {
      what: 'Links often carry hidden tracking codes (like ?utm_source=newsletter or &fbclid=…) that tell companies where you came from. Some links also send you through a middle page (like google.com/url?q=…) to record your click. This removes the tracking codes and takes you straight to the real page.',
      example: 'shop.com/item?id=7&utm_source=mail&fbclid=abc becomes shop.com/item?id=7. The page opens the same, just without the tracking. Links you copy and share are cleaner too.',
      watch: 'The site may no longer know which ad or email brought you there. That is the point.',
    },
  },
  {
    id: 'zapper', group: 'control', on: true, name: 'Element zapper (Alt+Shift+click)',
    desc: 'Hold Alt+Shift and click anything to hide it on that site for good.',
    help: {
      what: 'Lets you remove anything you find annoying: a banner, a sidebar, an ad, a "Trending" box. Hold Alt and Shift on your keyboard and click it. It disappears and stays hidden every time you visit that site.',
      example: 'A "Download our app!" bar at the top of a site bothers you. Alt+Shift+click it: gone, also tomorrow.',
      watch: 'Zapped something by mistake? Click the Honest Web toolbar button on that site and choose "Show zapped elements again".',
    },
  },
  {
    id: 'reader', group: 'readable', on: true, name: 'Reader view (Alt+Shift+R)',
    desc: 'Shows just the article, in clean easy-to-read text.',
    help: {
      what: 'Shows only the text and pictures of an article, without ads, menus, sidebars or pop-ups, in large, comfortable text. Turn it on with Alt+Shift+R or with the "Reader view" button in the toolbar popup.',
      example: 'A cluttered news article becomes a clean page with just the title, text and photos. Press Esc or "Close" to go back.',
      watch: 'Works best on articles and blog posts. On shops or home pages it may pick the wrong part of the page.',
    },
  },
  {
    id: 'darkMode', group: 'readable', on: false, name: 'Dark mode everywhere',
    desc: 'Makes bright white sites dark, easier on the eyes at night.',
    help: {
      what: 'Turns light sites dark: white backgrounds become dark and dark text becomes light. Photos and videos keep their normal colours. Sites that are already dark are left as they are.',
      example: 'A bright white news site becomes dark grey with light text.',
      watch: 'Some colours (like brand colours or charts) will look different than the site intended.',
    },
  },
  {
    id: 'fontBoost', group: 'readable', on: false, name: 'Bigger text',
    desc: 'Makes small text on sites bigger, with more space between lines.',
    help: {
      what: 'Makes sure normal reading text is never smaller than a comfortable size (17px) and adds more space between lines. Headings and menus are not changed.',
      example: 'A blog with tiny grey text becomes easy to read without zooming in.',
      watch: 'On a few tightly designed sites, text may wrap differently or boxes may get taller.',
    },
  },
  {
    id: 'focusRing', group: 'readable', on: true, name: 'Always show keyboard focus',
    desc: 'Shows a clear blue outline on whatever you select with the Tab key.',
    help: {
      what: 'If you move around a page with the Tab key instead of the mouse, you need to see which link or button is selected. Many sites hide that outline because they think it looks ugly. This always shows a clear blue outline.',
      example: 'You press Tab on a form and a bright blue border shows exactly which field you are in.',
      watch: 'Only appears when you use the keyboard, not when you click with the mouse.',
    },
  },
  {
    id: 'reduceMotion', group: 'readable', on: false, name: 'Stop animations',
    desc: 'Turns off moving, sliding and fading effects on sites.',
    help: {
      what: 'Turns off animations: things sliding in, fading, bouncing, spinning, and smooth "scroll-jacking" effects. Everything appears instantly instead. Helpful if motion makes you dizzy or distracted.',
      example: 'A product page where pictures slide and fade in as you scroll now just shows them right away.',
      watch: 'Loading spinners stop spinning (the page still loads). Videos and GIFs are not affected.',
    },
  },
  {
    id: 'grayscale', group: 'readable', on: false, name: 'Grayscale',
    desc: 'Shows sites in black and white, so they are less attention-grabbing.',
    help: {
      what: 'Removes all colour from sites. Bright red badges, flashy buttons and colourful feeds become grey, which makes endless scrolling and impulse shopping less tempting.',
      example: 'A social feed full of bright pictures and red notification dots turns black and white.',
      watch: 'Everything is grey, including photos you might want to see in colour. Turn it off any time.',
    },
  },

  // ----- added in 0.2 -----
  {
    id: 'trustScore', group: 'honest', on: true, name: 'Trust grade for every site',
    desc: 'Gives each site a grade from A to F based on how many tricks it uses on you.',
    help: {
      what: 'Every trick Honest Web catches (fake timers, pre-ticked boxes, hidden fees, guilt-trip buttons…) counts against the site. Over your visits, each site gets a grade: A = honest, F = full of tricks. The colour of the toolbar badge shows the grade, and the toolbar popup explains it.',
      example: 'After a few visits to a booking site that keeps using fake timers and hidden fees, its badge turns red and the popup says "Trust grade: F".',
      watch: 'The grade is based only on what YOU saw on your own computer. It is never sent anywhere. You can see all graded sites, export them or delete them on this settings page.',
    },
  },
  {
    id: 'realTotal', group: 'money', on: true, name: 'Show the real total at checkout',
    desc: 'Adds up all the extra fees on a checkout page and shows them in one box.',
    help: {
      what: 'On cart, checkout and booking pages, Honest Web collects every extra fee (service fee, booking fee, resort fee, processing fee…) and shows a small box in the corner listing them, what they add up to, and how much of the total is fees.',
      example: 'At a ticket checkout a box appears: "The real cost — Service fee $12.99, Facility fee $4.00. Fees add $16.99 on top. Total shown: $87.40 — about 19% of it is fees."',
      watch: 'It can only add up fees that are written on the page. Always check the final total before you pay.',
    },
  },
  {
    id: 'subscriptionTrap', group: 'money', on: true, name: 'Warn about subscription traps',
    desc: 'Labels "free trial", "auto-renews" and monthly prices, and shows the yearly cost.',
    help: {
      what: 'A "free trial" usually turns into a paid subscription that keeps charging you until you cancel. Small monthly prices also hide how much you pay in a year. This puts a label on these offers with the yearly cost and, for trials, the date the first payment will roughly happen.',
      example: 'Next to "7-day free trial, then $14.99/month" you see: "Subscription: ≈ $179.88 per year · first charge around Dec 13".',
      watch: 'Set a reminder to cancel before the first charge if you only want the free part.',
    },
  },
  {
    id: 'fakeDiscount', group: 'money', on: true, name: 'Check if a discount is real',
    desc: 'Checks crossed-out "was" prices against prices you actually saw before.',
    help: {
      what: 'Shops often show a crossed-out "original" price that the product was never really sold for, so the "discount" looks bigger. Honest Web remembers the prices you see on product pages. After about a week of history, it checks the crossed-out price: if you never saw it that high, it is labelled as a likely fake discount.',
      example: 'A product shows "~~$199~~ $79 — 60% off!". You have visited it several times over two weeks and it was always $79. Label: "Fake discount? In 14 days you never saw it above $79".',
      watch: 'On a product you have never visited before, it can only say "not checked yet". Price history stays on your computer.',
    },
  },
  {
    id: 'priceHistory', group: 'money', on: true, name: 'Price history',
    desc: 'Remembers product prices you have seen and tells you if the price went up or down.',
    help: {
      what: 'Each time you open a product page, Honest Web quietly writes down its price, only on your computer. The next time you visit, a small box shows the price now, the price on your last visit, and the lowest and highest price you have seen.',
      example: 'You come back to a laptop you looked at last week: "Price went up since your last visit — Now: $849. Last time (6 days ago): $799. Lowest you’ve seen: $779".',
      watch: 'It only knows prices from your own visits, so the history starts the first time you open a product. Works on most shops (those that publish the price for search engines).',
    },
  },
  {
    id: 'fakeReviews', group: 'money', on: true, name: 'Spot fake reviews',
    desc: 'Looks for warning signs in reviews: all 5 stars, copy-paste text, posted all at once.',
    help: {
      what: 'Checks the reviews shown on a page for common signs of fake reviews: almost all 5 stars, lots of very short reviews like "Great product!", reviews that start with the same words, or many reviews posted within a few days. If it finds warning signs, a box explains which ones.',
      example: '"These reviews look suspicious — Checked 24 reviews: 96% are 5-star · 42% start with the same words as another review."',
      watch: 'This is a warning, not proof. Needs at least 8 reviews on the page. Read some of the negative reviews yourself before deciding.',
    },
  },
  {
    id: 'lookalike', group: 'safety', on: true, name: 'Warn about fake lookalike sites',
    desc: 'Warns you when a site’s address imitates a famous one, like paypa1.com.',
    help: {
      what: 'Scam sites use addresses that look almost like real ones: "paypa1.com" (number 1 instead of letter l), "amaz0n.com", "paypal.secure-login.com", or special international letters that look identical. Honest Web compares every site you visit with a list of famous banks, shops and services, and shows a big red warning if it looks like a copy.',
      example: 'You open a link from an email and see at the top: "This might be a fake site — this is paypa1.com, NOT paypal.com. Don’t type passwords or card details here." with a button to go to the real site.',
      watch: 'Real sites with similar names can be warned about by mistake. Click "This site is fine" on the warning and it won’t appear for that site again.',
    },
  },
  {
    id: 'linkMismatch', group: 'safety', on: true, name: 'Catch links that lie',
    desc: 'Warns when a link’s text shows one website but it really goes to another.',
    help: {
      what: 'A common scam trick: a link shows "www.yourbank.com" as its text, but clicking it opens a completely different site. Honest Web checks every link whose text looks like a web address and puts a red label on it if the real destination is a different site.',
      example: 'In an email, a link reads "paypal.com/login". Label: "Says paypal.com but really goes to secure-verify-account.net".',
      watch: 'Some newsletters send links through their own click-counting sites, so those links get a label too. That is not dangerous, but it is still true: the link goes somewhere else first.',
    },
  },
  {
    id: 'expandShortLinks', group: 'safety', on: true, name: 'Reveal where short links go',
    desc: 'Hover over a bit.ly / t.co style short link to see where it really leads.',
    help: {
      what: 'Short links like bit.ly/3xYz hide where they go. When you rest your mouse on one for half a second, Honest Web looks up the real destination and shows it in a label above the link. If the destination looks like a fake site, the label is red.',
      example: 'Hover over "bit.ly/free-gift" and a label appears: "Goes to amaz0n-gifts.com — looks like a fake amazon.com".',
      watch: 'To find out where it goes, Honest Web has to open the short link in the background, so the link service sees one visit (like a click, but the page itself is not loaded).',
    },
  },
  {
    id: 'recommendations', group: 'calm', on: false, name: 'Hide "Recommended for you" & autoplay-next',
    desc: 'Removes "You might also like" sections, YouTube suggestions and "Up next" autoplay.',
    help: {
      what: 'Hides the sections designed to keep you clicking: "You might also like", "Customers also bought", "Trending now", "Around the web" ad links (Taboola/Outbrain), YouTube’s sidebar suggestions and end-of-video screens. It also turns off YouTube’s autoplay of the next video.',
      example: 'On YouTube, the video ends and nothing else starts. The sidebar full of suggestions is gone. On a news site, the "Around the web" clickbait boxes at the bottom are gone.',
      watch: 'You lose suggestions you might have liked. Use the search box instead.',
    },
  },
  {
    id: 'sponsored', group: 'calm', on: true, name: 'Hide sponsored results',
    desc: 'Removes paid "Sponsored" results from Google, Bing, Amazon, YouTube, eBay and others.',
    help: {
      what: 'Search and shopping sites mix paid ads into the results, marked with a small "Sponsored" or "Ad" label that is easy to miss. This removes those paid results, so you only see the real ones.',
      example: 'You search Amazon for "headphones". The first four "Sponsored" products are gone, and the list starts with real results.',
      watch: 'Sites change their layouts often, so now and then an ad might slip through until Honest Web is updated.',
    },
  },
  {
    id: 'appBanners', group: 'calm', on: true, name: 'Hide "Get our app" banners',
    desc: 'Removes "Open in app" and "Download our app" bars.',
    help: {
      what: 'Many sites push you to install their app with banners like "Open in app", "Get the app" or "Better in the app". This hides those banners so you can just use the website.',
      example: 'The bar at the top of a site saying "Reddit is better in the app — OPEN" is gone.',
    },
  },
  {
    id: 'timeLimits', group: 'calm', on: true, name: 'Daily time limits for sites',
    desc: 'Set how long you want to spend on a site each day; get a reminder or a block.',
    help: {
      what: 'Choose sites (like youtube.com or instagram.com) and a number of minutes per day in the "Time limits" section below. Honest Web counts the time you actively spend there. When you reach your limit, it either shows a gentle reminder, or covers the site with a "Time’s up" screen, whichever you chose.',
      example: 'You set youtube.com to 30 minutes with "Block". After 30 minutes a full screen appears: "Time’s up for youtube.com today", with a "5 more minutes" button.',
      watch: 'Time only counts while the tab is visible and the window is in front. Nothing happens until you add a site below. The count resets every day.',
    },
  },
  {
    id: 'autoUntick', group: 'control', on: false, name: 'Untick add-ons automatically',
    desc: 'Automatically unticks boxes the shop ticked for you (insurance, newsletters, donations).',
    help: {
      what: 'Goes one step further than "Warn about pre-checked boxes": it unticks those boxes for you, then shows a green label so you know it did. Boxes like "I agree to the terms" or "Remember me" are never touched.',
      example: 'At checkout, "Add travel insurance (+$19)" and "Send me offers" are already unticked when you get there, each with a green label "This was ticked for you — Honest Web unticked it".',
      watch: 'If you actually wanted one of those extras, just tick it again yourself.',
    },
  },
  {
    id: 'cheapestShipping', group: 'control', on: false, name: 'Pick the cheapest shipping',
    desc: 'At checkout, selects the cheapest shipping option for you.',
    help: {
      what: 'Shops often pre-select an expensive "Express" shipping option. When a checkout page shows shipping choices with prices, Honest Web selects the cheapest one (usually free or standard shipping) and labels it so you can see what changed.',
      example: 'Checkout had "Express delivery $9.99" selected. Honest Web switches to "Standard delivery — FREE" and shows a green label.',
      watch: 'The cheapest option is usually the slowest. If you need it fast, just pick another option: Honest Web only chooses once per page.',
    },
  },
  {
    id: 'unsubscribeHelper', group: 'control', on: true, name: 'Easy unsubscribe in email',
    desc: 'In Gmail, Outlook and Yahoo Mail, shows a one-click Unsubscribe button on marketing emails.',
    help: {
      what: 'Marketing emails hide their unsubscribe link in tiny grey text at the very bottom. When you open such an email in Gmail, Outlook, Yahoo Mail, Proton Mail, AOL or Fastmail on the web, a box appears in the corner with an "Unsubscribe" button that opens that link for you.',
      example: 'You open a shop newsletter. A box says "This email has an unsubscribe link" — click "Unsubscribe" and the shop’s unsubscribe page opens.',
      watch: 'Only use it for emails from real companies you recognise. For obvious spam, delete it instead: clicking any link in spam tells the sender your address is active.',
    },
  },
  {
    id: 'unblur', group: 'control', on: false, name: 'Remove "sign up to read" blur',
    desc: 'Unblurs text that a site blurs to make you create an account.',
    help: {
      what: 'Some sites load the full text, then blur it or cover it with a "Sign up to continue reading" box to make you create an account. The text is already on your computer. This removes the blur and the covering box.',
      example: 'An answers site shows the answer blurred with "Log in to see the full answer". With this on, the blur is gone and you can read it.',
      watch: 'This does NOT get around real paywalls (where the text is not sent to you until you pay). OFF by default; respect sites you want to support.',
    },
  },
  {
    id: 'recipeJump', group: 'readable', on: true, name: 'Jump to the recipe',
    desc: 'On recipe sites, shows just the ingredients and steps, without the long story.',
    help: {
      what: 'Recipe sites often put a long story and lots of ads before the actual recipe. When a page contains a recipe, a small box appears with a "Show recipe" button. It opens a clean full-screen card with the ingredients, the steps and the cooking times.',
      example: 'You open a lasagna recipe. Instead of scrolling past 2,000 words, you click "Show recipe" and see 12 ingredients and 8 steps.',
      watch: 'Works on most big recipe sites (those that publish the recipe for search engines, like Google’s recipe cards).',
    },
  },
  {
    id: 'readAloud', group: 'readable', on: true, name: 'Read aloud',
    desc: 'Adds a "Read aloud" button to reader view and recipe cards.',
    help: {
      what: 'Adds a "Read aloud" button in reader view (Alt+Shift+R) and on recipe cards. Your computer reads the text out loud with its built-in voice. Click it again to stop.',
      example: 'Open reader view on a long article, click "Read aloud", and listen while you do something else.',
      watch: 'Uses the voices installed on your computer; you can add more voices in your system settings.',
    },
  },
  {
    id: 'dyslexia', group: 'readable', on: false, name: 'Dyslexia-friendly text',
    desc: 'Uses a clearer font with more space between letters, words and lines.',
    help: {
      what: 'Switches reading text to a simple, clear font (Verdana) and adds extra space between letters, words and lines. Many people with dyslexia find this much easier to read.',
      example: 'Tightly packed text on a news site becomes wider and calmer, with clearly separated words.',
      watch: 'Pages get longer and some layouts may look a little different.',
    },
  },
  {
    id: 'translate', group: 'readable', on: true, name: 'Translate pages privately (Alt+Shift+T)',
    desc: 'Translates the page into your language using Chrome’s on-device translator.',
    help: {
      what: 'Press Alt+Shift+T (or use the "Translate page" button in the toolbar popup) to translate the whole page into your browser’s language. It uses the translator built into Chrome, which runs on your own computer: the text is never sent to any server. Press again to see the original.',
      example: 'You open a German news article, press Alt+Shift+T, and it turns into English in a few seconds, keeping the layout.',
      watch: 'Needs Chrome 138 or newer on a desktop computer. Chrome needs to download a small language pack the first time for each language: Honest Web asks you once before allowing any AI download (see "On-device AI" further down this page).',
    },
  },
  {
    id: 'plainLanguage', group: 'readable', on: true, name: 'Summary & plain language (on-device AI)',
    desc: 'Adds "Summary" and "Plain language" buttons to reader view, using Chrome’s built-in AI.',
    help: {
      what: 'In reader view (Alt+Shift+R) two buttons appear. "Summary" lists the key points of the article. "Plain language" rewrites each paragraph in simple words, which is useful for legal, medical or government texts. Both use the AI built into Chrome, which runs on your own computer; nothing is sent anywhere.',
      example: 'A contract full of legal words becomes: "You must pay every month. If you stop, they can keep your deposit."',
      watch: 'AI can make mistakes: check important details against the original. Needs Chrome 138 or newer on a desktop computer with enough memory. The AI model is a download of a few gigabytes: Honest Web asks you once the first time, and never downloads it without your OK (see "On-device AI" further down this page). If you say no, these buttons are hidden.',
    },
  },
];

async function hwLoad() {
  const { features = {}, paused = [] } = await chrome.storage.sync.get(['features', 'paused']);
  const defaults = Object.fromEntries(HW_FEATURES.map(f => [f.id, f.on]));
  return { features: { ...defaults, ...features }, paused };
}
