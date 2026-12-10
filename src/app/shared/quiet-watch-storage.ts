// Where "Tell me when it's quiet" is saved, so a watch survives a page reload.
// In its own file because two places need it: the QuietWatcher (load and save)
// and AuthService.logout() (logging out always ends the watch).
import { QuietWatch } from '../logic/quiet-watch';

const STORAGE_KEY = 'empire-desk.quiet-watch';

// localStorage can throw (private mode, blocked storage): then the watch just isn't kept
export function loadWatch(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

// Save the watch, or with null forget it
export function saveWatch(watch: QuietWatch | null): void {
  try {
    if (watch) localStorage.setItem(STORAGE_KEY, JSON.stringify(watch));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // not saved: the watch still runs while the page is open
  }
}
