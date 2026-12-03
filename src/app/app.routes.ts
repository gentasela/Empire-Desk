import { Routes } from '@angular/router';
import { PAGE_ROLES } from './logic/auth';
import { roleGuard } from './shared/role.guard';

// All pages of the app.
// loadComponent = lazy loading: a page's code is only downloaded
// the first time the user opens that page, so the first load is small.
// title = translation key for the browser tab text (screen readers read it too);
// TranslatedTitleStrategy turns it into e.g. "Hyrja · Empire Desk".
// canActivate = guard: only the listed roles may open the page (see role.guard.ts).
// Pages without canActivate (landing, /login, /signup, /busy) are public.
export const routes: Routes = [
  {
    path: '', // "/" = public landing page of the gym
    pathMatch: 'full', // only the empty address, not every address
    title: 'titles.home',
    loadComponent: () => import('./pages/landing/landing').then((m) => m.LandingPage),
  },

  {
    path: 'login',
    title: 'titles.login',
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
  },
  {
    path: 'signup', // new members create their own account (waits for the owner's approval)
    title: 'titles.signup',
    loadComponent: () => import('./pages/signup/signup').then((m) => m.SignupPage),
  },
  {
    path: 'desk', // front-desk QR scanner
    canActivate: [roleGuard(PAGE_ROLES.desk)],
    title: 'titles.desk',
    loadComponent: () => import('./pages/desk/desk').then((m) => m.DeskPage),
  },
  {
    path: 'members', // list of all members
    canActivate: [roleGuard(PAGE_ROLES.members)],
    title: 'titles.members',
    loadComponent: () => import('./pages/members/members').then((m) => m.MembersPage),
  },
  {
    path: 'members/:id', // one member; ":id" is a variable part of the address
    canActivate: [roleGuard(PAGE_ROLES.members)],
    title: 'titles.member',
    loadComponent: () =>
      import('./pages/member-detail/member-detail').then((m) => m.MemberDetailPage),
  },
  {
    path: 'me', // the member's own QR card
    canActivate: [roleGuard(PAGE_ROLES.me)],
    title: 'titles.me',
    loadComponent: () => import('./pages/me/me').then((m) => m.MyCardPage),
  },
  {
    path: 'busy', // how busy the gym is right now
    title: 'titles.busy',
    loadComponent: () => import('./pages/busy/busy').then((m) => m.BusyPage),
  },
  {
    path: 'reminders', // owner: who to remind about renewing (WhatsApp / email)
    canActivate: [roleGuard(PAGE_ROLES.reminders)],
    title: 'titles.reminders',
    loadComponent: () => import('./pages/reminders/reminders').then((m) => m.RemindersPage),
  },
  {
    path: 'stats', // owner statistics
    canActivate: [roleGuard(PAGE_ROLES.stats)],
    title: 'titles.stats',
    loadComponent: () => import('./pages/stats/stats').then((m) => m.StatsPage),
  },

  // "**" matches anything else; must stay LAST because routes are checked in order
  {
    path: '**',
    title: 'titles.notFound',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundPage),
  },
];
