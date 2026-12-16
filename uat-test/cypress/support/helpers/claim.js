// Reading the Service and Item tables of a claim page.

export const cellText = (cell) => (cell.innerText || cell.querySelector('input')?.value || '').trim();

// The table of `header` ("Service", "Item") among `tables` (DOM elements, page order):
// { names: column names, rows: body rows }. Its first row holds the column names.
// Older forms (fe-core Table of CRA assemblies) put every row after the first in a
// table of its own right after it: those follow until an empty table or a new header.
export const childTable = (tables, header) => {
  const all = [...tables];
  const start = all.findIndex((t) => t.rows[0] && cellText(t.rows[0].cells[0]) === header);
  if (start < 0) return null;
  const names = [...all[start].rows[0].cells].map(cellText);
  const rows = [...all[start].rows].slice(1);
  for (const t of all.slice(start + 1)) {
    if (!t.rows.length || !t.rows[0].querySelector('input')) break;
    rows.push(...t.rows);
  }
  return { names, rows };
};

// The item / service picker inputs of a child table.
export const pickerInputs = (table) => table.rows
  .map((r) => r.querySelector(':is(input[role="combobox"], .MuiAutocomplete-root input)'))
  .filter(Boolean);
