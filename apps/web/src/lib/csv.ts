/** CSV pour Excel : séparateur « ; », BOM UTF-8, neutralisation des formules (=,+,-,@). */
export function toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const cell = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [headers, ...rows].map((r) => r.map(cell).join(";"));
  return "﻿" + lines.join("\r\n");
}
