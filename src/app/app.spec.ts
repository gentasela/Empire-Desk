import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTestTranslations } from '../testing/translations';
import { App } from './app';

describe('App shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        provideTestTranslations(), // real texts
        provideHttpClient(), // the header's AuthService needs HttpClient...
        provideHttpClientTesting(), // ...but no real server
      ],
    }).compileComponents();
  });

  it('renders the brand, navigation, main and footer', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('header')?.textContent).toContain('Empire Gym'); // brand
    expect(el.querySelector('nav[aria-label="Main"]')).toBeTruthy(); // navigation
    expect(el.querySelector('main#main')).toBeTruthy(); // main content area
    expect(el.querySelector('footer')).toBeTruthy(); // footer
  });

  it('has a skip link that moves focus to main', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    document.body.appendChild(fixture.nativeElement); // focus only works in the page

    const skip = fixture.nativeElement.querySelector('.skip-link') as HTMLAnchorElement;
    skip.click();

    expect(document.activeElement?.id).toBe('main');
    fixture.nativeElement.remove(); // clean up
  });
});
