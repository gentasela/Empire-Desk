import {
  afterNextRender,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { CameraProblem, cameraProblem } from '../../../logic/checkin';
import { CameraService } from '../../../shared/camera.service';

// What the scanner is doing: waiting for the permission question, scanning, or a problem
type ScannerState = 'starting' | 'running' | CameraProblem;

// How long to wait between two looks at the video (5 times a second is plenty)
export const SCAN_EVERY_MS = 200;

// The camera preview. It only FINDS codes and tells the desk page (scanned);
// what to do with a code (send it or not) is decided by the desk page.
@Component({
  selector: 'app-scanner',
  imports: [TranslatePipe], // translate in the template
  templateUrl: './scanner.html',
  styleUrl: './scanner.scss',
})
export class Scanner {
  readonly scanned = output<string>(); // the text of a QR code the camera sees

  private readonly camera = inject(CameraService);
  private readonly document = inject(DOCUMENT);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');

  protected readonly state = signal<ScannerState>('starting');

  private loopTimer?: ReturnType<typeof setTimeout>;
  private active = false; // false = the scan loop must stop

  constructor() {
    // Start after the first drawing, when the <video> exists
    afterNextRender(() => this.start());

    // Hidden tab or tablet screen off: turn the camera off; back: on again
    const onVisibility = () => {
      if (this.document.visibilityState === 'hidden') this.stop();
      else this.start();
    };
    this.document.addEventListener('visibilitychange', onVisibility);

    // Leaving the page: the camera must go off
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisibility);
      this.stop();
    });
  }

  // "Try again" button (after allowing the camera, or plugging one in)
  protected retry(): void {
    this.start();
  }

  private async start(): Promise<void> {
    this.stop();
    this.state.set('starting'); // the browser may ask "Allow camera?" now
    let started: boolean;
    try {
      started = await this.camera.start(this.video().nativeElement);
    } catch (error) {
      this.state.set(cameraProblem(error)); // denied, no camera, or another error
      return;
    }
    // Hidden or left while the browser was asking? Then stop() ran meanwhile: don't scan
    if (!started) return;
    this.state.set('running');
    this.active = true;
    this.scanLoop();
  }

  private stop(): void {
    this.active = false;
    clearTimeout(this.loopTimer);
    this.camera.stop();
  }

  // Look at the video, report the codes, wait a moment, look again
  private async scanLoop(): Promise<void> {
    if (!this.active) return;
    const video = this.video().nativeElement;

    // readyState 2+ = the video has a picture; before that there's nothing to read
    if (video.readyState >= 2) {
      try {
        const codes = await this.camera.detect(video);
        if (!this.active) return; // stopped while reading
        codes.forEach((code) => this.scanned.emit(code));
      } catch {
        // The QR reader itself failed (e.g. its file didn't download): say so, don't scan blind
        this.stop();
        this.state.set('error');
        return;
      }
    }
    this.loopTimer = setTimeout(() => this.scanLoop(), SCAN_EVERY_MS);
  }
}
