import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { provideTestTranslations } from '../../../../testing/translations';
import { BusyCard } from './busy-card';

const BUSY_URL = `${environment.apiUrl}/api/busy`;

describe('BusyCard', () => {
  let fixture: ComponentFixture<BusyCard>;
  let el: HTMLElement;
  let backend: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [BusyCard],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestTranslations(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BusyCard);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    backend.verify();
  });

  // The answer, with only "now" mattering here
  async function flush(now: object): Promise<void> {
    backend.expectOne(BUSY_URL).flush({ now, forecast: {}, weeksUsed: 0, hours: {} });
    await fixture.whenStable();
  }

  const text = () => el.querySelector('a')?.textContent?.replace(/\s+/g, ' ').trim();

  it('is one link to /busy', () => {
    expect(el.querySelectorAll('a').length).toBe(1);
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/busy');
    backend.expectOne(BUSY_URL); // (the card asked; not answered in this test)
  });

  it('shows "Checking…" while loading', () => {
    expect(text()).toContain('Checking…');
    backend.expectOne(BUSY_URL); // still waiting for the answer
  });

  it('shows the people inside and the level', async () => {
    await flush({ inside: 12, capacity: 40, open: true, updatedAt: '2026-12-02T13:05:00Z' });
    expect(text()).toContain('12 people inside · Normal'); // (text() turns every space into a normal one)
    expect(el.querySelector('.level-NORMAL')).toBeTruthy();
  });

  it('says when it is closed', async () => {
    await flush({ inside: 0, capacity: 40, open: false, updatedAt: '2026-12-02T21:30:00Z' });
    expect(text()).toContain('Closed now');
  });

  it('still links to /busy when the numbers cannot load', async () => {
    backend.expectOne(BUSY_URL).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(text()).toContain('See how busy it is');
  });
});
