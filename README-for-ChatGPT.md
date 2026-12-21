# m4l7ki — PROJECT BRIEF (give this + all files to ChatGPT)

Personal daily-management PWA for one user (Amir, Shiraz, Iran). Persian (Farsi), RTL, mobile-only, vanilla HTML/CSS/JS, no build step, no frameworks. Hosted on GitHub Pages (https). Data in localStorage key `m4l7ki.v1`.

## Files
- index.html — shell: #splash (animated wordmark intro), #app, #dock (command bar + mic), #tabs, #sheet, #lock
- style.css — black + gold luxury theme, all animations (motion layer at the bottom)
- parse.js — Persian parser: number words (هزار/میلیون, colloquial "پونصد تومن"=500,000), category + income keywords, time ("ساعت ۱۴"), date (فردا/پس‌فردا)
- app.js — everything else: state, views (dash/plan/money/market/settings), voice, journal, markets, notifications, PIN lock, charts, export/import
- sw.js, manifest.webmanifest — PWA (offline cache, install, shortcuts ?voice=1 ?tab=plan ?tab=market)
- logo.png (new angular gold/grey logo, transparent), avatar.jpg, icon-*.png, apple-touch-icon.png

## Branding rules (user is strict)
- Launch splash = silver "m4l7ki" with gold 4 and 7, light line + flare + reflection (text, NOT the image logo).
- logo.png appears ONLY next to the profile photo (header, lock screen) and as app icon. Do not put the text wordmark in the header.
- Everything should be animated (entrance stagger, count-up, ripples, glow, clock flip, ambient gold dust).

## Features
- One command bar: speak or type; routes to money / journal / task:
  - money: "۸۰ هزار تومن ناهار خوردم" (expense, auto category), "یه نفر بهم ۲۰۰ هزار داد" (income); amount without category asks "برای چی بود؟"
  - journal: "بلند شدم", "خوابیدم", "ناهار خوردم" → timeline card "خط زمانی امروز"; "یه شلوار خریدم" asks the amount
  - task: future phrases ("فردا ساعت ۱۰ جلسه") → planner
- Monthly deposit 2,500,000 on the 7th of each Jalali month; daily allowance = (balance + today spent − savings reserve) / days left; category % budgets
- Planner: tasks, habits, mood, Pomodoro, routine, AI plan/weekly review (only inside Claude artifact runtime via window.claude.sample)
- Live 24h clock with seconds under the Jalali date
- Markets: direct HTTPS requests to Nobitex, Wallex, and gold-api only; no public CORS proxy; 18k gold estimated from ounce × USD
- Notifications (Notification API + periodicsync), JSON/CSV export/import (optional PIN removed in public edition)

## Known problems / what to improve
1. Voice (SpeechRecognition fa-IR) only works on a real https page in Chrome; blocked inside claude.ai artifact iframes. Needs testing on the GitHub Pages site on Android Chrome.
2. Market API endpoints and CORS fallbacks are untested live — verify and harden (maybe a small Cloudflare Worker proxy).
3. True home-screen widget and reliable background notifications need a native Android app (e.g. Capacitor/TWA via pwabuilder.com or GitHub Actions APK build). PWA can only do shortcuts.
4. Journal parser is regex-based (logKind in app.js): improve Persian verb coverage, handle "ساعت ۷ بیدار شدم" (past time) and editing timestamps.
5. Check performance of the motion layer on low-end phones (canvas dust, many CSS animations).


## Public edition audit notes (2026-11)
- The optional four-digit PIN UI and lock overlay are disabled for a simpler public-facing experience. Existing local data is retained; any old PIN setting is ignored.
- Data remains browser-local (`localStorage`) and does not sync between devices or users. Public hosting does not itself create accounts or cloud backup.
- Service worker uses network-first for app resources with cached offline fallback, so updates can arrive while online.
- Periodic Background Sync and notifications remain best-effort browser features, not guaranteed exact-time alarms.
- Prefer free/open-source dependencies and free hosting tiers. Review limits and terms before relying on any free API or hosting service.
- Market APIs, microphone speech recognition, and actual install/offline behavior require live HTTPS/device testing before being marked verified.


## Public edition v2 hardening
- Backup import now sanitizes settings, tasks, habits, routine, mood, and log records before storing or rendering them.
- Stored market cache is validated; stale market values are explicitly identified and removed from the scrolling ticker after five minutes without a successful refresh.
- Avatar data URLs are restricted to base64 PNG/JPEG/WebP.
- No public CORS proxy is used. Direct API/CORS availability still requires HTTPS testing in the target browser.
- JavaScript syntax and package integrity checks are automated; these do not replace device/browser security testing.


## Public edition v4 — AI provider bridge
- AI actions now use a provider bridge: Claude artifact runtime first, then same-origin `/api/ai` endpoint.
- No provider API key is embedded in client files. A production `/api/ai` backend must authenticate requests, validate mode/prompt, enforce rate limits, and keep secrets server-side.
- If no AI provider/backend is available, daily planning uses a local deterministic parser and weekly review generates a transparent local summary.
- This fallback is not generative AI. Claude and server-provider paths require runtime/backend integration tests before being advertised as verified.
- Server endpoint contract: POST `/api/ai` JSON `{ "mode": "plan"|"review", "prompt": "..." }`; response JSON `{ "text": "...", "provider": "..." }`.


## Repair pass — 2026-12-10
- Restored the actual Claude-authored Public Edition v5 project structure; the small uploaded `index.html` prototype is not used as the UI baseline.
- Added a one-time migration from the prototype's `m4l7ki_fin` localStorage record into `m4l7ki.v1`. The old key is retained as a safety copy. Transactions, monthly deposit, and opening balance are carried over.
- Corrected explicit rial parsing so a rial amount can convert to a valid amount below 1,000 tomans.
- Static JavaScript syntax checks and Persian parser examples pass. Live APIs, microphone, PWA install/offline behavior, and Worker deployment still require HTTPS/device testing.
