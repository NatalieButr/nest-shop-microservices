import { Pipe, PipeTransform } from '@angular/core';

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/**
 * Cents → "$1,000.00". Money is integer cents everywhere (API, cart totals);
 * dividing by 100 happens only here, for display.
 */
export function formatMoney(cents: number): string {
  if (!Number.isInteger(cents)) throw new RangeError(`Money must be integer cents, got ${cents}`);
  return USD.format(cents / 100);
}

/** `{{ product.price | money }}` */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(cents: number): string {
    return formatMoney(cents);
  }
}
