import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QuantityStepper } from './quantity-stepper';

/** 003-cart T3 — design-system.md "Quantity stepper": default, min, max (AC-2.1). */
describe('QuantityStepper', () => {
  let fixture: ComponentFixture<QuantityStepper>;
  let host: HTMLElement;
  let changes: number[];

  const render = async (value: number) => {
    fixture = TestBed.createComponent(QuantityStepper);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('max', 10);
    fixture.componentRef.setInput('label', 'Quantity, Linea Icon Pack');
    changes = [];
    fixture.componentInstance.valueChange.subscribe((v) => changes.push(v));
    await fixture.whenStable();
    host = fixture.nativeElement as HTMLElement;
  };

  const button = (name: string) =>
    host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  const decrease = () => button('Decrease quantity');
  const increase = () => button('Increase quantity');

  it('is a group named after what it counts', async () => {
    await render(3);

    expect(host.getAttribute('role')).toBe('group');
    expect(host.getAttribute('aria-label')).toBe('Quantity, Linea Icon Pack');
  });

  it('shows the value', async () => {
    await render(3);

    expect(host.querySelector('output')?.textContent?.trim()).toBe('3');
  });

  it('asks for one more or one less', async () => {
    await render(3);

    increase().click();
    decrease().click();

    expect(changes).toEqual([4, 2]);
  });

  it('cannot go below the minimum', async () => {
    await render(1);

    decrease().click();

    expect(changes).toEqual([]);
    expect(decrease().getAttribute('aria-disabled')).toBe('true');
    expect(increase().hasAttribute('aria-disabled')).toBe(false);
  });

  it('cannot go above the maximum', async () => {
    await render(10);

    increase().click();

    expect(changes).toEqual([]);
    expect(increase().getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps a button at its bound focusable: focus must not drop to the page after the last click', async () => {
    await render(10);

    expect(increase().disabled).toBe(false);
  });
});
