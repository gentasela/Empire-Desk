// Pure rules for the price list (from GET /api/info): no Angular, easy to test.
// The prices live in ONE place, the backend settings; the frontend only reads them.
import { MEMBERSHIP_PLANS, MembershipPlan } from './membership';

// What each plan costs in whole denars; a plan can be missing (e.g. no answer yet)
export type Prices = Partial<Record<MembershipPlan, number>>;

// Read the "prices" part of the answer, checked value by value (it can contain anything):
// only known plans with a whole, non-negative number count.
export function readPrices(raw: unknown): Prices {
  const prices: Prices = {};
  if (typeof raw !== 'object' || raw === null) return prices;
  for (const plan of MEMBERSHIP_PLANS) {
    const value = (raw as Record<string, unknown>)[plan];
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) prices[plan] = value;
  }
  return prices;
}

// The amount to fill in for a plan: its price, or null when we don't know it
export function suggestedAmount(prices: Prices, plan: MembershipPlan): number | null {
  return prices[plan] ?? null;
}
