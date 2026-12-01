import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTestTranslations } from '../../testing/translations';
import { Header } from '../layout/header/header';
import { LanguageService } from './language.service';

describe('LanguageService', () => {
  beforeEach(() => {
    localStorage.clear(); // every test starts with nothing saved
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideTestTranslations()],
    });
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks(); // undo the fake browser languages
  });

  it('switching to MK translates the page and sets <html lang>', async () => {
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('nav')?.textContent).toContain('How busy'); // English first

    // Click the "MK" button
    const mkButton = Array.from(el.querySelectorAll('.lang-button')).find((b) =>
      b.textContent?.includes('MK'),
    ) as HTMLButtonElement;
    mkButton.click();
    await fixture.whenStable();

    expect(el.querySelector('nav')?.textContent).toContain('Колку е полно'); // now Macedonian
    expect(document.documentElement.lang).toBe('mk');
    expect(mkButton.getAttribute('aria-pressed')).toBe('true'); // marked as chosen
  });

  it('saves the choice and restores it next time', () => {
    TestBed.inject(LanguageService).use('mk'); // user picks Macedonian
    expect(localStorage.getItem('empire-desk.language')).toBe('mk');

    // "Next visit": a brand-new service reads the saved choice
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideTestTranslations()] });
    expect(TestBed.inject(LanguageService).language()).toBe('mk');
  });

  it('falls back to Albanian for an unknown saved value', () => {
    localStorage.setItem('empire-desk.language', 'de'); // not one of ours
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR']); // browser not supported either

    expect(TestBed.inject(LanguageService).language()).toBe('sq');
  });

  it('still works when localStorage is blocked (private mode)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([]);

    const service = TestBed.inject(LanguageService);
    expect(service.language()).toBe('sq'); // no crash, default language
    expect(() => service.use('en')).not.toThrow(); // saving fails silently
    expect(service.language()).toBe('en');
  });
});
