import { ProductCategory } from '../api/models';
import { IconName } from '../ui/icon';

export interface CategoryLook {
  label: string;
  icon: IconName;
  /** CSS colours: `--color-cat-<token>` (strong) and `--color-cat-<token>-soft` (tokens.scss). */
  token: string;
}

/**
 * design-system.md, "Category covers". A Record over the enum, so a category added to the API
 * fails the build here instead of rendering a blank card.
 */
export const CATEGORIES: Record<ProductCategory, CategoryLook> = {
  [ProductCategory.GIFT_CARD]: { label: 'Gift card', icon: 'gift', token: 'gift-card' },
  [ProductCategory.COURSE]: { label: 'Course', icon: 'graduation-cap', token: 'course' },
  [ProductCategory.LICENSE]: { label: 'License', icon: 'key-round', token: 'license' },
  [ProductCategory.TICKET]: { label: 'Ticket', icon: 'ticket', token: 'ticket' },
};
