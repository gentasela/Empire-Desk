import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { redirectFor, Role } from '../logic/auth';
import { AuthService } from './auth.service';

// Route guard: the router asks it "may we open this page?" before showing it.
// Usage in app.routes.ts: canActivate: [roleGuard(PAGE_ROLES.stats)]
// Returns true (open the page) or another address to go to instead.
export function roleGuard(allowed: readonly Role[]): CanActivateFn {
  return () => {
    const router = inject(Router);
    const role = inject(AuthService).user()?.role ?? null; // null = logged out

    const target = redirectFor(role, allowed); // the decision is a pure function
    return target === null ? true : router.parseUrl(target);
  };
}
