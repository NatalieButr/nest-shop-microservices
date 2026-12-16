import { ProductCategory } from '../api/models';
import { CATEGORIES } from './category';

/** 002-catalog T1 — AC-1.1: every category has a label, an icon and colours (design system, "Category covers"). */
describe('CATEGORIES', () => {
  it.each([
    [ProductCategory.GIFT_CARD, 'Gift card', 'gift', 'gift-card'],
    [ProductCategory.COURSE, 'Course', 'graduation-cap', 'course'],
    [ProductCategory.LICENSE, 'License', 'key-round', 'license'],
    [ProductCategory.TICKET, 'Ticket', 'ticket', 'ticket'],
  ])('%s → %s, icon %s, colours --color-cat-%s', (category, label, icon, token) => {
    expect(CATEGORIES[category]).toEqual({ label, icon, token });
  });

  it('covers every category the API knows', () => {
    expect(Object.keys(CATEGORIES).sort()).toEqual(Object.values(ProductCategory).sort());
  });
});
