import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LandingPage } from './landing';

describe('LandingPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LandingPage],
      providers: [provideRouter([])], // routerLink needs a router
    }).compileComponents();
  });

  afterEach(() => {
    vi.unstubAllGlobals(); // remove fakes after each test
  });

  // Helper: build the page and return its HTML
  async function render(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(LandingPage);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the big logo as the page title', async () => {
    const el = await render();
    const logo = el.querySelector('h1 img');
    expect(logo?.getAttribute('src')).toBe('empire-logo.png');
    expect(logo?.getAttribute('alt')).toBe('Empire Gym');
  });

  it('shows the main headings', async () => {
    const el = await render();
    // All h2 texts in one string, spaces cleaned up
    const headings = Array.from(el.querySelectorAll('h2'))
      .map((h) => h.textContent?.replace(/\s+/g, ' ').trim())
      .join(' | ');

    expect(headings).toContain('Iron.');
    expect(headings).toContain('Sweat.');
    expect(headings).toContain('Discipline.');
    expect(headings).toContain('How it works');
    expect(headings).toContain('See how busy Empire is before you leave home');
    expect(headings).toContain('Ready to train?');
  });

  it('shows the label and the sentence under the big words', async () => {
    const el = await render();
    expect(el.querySelector('.statement .label')?.textContent).toContain('Empire Gym · Debar');
    expect(el.querySelector('.statement-sub')?.textContent).toContain('A real weights gym in Debar.');
  });

  it('has buttons that link to /login, /busy and /me', async () => {
    const el = await render();
    // routerLink turns into a normal href on <a>
    const links = Array.from(el.querySelectorAll('a.button')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(expect.arrayContaining(['/login', '/busy', '/me']));
  });

  it('shows the real address and opening hours', async () => {
    const el = await render();
    // All text of the info list, with spaces cleaned up
    const info = el.querySelector('.info')?.textContent?.replace(/\s+/g, ' ');

    expect(info).toContain('Debar, North Macedonia');
    expect(info).toContain('Monday – Saturday 10:00–22:00');
    expect(info).toContain('Sunday 18:30–22:00');
  });

  it('links to Google Maps in a new tab, safely and with a screen reader hint', async () => {
    const el = await render();
    const link = el.querySelector('a.map-link') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Empire+Gym+Debar',
    );
    expect(link.getAttribute('target')).toBe('_blank'); // new tab
    expect(link.getAttribute('rel')).toContain('noopener'); // new tab can't control our page
    expect(link.querySelector('.visually-hidden')?.textContent).toContain('(opens in a new tab)');
  });

  it('with reduced motion, every reveal element is visible right away', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true })); // "user wants less motion"
    const el = await render();

    const revealed = el.querySelectorAll('.reveal');
    expect(revealed.length).toBeGreaterThan(0); // there are reveal elements
    revealed.forEach((item) => expect(item.classList).toContain('visible')); // all shown
  });
});
