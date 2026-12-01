import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { routes } from './app.routes';
import { LanguageService } from './shared/language.service';

// App-wide settings, used once in main.ts when the app starts
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(), // log errors that nobody caught
    // withComponentInputBinding: route params like ":id" go straight into input()s
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch()), // needed to download the translation files
    // Translations: loads public/i18n/<language>.json, e.g. /i18n/sq.json
    provideTranslateService({
      loader: provideTranslateHttpLoader({ prefix: '/i18n/', suffix: '.json' }),
    }),
    // Before showing the app: pick the language and wait for its file
    provideAppInitializer(() => inject(LanguageService).init()),
  ],
};
