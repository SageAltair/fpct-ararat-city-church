/**
 * Report-only CSP for the current application origin inventory.
 *
 * Inline style attributes remain temporarily allowed because the application
 * uses React style props for dynamic layout values. Script execution remains
 * nonce-based; unsafe-inline and unsafe-eval are deliberately absent there.
 */
export function buildContentSecurityPolicy(nonce: string): string {
  if (!nonce || !/^[A-Za-z0-9+/]+={0,2}$/.test(nonce)) {
    throw new Error("A valid base64 request nonce is required.");
  }

  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
