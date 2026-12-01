import { describe, expect, it } from 'vitest';
import { computeCartSummary } from './cart-summary';

describe('computeCartSummary', () => {
  it('sums item count and total across lines, with no delivery fee', () => {
    expect(
      computeCartSummary([
        { price: 10, quantity: 2 },
        { price: 5, quantity: 3 },
      ])
    ).toEqual({ itemCount: 5, total: 35 });
  });

  it('is zero for an empty cart', () => {
    expect(computeCartSummary([])).toEqual({ itemCount: 0, total: 0 });
  });
});
