import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { loginAs } from '../../../testing/auth';
import { provideTestTranslations } from '../../../testing/translations';
import { Header } from './header';

describe('Header', () => {
  beforeEach(async () => {
    localStorage.clear(); // start logged out
    await TestBed.configureTestingModule({
      imports: [Header],
      providers: [
        provideRouter([]),
        provideTestTranslations(), // real texts
        provideHttpClient(), // AuthService needs HttpClient...
        provideHttpClientTesting(), // ...but no real server
      ],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals(); // remove the fake ResizeObserver
  });

  // The texts of the visible navigation links
  function linkTexts(el: HTMLElement): string[] {
    return Array.from(el.querySelectorAll('nav a')).map((a) => a.textContent!.trim());
  }

  // Small helper: build the header and return its HTML element
  async function render(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable(); // wait until the template is drawn
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the brand', async () => {
    const el = await render();
    expect(el.querySelector('.brand')?.textContent).toContain('Empire Gym');
  });

  it('shows the logo as decoration (empty alt)', async () => {
    const el = await render();
    const logo = el.querySelector('.brand img');
    expect(logo?.getAttribute('src')).toBe('empire-logo-mark.png'); // the right file
    expect(logo?.getAttribute('alt')).toBe(''); // screen readers skip it
  });

  it('shows only public links and "Log in" when logged out', async () => {
    const el = await render();
    expect(el.querySelector('nav[aria-label="Main"]')).toBeTruthy(); // the nav exists
    expect(linkTexts(el)).toEqual(['How busy', 'Log in']);
  });

  it('shows the OWNER links and the account circle when logged in', async () => {
    loginAs('OWNER', 'owner@empire-desk.test');
    const el = await render();

    expect(linkTexts(el)).toEqual(['Front desk', 'Members', 'How busy', 'Stats', 'Reminders']); // no "My card", no "Log in"
    const circle = el.querySelector('.account-button') as HTMLButtonElement;
    expect(circle.querySelector('[aria-hidden="true"]')?.textContent).toBe('O'); // the letters
    expect(circle.querySelector('.visually-hidden')?.textContent).toBe(
      'Account: owner@empire-desk.test',
    );
    expect(circle.getAttribute('aria-haspopup')).toBe('menu');
    expect(circle.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('[role="menu"]')).toBeNull(); // closed at first
    expect(el.querySelector('.lang')).toBeNull(); // the languages are in the account menu now
  });

  it('shows only "My card" and "How busy" to a MEMBER', async () => {
    loginAs('MEMBER');
    const el = await render();
    expect(linkTexts(el)).toEqual(['My card', 'How busy']);
  });

  it('logs out with "Log out" in the account menu', async () => {
    loginAs('DESK');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();

    (fixture.nativeElement.querySelector('.account-button') as HTMLButtonElement).click(); // open
    await fixture.whenStable();
    (fixture.nativeElement.querySelector('.logout') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(linkTexts(fixture.nativeElement)).toEqual(['How busy', 'Log in']); // logged out again
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('has a language switch in the order AL, MK, EN when logged out', async () => {
    const el = await render();
    const buttons = Array.from(el.querySelectorAll('[aria-label="Language"] button'));
    // Only the visible short name (the hidden full name comes after it)
    const shortNames = buttons.map((b) => b.textContent?.trim().slice(0, 2));
    expect(shortNames).toEqual(['AL', 'MK', 'EN']);
  });

  it('marks the current language (English in tests) with aria-pressed', async () => {
    const el = await render();
    const buttons = el.querySelectorAll('[aria-label="Language"] button');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false'); // AL
    expect(buttons[1].getAttribute('aria-pressed')).toBe('false'); // MK
    expect(buttons[2].getAttribute('aria-pressed')).toBe('true'); // EN: chosen
  });

  it('opens and closes the menu with aria-expanded', async () => {
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('.menu-button') as HTMLButtonElement;

    expect(button.getAttribute('aria-expanded')).toBe('false'); // closed at start

    button.click(); // open
    await fixture.whenStable();
    expect(button.getAttribute('aria-expanded')).toBe('true');

    button.click(); // close again
    await fixture.whenStable();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  // ---- The account menu ----

  // Logged in as OWNER, with the header drawn; returns the fixture and its element
  async function renderLoggedIn() {
    loginAs('OWNER', 'owner@empire-desk.test');
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const circle = el.querySelector('.account-button') as HTMLButtonElement;
    // A key on whatever has the focus, then let Angular draw
    const press = async (key: string) => {
      (document.activeElement ?? el).dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true }),
      );
      await fixture.whenStable();
    };
    const focused = () => document.activeElement?.textContent?.replace(/\s+/g, ' ').trim();
    return { fixture, el, circle, press, focused };
  }

  it('opens a menu with the email, the languages and Log out', async () => {
    const { fixture, el, circle } = await renderLoggedIn();
    circle.click();
    await fixture.whenStable();

    const menu = el.querySelector('[role="menu"]') as HTMLElement;
    expect(circle.getAttribute('aria-expanded')).toBe('true');
    expect(menu.getAttribute('aria-labelledby')).toBe('account-email');
    expect(el.querySelector('#account-email')?.textContent).toContain('owner@empire-desk.test');
    const items = [...menu.querySelectorAll('[role^="menuitem"]')];
    expect(items.map((i) => i.getAttribute('role'))).toEqual([
      'menuitemradio',
      'menuitemradio',
      'menuitemradio',
      'menuitem',
    ]);
    expect(items.map((i) => i.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'true',
      null,
    ]); // EN chosen
    expect(items[3].textContent).toContain('Log out');
    expect(document.activeElement).toBe(items[0]); // the focus moved into the menu
  });

  it('moves with the arrow keys, Home and End', async () => {
    const { fixture, circle, press, focused } = await renderLoggedIn();
    circle.focus();
    circle.click();
    await fixture.whenStable();
    expect(focused()).toContain('AL');

    await press('ArrowDown');
    expect(focused()).toContain('MK');
    await press('End');
    expect(focused()).toBe('Log out');
    await press('ArrowDown'); // wraps around
    expect(focused()).toContain('AL');
    await press('ArrowUp'); // wraps the other way
    expect(focused()).toBe('Log out');
    await press('Home');
    expect(focused()).toContain('AL');
  });

  it('Escape closes the menu and gives the focus back to the circle', async () => {
    const { fixture, el, circle, press } = await renderLoggedIn();
    circle.click();
    await fixture.whenStable();
    await press('Escape');
    expect(el.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(circle);
  });

  it('↓ / ↑ on the closed circle open the menu on the first / last item', async () => {
    const { el, circle, press, focused } = await renderLoggedIn();
    circle.focus();
    await press('ArrowUp');
    expect(el.querySelector('[role="menu"]')).toBeTruthy();
    expect(focused()).toBe('Log out');
    await press('Escape');
    await press('ArrowDown');
    expect(focused()).toContain('AL');
  });

  it('changes the language from the menu, then closes it', async () => {
    const { fixture, el, circle } = await renderLoggedIn();
    circle.click();
    await fixture.whenStable();
    (el.querySelectorAll('[role="menuitemradio"]')[1] as HTMLButtonElement).click(); // MK
    await fixture.whenStable();
    expect(el.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(circle);
    expect(linkTexts(el)).toContain('Статистика'); // Macedonian now
  });

  it('closes when clicking outside, and when Tab leaves it', async () => {
    const { fixture, el, circle, press } = await renderLoggedIn();
    circle.click();
    await fixture.whenStable();
    document.body.click(); // outside
    await fixture.whenStable();
    expect(el.querySelector('[role="menu"]')).toBeNull();

    circle.click();
    await fixture.whenStable();
    await press('Tab');
    expect(el.querySelector('[role="menu"]')).toBeNull();
  });

  // ---- One row or the "Menu" button (measured) ----

  // A ResizeObserver the test can trigger by hand (jsdom has no layout and no ResizeObserver)
  class FakeResizeObserver {
    static last: FakeResizeObserver | null = null;
    constructor(readonly callback: () => void) {
      FakeResizeObserver.last = this;
    }
    observe(): void {}
    disconnect(): void {}
  }

  // Give elements a width (jsdom measures everything as 0)
  function setWidth(element: Element, width: number): void {
    element.getBoundingClientRect = () => ({ width }) as DOMRect;
  }

  it("shows the links in one row when they fit, and the Menu button when they don't", async () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    loginAs('OWNER', 'owner@empire-desk.test');
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const bar = el.querySelector('.header') as HTMLElement;

    // A 1000 px bar: brand 260 + links 600 + circle 40 + gaps → fits
    Object.defineProperty(bar, 'clientWidth', { configurable: true, value: 1000 });
    setWidth(el.querySelector('.brand')!, 260);
    setWidth(el.querySelector('.measure')!, 600);
    setWidth(el.querySelector('.account')!, 40);
    FakeResizeObserver.last!.callback();
    await fixture.whenStable();
    expect(bar.classList).not.toContain('compact');

    // Another language makes the links longer → the Menu button
    setWidth(el.querySelector('.measure')!, 760);
    FakeResizeObserver.last!.callback();
    await fixture.whenStable();
    expect(bar.classList).toContain('compact');

    // The window gets wider → one row again
    Object.defineProperty(bar, 'clientWidth', { configurable: true, value: 1400 });
    FakeResizeObserver.last!.callback();
    await fixture.whenStable();
    expect(bar.classList).not.toContain('compact');
  });

  it('measures a hidden copy of the links that nobody can see, hear or reach', async () => {
    loginAs('OWNER');
    const el = await render();
    const copy = el.querySelector('.measure-box') as HTMLElement;
    expect(copy.getAttribute('aria-hidden')).toBe('true');
    expect(copy.querySelectorAll('a, button').length).toBe(0); // nothing focusable
    expect([...copy.querySelectorAll('.measure-link')].map((s) => s.textContent?.trim())).toEqual(
      linkTexts(el),
    );
  });
});
