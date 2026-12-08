/**
 * Email-safe building blocks: table layout + inline styles only
 * (Gmail/Outlook ignore <style>, flexbox and most modern CSS).
 */

export const COLORS = {
  brand: '#4F46E5',
  text: '#1F2937',
  muted: '#6B7280',
  border: '#E5E7EB',
  background: '#F3F4F6',
  success: { fg: '#047857', bg: '#D1FAE5' },
  warning: { fg: '#B45309', bg: '#FEF3C7' },
  danger: { fg: '#B91C1C', bg: '#FEE2E2' },
} as const;

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Any value that came from outside (email, reason, ids) must be escaped: HTML injection works in emails too. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const formatMoney = (cents: number) => `$${(cents / 100).toFixed(2)}`;
export const shortId = (id: string) => id.slice(0, 8).toUpperCase();

type Tone = 'success' | 'warning' | 'danger';

export function badge(label: string, tone: Tone): string {
  const { fg, bg } = COLORS[tone];
  return `<span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${bg};color:${fg};font-size:12px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;">${escapeHtml(label)}</span>`;
}

export function paragraph(html: string): string {
  return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${COLORS.text};">${html}</p>`;
}

export function note(html: string, tone: Tone): string {
  const { fg, bg } = COLORS[tone];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;"><tr><td style="padding:12px 16px;border-radius:8px;background:${bg};color:${fg};font-size:14px;line-height:1.5;">${html}</td></tr></table>`;
}

/** Key/value summary block, e.g. Order / Amount. */
export function summary(rows: Array<[label: string, value: string]>): string {
  const cells = rows
    .map(
      ([label, value], i) =>
        `<tr><td style="padding:10px 0;${i ? `border-top:1px solid ${COLORS.border};` : ''}font-size:14px;color:${COLORS.muted};">${escapeHtml(label)}</td><td align="right" style="padding:10px 0;${i ? `border-top:1px solid ${COLORS.border};` : ''}font-size:14px;font-weight:600;color:${COLORS.text};">${value}</td></tr>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;">${cells}</table>`;
}

/** Order lines with a total row. Values are already formatted/escaped by the caller. */
export function itemsTable(
  lines: Array<{ label: string; qty: number; amount: string }>,
  total: string,
): string {
  const head = `<tr><th align="left" style="padding:8px 0;font-size:12px;font-weight:600;color:${COLORS.muted};text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid ${COLORS.border};">Item</th><th align="center" style="padding:8px 0;font-size:12px;font-weight:600;color:${COLORS.muted};text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid ${COLORS.border};">Qty</th><th align="right" style="padding:8px 0;font-size:12px;font-weight:600;color:${COLORS.muted};text-transform:uppercase;letter-spacing:0.04em;border-bottom:1px solid ${COLORS.border};">Amount</th></tr>`;
  const body = lines
    .map(
      (line) =>
        `<tr><td style="padding:10px 0;font-size:14px;color:${COLORS.text};border-bottom:1px solid ${COLORS.border};">${line.label}</td><td align="center" style="padding:10px 0;font-size:14px;color:${COLORS.text};border-bottom:1px solid ${COLORS.border};">${line.qty}</td><td align="right" style="padding:10px 0;font-size:14px;color:${COLORS.text};border-bottom:1px solid ${COLORS.border};">${line.amount}</td></tr>`,
    )
    .join('');
  const foot = `<tr><td colspan="2" style="padding:12px 0;font-size:15px;font-weight:700;color:${COLORS.text};">Total</td><td align="right" style="padding:12px 0;font-size:15px;font-weight:700;color:${COLORS.text};">${total}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;border-collapse:collapse;">${head}${body}${foot}</table>`;
}

/**
 * Full document: grey background, centered 560px white card, brand header and footer.
 * `preheader` is the hidden preview line shown next to the subject in the inbox list.
 */
export function layout(options: {
  title: string;
  preheader: string;
  status?: string;
  body: string;
}): string {
  const { title, preheader, status = '', body } = options;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.background};font-family:${FONT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.background};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:12px;border:1px solid ${COLORS.border};">
<tr><td style="padding:24px 32px;border-bottom:1px solid ${COLORS.border};">
<span style="font-size:18px;font-weight:700;color:${COLORS.brand};letter-spacing:-0.01em;">Nest&nbsp;Shop</span>
</td></tr>
<tr><td style="padding:32px;">
${status ? `<div style="margin:0 0 16px;">${status}</div>` : ''}
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:700;color:${COLORS.text};">${escapeHtml(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:20px 32px;border-top:1px solid ${COLORS.border};font-size:12px;line-height:1.5;color:${COLORS.muted};">
You received this email because you have an account at Nest Shop.<br>This is a demo project: no real payments are made.
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
