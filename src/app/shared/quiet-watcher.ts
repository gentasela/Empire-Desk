import { HttpClient } from '@angular/common/http';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import { Subscription } from 'rxjs';
import { environment } from '../../environments/environment';
import { BusyAnswer, peopleKey } from '../logic/busy';
import {
  hasExpired,
  isOwnWatch,
  notifyMode,
  NotifyMode,
  QuietWatch,
  readWatch,
  shouldNotify,
  watchEnd,
  WatchHours,
  watchOwner,
} from '../logic/quiet-watch';
import { AuthService } from './auth.service';
import { loadWatch, saveWatch } from './quiet-watch-storage';

// How often to check while watching (also when the tab is in the background:
// that's when a notification is most useful; browsers allow one check a minute there)
export const WATCH_CHECK_MS = 60_000;

// "Tell me when it's quiet": watches GET /api/busy for up to 1, 2 or 4 hours and tells
// the member once when the gym is open and quiet — by a browser notification if allowed,
// and always with a banner on the page. Provided by the /busy page only (works logged out).
@Injectable()
export class QuietWatcher {
  private readonly http = inject(HttpClient);
  private readonly translate = inject(TranslateService);
  private readonly title = inject(Title);
  private readonly auth = inject(AuthService);

  // The running watch, or null
  private readonly current = signal<QuietWatch | null>(null);
  readonly watch = this.current.asReadonly();

  // It's quiet: how many people were inside (shown in the banner until "Got it")
  private readonly foundState = signal<number | null>(null);
  readonly found = this.foundState.asReadonly();

  // The time ran out: the chosen hours (for "No quiet moment in the last 2 hours")
  private readonly expiredState = signal<WatchHours | null>(null);
  readonly expired = this.expiredState.asReadonly();

  // How the member can be told (notification, or only on the page)
  private readonly mode = signal<NotifyMode>(this.currentMode());
  readonly notify = this.mode.asReadonly();

  private timer?: ReturnType<typeof setInterval>;
  private request?: Subscription;
  // The tab title prefix while it says "(Quiet!) …" (null = not now), and the observer that
  // puts it back when something else changes the title (the page title is set again after
  // the translations load, or when the language changes)
  private titlePrefix: string | null = null;
  private titleObserver?: MutationObserver;

  constructor() {
    // A watch saved before a reload: go on with it (or say it ran out meanwhile).
    // Login and logout always happen away from /busy, so this check runs every time
    // the person changes: someone else's watch (or one from an older version) is forgotten.
    const saved = readWatch(loadWatch());
    const email = this.auth.user()?.email ?? null; // null = logged out (guest)
    if (!saved || !isOwnWatch(saved, email)) {
      saveWatch(null); // nothing to keep
    } else if (hasExpired(saved, Date.now())) {
      this.expiredState.set(saved.hours);
      saveWatch(null);
    } else {
      this.begin(saved);
    }

    // The page is left: stop, and give the tab its title back
    inject(DestroyRef).onDestroy(() => {
      this.stopTimer();
      this.restoreTitle();
    });
  }

  // The button. Asks for notification permission HERE (only after a click, never on page load),
  // then starts watching — also when the member says no: then only the page tells them.
  async start(hours: WatchHours): Promise<void> {
    if (this.mode() === 'ask') {
      try {
        await Notification.requestPermission(); // the browser shows "Allow notifications?"
      } catch {
        // very old browsers: the answer is read below anyway
      }
      this.mode.set(this.currentMode());
    }
    this.foundState.set(null);
    this.expiredState.set(null);
    this.restoreTitle();
    const owner = watchOwner(this.auth.user()?.email ?? null); // who pressed the button
    const watch: QuietWatch = { until: watchEnd(Date.now(), hours), hours, owner };
    saveWatch(watch);
    this.begin(watch);
  }

  // "Stop watching"
  stop(): void {
    this.stopTimer();
    this.current.set(null);
    saveWatch(null);
  }

  // "Got it" on the banner: hide it and give the tab its title back
  dismiss(): void {
    this.foundState.set(null);
    this.expiredState.set(null);
    this.restoreTitle();
  }

  // Check now, then every minute
  private begin(watch: QuietWatch): void {
    this.stopTimer();
    this.current.set(watch);
    this.check();
    this.timer = setInterval(() => this.check(), WATCH_CHECK_MS);
  }

  private check(): void {
    const watch = this.current();
    if (!watch) return;
    if (hasExpired(watch, Date.now())) {
      this.stop();
      this.expiredState.set(watch.hours); // "No quiet moment in the last 2 hours."
      return;
    }
    this.request?.unsubscribe(); // never two at once
    this.request = this.http.get<BusyAnswer>(`${environment.apiUrl}/api/busy`).subscribe({
      next: (answer) => {
        // The rule (logic/quiet-watch.ts): open AND quiet. Closed → keep waiting.
        if (this.current() && shouldNotify(answer.now)) {
          this.stop();
          this.tell(answer.now.inside);
        }
      },
      error: () => {
        // No answer this time: simply try again in a minute
      },
    });
  }

  // It's quiet: the banner always; a notification if allowed, otherwise the tab title
  private tell(inside: number): void {
    this.foundState.set(inside);
    const message = this.translate.instant('busy.watch.quietNow', {
      count: inside,
      people: this.translate.instant(peopleKey(inside)),
    });
    if (this.mode() === 'on') {
      try {
        // tag: a second one would replace this one instead of piling up
        new Notification(message, { icon: 'empire-logo-icon.png', tag: 'empire-quiet' });
        return;
      } catch {
        // some phones only allow notifications from an installed app: use the title instead
      }
    }
    this.markTitle();
    // Watch the <title>: if anything replaces it, add the prefix again
    const titleElement = document.querySelector('title');
    if (titleElement && typeof MutationObserver !== 'undefined') {
      this.titleObserver?.disconnect();
      this.titleObserver = new MutationObserver(() => this.markTitle());
      this.titleObserver.observe(titleElement, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    }
  }

  // "(Quiet!) How busy · Empire Desk" — unless the prefix is already there
  private markTitle(): void {
    const prefix = this.translate.instant('busy.watch.titlePrefix'); // in the current language
    const current = this.withoutPrefix(this.title.getTitle());
    if (this.title.getTitle() !== `${prefix} ${current}`)
      this.title.setTitle(`${prefix} ${current}`);
    this.titlePrefix = prefix;
  }

  // Take only our prefix off again ("Got it", or the page is left)
  private restoreTitle(): void {
    this.titleObserver?.disconnect();
    this.titleObserver = undefined;
    this.title.setTitle(this.withoutPrefix(this.title.getTitle()));
    this.titlePrefix = null;
  }

  private withoutPrefix(title: string): string {
    const prefix = this.titlePrefix;
    return prefix && title.startsWith(`${prefix} `) ? title.slice(prefix.length + 1) : title;
  }

  private stopTimer(): void {
    clearInterval(this.timer);
    this.request?.unsubscribe();
  }

  // What the browser allows right now
  private currentMode(): NotifyMode {
    const supported = typeof Notification !== 'undefined';
    return notifyMode(supported, supported ? Notification.permission : undefined);
  }
}
