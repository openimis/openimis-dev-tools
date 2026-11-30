// MUI selectors shared by the suite, valid on both MUI 7 / MUI X 8 (release/26.10)
// and MUI 9 / MUI X 9 (develop, since fe_js #253 and fe-core #397).
//
// Prefer attributes and classes that survived the MUI 9 renames over the
// version-specific utility classes:
// - MUI X 9 renamed PickersDay to PickerDay (.MuiPickersDay-root -> .MuiPickerDay-root,
//   hiddenDaySpacingFiller -> fillerCell). DayCalendar sets data-timestamp on every
//   real day in both versions; a filler cell is a <div> without it.
// - MUI 9 dropped the Drawer paperAnchor* classes. The anchor class is on the Drawer
//   root and the paper keeps .MuiDrawer-paper in both versions.

// A day of the calendar shown in an open date picker (scope it to the popper).
export const PICKER_DAY = '.MuiDayCalendar-weekContainer button[data-timestamp]';

// A day of the previous or next month, shown only with showDaysOutsideCurrentMonth.
export const PICKER_DAY_OUTSIDE_MONTH = '.MuiPickersDay-dayOutsideMonth, .MuiPickerDay-dayOutsideMonth';

// The paper of the journal drawer (fe-core JournalDrawer, anchored right).
export const JOURNAL_DRAWER = '.MuiDrawer-anchorRight .MuiDrawer-paper';

// An entry of the journal (fe-core JournalDrawer renders each as <li class="jrnlItem">).
// Scoped to the drawer: on develop (MUI 9) a program page renders an li.MuiMenuItem-root
// inside a ul.MuiList-root before the journal, so an unscoped `ul.MuiList-root li`
// no longer starts with the journal's latest entry.
export const JOURNAL_ENTRY = `${JOURNAL_DRAWER} li.jrnlItem`;
