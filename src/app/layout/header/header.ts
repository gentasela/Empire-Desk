import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Language } from '../../logic/language';
import { LanguageService } from '../../shared/language.service';

// One link in the navigation
interface NavLink {
  path: string; // where the link goes
  labelKey: string; // translation key of the text the user sees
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

  // Is the phone menu open? (signal = value the template reacts to)
  protected readonly menuOpen = signal(false);

  // Languages in the switch, in this order: AL · MK · EN.
  // Names stay in their own language (an Albanian speaker looks for "Shqip", not "Albanian").
  protected readonly languages: LanguageOption[] = [
    { code: 'sq', short: 'AL', name: 'Shqip' },
    { code: 'mk', short: 'MK', name: 'Македонски' },
    { code: 'en', short: 'EN', name: 'English' },
  ];

  // Navigation links, shown in this order (texts come from the translation files)
  protected readonly links: NavLink[] = [
    { path: '/desk', labelKey: 'nav.desk' },
    { path: '/members', labelKey: 'nav.members' },
    { path: '/me', labelKey: 'nav.me' },
    { path: '/busy', labelKey: 'nav.busy' },
    { path: '/stats', labelKey: 'nav.stats' },
    { path: '/login', labelKey: 'nav.login' },
  ];

  // Open the menu if closed, close it if open
  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  // Close the menu (after a link is chosen, or on Esc)
  protected closeMenu(): void {
    this.menuOpen.set(false);
  }
}
