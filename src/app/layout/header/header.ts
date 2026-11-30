import { Component, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

// One link in the navigation
interface NavLink {
  path: string; // where the link goes
  label: string; // text the user sees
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
