import { Injectable } from '@angular/core';

// The part of the library's QR reader we use (so the rest of the app doesn't need its types)
interface QrReader {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

// The camera and the QR reader, in one small service.
// Components never touch getUserMedia directly, so tests can replace this
// service with a fake one (no real camera in tests).
@Injectable({ providedIn: 'root' })
export class CameraService {
  private stream: MediaStream | null = null; // the running camera
  private reader: Promise<QrReader> | null = null; // made once, on the first scan
  private attempt = 0; // counts start/stop calls, see start()

  // Turn on the back camera and show it in the <video>.
  // true = it runs; false = stop() was called while waiting (nothing runs).
  // Throws the browser's error (NotAllowedError, NotFoundError...) when it can't.
  async start(video: HTMLVideoElement): Promise<boolean> {
    this.stop(); // never two cameras at once
    const attempt = ++this.attempt;

    // No camera API at all (very old browser, or a page that is not https)
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new DOMException('No camera API', 'NotFoundError');
    }

    // "ideal: environment" = the back camera if there is one; a laptop uses its webcam
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });

    // The permission question can take a while. If the page was left (or the tab hidden)
    // meanwhile, stop() was already called: turn this late camera off at once.
    if (attempt !== this.attempt) {
      stream.getTracks().forEach((track) => track.stop());
      return false;
    }

    this.stream = stream;
    video.srcObject = stream; // show the camera in the <video>
    await video.play();
    return attempt === this.attempt; // stopped during play()? then it doesn't run anymore
  }

  // Turn the camera off (the light next to the camera goes out)
  stop(): void {
    this.attempt++; // a start() that is still waiting will turn its camera off
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }

  // Look for QR codes in the current video frame; returns their texts (usually 0 or 1)
  async detect(video: HTMLVideoElement): Promise<string[]> {
    this.reader ??= createReader();
    const found = await (await this.reader).detect(video);
    return found.map((code) => code.rawValue);
  }
}

// The QR reader from the "barcode-detector" library. Loaded only when the desk
// really scans (import() = a separate download), so other pages stay small.
async function createReader(): Promise<QrReader> {
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');

  // The library needs a WebAssembly file. By default it downloads it from a CDN;
  // we serve our own copy from /wasm/ instead (copied there by angular.json "assets").
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith('.wasm') ? `/wasm/${path}` : prefix + path,
    },
  });

  return new BarcodeDetector({ formats: ['qr_code'] }); // only QR codes, faster
}
