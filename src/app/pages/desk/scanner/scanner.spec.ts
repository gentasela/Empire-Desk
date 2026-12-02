import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FakeCamera, provideFakeCamera } from '../../../../testing/camera';
import { provideTestTranslations } from '../../../../testing/translations';
import { Scanner, SCAN_EVERY_MS } from './scanner';

describe('Scanner', () => {
  let fixture: ComponentFixture<Scanner>;
  let el: HTMLElement;
  let camera: FakeCamera;
  let codes: string[]; // what (scanned) sent to the desk page

  // Only the scan loop's timer is fake; Angular's drawing keeps working
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    camera = new FakeCamera();
    TestBed.configureTestingModule({
      imports: [Scanner],
      providers: [provideTestTranslations(), provideFakeCamera(camera)],
    });
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    setVisibility('visible');
  });

  // Create the scanner and let it start (afterNextRender + the fake camera's promise)
  async function render(): Promise<void> {
    fixture = TestBed.createComponent(Scanner);
    el = fixture.nativeElement;
    codes = [];
    fixture.componentInstance.scanned.subscribe((code) => codes.push(code));
    // jsdom videos never get a picture: pretend this one has one (readyState 2+)
    const video = el.querySelector('video') as HTMLVideoElement;
    Object.defineProperty(video, 'readyState', { configurable: true, value: 4 });
    await settle();
  }

  // Run waiting promises and timers, then draw
  async function settle(ms = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  }

  function setVisibility(state: 'visible' | 'hidden'): void {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
  }

  const alert = () => el.querySelector('[role="alert"]')?.textContent ?? '';

  it('says it is asking for the camera while the browser asks', async () => {
    camera.start.mockReturnValue(new Promise(() => {})); // the user hasn't answered yet
    await render();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Starting the camera');
  });

  it('shows the camera and the aiming hint when it runs', async () => {
    await render();
    expect(camera.start).toHaveBeenCalledTimes(1);
    expect(el.querySelector('video')?.classList).toContain('on');
    expect(el.textContent).toContain('Hold the QR code inside the gold corners.');
  });

  it('reports every code it finds, again and again (the desk page filters)', async () => {
    camera.detect.mockResolvedValue(['ED1.12.1.abc']);
    await render();
    await settle(SCAN_EVERY_MS);
    expect(codes.length).toBeGreaterThanOrEqual(2);
    expect(codes.every((code) => code === 'ED1.12.1.abc')).toBe(true);
  });

  it('explains how to allow a blocked camera, and can try again', async () => {
    camera.start.mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
    await render();
    expect(alert()).toContain('The camera is blocked.');
    expect(alert()).toContain('allow the camera for this site');

    (el.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    await settle();
    expect(camera.start).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[role="alert"]')).toBeNull(); // running now
  });

  it('says when there is no camera', async () => {
    camera.start.mockRejectedValueOnce(new DOMException('none', 'NotFoundError'));
    await render();
    expect(alert()).toContain('No camera found.');
    expect(alert()).toContain('check members in by name');
  });

  it('says when the camera fails for another reason', async () => {
    camera.start.mockRejectedValueOnce(new DOMException('busy', 'NotReadableError'));
    await render();
    expect(alert()).toContain("The camera couldn't start.");
  });

  it('shows an error when the QR reader fails, instead of scanning blind', async () => {
    camera.detect.mockRejectedValue(new Error('wasm not loaded'));
    await render();
    expect(alert()).toContain("The camera couldn't start.");
    expect(camera.stop).toHaveBeenCalled();
  });

  it('turns the camera off when the tab is hidden, and on again when it is back', async () => {
    await render();
    camera.stop.mockClear();

    setVisibility('hidden');
    expect(camera.stop).toHaveBeenCalled();
    camera.detect.mockClear();
    await settle(2000);
    expect(camera.detect).not.toHaveBeenCalled(); // no scanning while hidden

    setVisibility('visible');
    await settle();
    expect(camera.start).toHaveBeenCalledTimes(2);
  });

  it('turns the camera off when leaving the page', async () => {
    await render();
    camera.stop.mockClear();
    fixture.destroy();
    expect(camera.stop).toHaveBeenCalled();
  });
});
