# Development Log — Empire Desk

## 2026-11-29 — Project setup

**What I worked on**
- Checked my tools: Node.js v24.19.0 and npm 11.17.0.
- Installed the Angular CLI (v22.3.0) and created the project with `ng new`.
- Chose SCSS for styles and turned off SSR, because the app will be hosted as a static site on Netlify.
- Published the project to GitHub (public repo: gentasela/Empire-Desk).

**Decisions**
- Angular instead of React/Next.js: we covered it in class, and it has routing, services and testing built in.
- SCSS instead of Tailwind: I used Tailwind in my internship projects, but chose SCSS here to write the design myself with variables.

**Problems and how I fixed them**
- `npm install -g @angular/cli` failed with `EACCES: permission denied`, because npm tried to write into a system folder. I fixed it by giving npm its own folder (`~/.npm-global`) and adding it to my PATH, instead of using `sudo`.
- In `ng new`, I meant to choose VS Code for the AI tools file, but "None" stayed selected, so no `AGENTS.md` was created. I'll write my own instruction file for Copilot later.
- After answering "No" to Angular's analytics question, `angular.json` changed. I checked the change and committed it separately.
- Claude Code couldn't create the GitHub repo because the GitHub CLI (`gh`) wasn't installed. I created the empty repo on the GitHub website, and Claude Code committed the angular.json change. Then I connected and pushed the project myself with `git remote add` and `git push`.
- My first `git remote -v` failed with "not a git repository", because I was in my home folder. I moved into the project folder with `cd ~/Desktop/empire-desk` and it worked.

**Where AI helped**
- Claude (chat) helped me plan the setup steps and fix the npm permission error.
- Claude Code committed the angular.json change.

## 2026-11-30 — Fixing the frozen build, Netlify, and the backend

**What I worked on (frontend)**
- Moved the project from the Desktop to `~/Projects/empire-desk`.
- Added `netlify.toml` (build command, publish folder, Node 24, SPA fallback redirect).
- Connected GitHub to Netlify: every push to `main` now deploys automatically to empire-desk.netlify.app.
- Added `CLAUDE.md` with instructions for Claude Code.

