import { effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';

// The router normally puts a route's "title" straight into the browser tab.
// Our routes have translation KEYS as titles (e.g. 'titles.login'), so this
// strategy translates the key first, and updates the tab when the language changes.
@Injectable()
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title); // Angular's helper to set the tab text
  private readonly translate = inject(TranslateService);

  // Key of the current page's title; changes on every navigation
  private readonly titleKey = signal('titles.home');

  // The translated page name: a signal that updates when the key OR the language changes
  private readonly pageName = this.translate.translate(() => this.titleKey());

  constructor() {
    super();
    // Runs again whenever pageName changes, and writes the tab text
    effect(() => this.title.setTitle(`${this.pageName()} · Empire Desk`));
  }

  // The router calls this after each navigation
  override updateTitle(snapshot: RouterStateSnapshot): void {
    const key = this.buildTitle(snapshot); // the "title" of the deepest active route
    if (key) this.titleKey.set(key);
  }
}
