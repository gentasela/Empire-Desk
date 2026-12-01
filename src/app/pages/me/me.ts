import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

// Placeholder page: My card (real content comes in a later step)
@Component({
  selector: 'app-me-page',
  imports: [TranslatePipe], // the translate pipe in the template
  host: { class: 'page' }, // normal page width (see styles.scss)
  template: `<h1>{{ 'pages.me' | translate }}</h1>`,
})
export class MyCardPage {}
