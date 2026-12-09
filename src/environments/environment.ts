// Settings for the PRODUCTION build (what Netlify puts online).
// During `ng serve`, Angular swaps this file for environment.development.ts
// (see "fileReplacements" in angular.json).
// Everything here ends up in the browser, so it's public: never put secrets here.
export const environment = {
  // My Spring Boot API on Render (free plan: it sleeps, see WakeUpService)
  apiUrl: 'https://empire-desk-api.onrender.com',
};
