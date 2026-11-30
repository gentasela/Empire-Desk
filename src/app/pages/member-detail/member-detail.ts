import { Component, input } from '@angular/core';

// Placeholder page for one member (real content comes in a later step)
@Component({
  selector: 'app-member-detail-page',
  host: { class: 'page' }, // normal page width (see styles.scss)
  template: `<h1>Member #{{ id() }}</h1>`,
})
export class MemberDetailPage {
  // The ":id" from the address /members/:id.
  // The router fills this in for us (withComponentInputBinding in app.config.ts).
  readonly id = input.required<string>();
}
