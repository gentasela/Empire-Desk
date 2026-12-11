// Pure rules for the price list (from GET /api/info): no Angular, easy to test.
// The prices live in ONE place, the backend settings; the frontend only reads them.
import { MEMBERSHIP_PLANS, MembershipPlan } from './membership';

// Everything in the price list: the membership plans and the day pass (one visit)
export type PriceName = MembershipPlan | 'DAY_PASS';
const PRICE_NAMES: readonly PriceName[] = [...MEMBERSHIP_PLANS, 'DAY_PASS'];

// What each costs in whole denars; one can be missing (e.g. no answer yet)
export type Prices = Partial<Record<PriceName, number>>;

// Read the "prices" part of the answer, checked value by value (it can contain anything):
// only known names with a whole, non-negative number count.
export function readPrices(raw: unknown): Prices {
  const prices: Prices = {};
  if (typeof raw !== 'object' || raw === null) return prices;
  for (const name of PRICE_NAMES) {
    const value = (raw as Record<string, unknown>)[name];
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) prices[name] = value;
  }
  return prices;
}

// The amount to fill in for a plan or the day pass: its price, or null when we don't know it
export function suggestedAmount(prices: Prices, name: PriceName): number | null {
  return prices[name] ?? null;
}
