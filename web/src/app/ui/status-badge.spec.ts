import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrderStatus } from '../api/models';
import { StatusBadge } from './status-badge';

/** 004-checkout T4 — AC-2.1, 2.2, 2.3: the status as a badge, never by colour alone. */
describe('StatusBadge', () => {
  let fixture: ComponentFixture<StatusBadge>;
  let el: HTMLElement;

  const render = async (status: OrderStatus) => {
    fixture = TestBed.createComponent(StatusBadge);
    fixture.componentRef.setInput('status', status);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  };

  it.each([
    [OrderStatus.PENDING, 'Payment in progress', 'pending'],
    [OrderStatus.PAID, 'Paid', 'success'],
    [OrderStatus.CANCELLED, 'Cancelled', 'danger'],
  ])('%s: label "%s", %s tone', async (status, label, tone) => {
    await render(status);

    expect(el.textContent?.trim()).toBe(label);
    expect(el.classList).toContain(`status-badge--${tone}`);
  });

  it('pending: an animated dot instead of an icon', async () => {
    await render(OrderStatus.PENDING);

    expect(el.querySelector('.dot')).not.toBeNull();
    expect(el.querySelector('svg')).toBeNull();
  });

  it('paid and cancelled: an icon next to the label', async () => {
    await render(OrderStatus.PAID);
    expect(el.querySelector('svg')).not.toBeNull();

    await render(OrderStatus.CANCELLED);
    expect(el.querySelector('svg')).not.toBeNull();
  });
});
