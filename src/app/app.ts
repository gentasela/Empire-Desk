import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Header } from './layout/header/header';

// Root component: the frame (shell) around every page
@Component({
  imports: [RouterOutlet, Header, TranslatePipe], // used in the template
  selector: 'app-root', // matches <app-root> in index.html
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  // Skip link: move keyboard focus into <main>.
  // We don't let the browser follow href="#main", because with
  // <base href="/"> it would go to "/#main" and leave the current page.
  protected skipToMain(event: Event): void {
    event.preventDefault(); // stop the normal link jump
    document.getElementById('main')?.focus(); // focus the main area
  }
}
