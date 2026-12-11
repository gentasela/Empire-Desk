// Pure rules for the owner's statistics page (/stats).
// No Angular, no HTTP: everything is passed in, so it's easy to test.
import { Weekday } from './busy';
import { Language } from './language';
import { formatMonthYear, groupThousands, MembershipPlan, shortMonthName } from './membership';

// GET /api/stats (only counts and sums, all in Skopje time)
export interface StatsAnswer {
  revenue: {
    // Memberships AND day passes
    months: { month: string; total: number }[]; // 12 months, oldest first, e.g. "2026-12"
    thisMonthSoFar: number; // whole denars
    sameTimeLastMonth: number;
  };
  members: { active: number; frozen: number; expiringSoon: number; newThisMonth: number };
  checkIns: {
    perDay: { day: string; count: number }[]; // 30 days, oldest first, today last
    averagePerWeekday: Record<Weekday, number>;
  };
  planMix: Record<MembershipPlan, number>; // memberships only
  dayPasses: { count: number; total: number }; // day passes this month so far (total in denars)
  updatedAt: string;
}

// ---- Number cards ----

// Change in percent from "before" to "now", rounded to a whole number: 1000 → 1500 = +50.
// null when "before" is 0: there is nothing to compare with (dividing by 0 makes no sense).
export function percentChange(now: number, before: number): number | null {
  if (before === 0) return null;
  return Math.round(((now - before) / before) * 100);
}

// The text under "Revenue this month": a tone (for the color class), a translation key and its value
export function changeText(change: number | null): {
  tone: 'up' | 'down' | 'same' | 'none';
  key: string;
  percent: number;
} {
  if (change === null) return { tone: 'none', key: 'stats.change.none', percent: 0 }; // nothing last month
  if (change > 0) return { tone: 'up', key: 'stats.change.up', percent: change }; // "+12% …"
  if (change < 0) return { tone: 'down', key: 'stats.change.down', percent: -change }; // "−5% …" (the sign is in the text)
  return { tone: 'same', key: 'stats.change.same', percent: 0 };
}

// A new gym: no money, no members, no check-ins, nothing sold. Then the page explains
// that the statistics appear later, instead of showing empty charts.
export function isEmptyStats(stats: StatsAnswer): boolean {
  const { members } = stats;
  return (
    stats.revenue.months.every((m) => m.total === 0) &&
    stats.checkIns.perDay.every((d) => d.count === 0) &&
    Object.values(stats.planMix).every((count) => count === 0) &&
    stats.dayPasses.count === 0 &&
    members.active + members.frozen + members.expiringSoon + members.newThisMonth === 0
  );
}

// ---- Bar charts ----

// A "nice" top for the chart's scale: the smallest 1, 2 or 5 × 10, 100, 1000… that fits the
// biggest value. 37 → 50, 45 000 → 50 000, 7 → 10, 2 → 2. Round numbers are easy to read.
// 0 (no data) → 0: the chart shows "no data" instead of bars.
export function niceMax(max: number): number {
  if (max <= 0) return 0;
  let power = 1; // 1, 10, 100, …
  while (power * 10 <= max) power *= 10; // e.g. 45 000 → 10 000
  for (const step of [1, 2, 5, 10]) {
    if (step * power >= max) return step * power; // 1 × 10 000 < 45 000 … 5 × 10 000 fits
  }
  return 10 * power; // (never reached: 10 × power is always bigger than max)
}

// How long a bar is drawn: its share of the scale's top × the space there is.
// e.g. value 25, top 50, 200 px high → 100 px. Never below 0 or above the space.
export function barSize(value: number, top: number, space: number): number {
  if (top <= 0) return 0;
  return Math.max(0, Math.min(space, (value / top) * space));
}

// Percentages that add up to exactly 100 ("largest remainder"): round every share down,
// then give the missing points to the shares that lost the most by rounding.
// [1, 1, 1] → [34, 33, 33], not [33, 33, 33] (= 99). All 0 → all 0.
export function percentages(counts: readonly number[]): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total === 0) return counts.map(() => 0);

  const exact = counts.map((count) => (count / total) * 100); // e.g. 33.33…
  const result = exact.map(Math.floor); // 33
  let missing = 100 - result.reduce((sum, p) => sum + p, 0); // 1 point is missing

  // Indexes from the biggest remainder (what rounding down took away) to the smallest
  const order = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index); // a tie: the earlier one first
  for (const { index } of order) {
    if (missing === 0) break;
    result[index]++;
    missing--;
  }
  return result;
}

// ---- Labels ----

// "2026-12" → { short: "Dec", full: "December 2026" } (our own month names, AL/MK/EN)
export function monthLabels(month: string, language: Language): { short: string; full: string } {
  const monthNumber = Number(month.slice(5, 7)); // "2026-12" → 12
  return {
    short: shortMonthName(monthNumber, language),
    full: formatMonthYear(`${month}-01`, language),
  };
}

// "2026-12-02" → "2" (the day of the month, for the 30 small bars)
export function dayOfMonth(isoDate: string): string {
  return String(Number(isoDate.slice(8, 10)));
}

// A count or average for the charts (never negative), rounded to one decimal and written
// the way each language writes it: 1234.5 → "1,234.5" (en) / "1 234,5" (sq) / "1.234,5" (mk);
// 12 → "12" (no ",0")
export function formatNumber(value: number, language: Language): string {
  const tenths = Math.round(value * 10); // 1234.5 → 12345 (whole tenths: no rounding surprises)
  const whole = Math.floor(tenths / 10); // 1234
  const tenth = tenths % 10; // 5
  const decimalMark = language === 'en' ? '.' : ','; // sq and mk write a comma
  const wholeText = groupThousands(whole, language);
  return tenth === 0 ? wholeText : `${wholeText}${decimalMark}${tenth}`;
}

// A share for the plan mix: "62%", or "<1%" when something was sold but it rounds to 0%
// (then "0%" would wrongly say nothing was sold)
export function shareText(percent: number, count: number): string {
  return count > 0 && percent === 0 ? '<1%' : `${percent}%`;
}
