import { Component, computed, input } from '@angular/core';
import { ProductCategory } from '@api/models';
import { Icon } from '@shared/ui/icon';
import { CATEGORIES } from '@shared/category';

/** design-system.md "Category chip": soft background, strong text, icon. */
@Component({
  selector: 'app-category-chip',
  imports: [Icon],
  template: `<app-icon [name]="look().icon" [size]="14" />{{ look().label }}`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 24px;
      padding: 0 10px;
      border-radius: var(--radius-full);
      background: var(--cat-soft);
      color: var(--cat);
      font: 600 12px / 1 var(--font-body);
      white-space: nowrap;
    }
  `,
  host: {
    '[style.--cat]': "'var(--color-cat-' + look().token + ')'",
    '[style.--cat-soft]': "'var(--color-cat-' + look().token + '-soft)'",
  },
})
export class CategoryChip {
  readonly category = input.required<ProductCategory>();
  protected readonly look = computed(() => CATEGORIES[this.category()]);
}
