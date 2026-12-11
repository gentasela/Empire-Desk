# Empire Desk — instructions for Claude Code

## About the project
Empire Desk is a university frontend project (Internet Programming course, final deadline Dec 27, 2026).
It is a check-in and membership app for Empire gym in Debar:
- Front desk: scans a member's QR card with the tablet camera, or checks them in by hand;
  adds walk-in members, edits member details and sells day passes.
- Members: show their QR card (it changes every 30 seconds), see their visits and weekly streak,
  and see how busy the gym is.
- Owner: approves sign-ups, manages memberships (1, 3, 6 or 12 months, with freeze) and payments,
  sends WhatsApp/email reminders, and sees statistics.
- Languages: Albanian (default), Macedonian and English.

I am a student still learning JavaScript/TypeScript and Angular.
The project is graded on the PROCESS too: git history, DEVLOG.md, and whether I can explain my code.

## Tech stack
- Angular 22, standalone components, TypeScript (strict), SCSS
- State: Angular signals in services
- Translations: ngx-translate, texts in `public/i18n/` (sq, mk, en)
- Tests: Vitest (`ng test`)
- Hosting: Netlify (config in `netlify.toml`). Auto publishing is OFF to save credits:
  pushing to GitHub is fine, but never publish or trigger a Netlify deploy. I publish manually.
- Backend: my own Spring Boot API (separate private repo `empire-desk-api`, folder `../empire-desk-api`).
  It runs on Render (Docker) and redeploys by itself on every push to `main` of empire-desk-api.
  The backend is NOT graded, only the frontend.
- Databases: the online database (`empire_prod`, on Neon) is separate from my laptop's
  (`empire_dev`). The online one uses invented demo data (DEMO_MODE).

## How we work
- Work on ONE small step at a time. Don't build several features at once.
- Before writing code, tell me in 2–3 simple sentences what you plan to do.
- After each step, stop and let me run and test it before continuing.
- After any backend change, remind me to stop the backend completely and start it again before
  I test, and to check http://localhost:8080/api/info that the new version is running.
- Suggest a short commit message for each finished step (what changed and why).
  Make one commit per finished step, never one giant commit, and never a message like ".".
- Never force push, never rewrite or squash existing commits, never change commit dates.
- Never write or edit DEVLOG.md for me. I write it myself. You may remind me what happened.
- Keep README.md true: if a change makes it wrong, tell me.

## Data, privacy and secrets
- Test and demo data: only invented people, emails ending in `@empire-desk.test`,
  phones `+389 70 000 0xx`. Never real people's data (the professor's rule).
- My local secrets live only in `../empire-desk-api/config/application-local.properties`
  (git-ignored). Never print, log or commit any secret, and check every commit for secrets.
- Never put secrets or API keys in the frontend code. Anything in the browser is public.

## Code style
- Simple, readable code. Add a short comment on most lines so I can understand and explain it.
- Put business rules (QR code age, double scans, membership status, streak, occupancy, forecast,
  day pass) as small pure functions in `src/app/logic/`, separate from components,
  and write unit tests for them.
- Every screen that loads data must show loading, empty and error states (no blank screens).
- Every new text in all three languages (AL, MK, EN).
- All forms use the shared styles in `src/styles/_forms.scss` (same-height fields, labels on top,
  hints under the field). No one-off form CSS.
- Dates shown to users use our own month and day names (not the browser's Intl), written in words.
- Prices come only from the one price list in the backend settings (sent with /api/info).
  Never write a price in the frontend code.
- Number fields are text fields with inputmode="numeric" (no browser arrows), checked by our own rules.
- Accessibility: semantic HTML, labelled form fields, everything usable with the keyboard,
  never color alone to show meaning, respect "reduce motion".
- Responsive: phones (members), tablet (front desk), desktop (owner).
- No dead code, no unused files, no leftover generated scaffolding.

## Explaining
- Explain things in short, simple words. I'm a fast learner when explanations are simple.
- When I ask "explain this file", explain what it does and why it's built that way,
  so I can explain it myself in the project defense.