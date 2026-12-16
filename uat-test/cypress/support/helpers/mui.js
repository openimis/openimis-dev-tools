// Selectors and DOM tests that hold on every UI the suite runs against: the Vite
// frontend (MUI 5+ / 9, Material Symbols icons) and older Create React App assemblies
// (MUI v4 `@material-ui/*`, SVG icons without data-testid), e.g. a country assembly on
// release 24.04. Use them instead of a selector that only one UI renders.

// The element opening a Select's listbox: MUI 5+ renders `div[role="combobox"]`, MUI v4
// `div[role="button"][aria-haspopup="listbox"]`. An Autocomplete's input is the
// combobox itself on MUI 5+.
export const SELECT_TRIGGER = '[role="combobox"], [aria-haspopup="listbox"]';

// A clickable list row: `ListItemButton` on MUI 5+, `ListItem button` on v4.
export const LIST_ITEM_BUTTON = '.MuiListItemButton-root, .MuiListItem-button';

// A fe-core paper: the `paper` style class, named `<Component>-paper-<n>` by the CRA
// dev server (production builds of both name it `paper` or `jss<n>`).
export const PAPER = '.paper, [class*="-paper-"]';

// The paper header title of fe-core pages and searchers.
export const PAPER_TITLE = '.paperHeaderTitle, [class*="-paperHeaderTitle-"]';

// Icons by their Material Symbols name. MUI 5+ SVG icons carry
// data-testid="<Name>Icon"; v4 SVG icons only have their path, matched on its start.
const SVG_ICONS = {
  more_horiz: { testId: 'MoreHorizIcon', path: 'M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12' },
  add: { testId: 'AddIcon', path: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z' },
  delete: { testId: 'DeleteIcon', path: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z' },
  edit: { testId: 'EditIcon', path: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z' },
  shuffle: { testId: 'ShuffleIcon', path: 'M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41z' },
  // fe-core v4 forms save with SaveAlt.
  save: { testId: ['SaveIcon', 'SaveAltIcon'], path: ['M17 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14', 'M19 12v7H5v-7H3v7c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2v-7h-2z'] },
  replay: { testId: 'ReplayIcon', path: 'M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6' },
  check: { testId: 'CheckIcon', path: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z' },
  file_copy: { testId: 'FileCopyIcon', path: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1z' },
  restore_page: { testId: 'RestorePageIcon', path: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20' },
  // fe-claim v4 claim page: Print (ListAlt) and Attachments (AttachFile) icon buttons.
  list_alt: { testId: 'ListAltIcon', path: 'M19 5v14H5V5h14m1.1-2H3.9c-.5 0-.9.4-.9.9v16.2' },
  attach_file: { testId: 'AttachFileIcon', path: 'M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5' },
  // The journal's success mark: check_circle on MUI 5+, CheckCircleOutline in the v4
  // JournalDrawer (a plain Check on some).
  check_circle: {
    testId: ['CheckCircleIcon', 'CheckCircleOutlineIcon', 'CheckIcon'],
    path: [
      'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5',
      'M16.59 7.58L10 14.17l-3.59-3.58L5 12l5 5 8-8zM12 2',
      'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    ],
  },
};

// The confirm button of fe-core dialogs: class primaryButton, or JSS on an older fe-core
// ("ConfirmDialog-primaryButton-12").
export const PRIMARY_BUTTON = 'button:is(.primaryButton,[class*="-primaryButton-"])';

// Journal drawer rows and their status icon: plain classes, or JSS ones
// ("Connect(JournalDrawer)-jrnlItem-62") on an older fe-core.
export const JOURNAL_ROW = 'li:is(.jrnlItem,[class*="-jrnlItem-"])';
// Its status icon (an error one has its own class: jrnlErrorIcon).
export const JOURNAL_ICON = ':is(.jrnlIcon,.jrnlErrorIcon,[class*="-jrnlIcon-"],[class*="-jrnlErrorIcon-"])';
// The rows of the open journal drawer.
export const JOURNAL_DRAWER_ROWS = `.MuiDrawer-paperAnchorRight ${JOURNAL_ROW}, .MuiDrawer-anchorRight .MuiDrawer-paper ${JOURNAL_ROW}`;
// True when a journal row shows the success mark.
export const journalRowSucceeded = (row) => [...Cypress.$(row).find(JOURNAL_ICON)].some((el) => hasIcon(el, 'check_circle'));

// True when `el` (a button) shows the icon `name` (Material Symbols name, e.g. "more_horiz").
export function hasIcon(el, name) {
  if ([...el.querySelectorAll('[class*="material-symbols"], .material-icons')]
    .some((span) => span.textContent.trim() === name)) return true;
  const svg = SVG_ICONS[name];
  if (!svg) return false;
  const testIds = [].concat(svg.testId);
  const paths = [].concat(svg.path);
  if (testIds.some((id) => el.querySelector(`[data-testid="${id}"]`))) return true;
  return [...el.querySelectorAll('svg path')].some((p) => paths.some((d) => (p.getAttribute('d') || '').startsWith(d)));
}

// The text of a button without its icon: a Material Symbols icon is text too
// ("deleteDelete").
export function buttonLabel(button) {
  return [...button.childNodes]
    .filter((n) => !(n.nodeType === 1 && (n.matches('[class*="material-symbols"], svg') || n.querySelector('[class*="material-symbols"]'))))
    .map((n) => n.textContent).join('').trim();
}

// Buttons or links of `scope` (a DOM element or jQuery) for the action `label`: by their
// text (MUI 5+ text buttons) or by the tooltip of an icon button, which MUI v4 puts in
// `title` on the button or on a wrapping div, and MUI 5+ in `aria-label`.
export function isActionControl(el, label) {
  return buttonLabel(el) === label
    || [el, el.parentElement].some((e) => e && [e.getAttribute('title'), e.getAttribute('aria-label')].includes(label));
}

export function actionControls(scope, label) {
  const root = scope.jquery ? scope[0] : scope;
  return [...root.querySelectorAll('button, a')].filter((el) => isActionControl(el, label));
}
