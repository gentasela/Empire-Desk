import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Reveal } from './reveal.directive';

// A tiny test component that uses the directive
@Component({
  imports: [Reveal],
  template: `<p appReveal>Hello</p>`,
})
class TestHost {}

// Fake IntersectionObserver: the test decides when the element "enters the screen"
let enterScreen: () => void = () => {};
class FakeIntersectionObserver {
  constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
    enterScreen = () => callback([{ isIntersecting: true }]); // save a way to trigger it
  }
  observe(): void {} // nothing to do in the fake
  disconnect(): void {}
}

// Fake matchMedia that answers "reduced motion: yes" or "no"
function fakeReducedMotion(reduce: boolean): void {
  vi.stubGlobal('matchMedia', () => ({ matches: reduce }));
}

describe('Reveal directive', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver); // use the fake
  });

  afterEach(() => {
    vi.unstubAllGlobals(); // put the real browser functions back
  });

  // Helper: render the test component, return the <p>
  async function render() {
    const fixture = TestBed.createComponent(TestHost);
    await fixture.whenStable(); // wait for afterNextRender (observer is set up)
    const p = fixture.nativeElement.querySelector('p') as HTMLElement;
    return { fixture, p };
  }

  it('adds "visible" only when the element enters the screen', async () => {
    fakeReducedMotion(false);
    const { fixture, p } = await render();

    expect(p.classList).toContain('reveal'); // starting style
    expect(p.classList).not.toContain('visible'); // still hidden

    enterScreen(); // simulate scrolling it into view
    await fixture.whenStable();

    expect(p.classList).toContain('visible');
  });

  it('shows the element right away with reduced motion', async () => {
    fakeReducedMotion(true);
    const { p } = await render();

    expect(p.classList).toContain('visible'); // no waiting for scrolling
  });
});
