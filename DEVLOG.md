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

## 2026-11-30 — Fixing the frozen build, deploying to Netlify

**What I worked on**
- Moved the project from the Desktop to `~/Projects/empire-desk`.
- Added `netlify.toml` (build command, publish folder, Node 24, SPA fallback redirect).
- Connected GitHub to Netlify: every push to `main` now deploys automatically to empire-desk.netlify.app.
- Added `CLAUDE.md` with instructions for Claude Code.

**Decisions**
- Netlify for hosting: free, connects to GitHub, and the SPA fallback is one redirect rule.
- Kept the site private while building; I'll make it public before the Dec 14 checkpoint.
- Claude Code instead of Copilot: I'll use Claude Code to build the frontend and backend, so I wrote `CLAUDE.md` instead of `AGENTS.md`. It tells Claude Code to work in small steps, explain the code simply, and never touch my DEVLOG.

**Problems and how I fixed them**
- New terminals in VS Code stayed blank. The Angular CLI autocompletion line in `~/.zshrc` was hanging on startup, so I removed it with `sed` from the Mac Terminal app.
- `ng build` and `npm run build` froze with no output. `npx ng build --verbose` showed `ETIMEDOUT ... read`. The cause: my project was on the Desktop, which syncs to iCloud, so reading thousands of files in node_modules timed out. I cloned the project from GitHub into `~/Projects` (not synced), ran `npm install`, and the build took 2 seconds.

**Where AI helped**
- Claude (chat) found the iCloud problem from the `ETIMEDOUT` error and walked me through the Netlify setup.