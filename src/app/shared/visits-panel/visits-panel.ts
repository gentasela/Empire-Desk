import { Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { WEEKDAYS } from '../../logic/busy';
import { LoadState } from '../../logic/load-state';
import { dateInGym, formatDate, formatMonthYear } from '../../logic/membership';
import {
  currentStreak,
  dayLabelKey,
  longestStreak,
  monthGrid,
  monthOf,
  shiftMonth,
  thisWeekText,
  VisitDay,
  visitsByDay,
  visitsInMonth,
  visitsKey,
  visitsThisWeek,
  weeksKey,
  WEEKLY_GOAL,
} from '../../logic/visits';
import { LanguageService } from '../language.service';
import { VisitsService } from '../visits.service';

// How many months back the calendar can go (the backend sends the last 12 months)
const MONTHS_BACK = 12;

// The weekly streak and the month calendar of visits.
// memberId = null: the logged-in member's own visits (/me); a number: that member (member page).
// size "small" is the compact version for the member page.
@Component({
  selector: 'app-visits-panel',
  imports: [TranslatePipe], // translate in the template
  templateUrl: './visits-panel.html',
  styleUrl: './visits-panel.scss',
})
export class VisitsPanel implements OnInit {
  readonly memberId = input<number | null>(null);
  readonly size = input<'large' | 'small'>('large');

  private readonly visits = inject(VisitsService);
  protected readonly language = inject(LanguageService).language;

  protected readonly goal = WEEKLY_GOAL;
  protected readonly weekdays = WEEKDAYS;
  protected readonly weeksKey = weeksKey;
  protected readonly visitsKey = visitsKey;

  protected readonly state = signal<LoadState<VisitDay[]>>({ status: 'loading' });
  private request?: Subscription;

  // Today AT THE GYM ("2026-12-03"), and the month the calendar shows (this month at first)
  protected readonly today = dateInGym(new Date());
  private readonly thisMonth = monthOf(this.today);
  protected readonly view = signal(this.thisMonth);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe()); // leaving: no late answer
  }

  // Inputs are ready here (not yet in the constructor)
  ngOnInit(): void {
    this.load();
  }

  // First load and "Try again"
  protected load(): void {
    this.request?.unsubscribe();
    this.state.set({ status: 'loading' });
    const id = this.memberId();
    const request = id === null ? this.visits.myDays() : this.visits.memberDays(id);
    this.request = request.subscribe({
      next: (days) => this.state.set({ status: 'ready', data: days }),
      error: () => this.state.set({ status: 'error' }),
    });
  }

  // The days, or an empty list while loading
  private readonly days = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.data : [];
  });

  // ---- The numbers (rules in logic/visits.ts) ----

  protected readonly streak = computed(() => currentStreak(this.days(), this.today));
  protected readonly longest = computed(() => longestStreak(this.days()));
  protected readonly thisWeek = computed(() => visitsThisWeek(this.days(), this.today));
  protected readonly thisWeekLine = computed(() => thisWeekText(this.thisWeek())); // key + numbers
  protected readonly thisMonthCount = computed(() =>
    visitsInMonth(this.days(), this.thisMonth.year, this.thisMonth.month),
  );

  // ---- The calendar ----

  // "December 2026" in the app language (our own month names)
  protected readonly monthTitle = computed(() => {
    const { year, month } = this.view();
    return formatMonthYear(`${year}-${String(month).padStart(2, '0')}-01`, this.language());
  });

  // The weeks of the shown month; each cell: the date, its day number, visits and a label
  protected readonly weeks = computed(() => {
    const byDay = visitsByDay(this.days());
    const language = this.language();
    const { year, month } = this.view();
    return monthGrid(year, month).map((week) =>
      week.map((date) => {
        if (date === null) return null; // an empty cell before the 1st / after the last day
        const visits = byDay.get(date) ?? 0;
        return {
          date,
          dayNumber: Number(date.slice(8, 10)), // "2026-12-03" → 3
          visits,
          labelKey: dayLabelKey(visits), // "3 December 2026, 1 visit"
          labelDate: formatDate(date, language),
          isToday: date === this.today,
        };
      }),
    );
  });

  // ‹ › stay inside the 12 months the backend sends (and never go into the future)
  protected readonly canGoBack = computed(
    () => this.monthIndex(this.view()) > this.monthIndex(shiftMonth(this.thisMonth, -MONTHS_BACK)),
  );
  protected readonly canGoForward = computed(
    () => this.monthIndex(this.view()) < this.monthIndex(this.thisMonth),
  );

  protected previousMonth(): void {
    if (this.canGoBack()) this.view.set(shiftMonth(this.view(), -1));
  }

  protected nextMonth(): void {
    if (this.canGoForward()) this.view.set(shiftMonth(this.view(), 1));
  }

  // A month as one number, to compare months easily (2026-12 → 24323)
  private monthIndex(view: { year: number; month: number }): number {
    return view.year * 12 + view.month;
  }
}
