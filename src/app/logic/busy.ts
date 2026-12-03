// Pure rules for "How busy is the gym" (/busy and the card on the landing page).
// No Angular, no HTTP, no clock: everything is passed in, so it's easy to test.

// The weekdays as the backend names them, Monday first (like the forecast)
export const WEEKDAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

// GET /api/busy
export interface BusyAnswer {
  now: {
    inside: number; // check-ins of the last 90 minutes
    capacity: number; // how many people fit
    open: boolean; // open right now?
    updatedAt: string; // when the backend counted
  };
  // Per weekday 24 values (index = hour 0–23): average people inside, null = closed
  forecast: Record<Weekday, (number | null)[]>;
  weeksUsed: number; // whole weeks of data (0 = no forecast yet)
  hours: OpeningHours; // from the backend's settings: written in one place only
}

// ---- How busy right now ----

export type BusyLevel = 'QUIET' | 'NORMAL' | 'BUSY' | 'VERY_BUSY';

// How full the gym is → a word. Below 30% quiet, below 60% normal, below 85% busy, else very busy.
// e.g. capacity 40: 0–11 quiet, 12–23 normal, 24–33 busy, 34+ very busy.
export function busyLevel(people: number, capacity: number): BusyLevel {
  if (capacity <= 0) return 'QUIET'; // (no capacity set: never alarm anyone)
  const full = people / capacity; // 0.25 = a quarter full
  if (full < 0.3) return 'QUIET';
  if (full < 0.6) return 'NORMAL';
  if (full < 0.85) return 'BUSY';
  return 'VERY_BUSY';
}

// ---- Heatmap ----

// The color step of one forecast cell: 0 = nobody, 1–4 = quiet … very busy (darker gold).
// The same thresholds as the level, so the colors mean the same as the words in the legend.
export function heatStep(people: number, capacity: number): 0 | 1 | 2 | 3 | 4 {
  if (people <= 0) return 0;
  const steps: Record<BusyLevel, 1 | 2 | 3 | 4> = { QUIET: 1, NORMAL: 2, BUSY: 3, VERY_BUSY: 4 };
  return steps[busyLevel(people, capacity)];
}

// The hours the table shows: every hour that is open on at least one day (e.g. 10 … 21)
export function openHours(forecast: Record<Weekday, (number | null)[]>): number[] {
  const hours: number[] = [];
  for (let hour = 0; hour < 24; hour++) {
    if (WEEKDAYS.some((day) => forecast[day]?.[hour] != null)) hours.push(hour); // != null: not null and not undefined
  }
  return hours;
}

// The quietest hour that is still to come today (the current hour counts too).
// Ties → the earliest. null when the gym doesn't open again today.
export function quietestHour(
  today: readonly (number | null)[],
  currentHour: number,
): number | null {
  let best: number | null = null;
  for (let hour = currentHour; hour < today.length; hour++) {
    const people = today[hour];
    if (people == null) continue; // closed that hour
    if (best === null || people < (today[best] as number)) best = hour; // "<": a tie keeps the earlier hour
  }
  return best;
}

// 14 → "14:00"
export function hourText(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

// ---- Gym time ----

// The weekday and the minutes since midnight AT THE GYM (Skopje) of a moment,
// e.g. Wednesday 18:05 → { weekday: 'WEDNESDAY', minutes: 1085 }. Summer time included.
export function gymClock(moment: number): { weekday: Weekday; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Skopje',
    weekday: 'long', // "Wednesday"
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(moment);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    weekday: part('weekday').toUpperCase() as Weekday, // "Wednesday" → "WEDNESDAY"
    minutes: Number(part('hour')) * 60 + Number(part('minute')),
  };
}

// ---- Opening hours ----

// One day's opening hours as the backend sends them: "HH:mm" texts
export interface DayHours {
  opens: string; // e.g. "18:30"
  closes: string; // e.g. "22:00"
}

// The opening hours of the whole week (from GET /api/busy); null = closed that day
export type OpeningHours = Record<Weekday, DayHours | null>;

// "18:30" → 1110 minutes since midnight
export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

// When does the gym open next? daysAhead: 0 = today, 1 = tomorrow, …
// e.g. Sunday 12:00 → today 18:30; Monday 23:00 → tomorrow 10:00. null = never (all days closed).
export function nextOpening(
  moment: number,
  hours: OpeningHours,
): { daysAhead: number; weekday: Weekday; time: string } | null {
  const { weekday, minutes } = gymClock(moment);
  const todayIndex = WEEKDAYS.indexOf(weekday);
  // Look at today and the next 7 days (today's opening only counts if it is still to come)
  for (let daysAhead = 0; daysAhead <= 7; daysAhead++) {
    const day = WEEKDAYS[(todayIndex + daysAhead) % 7]; // % 7: after Sunday comes Monday
    const open = hours[day];
    if (!open) continue; // closed all day (null, or missing)
    if (daysAhead === 0 && minutesOf(open.opens) <= minutes) continue; // already opened today
    return { daysAhead, weekday: day, time: open.opens };
  }
  return null;
}

// "1 person" / "12 people": separate keys, because Macedonian says "1 човек" but "12 луѓе"
export function peopleKey(count: number): string {
  return count === 1 ? 'busy.people.one' : 'busy.people.many';
}

// ---- Compared with a usual day ----

// The forecast's usual number of people for this weekday and hour (the average of the last
// weeks), or null when the gym is usually closed then or there is no value
export function usualInside(
  forecast: Record<Weekday, (number | null)[]>,
  weekday: Weekday,
  hour: number,
): number | null {
  return forecast[weekday]?.[hour] ?? null;
}

export type UsualComparison = 'LESS' | 'USUAL' | 'MORE';

// Small differences are "about as usual": at least 2 people, or 20% of the usual number
// (28 usual → 22.4 … 33.6 is about as usual; 3 usual → 1 … 5)
export const USUAL_MARGIN_PEOPLE = 2;
export const USUAL_MARGIN_SHARE = 0.2;

// Right now compared with the usual number for this weekday and hour
export function compareWithUsual(inside: number, usual: number): UsualComparison {
  const margin = Math.max(USUAL_MARGIN_PEOPLE, usual * USUAL_MARGIN_SHARE);
  if (inside > usual + margin) return 'MORE';
  if (inside < usual - margin) return 'LESS';
  return 'USUAL';
}
