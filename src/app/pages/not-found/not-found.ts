import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

// Shown for any address that doesn't match a route
@Component({
  selector: 'app-not-found-page',
  host: { class: 'page' }, // normal page width (see styles.scss)
  imports: [RouterLink],
  template: `
    <h1>Page not found</h1>
    <p>This address doesn't exist.</p>
    <a routerLink="/">Go to the start page</a>
  `,
})
export class NotFoundPage {}
