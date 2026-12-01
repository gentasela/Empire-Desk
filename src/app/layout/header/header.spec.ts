import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTestTranslations } from '../../../testing/translations';
import { Header } from './header';

describe('Header', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Header],
      providers: [provideRouter([]), provideTestTranslations()], // router + real texts
    }).compileComponents();
  });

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

  it('shows the main navigation with links', async () => {
    const el = await render();
    const nav = el.querySelector('nav[aria-label="Main"]');
    expect(nav).toBeTruthy(); // the nav exists
    expect(nav?.querySelectorAll('a').length).toBe(6); // all 6 links
  });

  it('has a language switch with EN chosen', async () => {
    const el = await render();
    const buttons = el.querySelectorAll('[aria-label="Language"] button');
    expect(buttons.length).toBe(3); // EN, MK, AL
    expect(buttons[0].textContent).toContain('EN');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true'); // chosen
    expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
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
