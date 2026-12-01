// Test helper (not part of the app): gives tests the REAL translation files,
// without downloading them over HTTP.
import { provideTranslateService, TranslateLoader, TranslationObject } from '@ngx-translate/core';
import { Observable, of } from 'rxjs';
import en from '../../public/i18n/en.json';
import mk from '../../public/i18n/mk.json';
import sq from '../../public/i18n/sq.json';

// All three files, by language code
export const TRANSLATIONS: Record<string, TranslationObject> = { en, mk, sq };

// Loader that returns the files directly (no HTTP)
class FileLoader implements TranslateLoader {
  getTranslation(language: string): Observable<TranslationObject> {
    return of(TRANSLATIONS[language]);
  }
}

// Use in TestBed providers. Tests run in English unless they switch.
export function provideTestTranslations() {
  return provideTranslateService({ loader: FileLoader, lang: 'en' });
}
