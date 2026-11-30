import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';

// App-wide settings, used once in main.ts when the app starts
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(), // log errors that nobody caught
    // withComponentInputBinding: route params like ":id" go straight into input()s
    provideRouter(routes, withComponentInputBinding()),
  ],
};
