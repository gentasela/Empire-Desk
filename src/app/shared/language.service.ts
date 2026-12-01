import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';
import { Language, pickStartLanguage } from '../logic/language';

// Where the chosen language is saved in the browser
const STORAGE_KEY = 'empire-desk.language';

// Read the saved language. localStorage can throw (e.g. private mode), so try/catch.
function readSavedLanguage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // can't read: behave as if nothing was saved
  }
}

// Save the chosen language; if saving fails the app still works, it just won't remember
function saveLanguage(language: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // ignore: remembering the language is nice to have, not required
  }
}

// Knows the current language and switches it for the whole app
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly translate = inject(TranslateService); // ngx-translate: loads the JSON files
  private readonly document = inject(DOCUMENT); // the page, to set <html lang>

  // Current language as a signal; starts with saved → browser → Albanian
  private readonly current = signal<Language>(
    pickStartLanguage(readSavedLanguage(), navigator.languages ?? []),
  );

  // Read-only for components: they can read it, but must call use() to change it
  readonly language = this.current.asReadonly();

  // Called once when the app starts (see app.config.ts).
  // Returns the loading of the translation file, so the app waits for it
  // and never shows untranslated keys.
  init(): Observable<unknown> {
    return this.apply(this.current());
  }

  // The user picked a language in the header
  use(language: Language): void {
    this.current.set(language); // buttons update (aria-pressed)
    saveLanguage(language); // remember it for next time
    this.apply(language).subscribe(); // load the file and translate the page
  }

  // Tell screen readers and the browser the page language, and load the texts
  private apply(language: Language): Observable<unknown> {
    this.document.documentElement.lang = language; // <html lang="mk">
    return this.translate.use(language);
  }
}
