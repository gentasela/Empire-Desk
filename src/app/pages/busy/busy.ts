import { Component } from '@angular/core';

// Placeholder page: How busy is the gym (real content comes in a later step)
@Component({
  selector: 'app-busy-page',
  host: { class: 'page' }, // normal page width (see styles.scss)
  template: `<h1>How busy is the gym</h1>`,
})
export class BusyPage {}
