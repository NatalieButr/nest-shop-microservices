import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LoadError } from './load-error';

/** 003-cart T3 — the catalog's error block, shared by the catalog and the cart. */
describe('LoadError', () => {
  let fixture: ComponentFixture<LoadError>;
  let el: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(LoadError);
    fixture.componentRef.setInput('heading', 'Could not load products');
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  });

  it('is an alert named by its heading, with what to do', () => {
    expect(el.getAttribute('role')).toBe('alert');
    const title = el.querySelector(`#${el.getAttribute('aria-labelledby')}`);
    expect(title?.textContent?.trim()).toBe('Could not load products');
    expect(el.textContent).toContain('Check your connection and try again.');
  });

  it('asks to try again', () => {
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);

    el.querySelector('button')!.click();

    expect(el.querySelector('button')?.textContent?.trim()).toBe('Try again');
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
