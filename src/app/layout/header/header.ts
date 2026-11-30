import { Component, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

// One link in the navigation
interface NavLink {
  path: string; // where the link goes
  label: string; // text the user sees
}

// One choice in the language switch
interface Language {
  code: 'en' | 'mk' | 'sq'; // official language code (Albanian is "sq")
  short: string; // what the button shows
  name: string; // full name, read by screen readers
}

// Top bar: brand + navigation (collapses into a menu on phones)
@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive], // routerLink and routerLinkActive in the template
  templateUrl: './header.html',
  styleUrl: './header.scss',
  host: {
    '(document:keydown.escape)': 'closeMenu()', // Esc closes the phone menu
  },
})
export class Header {
  // Is the phone menu open? (signal = value the template reacts to)
  protected readonly menuOpen = signal(false);

  // Languages in the switch. Only the look for now; translation comes later.
  protected readonly languages: Language[] = [
    { code: 'en', short: 'EN', name: 'English' },
    { code: 'mk', short: 'MK', name: 'Македонски' },
    { code: 'sq', short: 'AL', name: 'Shqip' },
  ];

  // The chosen language (English for now)
  protected readonly language = signal<Language['code']>('en');

  // Navigation links, shown in this order
  protected readonly links: NavLink[] = [
    { path: '/desk', label: 'Front desk' },
    { path: '/members', label: 'Members' },
    { path: '/me', label: 'My card' },
    { path: '/busy', label: 'How busy' },
    { path: '/stats', label: 'Stats' },
    { path: '/login', label: 'Log in' },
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
