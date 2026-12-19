import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmptyState } from './empty-state';

@Component({
  imports: [EmptyState],
  template: `
    <app-empty-state
      icon="shopping-bag"
      heading="Your cart is empty"
      text="Pick a course, a ticket or a gift card in the catalog."
    >
      <a href="/">Browse the catalog</a>
    </app-empty-state>
  `,
})
class Host {}

/** 003-cart T3 — design-system.md "Empty state": icon, one line, one action. */
describe('EmptyState', () => {
  it('shows the icon, heading, text and the action', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('app-icon')).not.toBeNull();
    expect(el.querySelector('h2')?.textContent?.trim()).toBe('Your cart is empty');
    expect(el.querySelector('p')?.textContent?.trim()).toBe(
      'Pick a course, a ticket or a gift card in the catalog.',
    );
    expect(el.querySelector('a')?.textContent).toBe('Browse the catalog');
  });
});
