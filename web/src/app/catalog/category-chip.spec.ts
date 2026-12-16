import { TestBed } from '@angular/core/testing';
import { ProductCategory } from '../api/models';
import { CategoryChip } from './category-chip';

/** 002-catalog T3 — AC-1.1: the category of a product, with its colours (design system "Category chip"). */
describe('CategoryChip', () => {
  const render = async (category: ProductCategory) => {
    const fixture = TestBed.createComponent(CategoryChip);
    fixture.componentRef.setInput('category', category);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };

  it('shows the category label', async () => {
    expect((await render(ProductCategory.GIFT_CARD)).textContent?.trim()).toBe('Gift card');
  });

  it('takes its colours from the category tokens', async () => {
    const chip = await render(ProductCategory.COURSE);

    expect(chip.style.getPropertyValue('--cat')).toBe('var(--color-cat-course)');
    expect(chip.style.getPropertyValue('--cat-soft')).toBe('var(--color-cat-course-soft)');
  });
});
