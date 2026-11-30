import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input, signal } from '@angular/core';
import { prefersReducedMotion } from './reduced-motion';

// Usage: <p appReveal> or <li appReveal [appRevealDelay]="200">
// The element starts hidden and fades/slides in when it scrolls onto the screen.
// The look of the animation is in styles.scss (.reveal and .reveal.visible).
@Directive({
  selector: '[appReveal]',
  host: {
    class: 'reveal', // starting style: hidden and a bit lower
    '[class.visible]': 'visible()', // added when the element is on screen
    '[style.--reveal-delay]': 'appRevealDelay() + "ms"', // CSS variable for the delay
  },
})
export class Reveal {
  // Optional wait in milliseconds, so several elements appear one after another
  readonly appRevealDelay = input(0);

  protected readonly visible = signal(false); // has the element been seen?

  private readonly element = inject(ElementRef<HTMLElement>); // the element this is on
  private readonly destroyRef = inject(DestroyRef); // tells us when it's removed

  constructor() {
    afterNextRender(() => {
      // Reduced motion, or a very old browser: just show it right away
      if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
        this.visible.set(true);
        return;
      }

      // The browser calls this function when the element enters/leaves the screen
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this.visible.set(true); // show it
            observer.disconnect(); // only animate once, then stop watching
          }
        },
        { threshold: 0.2 }, // "on screen" = at least 20% of it is visible
      );

      observer.observe(this.element.nativeElement); // start watching
      this.destroyRef.onDestroy(() => observer.disconnect()); // stop when page closes
    });
  }
}
