import { TRANSLATIONS } from '../testing/translations';

// Turn nested JSON into a flat list: { a: { b: 'x' } } → { 'a.b': 'x' }
function flatten(node: object, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === 'string') {
      result[prefix + key] = value;
    } else {
      Object.assign(result, flatten(value, prefix + key + '.')); // go one level deeper
    }
  }
  return result;
}

// The {{params}} used in a text, e.g. "Step {{n}}" → ['n']
function params(text: string): string[] {
  return [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1]).sort();
}

describe('Translation files', () => {
  const en = flatten(TRANSLATIONS['en']);
  const englishKeys = Object.keys(en).sort();

  for (const language of ['sq', 'mk']) {
    const other = flatten(TRANSLATIONS[language]);

    it(`${language}.json has exactly the same keys as en.json`, () => {
      expect(Object.keys(other).sort()).toEqual(englishKeys);
    });

    it(`${language}.json has no empty texts and the same {{params}}`, () => {
      for (const key of englishKeys) {
        expect(other[key]?.trim(), key).toBeTruthy(); // not empty
        expect(params(other[key] ?? ''), key).toEqual(params(en[key])); // same placeholders
      }
    });
  }
});
