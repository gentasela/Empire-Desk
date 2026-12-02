import { afterNextRender, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { scrollProgress } from '../../logic/scroll-progress';
import { prefersReducedMotion } from '../../shared/reduced-motion';
import { Reveal } from '../../shared/reveal.directive';
import { BusyCard } from './busy-card/busy-card';

// Public start page for Empire gym, with scroll effects
@Component({
  selector: 'app-landing-page',
  imports: [RouterLink, Reveal, TranslatePipe, BusyCard], // used in the template
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class LandingPage {
  private readonly destroyRef = inject(DestroyRef); // tells us when the page is closed

  // 0 = at the top, 1 = scrolled one screen height down
  protected readonly heroProgress = signal(0);

  // Values calculated from the progress (computed = updates automatically)
  protected readonly logoScale = computed(() => 1 - 0.6 * this.heroProgress()); // 1 → 0.4
  protected readonly logoOpacity = computed(() => 1 - this.heroProgress()); // 1 → 0
  protected readonly copyOpacity = computed(() => 1 - 0.5 * this.heroProgress()); // 1 → 0.5
  protected readonly hasScrolled = computed(() => this.heroProgress() > 0.02); // hides the arrow

  // Weight plate turns with the scroll: 1 degree for every 4px scrolled
  protected readonly plateRotation = signal(0);

  constructor() {
    // Run only in the browser, after the page is drawn (window exists then)
    afterNextRender(() => this.listenToScroll());
  }

  private listenToScroll(): void {
    if (prefersReducedMotion()) return; // no movement: logo and text just stay as they are

    let frame = 0; // id of a planned frame update; 0 = nothing planned

    // The scroll event can fire many times per frame. We only plan ONE update
    // for the next frame (requestAnimationFrame), so we never do extra work.
    const onScroll = () => {
      if (frame) return; // an update is already planned
      frame = requestAnimationFrame(() => {
        frame = 0; // allow the next update to be planned
        this.heroProgress.set(scrollProgress(window.scrollY, window.innerHeight));
        this.plateRotation.set(window.scrollY / 4);
      });
    };

    // passive: true = we promise not to block scrolling, so it stays smooth
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll(); // set the right value now (the page may open already scrolled)

    // Clean up when the user leaves the page, so nothing keeps running
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    });
  }
}
