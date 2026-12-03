import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../environments/environment';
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

  it('shows the demo label in the footer only in demo mode', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const backend = TestBed.inject(HttpTestingController);
    const info = backend.expectOne(`${environment.apiUrl}/api/info`); // asked once at the start
    expect(el.querySelector('footer .demo-label')).toBeNull(); // not before the answer

    info.flush({ demoMode: true });
    await fixture.whenStable();
    expect(el.querySelector('footer .demo-label')?.textContent).toContain(
      'Demo: all people and numbers are invented.',
    );
  });

  it('shows no demo label in normal mode', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    TestBed.inject(HttpTestingController)
      .expectOne(`${environment.apiUrl}/api/info`)
      .flush({ demoMode: false });
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.demo-label')).toBeNull();
  });
});
