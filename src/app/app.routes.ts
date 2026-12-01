import { Routes } from '@angular/router';

// All pages of the app.
// loadComponent = lazy loading: a page's code is only downloaded
// the first time the user opens that page, so the first load is small.
// title = translation key for the browser tab text (screen readers read it too);
// TranslatedTitleStrategy turns it into e.g. "Hyrja · Empire Desk".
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
    path: 'desk', // front-desk QR scanner
    title: 'titles.desk',
    loadComponent: () => import('./pages/desk/desk').then((m) => m.DeskPage),
  },
  {
    path: 'members', // list of all members
    title: 'titles.members',
    loadComponent: () => import('./pages/members/members').then((m) => m.MembersPage),
  },
  {
    path: 'members/:id', // one member; ":id" is a variable part of the address
    title: 'titles.member',
    loadComponent: () =>
      import('./pages/member-detail/member-detail').then((m) => m.MemberDetailPage),
  },
  {
    path: 'me', // the member's own QR card
    title: 'titles.me',
    loadComponent: () => import('./pages/me/me').then((m) => m.MyCardPage),
  },
  {
    path: 'busy', // how busy the gym is right now
    title: 'titles.busy',
    loadComponent: () => import('./pages/busy/busy').then((m) => m.BusyPage),
  },
  {
    path: 'stats', // owner statistics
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
