export const MAX_CART_QUANTITY = 99;

/** Highest quantity a line may reach; unknown stock only applies the global cap. */
export function cartLimit(stock: number | null | undefined) {
  return stock == null || stock <= 0 ? MAX_CART_QUANTITY : Math.min(MAX_CART_QUANTITY, stock);
}

/** What to tell the shopper about a line they cannot order as it is, or ''. */
export function stockProblem(
  line: { quantity: number; in_stock: boolean; stock_quantity?: number },
  showQuantity: boolean
) {
  if (!line.in_stock) return 'Nu mai este în stoc. Elimină produsul din coș.';
  if (line.stock_quantity == null || line.quantity <= line.stock_quantity) return '';
  return showQuantity
    ? `Doar ${line.stock_quantity} în stoc. Redu cantitatea.`
    : 'Cantitatea depășește stocul disponibil. Redu cantitatea.';
}
