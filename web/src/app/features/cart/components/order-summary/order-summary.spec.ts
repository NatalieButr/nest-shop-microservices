import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderSummary } from './order-summary';

/** 003-cart T3 — AC-1.1 (order total); 004-checkout T2 — AC-1.2, 1.3, 1.4 (Place order). */
describe('OrderSummary', () => {
  let fixture: ComponentFixture<OrderSummary>;
  let el: HTMLElement;

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  const render = async (signedIn: boolean) => {
    fixture = TestBed.createComponent(OrderSummary);
    fixture.componentRef.setInput('count', 13);
    fixture.componentRef.setInput('total', 13890);
    fixture.componentRef.setInput('signedIn', signedIn);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  };

  const value = (label: string) =>
    [...el.querySelectorAll('dt')].find((dt) => dt.textContent?.trim() === label)
      ?.nextElementSibling?.textContent;

  it('is a region named "Order summary"', async () => {
    await render(false);

    const title = el.querySelector(`#${el.getAttribute('aria-labelledby')}`);
    expect(el.getAttribute('role')).toBe('region');
    expect(title?.textContent?.trim()).toBe('Order summary');
  });

  it('shows the number of items and the total in dollars (AC-1.1)', async () => {
    await render(false);

    expect(value('Items')?.trim()).toBe('13');
    expect(value('Total')?.trim()).toBe('$138.90');
  });

  const button = () => el.querySelector<HTMLButtonElement>('button')!;
  const alert = () => el.querySelector('[role=alert]');

  it('has a "Place order" button that asks the page to place the order (004 AC-1.2)', async () => {
    await render(true);
    const placeOrder = vi.fn();
    fixture.componentInstance.placeOrder.subscribe(placeOrder);

    expect(button().textContent?.trim()).toBe('Place order');
    expect(button().type).toBe('button');
    expect(el.querySelector('a')).toBeNull();
    button().click();
    expect(placeOrder).toHaveBeenCalledOnce();
  });

  it('shows progress and blocks the button while the order is being placed (004 AC-1.3)', async () => {
    await render(true);
    fixture.componentRef.setInput('placing', true);
    await fixture.whenStable();

    expect(button().disabled).toBe(true);
    expect(button().getAttribute('aria-busy')).toBe('true');
    expect(button().querySelector('.spinner')).not.toBeNull();
  });

  it('shows no message by default', async () => {
    await render(true);
    expect(alert()).toBeNull();
  });

  it('says when some products are no longer available (004 AC-1.4)', async () => {
    await render(true);
    fixture.componentRef.setInput('error', 'unavailable');
    await fixture.whenStable();

    expect(alert()?.textContent).toContain('Some products are no longer available');
    expect(alert()?.textContent).toContain(
      'We removed them from your cart. Check it and place the order again.',
    );
    expect(button().disabled).toBe(false);
  });

  it('says when the order could not be placed for another reason', async () => {
    await render(true);
    fixture.componentRef.setInput('error', 'failed');
    await fixture.whenStable();

    expect(alert()?.textContent).toContain('Could not place the order. Try again.');
  });

  it('tells a signed-out visitor they will sign in before paying', async () => {
    await render(false);
    expect(el.textContent).toContain("You'll sign in before paying. Your cart stays as it is.");

    await render(true);
    expect(el.textContent).not.toContain("You'll sign in before paying");
  });
});
