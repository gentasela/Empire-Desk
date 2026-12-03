import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PAGE_ROLES, Role } from '../../logic/auth';
import { Language } from '../../logic/language';
import { AuthService } from '../../shared/auth.service';
import { LanguageService } from '../../shared/language.service';

// One link in the navigation
interface NavLink {
  path: string; // where the link goes
  labelKey: string; // translation key of the text the user sees
  roles?: readonly Role[]; // who may see it; no roles = everyone (public page)
}

// One choice in the language switch
interface LanguageOption {
  code: Language; // official language code (Albanian is "sq")
  short: string; // what the button shows
  name: string; // full name in its own language, read by screen readers
}

// Top bar: brand + navigation (collapses into a menu on phones)
@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, TranslatePipe], // used in the template
  templateUrl: './header.html',
  styleUrl: './header.scss',
  host: {
    '(document:keydown.escape)': 'closeMenu()', // Esc closes the phone menu
  },
})
export class Header {
  // Knows and changes the app language
  protected readonly languageService = inject(LanguageService);

  // Knows who is logged in (email + role), and logs out
  protected readonly auth = inject(AuthService);

  // Is the phone menu open? (signal = value the template reacts to)
  protected readonly menuOpen = signal(false);

  // Languages in the switch, in this order: AL · MK · EN.
  // Names stay in their own language (an Albanian speaker looks for "Shqip", not "Albanian").
  protected readonly languages: LanguageOption[] = [
    { code: 'sq', short: 'AL', name: 'Shqip' },
    { code: 'mk', short: 'MK', name: 'Македонски' },
    { code: 'en', short: 'EN', name: 'English' },
  ];

  // All navigation links, in this order (texts come from the translation files).
  // The roles are the SAME lists the route guards use, so a link is only
  // shown when its page would really open. "Log in" / "Log out" are in the HTML.
  private readonly links: NavLink[] = [
    { path: '/desk', labelKey: 'nav.desk', roles: PAGE_ROLES.desk },
    { path: '/members', labelKey: 'nav.members', roles: PAGE_ROLES.members },
    { path: '/me', labelKey: 'nav.me', roles: PAGE_ROLES.me },
    { path: '/busy', labelKey: 'nav.busy' }, // public
    { path: '/stats', labelKey: 'nav.stats', roles: PAGE_ROLES.stats },
    { path: '/reminders', labelKey: 'nav.reminders', roles: PAGE_ROLES.reminders },
  ];

  // Only the links the current user may use; updates by itself on login/logout
  protected readonly visibleLinks = computed(() => {
    const role = this.auth.user()?.role;
    return this.links.filter((link) => !link.roles || (role && link.roles.includes(role)));
  });

  // Open the menu if closed, close it if open
  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  // "Log out" button: close the menu, forget the session, go to /login
  protected logout(): void {
    this.closeMenu();
    this.auth.logout();
  }

  // Close the menu (after a link is chosen, or on Esc)
  protected closeMenu(): void {
    this.menuOpen.set(false);
  }
}
