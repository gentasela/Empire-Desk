import { Component } from '@angular/core';

// Placeholder page: My card (real content comes in a later step)
@Component({
  selector: 'app-me-page',
  host: { class: 'page' }, // normal page width (see styles.scss)
  template: `<h1>My card</h1>`,
})
export class MyCardPage {}
