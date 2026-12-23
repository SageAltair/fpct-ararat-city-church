/**
 * Parse event date/time values supplied by CSV imports.
 * Date-only values are not accepted. Values without an offset are Tanzania time.
 */
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-](?:0\d|1[0-4]):?[0-5]\d)?$/i;

export function normalizeCsvDateTime(value: string): string {
  const trimmed = value.trim();
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  return normalized && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized)
    ? normalized + "+03:00"
    : normalized;
}

export function isValidCsvDateTime(value: string): boolean {
  const normalized = normalizeCsvDateTime(value);
  const match = DATE_TIME.exec(normalized);
  if (!match) return false;

  const [, yearText, monthText, dayText, hourText, minuteText, secondText = "0", , offset] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);

  if (year < 1 || month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;

  const calendar = new Date(0);
  calendar.setUTCFullYear(year, month - 1, day);
  calendar.setUTCHours(0, 0, 0, 0);
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return false;

  if (offset && offset.toUpperCase() !== "Z") {
    const digits = offset.slice(1).replace(":", "");
    const offsetHours = Number(digits.slice(0, 2));
    const offsetMinutes = Number(digits.slice(2, 4));
    if (offsetHours > 14 || (offsetHours === 14 && offsetMinutes !== 0)) return false;
  }

  return Number.isFinite(Date.parse(normalized));
}
