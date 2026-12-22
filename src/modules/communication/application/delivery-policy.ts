/** A timeout without provider idempotency can mean SMTP accepted the message but lost its acknowledgement. */
export function isAmbiguousDeliveryFailure(error: unknown, providerSupportsIdempotency: boolean) {
  if (providerSupportsIdempotency) return false;
  if (!error || typeof error !== "object" || !("responseCode" in error)) return true;
  return !Number.isInteger(Number((error as { responseCode?: unknown }).responseCode));
}
