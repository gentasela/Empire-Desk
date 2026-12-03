import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PAGE_ROLES, Role } from '../../logic/auth';
import { accountInitials, fitsInOneRow, nextMenuIndex } from '../../logic/header';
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

// Top bar: brand, navigation, language switch and (when logged in) the account menu.
// The links are shown in one row only when they really fit (measured, see measureFit());
// otherwise they collapse behind the "Menu" button.
@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, TranslatePipe], // used in the template
  templateUrl: './header.html',
  styleUrl: './header.scss',
  host: {
    '(document:keydown.escape)': 'closeMenu()', // Esc closes the phone menu
    '(document:click)': 'onDocumentClick($event)', // a click outside closes the account menu
  },
})
export class Header {
  // Knows and changes the app language
  protected readonly languageService = inject(LanguageService);

  // Knows who is logged in (email + role), and logs out
  protected readonly auth = inject(AuthService);

  private readonly injector = inject(Injector);

  // Is the "Menu" panel open? (signal = value the template reacts to)
  protected readonly menuOpen = signal(false);

  // Don't the links fit in one row? Then the "Menu" button is shown. Starts as true
  // (works on every screen) until the first measurement says there is room.
  protected readonly compact = signal(true);

  // Is the account menu open?
  protected readonly accountOpen = signal(false);

  // Languages in the switch, in this order: AL · MK · EN.
  // Names stay in their own language (an Albanian speaker looks for "Shqip", not "Albanian").
  protected readonly languages: LanguageOption[] = [
    { code: 'sq', short: 'AL', name: 'Shqip' },
    { code: 'mk', short: 'MK', name: 'Македонски' },
    { code: 'en', short: 'EN', name: 'English' },
  ];

  // All navigation links, in this order (texts come from the translation files).
  // The roles are the SAME lists the route guards use, so a link is only
  // shown when its page would really open. "Log in" is in the HTML.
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

  // The letters in the account circle ("owner@…" → "O")
  protected readonly initials = computed(() => accountInitials(this.auth.user()?.email ?? ''));

  // Elements the code needs: to measure (bar, brand, measure, account) and to move the focus
  private readonly bar = viewChild.required<ElementRef<HTMLElement>>('bar');
  private readonly brand = viewChild.required<ElementRef<HTMLElement>>('brand');
  private readonly measure = viewChild.required<ElementRef<HTMLElement>>('measure');
  private readonly account = viewChild<ElementRef<HTMLElement>>('account');
  private readonly accountButton = viewChild<ElementRef<HTMLButtonElement>>('accountButton');
  private readonly accountMenu = viewChild<ElementRef<HTMLElement>>('accountMenu');

  constructor() {
    const destroyRef = inject(DestroyRef);

    // After the first drawing: measure, and measure again whenever a size changes:
    // the window (the bar), or the link texts (the hidden copy: other language, login, fonts loaded).
    // ResizeObserver = the browser tells us when an element's size changes.
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return; // very old browser: keep the menu button
      const observer = new ResizeObserver(() => this.measureFit());
      observer.observe(this.bar().nativeElement);
      observer.observe(this.measure().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
      this.measureFit();
    });
  }

  // ---- One row or the "Menu" button ----

  // Measure what the one-row bar needs, and switch. The links are measured from a hidden
  // copy that always has the one-row size, so the result is the same in both modes
  // (otherwise the bar could flip back and forth).
  private measureFit(): void {
    const bar = this.bar().nativeElement;
    const style = getComputedStyle(bar);
    const px = (value: string) => parseFloat(value) || 0; // "16px" → 16 (empty → 0)
    const rowWidth = bar.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
    const gap = px(style.columnGap);

    const parts = [
      this.brand().nativeElement.getBoundingClientRect().width,
      this.measure().nativeElement.getBoundingClientRect().width, // links (+ languages when logged out)
    ];
    const account = this.account()?.nativeElement;
    if (account) parts.push(account.getBoundingClientRect().width); // the initials circle

    const compact = !fitsInOneRow(rowWidth, parts, gap); // the rule in logic/header.ts
    this.compact.set(compact);
    if (!compact) this.menuOpen.set(false); // one row again: no open panel left behind
  }

  // ---- The "Menu" panel ----

  // Open the panel if closed, close it if open
  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  // Close the panel (after a link is chosen, or on Esc)
  protected closeMenu(): void {
    this.menuOpen.set(false);
  }

  // ---- The account menu (initials circle) ----

  // Click / Enter / Space on the circle: open (focus on the first item) or close
  protected toggleAccount(): void {
    if (this.accountOpen()) this.closeAccount(true);
    else this.openAccount('first');
  }

  // ↓ / ↑ on the closed circle also open the menu (on the first / last item)
  protected onAccountButtonKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); // don't scroll the page
      this.openAccount(event.key === 'ArrowDown' ? 'first' : 'last');
    }
  }

  // Keys inside the open menu: arrows / Home / End move, Esc closes, Tab leaves
  protected onAccountMenuKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation(); // only the account menu closes, not the "Menu" panel too
      this.closeAccount(true); // the focus goes back to the circle
      return;
    }
    if (event.key === 'Tab') {
      this.closeAccount(false); // Tab moves on to the next thing on the page
      return;
    }
    const items = this.menuItems();
    const next = nextMenuIndex(
      items.indexOf(document.activeElement as HTMLElement),
      event.key,
      items.length,
    );
    if (next !== null) {
      event.preventDefault();
      items[next].focus();
    }
  }

  // A language in the account menu: switch, close the menu, focus back on the circle
  protected chooseLanguage(language: Language): void {
    this.languageService.use(language);
    this.closeAccount(true);
  }

  // A click anywhere outside the account area closes the account menu
  protected onDocumentClick(event: MouseEvent): void {
    const account = this.account()?.nativeElement;
    if (this.accountOpen() && account && !account.contains(event.target as Node)) {
      this.closeAccount(false);
    }
  }

  // "Log out" (in the account menu): close everything, forget the session, go to /login
  protected logout(): void {
    this.accountOpen.set(false);
    this.closeMenu();
    this.auth.logout();
  }

  private openAccount(focus: 'first' | 'last'): void {
    this.accountOpen.set(true);
    // The menu exists only after Angular has drawn it: focus an item then
    afterNextRender(
      () => {
        const items = this.menuItems();
        items[focus === 'first' ? 0 : items.length - 1]?.focus();
      },
      { injector: this.injector },
    );
  }

  private closeAccount(focusButton: boolean): void {
    this.accountOpen.set(false);
    if (focusButton) this.accountButton()?.nativeElement.focus();
  }

  // The items of the open account menu, in order (the 3 languages, then Log out)
  private menuItems(): HTMLElement[] {
    const menu = this.accountMenu()?.nativeElement;
    return menu ? Array.from(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')) : [];
  }
}
