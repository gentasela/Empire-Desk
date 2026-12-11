// Pure rules for the visit calendar and the weekly streak (/me and the member page).
// No Angular, no HTTP, no clock: "today" is passed in, so it's easy to test.
//
// All dates are the gym's days as "YYYY-MM-DD" texts (the backend already grouped the
// check-ins by Skopje date). The date maths below uses UTC midnights only, so summer
// time can never shift a day: a day is always exactly 24 hours here.

// One day with visits, as GET /api/me/visit-days sends it
export interface VisitDay {
  day: string; // "2026-12-03"
  visits: number; // check-ins that day (usually 1)
}

// How many visits a week needs to count for the streak. One constant: change it here.
export const WEEKLY_GOAL = 2;

const DAY_MS = 24 * 60 * 60 * 1000;

// "2026-12-03" ↔ milliseconds of its UTC midnight
function toMs(isoDate: string): number {
  return Date.parse(`${isoDate}T00:00:00Z`);
}
function toIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// "2026-12-03" + 2 → "2026-12-05" (also across months and years)
export function addDays(isoDate: string, days: number): string {
  return toIso(toMs(isoDate) + days * DAY_MS);
}

// The Monday of the week a day is in: weeks go Monday → Sunday.
// getUTCDay(): 0 = Sunday, 1 = Monday … 6 = Saturday → days since Monday = (day + 6) % 7
export function weekStart(isoDate: string): string {
  const daysSinceMonday = (new Date(toMs(isoDate)).getUTCDay() + 6) % 7;
  return addDays(isoDate, -daysSinceMonday);
}

// ---- The month grid ----

// One month as weeks of 7 cells (Monday first). A cell is a date, or null for the
// empty cells before the 1st and after the last day. e.g. December 2026 starts on a
// Tuesday → the first week is [null, "2026-12-01", "2026-12-02", …].
export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate(); // day 0 of the next month = the last day
  const emptyBefore = (new Date(toMs(first)).getUTCDay() + 6) % 7; // Monday → 0, Sunday → 6

  const cells: (string | null)[] = Array(emptyBefore).fill(null);
  for (let day = 0; day < daysInMonth; day++) cells.push(addDays(first, day));
  while (cells.length % 7 !== 0) cells.push(null); // fill the last week

  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// { year, month } of a date ("2026-12-03" → 2026, 12)
export function monthOf(isoDate: string): { year: number; month: number } {
  return { year: Number(isoDate.slice(0, 4)), month: Number(isoDate.slice(5, 7)) };
}

// A month moved by "delta" months: December 2026 + 1 → January 2027
export function shiftMonth(
  view: { year: number; month: number },
  delta: number,
): { year: number; month: number } {
  const index = view.year * 12 + (view.month - 1) + delta; // months since year 0
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

// ---- Counting ----

// Visits per day, to look up a calendar cell quickly
export function visitsByDay(days: readonly VisitDay[]): Map<string, number> {
  return new Map(days.map((d) => [d.day, d.visits]));
}

// Visits per week, keyed by the week's Monday
function visitsPerWeek(days: readonly VisitDay[]): Map<string, number> {
  const perWeek = new Map<string, number>();
  for (const { day, visits } of days) {
    const monday = weekStart(day);
    perWeek.set(monday, (perWeek.get(monday) ?? 0) + visits);
  }
  return perWeek;
}

// Visits in the week of "today" (for "1 of 2 visits this week")
export function visitsThisWeek(days: readonly VisitDay[], today: string): number {
  return visitsPerWeek(days).get(weekStart(today)) ?? 0;
}

// Visits in one month (for "5 visits this month")
export function visitsInMonth(days: readonly VisitDay[], year: number, month: number): number {
  const prefix = `${year}-${String(month).padStart(2, '0')}-`; // "2026-12-"
  return days.filter((d) => d.day.startsWith(prefix)).reduce((sum, d) => sum + d.visits, 0);
}

// ---- Streaks ----

// The current weekly streak: how many weeks in a row, counting back from now, had at
// least "goal" visits. This week counts as soon as it reaches the goal; while it hasn't
// yet, it's still "in progress" and doesn't break the streak (we start from last week).
export function currentStreak(
  days: readonly VisitDay[],
  today: string,
  goal = WEEKLY_GOAL,
): number {
  const perWeek = visitsPerWeek(days);
  let week = weekStart(today);
  let streak = 0;
  if ((perWeek.get(week) ?? 0) >= goal) streak++; // this week already reached it
  week = addDays(week, -7);
  while ((perWeek.get(week) ?? 0) >= goal) {
    streak++;
    week = addDays(week, -7); // one week back
  }
  return streak;
}

// The longest run of weeks in a row with at least "goal" visits (in the data we have)
export function longestStreak(days: readonly VisitDay[], goal = WEEKLY_GOAL): number {
  const goodWeeks = [...visitsPerWeek(days)]
    .filter(([, visits]) => visits >= goal)
    .map(([monday]) => monday)
    .sort(); // "YYYY-MM-DD" texts sort like dates
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const monday of goodWeeks) {
    run = previous !== null && addDays(previous, 7) === monday ? run + 1 : 1; // the next week, or a new run
    longest = Math.max(longest, run);
    previous = monday;
  }
  return longest;
}

// ---- Texts (translation key + number; separate keys for 1, because Macedonian
// says "1 недела" but "2 недели") ----

export function weeksKey(count: number): string {
  return count === 1 ? 'visits.weeks.one' : 'visits.weeks.many';
}

// "This week" line: below the goal "1 of 2 visits this week"; at or above it
// "4 visits this week · weekly goal reached ✓" (never "4 of 2").
export function thisWeekText(
  count: number,
  goal = WEEKLY_GOAL,
): { key: string; params: { count: number; goal: number } } {
  const key = count >= goal ? 'visits.goalReached' : 'visits.thisWeek';
  return { key, params: { count, goal } };
}

export function visitsKey(count: number): string {
  return count === 1 ? 'visits.count.one' : 'visits.count.many';
}

// The screen-reader label of a calendar day: "3 December 2026, 1 visit" (key + count)
export function dayLabelKey(visits: number): string {
  if (visits === 0) return 'visits.day.none';
  return visits === 1 ? 'visits.day.one' : 'visits.day.many';
}
