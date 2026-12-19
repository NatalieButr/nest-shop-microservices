import { safeReturnUrl } from './return-url';

/** 001-auth T2: after sign-in only follow paths inside the app (no open redirect). */
describe('safeReturnUrl', () => {
  it.each(['/', '/orders', '/orders/42', '/orders?page=2', '/cart#summary'])(
    'follows an in-app path: %s',
    (url) => {
      expect(safeReturnUrl(url)).toBe(url);
    },
  );

  it.each([null, undefined, ''])('falls back to the catalog when there is none: %s', (url) => {
    expect(safeReturnUrl(url)).toBe('/');
  });

  it.each([
    ['an absolute URL', 'https://evil.example/login'],
    ['a protocol-relative URL', '//evil.example'],
    ['a backslash trick (browsers read it as //)', '/\\evil.example'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['a relative path', 'orders'],
  ])('ignores %s', (_, url) => {
    expect(safeReturnUrl(url)).toBe('/');
  });
});
