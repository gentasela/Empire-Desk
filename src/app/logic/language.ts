// The languages the app supports (official codes: Albanian is "sq", not "al")
export type Language = 'sq' | 'mk' | 'en';

// All supported languages, for checking a value
export const LANGUAGES: readonly Language[] = ['sq', 'mk', 'en'];

// Used when nothing else fits: most members speak Albanian
export const DEFAULT_LANGUAGE: Language = 'sq';

// Is this value one of our languages? (e.g. something read from localStorage)
export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language);
}

// Decide the starting language:
// 1. the language the user chose before (saved), if it's valid
// 2. otherwise the first browser language we support ("mk-MK" counts as "mk")
// 3. otherwise Albanian
export function pickStartLanguage(
  saved: string | null,
  browserLanguages: readonly string[],
): Language {
  if (isLanguage(saved)) return saved; // 1

  for (const browserLanguage of browserLanguages) {
    const short = browserLanguage.toLowerCase().split('-')[0]; // "mk-MK" → "mk"
    if (isLanguage(short)) return short; // 2
  }

  return DEFAULT_LANGUAGE; // 3
}
