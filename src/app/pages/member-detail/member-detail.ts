import { Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

// Placeholder page for one member (real content comes in a later step)
@Component({
  selector: 'app-member-detail-page',
  imports: [TranslatePipe], // the translate pipe in the template
  host: { class: 'page' }, // normal page width (see styles.scss)
  // {{id}} in the translation is filled with the id from the address
  template: `<h1>{{ 'pages.member' | translate: { id: id() } }}</h1>`,
})
export class MemberDetailPage {
  // The ":id" from the address /members/:id.
  // The router fills this in for us (withComponentInputBinding in app.config.ts).
  readonly id = input.required<string>();
}
