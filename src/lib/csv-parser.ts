/**
 * Strict RFC-4180-style CSV parser for browser-side import previews.
 * Supports escaped quotes, commas and line breaks inside quoted cells.
 * Rejects malformed quoting instead of silently shifting columns.
 */
export function parseCsv(source: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let quoteClosed = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
          quoteClosed = true;
        }
      } else {
        cell += character;
      }
      continue;
    }

    if (quoteClosed) {
      if (character === ",") {
        row.push(cell);
        cell = "";
        quoteClosed = false;
      } else if (character === "\n" || (character === "\r" && source[index + 1] === "\n")) {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
        quoteClosed = false;
        if (character === "\r") index += 1;
      } else {
        throw new Error("Unexpected character after a closing quote in CSV.");
      }
      continue;
    }

    if (character === '"') {
      if (cell.length !== 0) throw new Error("Unexpected quote inside an unquoted CSV field.");
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || (character === "\r" && source[index + 1] === "\n")) {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      if (character === "\r") index += 1;
    } else {
      cell += character;
    }
  }

  if (quoted) throw new Error("Unclosed quoted field in CSV.");
  if (cell.length > 0 || row.length > 0 || quoteClosed) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((values) => values.some((value) => value.trim().length > 0));
}
