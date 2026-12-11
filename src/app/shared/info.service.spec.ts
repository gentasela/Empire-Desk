import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { InfoService } from './info.service';

const INFO_URL = `${environment.apiUrl}/api/info`;

describe('InfoService', () => {
  let service: InfoService;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(InfoService);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('is not a demo until the backend says so', () => {
    expect(service.demoMode()).toBe(false);
    service.load();
    backend.expectOne(INFO_URL).flush({ demoMode: true });
    expect(service.demoMode()).toBe(true);
  });

  it('only a real true counts', () => {
    service.load();
    backend.expectOne(INFO_URL).flush({ demoMode: 'yes' });
    expect(service.demoMode()).toBe(false);
  });

  it('is not a demo when the backend cannot be reached', () => {
    service.load();
    backend.expectOne(INFO_URL).error(new ProgressEvent('error'));
    expect(service.demoMode()).toBe(false);
  });

  it('keeps the price list (checked) for the membership forms', () => {
    expect(service.prices()).toEqual({}); // nothing until the answer comes
    service.load();
    backend
      .expectOne(INFO_URL)
      .flush({ demoMode: false, prices: { MONTH_1: 1500, MONTHS_6: 7500, X: 1 } });
    expect(service.prices()).toEqual({ MONTH_1: 1500, MONTHS_6: 7500 });
  });

  it('has no prices when the backend cannot be reached', () => {
    service.load();
    backend.expectOne(INFO_URL).error(new ProgressEvent('error'));
    expect(service.prices()).toEqual({});
  });

  it('asks only once', () => {
    service.load();
    service.load();
    backend.expectOne(INFO_URL).flush({ demoMode: false });
  });
});
