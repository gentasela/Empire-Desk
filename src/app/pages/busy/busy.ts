import { Component, computed, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import {
  BusyAnswer,
  busyLevel,
  compareWithUsual,
  gymClock,
  heatStep,
  hourText,
  nextOpening,
  openHours,
  peopleKey,
  quietestHour,
  usualInside,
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

  // The hour it is now at the gym (for the "now" cell in today's column)
  protected readonly currentHour = computed(() => Math.floor(this.clock().minutes / 60));

  // "Busier than usual" + "Mondays at 18:00 usually have 28 people inside".
  // Only when the gym is open and the forecast has data for this weekday and hour.
  protected readonly usual = computed(() => {
    const data = this.data();
    if (!data || !data.now.open || data.weeksUsed === 0) return null;
    const { weekday } = this.clock();
    const usual = usualInside(data.forecast, weekday, this.currentHour());
    if (usual === null) return null;
    const rounded = Math.round(usual);
    return {
      comparison: compareWithUsual(data.now.inside, usual), // the rule in logic/busy.ts
      weekday,
      time: hourText(this.currentHour()),
      count: rounded,
      peopleKey: peopleKey(rounded),
    };
  });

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
