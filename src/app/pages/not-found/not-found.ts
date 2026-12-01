import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

// Shown for any address that doesn't match a route
@Component({
  selector: 'app-not-found-page',
  host: { class: 'page' }, // normal page width (see styles.scss)
  imports: [RouterLink, TranslatePipe],
  template: `
    <h1>{{ 'notFound.title' | translate }}</h1>
    <p>{{ 'notFound.text' | translate }}</p>
    <a routerLink="/">{{ 'notFound.home' | translate }}</a>
  `,
})
export class NotFoundPage {}
