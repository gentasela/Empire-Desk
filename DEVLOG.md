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