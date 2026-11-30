import { scrollProgress } from './scroll-progress';

describe('scrollProgress', () => {
  it('is 0 at the top', () => {
    expect(scrollProgress(0, 800)).toBe(0);
  });

  it('is 0.5 halfway', () => {
    expect(scrollProgress(400, 800)).toBe(0.5);
  });

  it('stops at 1 after the distance', () => {
    expect(scrollProgress(2000, 800)).toBe(1);
  });

  it('never goes below 0 (iPhone "bounce" can give negative scroll)', () => {
    expect(scrollProgress(-50, 800)).toBe(0);
  });

  it('returns 0 when the distance is 0', () => {
    expect(scrollProgress(100, 0)).toBe(0);
  });
});
