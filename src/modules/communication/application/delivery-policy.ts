/** A provider timeout without idempotency can mean SMTP accepted the message but lost its acknowledgement. */
export function isAmbiguousDeliveryFailure(error: unknown, providerSupportsIdempotency: boolean) {
  if (providerSupportsIdempotency) return false;
  if (!error || typeof error !== "object" || !("responseCode" in error)) return true;
  const responseCode = Number((error as { responseCode?: unknown }).responseCode);
  // Explicit SMTP 4xx/5xx rejection is retryable; 2xx/3xx or malformed responses are ambiguous.
  return !Number.isInteger(responseCode) || responseCode < 400 || responseCode >= 600;
}
