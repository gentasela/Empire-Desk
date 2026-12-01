import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

// Placeholder page: How busy is the gym (real content comes in a later step)
@Component({
  selector: 'app-busy-page',
  imports: [TranslatePipe], // the translate pipe in the template
  host: { class: 'page' }, // normal page width (see styles.scss)
  template: `<h1>{{ 'pages.busy' | translate }}</h1>`,
})
export class BusyPage {}
