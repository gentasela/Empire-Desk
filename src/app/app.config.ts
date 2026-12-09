import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, TitleStrategy, withComponentInputBinding } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { routes } from './app.routes';
import { authInterceptor } from './shared/auth.interceptor';
import { LanguageService } from './shared/language.service';
import { TranslatedTitleStrategy } from './shared/translated-title.strategy';
import { wakeUpInterceptor } from './shared/wake-up.interceptor';

// App-wide settings, used once in main.ts when the app starts
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(), // log errors that nobody caught
    // withComponentInputBinding: route params like ":id" go straight into input()s
    provideRouter(routes, withComponentInputBinding()),
    // Browser tab titles are translation keys: translate them (see the strategy file)
    { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
    // HttpClient: talks to the backend API and downloads the translation files.
    // authInterceptor adds the login token to API calls (see its file).
    // wakeUpInterceptor notices slow answers from the sleeping server (see its file).
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, wakeUpInterceptor])),
    // Translations: loads public/i18n/<language>.json, e.g. /i18n/sq.json
    provideTranslateService({
      loader: provideTranslateHttpLoader({ prefix: '/i18n/', suffix: '.json' }),
    }),
    // Before showing the app: pick the language and wait for its file
    provideAppInitializer(() => inject(LanguageService).init()),
  ],
};
