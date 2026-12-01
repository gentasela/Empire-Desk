// Settings for the PRODUCTION build (what Netlify puts online).
// During `ng serve`, Angular swaps this file for environment.development.ts
// (see "fileReplacements" in angular.json).
// Everything here ends up in the browser, so it's public: never put secrets here.
export const environment = {
  // Placeholder: the backend isn't online yet. ".invalid" is a reserved ending
  // that never exists, so calls fail cleanly ("can't reach the server").
  // Replace it with the real address when the backend is deployed.
  apiUrl: 'https://api.empire-desk.invalid',
};
