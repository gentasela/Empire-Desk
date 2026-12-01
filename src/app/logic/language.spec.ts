import { pickStartLanguage } from './language';

describe('pickStartLanguage', () => {
  it('uses the saved language first', () => {
    expect(pickStartLanguage('mk', ['en-US'])).toBe('mk');
  });

  it('uses the browser language when nothing is saved', () => {
    expect(pickStartLanguage(null, ['mk-MK', 'en'])).toBe('mk');
  });

  it('skips browser languages we do not support', () => {
    expect(pickStartLanguage(null, ['de-DE', 'en-GB'])).toBe('en');
  });

  it('ignores an unknown saved value', () => {
    expect(pickStartLanguage('de', ['sq-AL'])).toBe('sq');
  });

  it('falls back to Albanian when nothing fits', () => {
    expect(pickStartLanguage('xx', ['fr-FR'])).toBe('sq');
    expect(pickStartLanguage(null, [])).toBe('sq');
  });
});
