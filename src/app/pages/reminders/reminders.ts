import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { Language } from '../../logic/language';
import { LoadState } from '../../logic/load-state';
import {
  endText,
  mailtoUrl,
  remindedText,
  Reminder,
  reminderMessage,
  reminderSubject,
  whatsappMessageUrl,
} from '../../logic/reminders';
import { LanguageService } from '../../shared/language.service';
import { RemindersService } from '../../shared/reminders.service';

// The message languages the owner can pick, named in their own language (like the header)
const MESSAGE_LANGUAGES: { code: Language; name: string }[] = [
  { code: 'sq', name: 'Shqip' },
  { code: 'mk', name: 'Македонски' },
  { code: 'en', name: 'English' },
];

// The owner's renewal reminders: members whose membership ends soon or ended in the last
// 14 days. "Send WhatsApp" (or "Email" without a phone) opens a ready-made message and
// marks the member as reminded. The texts and links come from logic/reminders.ts.
@Component({
  selector: 'app-reminders-page',
  imports: [TranslatePipe], // translate in the template
  templateUrl: './reminders.html',
  styleUrl: './reminders.scss',
  host: { class: 'page' }, // normal page width (see styles.scss)
})
export class RemindersPage {
  private readonly reminders = inject(RemindersService);

  protected readonly messageLanguages = MESSAGE_LANGUAGES;
  // The language of the messages: the app's language at first, the owner can change it
  protected readonly messageLanguage = signal<Language>(inject(LanguageService).language());

  protected readonly state = signal<LoadState<Reminder[]>>({ status: 'loading' });
  private readonly loadedAt = signal(Date.now()); // "now" for "Reminded 2 days ago"
  private readonly failedIds = signal<number[]>([]); // memberships whose "reminded" couldn't be saved

  private request?: Subscription;
  private readonly marks = new Subscription(); // all "reminded" requests, stopped when leaving

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      this.marks.unsubscribe();
    });
  }

  // First load and "Try again"
  protected load(): void {
    this.request?.unsubscribe();
    this.state.set({ status: 'loading' });
    this.request = this.reminders.list().subscribe({
      next: (list) => {
        this.loadedAt.set(Date.now());
        this.state.set({ status: 'ready', data: list });
      },
      error: () => this.state.set({ status: 'error' }),
    });
  }

  // Everything one row shows, worked out once (and again when the message language changes)
  protected readonly rows = computed(() => {
    const state = this.state();
    if (state.status !== 'ready') return [];
    const language = this.messageLanguage();
    const failed = this.failedIds();
    return state.data.map((reminder) => {
      const message = reminderMessage(reminder, language);
      return {
        reminder,
        end: endText(reminder.daysLeft), // "Ends in 3 days" / "Ended 2 days ago"
        ended: reminder.daysLeft < 0,
        reminded: reminder.lastRemindedAt
          ? remindedText(reminder.lastRemindedAt, this.loadedAt())
          : null,
        whatsappUrl: reminder.phoneNumber
          ? whatsappMessageUrl(reminder.phoneNumber, message)
          : null,
        mailUrl: reminder.email // no email (a walk-in): no email link
          ? mailtoUrl(reminder.email, reminderSubject(language), message)
          : null,
        saveFailed: failed.includes(reminder.membershipId),
      };
    });
  });

  // The owner opened WhatsApp or email for this member: save "reminded now".
  // The link itself still opens (this runs next to it, it doesn't stop it).
  protected markReminded(reminder: Reminder): void {
    this.failedIds.update((ids) => ids.filter((id) => id !== reminder.membershipId)); // try again cleanly
    this.marks.add(
      this.reminders.markReminded(reminder.membershipId).subscribe({
        next: (mark) => this.setRemindedAt(reminder.membershipId, mark.remindedAt),
        error: () => this.failedIds.update((ids) => [...ids, reminder.membershipId]),
      }),
    );
  }

  // Show "Reminded today" on that row (a new list: signals need a new value)
  private setRemindedAt(membershipId: number, remindedAt: string): void {
    const state = this.state();
    if (state.status !== 'ready') return;
    this.loadedAt.set(Date.now());
    this.state.set({
      status: 'ready',
      data: state.data.map((r) =>
        r.membershipId === membershipId ? { ...r, lastRemindedAt: remindedAt } : r,
      ),
    });
  }
}
