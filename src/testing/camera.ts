// Test helper (not part of the app): a fake CameraService, so tests never need a real camera.
import { CameraService } from '../app/shared/camera.service';

export class FakeCamera {
  // start() succeeds by default; a test can make it fail with mockRejectedValue
  start = vi.fn<(video: HTMLVideoElement) => Promise<boolean>>().mockResolvedValue(true);
  stop = vi.fn<() => void>();
  // No code in the picture by default; a test can make it "see" one
  detect = vi.fn<(video: HTMLVideoElement) => Promise<string[]>>().mockResolvedValue([]);
}

// Use in TestBed providers; returns the fake so the test can control it
export function provideFakeCamera(fake: FakeCamera) {
  return { provide: CameraService, useValue: fake };
}
