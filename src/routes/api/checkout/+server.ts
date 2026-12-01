import { json } from '@sveltejs/kit';
import { logRouteError } from '$lib/server/log';
import { normalizeCartItems } from '$lib/server/cart-validation';
import { mapRpcError } from '$lib/server/checkout-errors';
import { sendOrderNotification } from '$lib/server/order-mail';
import { createAdminClient } from '$lib/server/supabase';
import {
  arrayField,
  cleanString,
  enumField,
  LIMITS,
  nullableStringField,
  readJsonBody,
  RequestValidationError,
  stringField,
  validationErrorResponse,
} from '$lib/server/validation';

type CheckoutRpcOrder = {
  order_id: number | string;
  order_number: string;
  status: string;
  payment_status: string;
  fulfillment_status: string;
  total_amount: number | string;
  currency_code: string;
  created_at: string;
};

const IDEMPOTENCY_KEY_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Required: without a key, place_order skips all replay protection and a
// retried POST creates a duplicate order. The client always sends one.
function requireIdempotencyKey(value: unknown) {
  const key = cleanString(value);
  if (!key) {
    throw new RequestValidationError('Cheia de idempotency este obligatorie.');
  }
  if (!IDEMPOTENCY_KEY_PATTERN.test(key)) {
    throw new RequestValidationError('Cheia de idempotency este invalidă.');
  }
  return key.toLowerCase();
}

function checkoutErrorResponse(error: unknown) {
  const match = mapRpcError(error);
  if (match) return json({ error: match.error }, { status: match.status });

  const requestId = logRouteError('Checkout RPC failed', error);
  return json({ error: 'Nu am putut finaliza comanda. Încearcă din nou.', requestId }, { status: 500 });
}

// place_order stays the authority on stock; this only names what ran out.
async function shortStockResponse(
  admin: ReturnType<typeof createAdminClient>,
  items: Array<{ productId: string | number; quantity: number }>
) {
  try {
    const { data } = await admin
      .from('products')
      .select('product_id, name, stock_quantity')
      .in('product_id', items.map((item) => Number(item.productId)));
    const names = (data ?? [])
      .filter((row) =>
        items.some((item) => Number(item.productId) === Number(row.product_id) && item.quantity > Number(row.stock_quantity))
      )
      .map((row) => row.name);
    if (names.length === 0) return null;
    return json({ error: `Stoc insuficient pentru: ${names.join(', ')}. Redu cantitatea din coș.` }, { status: 409 });
  } catch {
    return null;
  }
}

export async function POST({ locals, request }) {
  if (locals.isAdmin) {
    return json({ error: 'Adminii nu pot face comenzi.' }, { status: 403 });
  }

  try {
    const body = await readJsonBody(request, { maxBytes: LIMITS.largeJson });
    const items = normalizeCartItems(arrayField(body, 'items', 100));

    if (items.length === 0) {
      return json({ error: 'Coșul este gol.' }, { status: 400 });
    }

    const fullName =
      stringField(body, 'fullName', { max: 120, fieldLabel: 'Numele complet' }) ||
      (locals.user?.fullName ?? '');
    const phone =
      stringField(body, 'phone', { max: 30, fieldLabel: 'Telefonul' }) ||
      (locals.user?.phone ?? '');
    const email =
      stringField(body, 'email', {
        max: 255,
        fieldLabel: 'Emailul',
        pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      }) ||
      (locals.user?.email ?? '');
    // Pickup is the only supported fulfillment method.
    enumField(body, 'deliveryMethod', ['PICKUP'], 'PICKUP');
    const deliveryMethod = 'pickup';
    const customerMessage = stringField(body, 'customerMessage', {
      max: LIMITS.message,
      fieldLabel: 'Mesajul',
    });
    const paymentMethod = enumField(body, 'paymentMethod', ['CASH_ON_DELIVERY'], 'CASH_ON_DELIVERY');

    if (!fullName) {
      return json({ error: 'Numele complet este obligatoriu.' }, { status: 400 });
    }

    if (!phone) {
      return json({ error: 'Telefonul este obligatoriu.' }, { status: 400 });
    }

    const addressLine1 = stringField(body, 'addressLine1', { max: 180, fieldLabel: 'Adresa' });
    const addressLine2 = nullableStringField(body, 'addressLine2', { max: 180, fieldLabel: 'Detalii adresă' });
    const city = stringField(body, 'city', { max: 90, fieldLabel: 'Orașul' });
    const stateRegion = stringField(body, 'stateRegion', { max: 90, fieldLabel: 'Județul' });
    const postalCode = stringField(body, 'postalCode', { max: 20, fieldLabel: 'Codul poștal' });
    const countryCode = stringField(body, 'countryCode', {
      max: 2,
      defaultValue: 'RO',
      fieldLabel: 'Țara',
      pattern: /^[A-Z]{2}$/i,
    }).toUpperCase();

    const idempotencyKey = requireIdempotencyKey(body.idempotencyKey ?? request.headers.get('idempotency-key'));
    const admin = createAdminClient();
    const orderResult = await admin
      .rpc('place_order', {
        p_user_id: locals.user?.id ?? null,
        p_items: items.map((item) => ({
          productId: Number(item.productId),
          quantity: item.quantity,
        })),
        p_full_name: fullName,
        p_phone: phone,
        p_email: email || null,
        p_delivery_method: deliveryMethod,
        p_payment_method: paymentMethod,
        p_address_line1: addressLine1 || null,
        p_address_line2: addressLine2,
        p_city: city || null,
        p_state_region: stateRegion || null,
        p_postal_code: postalCode || null,
        p_country_code: countryCode,
        p_customer_message: customerMessage || null,
        p_idempotency_key: idempotencyKey,
      })
      .single();

    if (orderResult.error) {
      if (orderResult.error.message?.includes('Insufficient stock')) {
        const named = await shortStockResponse(admin, items);
        if (named) return named;
      }
      return checkoutErrorResponse(orderResult.error);
    }

    if (!orderResult.data) {
      return checkoutErrorResponse(new Error('Checkout returned no order.'));
    }

    const order = orderResult.data as CheckoutRpcOrder;

    // Awaited (Vercel may freeze the function after the response), but never
    // allowed to fail the order. A replayed idempotency key mails again.
    try {
      const { data: orderItems, error: itemsError } = await admin
        .from('order_items')
        .select('product_name, quantity, unit_price, line_total')
        .eq('order_id', order.order_id);
      if (itemsError) throw itemsError;

      await sendOrderNotification({
        orderNumber: order.order_number,
        total: Number(order.total_amount),
        currency: order.currency_code,
        fullName,
        phone,
        email,
        message: customerMessage,
        items: orderItems ?? [],
      });
    } catch (mailError) {
      logRouteError('Order notification email failed', mailError);
    }

    return json(
      {
        success: true,
        order: {
          id: String(order.order_id),
          orderNumber: order.order_number,
          status: order.status,
          paymentStatus: order.payment_status,
          fulfillmentStatus: order.fulfillment_status,
          total: Number(order.total_amount),
          currency: order.currency_code,
          createdAt: order.created_at,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    const validation = validationErrorResponse(error);
    if (validation) return validation;

    return checkoutErrorResponse(error);
  }
}
