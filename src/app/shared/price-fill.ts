import { effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl } from '@angular/forms';
import { MembershipPlan } from '../logic/membership';
import { suggestedAmount } from '../logic/prices';
import { InfoService } from './info.service';

// Fills in "Amount paid" from the price list (backend settings, via GET /api/info).
// Used by "New member" and "Add membership". Call it in a constructor (it uses inject()).
// - A plan is chosen → its price replaces the amount (a new plan, a new price).
// - The price list arrives late (slow server) → filled in only if the amount is still empty,
//   so nothing the desk typed (e.g. a discount) is overwritten.
// The amount stays a normal field: the desk can always change it.
// Returns "fill now if empty", e.g. after the form was reset.
export function fillAmountFromPrices(
  plan: FormControl<MembershipPlan>,
  amount: FormControl<string>, // a text field (see parseAmount)
): () => void {
  const info = inject(InfoService);

  // replace = true: overwrite what is there; false: only fill an empty field
  const fill = (replace: boolean) => {
    const price = suggestedAmount(info.prices(), plan.value);
    const empty = amount.value.trim() === '';
    if (price !== null && (replace || empty)) amount.setValue(String(price));
  };

  // takeUntilDestroyed: stops listening when the form goes away
  plan.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => fill(true));
  // Runs now, and again when the price list changes (arrives). untracked: only the prices
  // are watched, not the form.
  effect(() => {
    info.prices();
    untracked(() => fill(false));
  });

  return () => fill(false);
}
