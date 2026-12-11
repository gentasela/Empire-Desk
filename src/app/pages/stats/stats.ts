import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { WEEKDAYS } from '../../logic/busy';
import { timeInGym } from '../../logic/checkin';
import { LoadState } from '../../logic/load-state';
import { formatDate, formatMkd, groupThousands, MEMBERSHIP_PLANS } from '../../logic/membership';
import {
  changeText,
  dayOfMonth,
  formatNumber,
  isEmptyStats,
  monthLabels,
  percentages,
  percentChange,
  shareText,
  StatsAnswer,
} from '../../logic/stats';
import { LanguageService } from '../../shared/language.service';
import { StatsService } from '../../shared/stats.service';
import { BarChart, ChartBar } from './bar-chart/bar-chart';

// The owner's statistics: number cards and four hand-drawn bar charts.
// The numbers come from GET /api/stats; logic/stats.ts turns them into what is drawn.
@Component({
  selector: 'app-stats-page',
  imports: [RouterLink, TranslatePipe, BarChart], // used in the template
  templateUrl: './stats.html',
  styleUrl: './stats.scss',
  host: { class: 'page' }, // normal page width (see styles.scss)
})
export class StatsPage {
  private readonly statsService = inject(StatsService);
  private readonly translate = inject(TranslateService);
  protected readonly language = inject(LanguageService).language;

  protected readonly state = signal<LoadState<StatsAnswer>>({ status: 'loading' });
  private request?: Subscription;

  // Changes when the language changes (or its file has loaded), so the
  // translated chart labels below are worked out again
  private readonly translations = toSignal(this.translate.onLangChange, { initialValue: null });

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe()); // leaving: no late answer
  }

  // First load and "Try again"
  protected load(): void {
    this.request?.unsubscribe();
    this.state.set({ status: 'loading' });
    this.request = this.statsService.stats().subscribe({
      next: (stats) => this.state.set({ status: 'ready', data: stats }),
      error: () => this.state.set({ status: 'error' }),
    });
  }

  // The data, or null while loading / after an error
  private readonly data = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.data : null;
  });

  // A brand-new gym: nothing to show yet
  protected readonly empty = computed(() => {
    const data = this.data();
    return data !== null && isEmptyStats(data);
  });

  // ---- Number cards ----

  protected readonly revenueText = computed(() =>
    formatMkd(this.data()?.revenue.thisMonthSoFar ?? 0, this.language()),
  );

  // Day passes this month: how many, and the money ("3,000 MKD")
  protected readonly dayPassTotal = computed(() =>
    formatMkd(this.data()?.dayPasses.total ?? 0, this.language()),
  );

  // "+12% vs the same point last month" (key + value), from the rule in logic/stats.ts
  protected readonly change = computed(() => {
    const revenue = this.data()?.revenue;
    return changeText(
      revenue ? percentChange(revenue.thisMonthSoFar, revenue.sameTimeLastMonth) : null,
    );
  });

  protected readonly updatedAt = computed(() => {
    const data = this.data();
    return data ? timeInGym(data.updatedAt) : '';
  });

  // ---- The four charts ----

  // Revenue per month: "Dec" under the bar, "December 2026: 45,000 MKD" on hover
  protected readonly revenueBars = computed((): ChartBar[] => {
    const language = this.language();
    return (this.data()?.revenue.months ?? []).map(({ month, total }) => ({
      ...monthLabels(month, language),
      value: total,
      valueText: formatMkd(total, language),
    }));
  });

  // Axis numbers for the revenue chart: grouped like each language writes them ("50 000")
  protected readonly moneyTicks = computed(() => {
    const language = this.language();
    return (value: number) => groupThousands(Math.round(value), language);
  });

  // Plain numbers (check-ins, averages): "12", "2,5"
  protected readonly numberTicks = computed(() => {
    const language = this.language();
    return (value: number) => formatNumber(value, language);
  });

  // Check-ins per day: the day of the month under the bar, the full date on hover
  protected readonly dayBars = computed((): ChartBar[] => {
    const language = this.language();
    return (this.data()?.checkIns.perDay ?? []).map(({ day, count }) => ({
      short: dayOfMonth(day),
      full: formatDate(day, language),
      value: count,
      valueText: formatNumber(count, language),
    }));
  });

  // Average per weekday: "Mon" / "Monday" (the same weekday names as /busy)
  protected readonly weekdayBars = computed((): ChartBar[] => {
    this.translations(); // read, so this runs again when the language file is ready
    const language = this.language();
    const averages = this.data()?.checkIns.averagePerWeekday;
    if (!averages) return [];
    return WEEKDAYS.map((day) => ({
      short: this.translate.instant(`busy.daysShort.${day}`),
      full: this.translate.instant(`busy.days.${day}`),
      value: averages[day] ?? 0,
      valueText: formatNumber(averages[day] ?? 0, language),
    }));
  });

  // Plan mix: the bar length is the percentage; the text says "62% (31)"
  protected readonly planBars = computed((): ChartBar[] => {
    this.translations();
    const language = this.language();
    const mix = this.data()?.planMix;
    if (!mix) return [];
    // All plans, shortest first; "?? 0" in case the backend doesn't send a plan (e.g. an older version)
    const counts = MEMBERSHIP_PLANS.map((plan) => mix[plan] ?? 0);
    const shares = percentages(counts); // they add up to exactly 100
    return MEMBERSHIP_PLANS.map((plan, index) => {
      const name = this.translate.instant(`membership.plan.${plan}`);
      return {
        short: name,
        full: name,
        value: shares[index],
        valueText: `${shareText(shares[index], counts[index])} (${groupThousands(counts[index], language)})`,
      };
    });
  });
}
