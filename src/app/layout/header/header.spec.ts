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

  afterEach(() => localStorage.clear());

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

  it('shows the OWNER links, the email and "Log out" when logged in', async () => {
    loginAs('OWNER', 'owner@empire-desk.test');
    const el = await render();

    expect(linkTexts(el)).toEqual(['Front desk', 'Members', 'How busy', 'Stats', 'Reminders']); // no "My card", no "Log in"
    expect(el.querySelector('.account-email')?.textContent).toContain('owner@empire-desk.test');
    expect(el.querySelector('.logout')?.textContent).toContain('Log out');
  });

  it('shows only "My card" and "How busy" to a MEMBER', async () => {
    loginAs('MEMBER');
    const el = await render();
    expect(linkTexts(el)).toEqual(['My card', 'How busy']);
  });

  it('logs out with the "Log out" button', async () => {
    loginAs('DESK');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();

    (fixture.nativeElement.querySelector('.logout') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(linkTexts(fixture.nativeElement)).toEqual(['How busy', 'Log in']); // logged out again
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('has a language switch in the order AL, MK, EN', async () => {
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
});
