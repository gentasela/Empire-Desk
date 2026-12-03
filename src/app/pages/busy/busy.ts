import { Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import {
  BusyAnswer,
  busyLevel,
  gymClock,
  heatStep,
  hourText,
  nextOpening,
  openHours,
  peopleKey,
  quietestHour,
  WEEKDAYS,
} from '../../logic/busy';
import { timeInGym } from '../../logic/checkin';
import { expiredKey, hoursKey, WATCH_HOURS, WatchHours } from '../../logic/quiet-watch';
import { BusyFeed } from '../../shared/busy-feed';
import { QuietWatcher } from '../../shared/quiet-watcher';

// One cell of the forecast table: the rounded number and its color step (null = closed)
interface Cell {
  people: number;
  step: number;
}

// "How busy is the gym" (public): right now, and the usual week as a table.
// The data comes from BusyFeed, which refreshes it every minute while the page is visible.
@Component({
  selector: 'app-busy-page',
  imports: [TranslatePipe], // translate in the template
  // This page's own feed and quiet watcher: they stop when the page is left
  providers: [BusyFeed, QuietWatcher],
  templateUrl: './busy.html',
  styleUrl: './busy.scss',
  host: { class: 'page' }, // normal page width (see styles.scss)
})
export class BusyPage {
  protected readonly feed = inject(BusyFeed);
  protected readonly watcher = inject(QuietWatcher);

  // "Tell me when it's quiet": the choices and the chosen one (2 hours at first)
  protected readonly watchHours = WATCH_HOURS;
  protected readonly chosenHours = signal<WatchHours>(2);
  protected readonly hoursKey = hoursKey;
  protected readonly expiredKey = expiredKey;

  // "Watching until 20:15"
  protected readonly watchingUntil = computed(() => {
    const watch = this.watcher.watch();
    return watch ? timeInGym(watch.until) : '';
  });

  protected readonly weekdays = WEEKDAYS;
  protected readonly peopleKey = peopleKey;
  protected readonly hourText = hourText;

  // The data, or null while loading / after an error
  private readonly data = computed<BusyAnswer | null>(() => {
    const state = this.feed.state();
    return state.status === 'ready' ? state.data : null;
  });

  // Everything below uses the SERVER's time (updatedAt), not the phone's clock
  private readonly moment = computed(() => {
    const data = this.data();
    return data ? Date.parse(data.now.updatedAt) : Date.now();
  });

  // Today and the current hour at the gym (Skopje)
  protected readonly clock = computed(() => gymClock(this.moment()));

  // Quiet / Normal / Busy / Very busy
  protected readonly level = computed(() => {
    const data = this.data();
    return data ? busyLevel(data.now.inside, data.now.capacity) : 'QUIET';
  });

  // When closed: when it opens next (with the opening hours the backend sent).
  // No hours in the answer (an older backend) → no "Opens …" line, the rest still works.
  protected readonly next = computed(() => {
    const data = this.data();
    return data?.hours ? nextOpening(this.moment(), data.hours) : null;
  });

  // "Updated at 18:05"
  protected readonly updatedAt = computed(() => {
    const data = this.data();
    return data ? timeInGym(data.now.updatedAt) : '';
  });

  // The table rows: one per opening hour, one cell per weekday
  protected readonly rows = computed(() => {
    const data = this.data();
    if (!data) return [];
    return openHours(data.forecast).map((hour) => ({
      hour,
      cells: WEEKDAYS.map((day): Cell | null => {
        const people = data.forecast[day]?.[hour];
        if (people == null) return null; // closed that hour
        return { people: Math.round(people), step: heatStep(people, data.now.capacity) };
      }),
    }));
  });

  // "Quietest time today: 14:00" (null when the gym doesn't open again today)
  protected readonly quietest = computed(() => {
    const data = this.data();
    if (!data) return null;
    const { weekday, minutes } = this.clock();
    const hour = quietestHour(data.forecast[weekday] ?? [], Math.floor(minutes / 60));
    return hour === null ? null : hourText(hour);
  });
}