**What I worked on (backend)**
- Copied my Gym Class Booking API (from last year's Computer Interface Programming course) to `~/Projects/empire-desk-api` and put it in its own private GitHub repo, with one import commit.
- Added CORS for localhost:4200 and empire-desk.netlify.app.
- Added an optional phone number (international format, because WhatsApp links need it) and photo URL to Member.
- Switched the database from H2 (lost all data on every restart) to PostgreSQL on Neon: `empire_dev` for my laptop, `empire_prod` for hosting later. Tests still use H2 in memory, so they run offline.
- Replaced the shared API key with a login: JWT tokens (12 hours), BCrypt-hashed passwords and three roles (OWNER, DESK, MEMBER). The OWNER can create DESK and MEMBER accounts. Done in small commits, with 31 backend tests in total.

**Decisions**
- Netlify for hosting: free, connects to GitHub, and the SPA fallback is one redirect rule.
- Kept the site private while building; I'll make it public before the Dec 14 checkpoint.
- Claude Code instead of Copilot: I'll use Claude Code to build the frontend and backend, so I wrote `CLAUDE.md` instead of `AGENTS.md`. It tells Claude Code to work in small steps, explain the code simply, and never touch my DEVLOG.
- Backend order: CORS → phone/photo → PostgreSQL → login, smallest first and the biggest last.
- A third role, DESK, for the front-desk tablet: it can look up members and check them in, but can't see payments or statistics.
- Neon (online PostgreSQL) instead of installing PostgreSQL on my Mac.
- Committed the demo API key in the first backend commit: it was only a demo value from last year, the repo is private, and the login later replaced it.
- Removed the shared API key completely: in a browser app anyone can read it, so it added no protection next to the login token.
- The first OWNER account is created from environment variables, so no password is ever in the code.

**Problems and how I fixed them**
- New terminals in VS Code stayed blank. The Angular CLI autocompletion line in `~/.zshrc` was hanging on startup, so I removed it with `sed` from the Mac Terminal app.
- `ng build` and `npm run build` froze with no output. `npx ng build --verbose` showed `ETIMEDOUT ... read`. The cause: my project was on the Desktop, which syncs to iCloud, so reading thousands of files in node_modules timed out. I cloned the project from GitHub into `~/Projects` (not synced), ran `npm install`, and the build took 2 seconds.
- My CLAUDE.md and DEVLOG commits were made in the old iCloud copy and never reached GitHub. I redid them in `~/Projects`. During the `git stash pop`, Git quietly kept both versions of a DEVLOG line, so I restored my saved version.
- Comparing the backend copy with the Desktop original froze because of iCloud again. We stopped the comparison and used a successful build and passing tests as proof that the copy was complete.
- Claude Code pointed out that files in `src/main/resources` get copied into the `.jar`, so the local database settings went into a git-ignored `config/` folder instead.
- I accidentally pasted the database password and a JWT secret into a chat. I reset the password in Neon and generated a new secret right away.

**Where AI helped**
- Claude (chat) found the iCloud problem from the `ETIMEDOUT` error, walked me through the Netlify and Neon setup, and helped me plan the backend changes.
- Claude Code made the backend changes and tests in small steps, checked every commit for secrets, and stopped to ask me before risky decisions (the API key in the first commit, the git stash conflict, where to put the local config).

## 2026-12-01 — Layout, logo, landing page and translations

**What I worked on**
- App basics: removed the Angular starter page, added design variables (colors, spacing, fonts), an app shell (header, skip link, main, footer) and routing with lazy-loaded placeholder pages.
- Logo: made a new version of Empire's logo (an athlete flexing, with "EMPIRE GYM") with Gemini, plus a black-on-white version and an icon-only version. Added the icon to the header and as the favicon.
- Landing page on "/": a split hero ("Iron. Sweat. Discipline." on the left, the logo with a gold glow on the right), sections that fade in while scrolling, a weight plate that rotates with the scroll, "How it works" cards, and the real address and opening hours.
- Typography: switched to an elegant serif (Cormorant Garamond) for headlines and Inter for text, with warm colors, inspired by a premium restaurant website. Fonts are installed with npm, not loaded from Google.
- Translations: the language switch (AL · MK · EN) now really translates the app with ngx-translate.

**Decisions**
- No animation libraries: scroll effects use IntersectionObserver (an appReveal directive) and a scroll-progress signal updated with requestAnimationFrame, so I can explain every part.
- Respect "reduce motion": with that system setting, nothing moves and everything is visible.
- Albanian is the default language and comes first in the switch, because most of Empire's members in Debar speak Albanian.
- No invented facts on the page: I used placeholders until I found the real address and opening hours on the gym's Google listing.
- Netlify: the free plan only allows about 20 published deploys a month (15 of 300 credits each), and I had already used 195 credits. I turned off auto publishing, so pushing to GitHub is free, and I'll publish manually before the checkpoint and the final submission.

**Problems and how I fixed them**
- The first logos drawn in code looked too simple and clip-art-like. Gemini did much better, but some later versions got worse (a long neck, "ladder" abs), so I went back to the best version.
- Gemini's black-on-white and icon versions were completely new drawings with mistakes (claw-like fingers, broken letters). Instead, I made those versions from the good gold logo and cleaned them to flat colors.
- Screenshots found two bugs before committing: the weight plate showed only as an empty ring (CSS fill overrode the SVG's fill="none"), and the "scroll down" arrow was off screen because of the header.
- A plain skip link (href="#main") didn't work because of <base href="/">, so a small function moves the focus instead.
- The first screen of the landing page felt empty with only the logo, so I changed it to a split layout with a headline and buttons.
- The language buttons first only changed the look, not the text, until I added real translation files.

**Where AI helped**
- Claude (chat) helped plan the landing page, the typography and the logo prompts, and noticed the Netlify credit problem.
- Gemini generated the logo.
- Claude Code built the layout, landing page, typography and translations in small commits, and checked its work with screenshots and tests.

**Still to do**
- Check the Albanian and Macedonian translations myself.
- Ask the owner whether Sunday really opens at 18:30, and show him the new logo.
- Next: the login page connected to the backend, and putting the backend online.

## 2026-12-01 (afternoon) — Login, sign-up and members

**What I worked on**
- Login page connected to the backend, with a show/hide password button. After login, the token is saved and sent with every request by an HTTP interceptor. If the backend answers 401, the app logs out.
- Role guards: each page is only open to the right roles (OWNER, DESK, MEMBER), and the header only shows the links that role can use.
- Sign-up for first-time members. New accounts are always MEMBER and start as PENDING. A pending member sees "waiting for approval" instead of the app.
- Members page for the owner: list with search, pages, and loading / empty / error states.
- Member detail page with initials in a gold circle and a WhatsApp link.
- "Waiting for approval" box: the owner can approve or reject new sign-ups.
- "My card" now shows a short message until the QR card is built, instead of an empty page.
- Backend: register endpoint, approve/reject endpoints, the full name in the pending list, and pending/rejected sign-ups hidden from the members list and search.

**Decisions**
- Sign-up + owner approval instead of open sign-up: only people who paid at the gym should get a QR card.
- Sign-up can never choose a role: the backend always makes it MEMBER, so nobody can sign up as owner.
- The account status is read from the database on every request, so approving or rejecting someone works right away.
- Reject asks "are you sure?" inside the row instead of the browser's confirm() box, because that box can't be translated.
- A "load state" type (loading / error / ready): TypeScript won't let a page use the data before it has loaded, so there are no blank screens.
- The token is saved in localStorage. I know a script injected into the page (XSS) could read it; for this project it's an accepted risk, and the token expires after 12 hours.
- Fake test people only use `.test` emails, as the professor asked ("no real people data").

**Problems and how I fixed them**
- Sign-up showed "Something went wrong", and later the approval box showed the email twice instead of the name. Both times the code was correct, but the backend was still running an old version. Restarting fixed it. Lesson: restart the backend after every backend change, before testing.
- A test caught a typo bug: "reject" + "d" became "rejectd".
- I couldn't log in as the owner because I mixed up my test passwords. Now I use one simple pattern for test accounts and keep them in a note outside the project.
- While testing by hand I noticed that a pending sign-up already appeared in the members list. I fixed it in the backend and added tests for pending, rejected and members without a login.

**Where AI helped**
- Claude (chat) helped me plan the sign-up with approval, wrote the prompts for Claude Code, and guided my manual tests.
- Claude Code built the login, sign-up and members screens and the backend endpoints in small commits with tests, and found that the "email twice" bug was the old backend still running.

**Tests:** 149 frontend, 58 backend.

**Still to do**
- Put the backend online and connect the frontend to it.
- Add demo data with fake people in the online database.
- Publish on Netlify and make the site public before the Dec 14 checkpoint.

## 2026-12-01 → 12-02 (evening, until after midnight) — Memberships, freeze and the QR card

**What I worked on**
- Memberships (backend): plans of 1, 3 and 12 months, start and end date, amount paid in MKD. The status (UPCOMING, ACTIVE, EXPIRING with 7 days or less, EXPIRED) is calculated on every request, never stored.
- Memberships (frontend): status badges in the members list, a Membership section on the member page with history, an "Add membership" form for the owner, and the member's own membership on "My card".
- Freeze: the owner can pause a membership for 1–60 days (sick, travelling). The end date moves later by the frozen days. A running freeze can be ended early and a planned one cancelled, with an "are you sure?" inside the row.
- Member page polish: a card with the initials in a gold ring, the phone written for reading (+389 70 000 003), and WhatsApp / Call / Email buttons. Two columns on desktop.
- QR card: each member's QR code changes every 30 seconds. The phone shows the QR, a gold ring counting down, a ticking clock and a moving shine, so a screenshot looks wrong.
- Check-ins (backend, not committed yet): the desk scans the code, and the backend checks the code, the membership and double scans within 2 hours.

**Decisions**
- The status is calculated, not stored, so it can't go out of date when midnight passes.
- The current status is the membership that covers today, so a member who renews early stays ACTIVE.
- A freeze never overwrites the original end date; the new end date is calculated from the freezes.
- A membership that already has a later one can't be frozen, because moving the next one too would be easy to get wrong.
- Error answers carry a code (like FREEZE_OVERLAP), so the frontend shows the exact translated reason without matching English text.
- The QR code is signed with HMAC-SHA256 and a secret only the backend knows, so nobody can make a fake code. The secret is separate from the JWT secret, and the backend refuses to start without it.
- The phone syncs its countdown with the server clock, because phone clocks can be wrong.
- The countdown is hidden from screen readers, so it isn't read out every second.
- I used the qrcode library only to calculate the squares and draw the QR myself as SVG.
- Test data uses invented names (mostly English, some Albanian and Macedonian), @empire-desk.test emails and +389 70 000 0xx phones, because the repo is public.

**Problems and how I fixed them**
- The first end-date formula (Claude chat's suggestion) lost a day for months like May (1 May ended on 30 May). Claude Code noticed it, and the rule now uses the last day of the month when the start day doesn't fit (31 Jan → 28 Feb).
- A decimal amount like 1500.5 was silently cut to 1500. Now it's a 400 error, because changing money silently is wrong.
- Dates showed English month names in Albanian and Macedonian, because my browser has no date data for those languages. The app now uses its own month names.
- In Swagger, the members list gave a 500 error because of the example sort value. Now Swagger shows page, size and sort as separate fields, and a wrong sort gives 400.
- A space before "·" disappeared, because Angular removes a space that stands alone between two tags.
- In Swagger I got 401 because reloading the page removed my token. I had to authorize again.

**Where AI helped**
- Claude (chat) planned the order of the features (memberships → QR → check-in → how busy), wrote the prompts, and guided my tests in Swagger and the browser.
- Claude Code built each step with tests, asked me before unclear decisions (early renewals, freezing a renewed membership), and caught the wrong end-date formula.

**Tests:** 257 frontend, 160 backend (+31 for check-ins, not committed yet).

**Still to do**
- Test and commit the check-ins, then the desk scanner with the tablet camera.
- Before the backend goes online: stop the 500 errors from showing internal details.
- Put the backend online, add demo data, and publish before Dec 14.

## 2026-12-02 → 12-03 (evening, until after midnight) — Desk scanner, how busy, statistics and reminders

**What I worked on**
- Check-ins (backend): the desk sends the scanned code, and the backend checks the signature, the account, the membership and double scans. A manual check-in by name works for a member whose phone is dead.
- Desk scanner on /desk: the tablet camera reads the QR code and shows a big green "Welcome", an amber "Already checked in at …" or a red reason, with a "Last check-ins" list.
- On the member's phone: after a check-in the card shows "✓ Checked in at 18:05 · Have a good workout! 💪", and then a calm "You're in" with a "Show my code" button instead of the QR.
- How busy: "people inside now" and a weekly forecast heatmap on a public /busy page, plus a "Right now" card on the landing page.
- Statistics for the owner on /stats: revenue this month, active / frozen / expiring / new members, and charts for revenue per month, check-ins per day, check-ins per weekday and plans sold.
- Renewal reminders: a page with members whose membership ends within 7 days or ended recently, with a ready WhatsApp message (or email when there's no phone) in Albanian, Macedonian or English.
- Header: the email and Log out moved into an account menu, and the menu switches to the "Menu" button when the links don't fit.

**Decisions**
- There is no check-out, so "people inside" is an estimate: everyone who checked in during the last 90 minutes.
- The forecast is the average of the last 6 weeks, and a day with no visits counts as 0.
- /api/busy is public because it only returns counts, no names.
- One source of truth: the opening hours and the 2-hour double-scan gap come from the backend, so the frontend never repeats them.
- The member's phone reacts to every real check-in. If someone else used their code, they would notice right away.
- The QR reader library (barcode-detector) loads its .wasm file from our own site, not from a CDN.
- The scanner ignores the same code for 5 seconds and never sends two requests at once, because the camera sees the code many times a second.
- The charts are drawn by hand as SVG, with a hidden table for screen readers, so I can explain every part.
- Reminders open WhatsApp with a ready message, and the owner presses send. Sending automatically would need the paid WhatsApp Business API.
- The header measures whether the links fit in the current language instead of using a fixed width, because Albanian and Macedonian words are longer.
- When it got late, I let Claude Code commit finished steps whose automated tests passed, and tested them by hand the next session. Fixes go in new commits.

**Problems and how I fixed them**
- Creating a DESK account in Swagger failed with 400, then 401, then 500. The 401 came from losing the token after reloading the page, and the 500 came from my Wi-Fi dropping, because the backend couldn't reach the online database. I tested the desk as the owner instead and will create the DESK account later.
- The camera preview didn't show at first, until the browser got permission to use the camera.
- The laptop camera can't see its own screen, so I took a photo of the QR with my phone and held it up to the camera. That also showed the anti-sharing works: the same photo is refused after about a minute.
- Angular removed a space again, so the card showed "·Normal". The space now sits inside the dot's element.
- The owner's menu broke into two rows in Albanian and Macedonian. It's fixed with the account menu and the measured switch.
- A test helper failed on some days, because a date like 30 March can never be the end of a 1-month membership. The helper now finds a real start date.

**Where AI helped**
- Claude (chat) planned the features, wrote the prompts, and guided my manual tests one step at a time.
- Claude Code built each step with tests, split shared files so each step got its own commit, and tested every commit on its own before pushing.

**Tests:** 449 frontend, 271 backend.

**Still to do**
- Create a DESK account for the tablet.
- Visit calendar + streak, and "tell me when it's quiet".
- Before going online: stop 500 errors from showing internal details.
- Backend on Render, demo data, publish before Dec 14.

## 2026-12-03 → 12-04 (evening, until after midnight) — Visit calendar, quiet alerts, ready for hosting, demo data

**What I worked on**
- Visit calendar + weekly streak: members see "🔥 4 weeks", "1 of 2 visits this week" and a month calendar with their visits on "My card". The owner and the desk see the same, smaller, on the member page.
- "Tell me when it's quiet" on /busy: the visitor picks 1, 2 or 4 hours, and the page sends a browser notification when the gym is open and quiet.
- On /busy, "right now" is compared with a usual day: "Less busy than usual. Mondays at 18:00 usually have 28 people inside." The current hour is marked in the heatmap.
- Security: unexpected errors no longer show internal details (SQL, class names). The user gets a short error id, and the full error is only in the server log.
- Ready for hosting on Render: a Dockerfile, the port and all secrets from environment variables, no SQL logging in production, and a public health check.
- Demo data: 205 invented members with memberships, payments and check-ins, so /busy, /stats and the reminders look like a real gym. A "Demo: all people and numbers are invented" label shows on the site.

**Decisions**
- The streak counts weeks with at least 2 visits, not days in a row, because rest days are a normal part of training.
- The streak and calendar maths is in the frontend (src/app/logic/) with tests; the backend only sends the days with visits.
- The quiet alert only works while the page is open (also in a background tab). Alerts with the browser closed would need push notifications from a server, which is a much bigger step.
- The page asks for notification permission only when the button is pressed, never on page load. If notifications are blocked, it still shows a message on the page and in the tab title.
- "Right now" vs "usual" uses a margin (2 people or 20%), so small differences count as "about as usual".
- Only /actuator/health is public; all other internal endpoints stay closed.
- My local secrets folder (config/) is left out of the Docker image.
- Demo mode is off by default and only runs with DEMO_MODE=true. The demo password comes from an environment variable, and all demo data can be removed with one owner-only request.
- Every demo visit, new member and approval is a fixed result of (member, date, seed). When Render wakes up after sleeping, the demo catches up exactly, with nothing missing and nothing twice.
- The site clearly says the demo people are invented, because of the professor's "no real people data" rule.
- When it got late, finished steps whose automated tests passed were committed first, and I tested them by hand afterwards.

**Problems and how I fixed them**
- My Mac went to sleep while Claude Code was working. Nothing was lost, but a method had been added twice, so the code didn't compile until it was removed. Now I keep the Mac awake with `caffeinate -d`.
- The tests found two demo bugs that only happened on some start days: an endless loop for end dates like 30 March, and a frozen member coming out as active. A test now checks all demo members on every day from January 2026 to February 2027.
- With only 30 demo members, /busy always said "Quiet". A busy evening needs about 165 members who train, so the demo now has 175 extra generated members.
- /stats showed "+1100% vs the same point last month", because the demo payments were clustered on the same days of every month. Now they're spread across the month (about +13%).
- Almost no 12-month plans were sold in the demo, because of an earlier fix to "Member since". The member mix is now 66% monthly, 24% 3 months and 10% 12 months.
- One sale out of about 950 showed as "0% (1)"; it now shows "<1%".
- "New this month" stayed at 0, because the demo never got new members. Now about 4 new people arrive each week, some as online sign-ups waiting for approval.
- My browser blocked notifications, so the quiet alert showed the message on the page instead. That's how the fallback is supposed to work.
- The Docker image wasn't built on my Mac (not enough disk space for Docker). Render will build it.

**Where AI helped**
- Claude (chat) planned the features and the demo data, noticed that the demo numbers looked fake, wrote the prompts, and guided my tests.
- Claude Code built each step with tests, found the causes of the demo bugs, split shared files so each step got its own commit, and checked every push for secrets, including my demo password.

**Tests:** 539 frontend, 340 backend.

**Still to do**
- Put the backend on Render with new production secrets, and connect the frontend to it.
- Publish on Netlify, make the site public, and write the README before Dec 14.
- Check the "usual" comparison live while the gym is open.
- Ask the owner about the real prices, capacity and Sunday hours.

## 2026-12-09 → 12-11 — Going online, public site, walk-in members and a 6-month plan

**What I worked on**
- Backend online: created a free Render web service (Docker, Frankfurt) from my private empire-desk-api repo, connected to the online database empire_prod on Neon. Health check: /actuator/health.
- Frontend online: the production build now talks to the Render API, and the app shows "The server is waking up…" when a request takes more than 5 seconds.
- Published the new version on Netlify and made the site public: https://empire-desk.netlify.app
- Tested the live site as the owner, a member (Sarah, demo) and the front desk, and in a private window like a stranger would.
- Fixed "Tell me when it's quiet": the watch now belongs to the person who started it.
- Wrote the README (features, demo note, architecture, use of AI) and updated CLAUDE.md with the current hosting, data and secret rules.
- New: a 6-month plan, adding a walk-in member at the desk (optional phone/email, optional first membership), and one price list that fills in the amount by itself.

**Decisions**
- Production got new secrets (JWT, QR, owner and demo passwords), different from my laptop's. I typed them directly into Render, never into a chat or a file in the project.
- Render only has access to the backend repo, not my other repos.
- Render's free plan sleeps after about 15 minutes without visitors. That's fine for a student project: the app shows a "waking up" note, and the demo data catches up by itself.
- Netlify publishing costs credits, so I publish only when it matters and collect fixes before publishing.
- The demo logins are given on request; no password is written in the README.
- The desk can add a walk-in and take their first payment, but still can't see payment history or statistics.
- A shared email blocks a new member, but a shared phone only warns ("Add anyway"), because families often share one phone.
- Prices live in one place (backend settings), and both forms and the demo use them.

**Problems and how I fixed them**
- The first Render deploy failed: "Failed to configure a DataSource: 'url' attribute is not specified". A `#---` line in application.properties had a comment next to it, so Spring didn't treat it as a separator, and production lost its settings. It's fixed, with a test so it can't happen again.
- The live site still showed the old version from Dec 1. Netlify's new design hides the publish button: I finally found "Publish deploy" under Activity → View details.
- The Netlify preview addresses can't reach the backend, because the backend only accepts requests from empire-desk.netlify.app (CORS). So I tested on the real address.
- I tried to log in as John online, but John only exists in my laptop's database. The online site has its own demo accounts.
- In a private window the site said "This site is private", so I made it public.
- After the owner started "Tell me when it's quiet" and logged out, Sarah saw "Stop watching" on the same browser. The watch was saved per browser, not per person. Now it's saved with the person and cleared on logout.
- Saving a 6-month plan would have failed online: the database only allowed the old plan names, and Hibernate doesn't update that rule by itself. A small, safe startup step now fixes it on both databases.
- The database required an email for every member, which doesn't work for walk-ins. A startup step makes it optional.
- I typed "3" into "Amount paid", thinking of 3 months. That's why the amount is now filled in from the price list.
- The price didn't fill in at first, because I hadn't restarted the backend (again!).
- The up/down arrows on the amount field were useless for money, so they were removed.
- I accidentally deleted my local owner password from the secrets file. The online site wasn't affected, because Render has its own.

**Where AI helped**
- Claude (chat) guided me through Render and Netlify one step at a time, checked the live API, and noticed the CORS and private-site problems.
- Claude Code fixed the deploy bug, the quiet-watch bug and the database rules, and built the new features with tests.

**Tests:** 605 frontend, 370 backend.

**Still to do**
- Test the 6-month plan, new members and the price list locally, then commit them in order.
- One Netlify publish with all the fixes, and check that Render is live.
- Prepare what I'll show at the checkpoint on Dec 14.
- Ask the owner about the real prices, capacity and Sunday hours.

## 2026-12-11 — Editing members, day pass, and design polish

**What I worked on**
- Edit member details (name, phone, email) on the member page, for the owner and the desk.
- Day pass: the desk can sell a one-time visit to a guest or to a member without a running membership. It checks the person in right away, and it counts in "how busy", the statistics and the member's calendar.
- Design polish: the desk actions in one row, one shared style for all forms (same-height fields, hints under the fields), a styled plan dropdown, and no arrows in number fields.
- Better layouts: on the member page the visits sit under the profile, and "My card" uses two columns on a laptop.
- Dates under every date field are written in words in the chosen language, and a freeze can only start while the membership is running.

**Decisions**
- A member with an account can't change their email, because it's how they log in.
- A member with a running membership can't buy a day pass, so nobody pays twice.
- If a guest's name matches a member, the desk is warned ("check in instead?"), but can still sell to a guest, because two people can share a name.
- The 2-hour rule comes before the membership check, so someone already inside always hears "Already checked in".

**Problems and how I fixed them**
- By mistake I committed with the message "." (commit 4f38fd4). It was already pushed, so I didn't rewrite it (my own rule). From now on every commit gets a real message.
- The day pass showed "This member doesn't exist anymore" for a guest. The backend on my laptop was still the old version, for the 4th time! I now always stop it completely and check /api/info after a restart.
- I found a loophole: typing an active member's name as a "guest" sold her a day pass. Now the form warns before selling.
- After a day pass, checking the same person in showed "No membership" instead of "Already checked in". The order of the checks was wrong.
- Safari shows dates as month/day (06/10/2027), which is ambiguous, so the date is now also written in words.
- The freeze date picker allowed June 2027 for a membership that ends in December 2026.
- "5 of 2 visits this week" sounded wrong; now it says "5 visits this week · weekly goal reached ✓".

**Where AI helped**
- Claude (chat) helped me decide what to build before the checkpoint and wrote the prompts.
- Claude Code built and tested each step, explained why the "member doesn't exist" error happened, and checked the layouts with screenshots in Safari and Chrome.

**Tests:** 682 frontend, about 400 backend.

**Still to do**
- Commit the fixes, publish once on Netlify, and test the live site.
- Prepare what I'll show at the checkpoint on Dec 14.

## 2026-12-11 (evening) — Public site, final cleanup and the checkpoint plan

**What I worked on**
- Published the newest version on Netlify and made the site public, then tested it in a private window and on my phone like a stranger would.
- Checked the whole project against the course guidelines, point by point.
- Final cleanup: Claude Code checked for unused files, components, CSS, translation keys and generated tests. The project was already almost clean; only an unused logo file (197 KB) was removed.
- Added a "State management" section to the README: signals in services, and why not NgRx.

**Decisions**
- Signals instead of NgRx: they're built into Angular, simple to explain, and enough for this app. NgRx would add a lot of code without a real benefit.
- Netlify credits: publishing costs 15 credits, and I have 74 left. Until the final submission I only push to GitHub, and I publish once at the end, so the live site matches my final commit.

**Problems and how I fixed them**
- Netlify's "Make public" button only opened a page and didn't change anything. The real setting is under Manage → Who can see it → Public.
- I had tested the site while logged in to Netlify, so I didn't notice it was still private. Testing in a private window showed the problem.

**Numbers for the checkpoint**
- 27 components, 1 directive, 1 pipe, 15 services
- 11 routes, all lazy-loaded; /members/:id is the route with a parameter
- 682 frontend tests in 51 files; 17 of them test the business rules in logic/

**Still to do**
- The checkpoint demo on Dec 14, then the change request.