import {
  OrderCancelledEvent,
  OrderCreatedEvent,
  OrderPaidEvent,
  PaymentFailedEvent,
  PaymentRefundedEvent,
  UserRegisteredEvent,
} from '@app/common';
import {
  badge,
  escapeHtml,
  formatMoney,
  itemsTable,
  layout,
  note,
  paragraph,
  shortId,
  summary,
} from './layout';

export interface EmailMessage {
  subject: string;
  text: string;
  html: string;
}

export function welcomeEmail(event: UserRegisteredEvent): EmailMessage {
  const title = 'Welcome to Nest Shop';
  return {
    subject: title,
    text: [
      `Hi ${event.email},`,
      '',
      'Your account is ready. You can now browse products and place orders.',
      'We will email you every time something happens with your orders.',
    ].join('\n'),
    html: layout({
      title,
      preheader: 'Your account is ready.',
      body:
        paragraph(`Hi <b>${escapeHtml(event.email)}</b>,`) +
        paragraph('Your account is ready. You can now browse products and place orders.') +
        paragraph('We will email you every time something happens with your orders.'),
    }),
  };
}

export function orderCreatedEmail(event: OrderCreatedEvent): EmailMessage {
  const id = shortId(event.orderId);
  const total = formatMoney(event.totalAmount);
  const title = 'We received your order';
  return {
    subject: `Order #${id} received`,
    text: [
      `We received your order #${id}.`,
      '',
      ...event.items.map(
        (item) =>
          `- ${item.quantity} x ${formatMoney(item.unitPrice)} = ${formatMoney(item.quantity * item.unitPrice)}`,
      ),
      `Total: ${total}`,
      '',
      'We are processing the payment and will email you as soon as it is done.',
    ].join('\n'),
    html: layout({
      title,
      preheader: `Order #${id} — ${total}. Waiting for payment.`,
      status: badge('Awaiting payment', 'warning'),
      body:
        paragraph(`Thanks for your order <b>#${id}</b>. Here is what you ordered:`) +
        itemsTable(
          event.items.map((item) => ({
            label: `Product <span style="font-family:monospace;color:#6B7280;">${escapeHtml(shortId(item.productId))}</span> · ${formatMoney(item.unitPrice)}`,
            qty: item.quantity,
            amount: formatMoney(item.quantity * item.unitPrice),
          })),
          total,
        ) +
        paragraph('We are processing the payment and will email you as soon as it is done.'),
    }),
  };
}

/** Sent on order.paid: only for an order that really became PAID (not for a late, refunded payment). */
export function orderPaidEmail(event: OrderPaidEvent): EmailMessage {
  const id = shortId(event.orderId);
  const amount = formatMoney(event.totalAmount);
  const title = 'Payment received';
  return {
    subject: `Order #${id} is paid`,
    text: [
      `Payment of ${amount} for order #${id} succeeded.`,
      `Payment reference: ${shortId(event.paymentId)}`,
      '',
      'Thank you for shopping with us!',
    ].join('\n'),
    html: layout({
      title,
      preheader: `${amount} paid for order #${id}. Thank you!`,
      status: badge('Paid', 'success'),
      body:
        paragraph(`Your payment went through and order <b>#${id}</b> is confirmed.`) +
        summary([
          ['Order', `#${id}`],
          ['Amount paid', amount],
          ['Payment reference', escapeHtml(shortId(event.paymentId))],
        ]) +
        paragraph('Thank you for shopping with us!'),
    }),
  };
}

export function paymentFailedEmail(event: PaymentFailedEvent): EmailMessage {
  const id = shortId(event.orderId);
  const title = 'Your order was cancelled';
  return {
    subject: `Order #${id} was cancelled`,
    text: [
      `Payment for order #${id} failed: ${event.reason}.`,
      'The order was cancelled and you have not been charged.',
      '',
      'You can place the order again with a different payment method.',
    ].join('\n'),
    html: layout({
      title,
      preheader: `Payment for order #${id} failed. You have not been charged.`,
      status: badge('Cancelled', 'danger'),
      body:
        paragraph(
          `We could not process the payment for order <b>#${id}</b>, so the order was cancelled.`,
        ) +
        note(`<b>Reason:</b> ${escapeHtml(event.reason)}`, 'danger') +
        paragraph(
          'You have not been charged. You can place the order again with a different payment method.',
        ),
    }),
  };
}

export function orderCancelledEmail(event: OrderCancelledEvent): EmailMessage {
  const id = shortId(event.orderId);
  const title = 'Your order was cancelled';
  return {
    subject: `Order #${id} was cancelled`,
    text: [
      `Order #${id} was cancelled: ${event.reason}.`,
      'If your payment went through in the meantime, it will be refunded in full and we will email you.',
      '',
      'You can place the order again at any time.',
    ].join('\n'),
    html: layout({
      title,
      preheader: `Order #${id} was cancelled: ${event.reason}.`,
      status: badge('Cancelled', 'danger'),
      body:
        paragraph(
          `We did not receive the payment for order <b>#${id}</b> in time, so the order was cancelled.`,
        ) +
        note(`<b>Reason:</b> ${escapeHtml(event.reason)}`, 'danger') +
        paragraph(
          'If your payment went through in the meantime, it will be refunded in full and we will email you. You can place the order again at any time.',
        ),
    }),
  };
}

export function paymentRefundedEmail(event: PaymentRefundedEvent): EmailMessage {
  const id = shortId(event.orderId);
  const amount = formatMoney(event.amount);
  const title = 'Your payment was refunded';
  return {
    subject: `Refund for order #${id}`,
    text: [
      `We refunded ${amount} for the cancelled order #${id}.`,
      `Reason: ${event.reason}.`,
      `Payment reference: ${shortId(event.paymentId)}`,
      '',
      'The money usually reaches your account within a few business days.',
    ].join('\n'),
    html: layout({
      title,
      preheader: `${amount} refunded for order #${id}.`,
      status: badge('Refunded', 'success'),
      body:
        paragraph(`Order <b>#${id}</b> was cancelled, so we returned your payment in full.`) +
        summary([
          ['Order', `#${id}`],
          ['Amount refunded', amount],
          ['Payment reference', escapeHtml(shortId(event.paymentId))],
        ]) +
        note(`<b>Reason:</b> ${escapeHtml(event.reason)}`, 'danger') +
        paragraph('The money usually reaches your account within a few business days.'),
    }),
  };
}
