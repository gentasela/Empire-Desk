import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

// Root component: the frame around every page
@Component({
  imports: [RouterOutlet], // lets the template use <router-outlet>
  selector: 'app-root', // matches <app-root> in index.html
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {}
