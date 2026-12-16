import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderSummary } from './order-summary';

/** 003-cart T3 — AC-1.1 (order total). */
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

  it('leads to checkout (004)', async () => {
    await render(true);

    const link = el.querySelector('a')!;
    expect(link.textContent?.trim()).toBe('Place order');
    expect(link.getAttribute('href')).toBe('/checkout');
  });

  it('tells a signed-out visitor they will sign in before paying', async () => {
    await render(false);
    expect(el.textContent).toContain("You'll sign in before paying. Your cart stays as it is.");

    await render(true);
    expect(el.textContent).not.toContain("You'll sign in before paying");
  });
});
