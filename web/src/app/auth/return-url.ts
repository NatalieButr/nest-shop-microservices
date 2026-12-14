/**
 * Where to go after sign-in (specs/001-auth, plan "Routes").
 * Only paths inside this app are followed; anything else falls back to the catalog ('/'),
 * so a crafted link like /sign-in?returnUrl=https://evil.example can't send the user to another site.
 */
export function safeReturnUrl(returnUrl: string | null | undefined): string {
  // '//host' and '/\host' start with '/' too, but browsers treat both as another origin.
  const inApp = !!returnUrl && returnUrl.startsWith('/') && !/^\/[/\\]/.test(returnUrl);
  return inApp ? returnUrl : '/';
}
