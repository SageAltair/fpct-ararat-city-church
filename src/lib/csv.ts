/**
 * Encode a CSV cell and neutralize spreadsheet formula prefixes.
 * Detect formula markers after BOM, ASCII controls, or Unicode whitespace.
 * Quoting alone does not prevent CSV formula injection in Excel/LibreOffice.
 */
export function csvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (/^[\uFEFF\u0000-\u0020\u007F\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]*[=+\-@]/u.test(text)) {
    text = "'" + text;
  }
  return '"' + text.replaceAll('"', '""') + '"';
}
