# Empire Desk — instructions for Claude Code

## About the project
Empire Desk is a university frontend project (Internet Programming course, final deadline Dec 27, 2026).
It is a check-in and membership app for Empire gym in Debar:
- Front desk: scans a member's QR card with the tablet camera to check them in.
- Members: show their QR card (it changes every 30 seconds), see how busy the gym is, see their visits.
- Owner: manages memberships (with freeze), payments, WhatsApp reminders, statistics.
- Languages: Albanian, Macedonian and English.

I am a student still learning JavaScript/TypeScript and Angular.
The project is graded on the PROCESS too: git history, DEVLOG.md, and whether I can explain my code.

## Tech stack
- Angular 22, standalone components, TypeScript (strict), SCSS
- State: Angular signals in services (stores)
- Tests: Vitest (`ng test`)
- Hosting: Netlify (auto-deploy from `main`, config in `netlify.toml`)
- Backend: my own Spring Boot API (separate folder `GymClassBookingAPI`). The backend is NOT graded, only the frontend.

## How we work
- Work on ONE small step at a time. Don't build several features at once.
- Before writing code, tell me in 2–3 simple sentences what you plan to do.
- After each step, stop and let me run and test it before continuing.
- Suggest a short commit message for each finished step (what changed and why).
  Make one commit per finished step, never one giant commit.
- Never force push, never rewrite or squash existing commits, never change commit dates.
- Never write or edit DEVLOG.md for me. I write it myself. You may remind me what happened.

## Code style
- Simple, readable code. Add a short comment on most lines so I can understand and explain it.
- Put business rules (QR code age, double scans, membership status, occupancy, forecast)
  as small pure functions in `src/app/logic/`, separate from components, and write unit tests for them.
- Every screen that loads data must show loading, empty and error states (no blank screens).
- Accessibility: semantic HTML, labelled form fields, everything usable with the keyboard.
- Responsive: phones (members), tablet (front desk), desktop (owner).
- No dead code, no unused files, no leftover generated scaffolding.
- Never put secrets or API keys in the code. Anything in the browser is public.

## Explaining
- Explain things in short, simple words. I'm a fast learner when explanations are simple.
- When I ask "explain this file", explain what it does and why it's built that way,
  so I can explain it myself in the project defense.