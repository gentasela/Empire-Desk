import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';

describe('App routes', () => {
  beforeEach(() => {
    // Use the REAL routes, configured the same way as in app.config.ts
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
  });

  // Helper: go to an address and return the page's HTML
  async function visit(url: string): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create(); // a mini app with a router outlet
    await harness.navigateByUrl(url); // navigate and wait for the lazy page to load
    return harness.routeNativeElement as HTMLElement;
  }

  it('shows the member page with the id from the address', async () => {
    const el = await visit('/members/5');
    expect(el.querySelector('h1')?.textContent).toContain('Member #5');
  });

  it('shows the not-found page for an unknown address', async () => {
    const el = await visit('/this-does-not-exist');
    expect(el.querySelector('h1')?.textContent).toContain('Page not found');
  });

  it('shows the landing page on "/" (no redirect to /login)', async () => {
    const el = await visit('/');
    expect(el.querySelector('h1 img')?.getAttribute('alt')).toBe('Empire Gym');
  });
});
