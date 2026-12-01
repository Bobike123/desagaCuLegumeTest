/**
 * Cart totals for the checkout page (cos/+page.svelte). Orders are pickup-only,
 * so there is no delivery fee; place_order stays the authority on the amount.
 */
export type CartSummaryLine = { price: number; quantity: number };

export function computeCartSummary(items: readonly CartSummaryLine[]) {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return { itemCount, total };
}
