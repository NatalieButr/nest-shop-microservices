import { TestBed } from '@angular/core/testing';
import { ProductCardSkeleton } from './product-card-skeleton';

/** 002-catalog T3 — AC-1.2: a placeholder card while products load. */
describe('ProductCardSkeleton', () => {
  it('is decoration only: hidden from screen readers, no text', async () => {
    const fixture = TestBed.createComponent(ProductCardSkeleton);
    await fixture.whenStable();
    const skeleton = fixture.nativeElement as HTMLElement;

    expect(skeleton.getAttribute('aria-hidden')).toBe('true');
    expect(skeleton.textContent?.trim()).toBe('');
  });
});
