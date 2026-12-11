import { effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { MembershipPlan } from '../logic/membership';
import { PriceName, suggestedAmount } from '../logic/prices';
import { InfoService } from './info.service';

// Fills in "Amount paid" from the price list (backend settings, via GET /api/info).
// Used by "New member", "Add membership" (item = the plan field) and "Day pass" (item = 'DAY_PASS').
// Call it in a constructor (it uses inject()).
// - A plan is chosen → its price replaces the amount (a new plan, a new price).
// - The price list arrives late (slow server) → filled in only if the amount is still empty,
//   so nothing the desk typed (e.g. a discount) is overwritten.
// The amount stays a normal field: the desk can always change it.
// Returns "fill now if empty", e.g. after the form was reset.
export function fillAmountFromPrices(
  item: FormControl<MembershipPlan> | 'DAY_PASS', // the plan field, or always the day pass
  amount: FormControl<string>, // a text field (see parseAmount)
): () => void {
  const info = inject(InfoService);
  const name = (): PriceName => (typeof item === 'string' ? item : item.value);

  // replace = true: overwrite what is there; false: only fill an empty field
  const fill = (replace: boolean) => {
    const price = suggestedAmount(info.prices(), name());
    const empty = amount.value.trim() === '';
    if (price !== null && (replace || empty)) amount.setValue(String(price));
  };

  // A plan field: a new plan, a new price. takeUntilDestroyed: stops when the form goes away.
  if (typeof item !== 'string')
    item.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => fill(true));
  // Runs now, and again when the price list changes (arrives). untracked: only the prices
  // are watched, not the form.
  effect(() => {
    info.prices();
    untracked(() => fill(false));
  });

  return () => fill(false);
}
