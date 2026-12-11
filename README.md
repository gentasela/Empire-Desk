# Empire Desk

Empire Desk is a check-in and membership app for **Empire gym in Debar**.
Members check in by showing a QR card on their phone, and the owner manages
memberships, payments and reminders in one place.

**Live:** https://empire-desk.netlify.app

This repository is the frontend (Angular). The backend is a separate private
Spring Boot repository (access on request).

## Features

### Members (phone)
- **QR card** that changes every 30 seconds, so a screenshot can't be shared
- **"You're in"** confirmation after the front desk scans the card
- **Visits calendar** and a **weekly streak** (2 visits a week keep it going)
- **"Tell me when it's quiet"**: watches the gym for 1, 2 or 4 hours and tells you when it's quiet

### Front desk (tablet)
- **Camera QR scanner** that checks members in
- **Manual check-in** when a member has no phone with them
- **New member** for walk-ins (optionally with the first membership) and **Edit details**
  (name, phone, email; the login email of a member with an account can't be changed)
- **Day pass** for a guest or for a member without a running membership; a member who already
  has a membership is told to check in instead

### Owner (desktop)
- **Members** list and details, and **approving** new sign-ups
- **Memberships** of 1, 3, 6 or 12 months with **freeze** (pause) and payments;
  the amount is filled in from **one price list** and can be changed for a discount
- **Statistics:** revenue per month (memberships and day passes), active / frozen / expiring
  and new members, check-ins per day and per weekday, plans sold, day passes this month
- **Reminders** to renew, sent by WhatsApp or email

### Everyone
- **/busy**: a public page showing how busy the gym is right now and at what times it's usually quiet

## Demo

The live site runs in demo mode (`DEMO_MODE` on the backend). **All people and numbers
in it are invented.** Demo logins are given on request.

## Tech stack

- Angular 22 (standalone components), TypeScript (strict), SCSS
- State: Angular signals in services
- Translations: ngx-translate
- Tests: Vitest

## Project structure

```text
src/app/
  pages/      one folder per screen (desk, me, members, busy, stats, ...)
  logic/      business rules as small pure functions, each with unit tests
              (QR code age, double scans, membership status, streak, how busy, forecast, ...)
  shared/     services, the role guard, and small parts used by several pages
  layout/     the header (the footer is in app.html)
public/i18n/  the texts in Albanian (sq), Macedonian (mk) and English (en)
```

The rules in `logic/` don't use Angular or the browser, so they're easy to test and to read.

## Run it locally

You need Node.js 24 and the backend running on `http://localhost:8080`.

```bash
npm install     # install packages
npm start       # dev server on http://localhost:4200
npm test        # unit tests (Vitest)
npm run build   # production build into dist/
```

## Architecture

```text
Browser ──> Angular app on Netlify
              │
              └──> Spring Boot API on Render (Docker) ──> PostgreSQL on Neon
```

- The **frontend** is hosted on Netlify (settings in `netlify.toml`).
- The **API** runs on Render's free plan in a Docker container. The free plan sleeps
  when nobody uses it, so **the first request can take up to a minute**. The app shows a
  "server is waking up" note when that happens.
- The **database** is PostgreSQL on Neon.

## State management

The app keeps its shared state in **Angular signals inside services**. For example,
`AuthService` holds who is logged in, `LanguageService` holds the chosen language, and
`InfoService` holds the price list and demo mode. Each service keeps a private, writable
signal and shows components only a read-only version, so only the service can change it.
Components and templates read these signals and update by themselves when a value changes.
A screen's own data, like a loaded list or a form, stays in signals inside that component.

Why signals and not NgRx:

- Signals are **built into Angular**, so there is no extra library to install or learn.
- They are **simple**: a value, a `computed()` value made from it, and a service that owns it.
- They are **enough for this app**: most data belongs to a single screen and is loaded
  from the API, and only a few things are shared (login, language, price list).
- NgRx (actions, reducers, effects, selectors) would add a lot of files and ceremony
  without any real benefit at this size.

## Accessibility, languages, screen sizes

- **Accessibility:** semantic HTML, labelled form fields, everything works with the keyboard,
  meaning is never shown by color alone, and animations respect "reduce motion".
- **Languages:** Albanian, Macedonian and English. You can switch at any time. Dates are written
  in words in the chosen language (e.g. "Thursday, 10 June 2027"), so they're never ambiguous.
- **Responsive:** phones for members, a tablet for the front desk, a desktop for the owner.

## Use of AI

- **Claude (chat)** helped me plan the features and write the prompts.
- **Claude Code** wrote the code and tests in small steps.
- **Gemini** created the logo; the black-and-white and icon versions were made from it with Claude's help.
- I reviewed and tested every step by hand, and I wrote the DEVLOG myself.

## Development process

How the project was built, step by step, is in [DEVLOG.md](DEVLOG.md).