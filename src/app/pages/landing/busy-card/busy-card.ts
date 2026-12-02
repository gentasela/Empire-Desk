import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { busyLevel, peopleKey } from '../../../logic/busy';
import { BusyFeed } from '../../../shared/busy-feed';

// Small live card on the landing page: "Right now: 12 people inside · Quiet", a link to /busy.
// It has its own BusyFeed (refreshed every minute while the page is visible).
@Component({
  selector: 'app-busy-card',
  imports: [RouterLink, TranslatePipe], // used in the template
  providers: [BusyFeed], // starts and stops with this card
  templateUrl: './busy-card.html',
  styleUrl: './busy-card.scss',
})
export class BusyCard {
  protected readonly feed = inject(BusyFeed);
  protected readonly peopleKey = peopleKey;

  // Quiet / Normal / Busy / Very busy (only used when the data is ready)
  protected readonly level = computed(() => {
    const state = this.feed.state();
    return state.status === 'ready'
      ? busyLevel(state.data.now.inside, state.data.now.capacity)
      : 'QUIET';
  });
}
