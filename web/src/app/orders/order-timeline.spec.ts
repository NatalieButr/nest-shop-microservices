import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrderStatus } from '../api/models';
import { OrderTimeline } from './order-timeline';

/** 004-checkout T4 — the saga step by step (design system "Order timeline"). */
describe('OrderTimeline', () => {
  let fixture: ComponentFixture<OrderTimeline>;
  let el: HTMLElement;

  const render = async (status: OrderStatus) => {
    fixture = TestBed.createComponent(OrderTimeline);
    fixture.componentRef.setInput('status', status);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  };

  const steps = () => [...el.querySelectorAll('li')];
  const titles = () => steps().map((li) => li.querySelector('.title')?.textContent?.trim());
  const states = () => steps().map((li) => li.dataset['state']);
  const current = () => el.querySelector('[aria-current=step] .title')?.textContent?.trim();

  it('is a list named "Order progress"', async () => {
    await render(OrderStatus.PENDING);

    expect(el.querySelector('ol')?.getAttribute('aria-label')).toBe('Order progress');
  });

  it('pending: created, payment in progress now, result still to come', async () => {
    await render(OrderStatus.PENDING);

    expect(titles()).toEqual(['Order created', 'Payment in progress', 'Payment result']);
    expect(states()).toEqual(['done', 'current', 'upcoming']);
    expect(current()).toBe('Payment in progress');
  });

  it('paid: every step done, ends on "Paid"', async () => {
    await render(OrderStatus.PAID);

    expect(titles()).toEqual(['Order created', 'Payment processed', 'Paid']);
    expect(states()).toEqual(['done', 'done', 'success']);
    expect(current()).toBe('Paid');
  });

  it('cancelled: ends on "Cancelled"', async () => {
    await render(OrderStatus.CANCELLED);

    expect(titles()).toEqual(['Order created', 'Payment processed', 'Cancelled']);
    expect(states()).toEqual(['done', 'done', 'danger']);
    expect(current()).toBe('Cancelled');
  });

  it('says each step state to screen readers, not only with colour', async () => {
    await render(OrderStatus.PENDING);

    expect(steps().map((li) => li.querySelector('.visually-hidden')?.textContent?.trim())).toEqual([
      'Done:',
      'In progress:',
      'Not yet:',
    ]);
  });
});
