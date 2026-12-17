/** "#3F2A91C4": the first 8 hex digits of the order UUID, like a receipt number (design system: ids in mono). */
export function shortOrderId(id: string): string {
  return `#${id.replaceAll('-', '').slice(0, 8).toUpperCase()}`;
}
