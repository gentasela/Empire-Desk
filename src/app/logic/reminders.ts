// Pure rules for the owner's renewal reminders (/reminders).
// No Angular, no HTTP: everything is passed in, so it's easy to test.
import { Language } from './language';
import { dateInGym, formatDate } from './membership';
import { whatsappLink } from './members';

// One member to remind, as GET /api/reminders sends it
export interface Reminder {
  memberId: number;
  membershipId: number; // the membership that is ending or ended (POST .../reminders)
  fullName: string;
  phoneNumber: string | null; // null → the page offers email instead
  email: string | null; // null too (a walk-in without either) → "tell them at the desk"
  endDate: string; // "2026-12-31"
  daysLeft: number; // 3 = ends in 3 days, 0 = today, -2 = ended 2 days ago
  lastRemindedAt: string | null; // the newest "reminded" mark, or null
}

// ---- The message ----

// "Arta Berisha" → "Arta" (the message says "Hi Arta")
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? '';
}

// "2026-12-31" → "31 December" / "31 dhjetor" / "31 декември": the year isn't needed,
// the date is at most 14 days away
export function dayAndMonth(isoDate: string, language: Language): string {
  const full = formatDate(isoDate, language); // "31 December 2026"
  return full.slice(0, full.lastIndexOf(' ')); // drop the " 2026"
}

// The friendly message, in the language the owner picked. One text for a membership that is
// ending, one for a membership that has ended. The member is spoken to like everywhere in
// the app (informal "you": "yt" / "твојата"). {name} and {date} are filled in below.
const MESSAGES: Record<Language, { ending: string; ended: string }> = {
  en: {
    ending:
      'Hi {name}, your Empire Gym membership ends on {date}. You can renew at the front desk. ' +
      'See you at the gym! 💪 – Empire Gym, Debar',
    ended:
      'Hi {name}, your Empire Gym membership ended on {date}. You can renew it at the front desk anytime. ' +
      "We'd love to see you back! 💪 – Empire Gym, Debar",
  },
  sq: {
    ending:
      'Përshëndetje {name}, anëtarësimi yt në Empire Gym mbaron më {date}. Mund ta rinovosh në recepsion. ' +
      'Shihemi në palestër! 💪 – Empire Gym, Dibër',
    ended:
      'Përshëndetje {name}, anëtarësimi yt në Empire Gym ka mbaruar më {date}. ' +
      'Mund ta rinovosh në recepsion kur të duash. Të presim përsëri! 💪 – Empire Gym, Dibër',
  },
  mk: {
    ending:
      'Здраво {name}, твојата членарина во Empire Gym истекува на {date}. Можеш да ја обновиш на рецепција. ' +
      'Се гледаме во теретана! 💪 – Empire Gym, Дебар',
    ended:
      'Здраво {name}, твојата членарина во Empire Gym истече на {date}. ' +
      'Можеш да ја обновиш на рецепција кога сакаш. Те чекаме повторно! 💪 – Empire Gym, Дебар',
  },
};

// The message for one member: "ending" while daysLeft ≥ 0 (today included), "ended" after
export function reminderMessage(
  reminder: Pick<Reminder, 'fullName' | 'endDate' | 'daysLeft'>,
  language: Language,
): string {
  const texts = MESSAGES[language];
  const template = reminder.daysLeft >= 0 ? texts.ending : texts.ended;
  return template
    .replace('{name}', firstName(reminder.fullName))
    .replace('{date}', dayAndMonth(reminder.endDate, language));
}

// The email subject (for members without a phone)
const SUBJECTS: Record<Language, string> = {
  en: 'Your Empire Gym membership',
  sq: 'Anëtarësimi yt në Empire Gym',
  mk: 'Твојата членарина во Empire Gym',
};

export function reminderSubject(language: Language): string {
  return SUBJECTS[language];
}

// ---- Links ----

// WhatsApp "click to chat" with the message already typed in:
// https://wa.me/38970000012?text=Hi%20Arta%2C%20…  (digits only; the text URL-encoded,
// so spaces, commas, "ë", "ќ" and 💪 arrive exactly as written)
export function whatsappMessageUrl(phone: string, text: string): string {
  return `${whatsappLink(phone)}?text=${encodeURIComponent(text)}`;
}

// An email with subject and text already filled in (mailto:), also URL-encoded
export function mailtoUrl(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// ---- Texts on the page ----

// "Ends in 3 days" / "Ends tomorrow" / "Ends today" / "Ended yesterday" / "Ended 2 days ago"
// (translation key + number; separate keys for 1, because Macedonian says "1 ден" but "2 дена")
export function endText(daysLeft: number): { key: string; count: number } {
  if (daysLeft > 1) return { key: 'reminders.ends.many', count: daysLeft };
  if (daysLeft === 1) return { key: 'reminders.ends.one', count: 1 };
  if (daysLeft === 0) return { key: 'reminders.ends.today', count: 0 };
  if (daysLeft === -1) return { key: 'reminders.ended.one', count: 1 };
  return { key: 'reminders.ended.many', count: -daysLeft };
}

// "Reminded today" / "Reminded yesterday" / "Reminded 3 days ago", counted in the gym's
// days (Skopje): reminded at 23:50 and looked at 00:10 is "yesterday", not "today"
export function remindedText(lastRemindedAt: string, now: number): { key: string; count: number } {
  const remindedDay = Date.parse(dateInGym(new Date(lastRemindedAt))); // midnight UTC of that gym day
  const today = Date.parse(dateInGym(new Date(now)));
  const daysAgo = Math.round((today - remindedDay) / (24 * 60 * 60 * 1000)); // whole days between
  if (daysAgo <= 0) return { key: 'reminders.reminded.today', count: 0 };
  if (daysAgo === 1) return { key: 'reminders.reminded.one', count: 1 };
  return { key: 'reminders.reminded.many', count: daysAgo };
}
