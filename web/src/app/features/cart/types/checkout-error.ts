/** `unavailable`: 400, a product left the catalog (AC-1.4). `failed`: 5xx or network. */
export type CheckoutError = 'unavailable' | 'failed';
