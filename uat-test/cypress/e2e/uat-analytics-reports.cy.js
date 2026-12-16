import { baseline } from '../support/baseline';
import { SELECT_TRIGGER } from '../support/helpers/mui';

// UAT: Analytics / Reports (OCM-327, 328, 774..789).
//
// Partial automation: each case opens Tools > Reports, fills the report's required
// parameters in "Configure Report Generation", clicks Generate and checks that the URL
// the page opens returns a non-empty PDF; the same URL in XLSX must return a
// spreadsheet. The content of the reports is not checked (manual).

const TODAY = new Date();
const FIRST_OF_MONTH = new Date(TODAY.getFullYear(), TODAY.getMonth(), 1);

const dialog = () => cy.get('[role="dialog"]').filter(':visible').last();
// Some assemblies show a report parameter by its untranslated key (e.g.
// "ClaimsOverviewReport.dateStart", "ClaimsPrimaryOperationalIndicators.year"): the key of
// the field's English label is accepted too, and the label case is ignored ("Date from").
const LABEL_KEYS = {
  'Date From': 'dateStart|dateFrom', 'Date To': 'dateEnd|dateTo', 'From Date': 'dateFrom|dateStart',
  'To Date': 'dateTo|dateEnd', From: 'dateFrom|dateStart', To: 'dateTo|dateEnd', Region: 'region',
  District: 'district', Insuree: 'insuree', Product: 'product', Officer: 'officer', Year: 'year',
  // A location parameter is labelled by its level when it is a single-level picker.
  Location: 'location', 'Location|Region|District|Municipality': 'location|region|district|municipality',
};
// Same parameter, other English wording.
const LABEL_ALIASES = { 'From Date': 'Date From', 'Date From': 'From Date', 'To Date': 'Date To', 'Date To': 'To Date' };
const labelRe = (label) => {
  const key = LABEL_KEYS[label];
  const alias = LABEL_ALIASES[label] ? `|${LABEL_ALIASES[label]}` : '';
  return new RegExp(`^\\s*(?:${label}${alias}${key ? `|\\w+\\.(?:${key})` : ''})[\\s\\u2009*]*$`, 'i');
};
const fieldIn = (label) => dialog().contains('label', labelRe(label)).parent();

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pad = (n) => String(n).padStart(2, '0');
const pickDate = (label, date) => {
  fieldIn(label).then(($field) => {
    if ($field.find('button[aria-label^="Choose date"]').length) pickDateInPopper(label, date);
    // Legacy (MUI v4) picker: a modal calendar opened from the input.
    else cy.selectDateFromCalendar(String(label), `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${date.getFullYear()}`, { field: () => fieldIn(label) });
  });
};
const pickDateInPopper = (label, date) => {
  fieldIn(label).find('button[aria-label^="Choose date"]').click();
  const header = '.MuiPickerPopper-root .MuiPickersCalendarHeader-label';
  const target = `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  const step = (n = 0) => cy.get(header).invoke('text').then((text) => {
    if (text.trim() === target || n > 24) return;
    const [m, y] = text.trim().split(/\s+/);
    const forward = +y < date.getFullYear() || (+y === date.getFullYear() && MONTHS.indexOf(m) < date.getMonth());
    cy.get(`.MuiPickerPopper-root .MuiPickersArrowSwitcher-${forward ? 'next' : 'previous'}IconButton`).click({ force: true });
    cy.get(header).should('not.have.text', text);
    step(n + 1);
  });
  step();
  cy.get(header).should('have.text', target);
  cy.get('.MuiPickerPopper-root .MuiPickersDay-root, .MuiPickerPopper-root .MuiPickerDay-root') // MUI X 8 / 9
    .not('.MuiPickersDay-dayOutsideMonth, .MuiPickersDay-hiddenDaySpacingFiller, .MuiPickerDay-dayOutsideMonth, .MuiPickerDay-fillerCell')
    .contains(new RegExp(`^${date.getDate()}$`)).click({ force: true });
  cy.get('.MuiPickerPopper-root').should('not.exist');
};
const dateRange = (from, to) => {
  pickDate(from, FIRST_OF_MONTH);
  pickDate(to, TODAY);
};

// A Select (combobox div) or an Autocomplete (input typed to narrow the options).
const choose = (label, value) => {
  // A MUI v4 Autocomplete input carries no combobox role.
  fieldIn(label).find(`${SELECT_TRIGGER}, input.MuiAutocomplete-input`).first().then(($field) => {
    if ($field.is('input')) {
      cy.wrap($field).clear({ force: true });
      if (value) cy.wrap($field).type(value, { force: true });
      else cy.wrap($field).click({ force: true });
    } else {
      cy.wrap($field).click();
    }
  });
  // Match in the open list, then scroll: a long list (Year: 2010-2039) clips its
  // options, and a ':visible' filter would drop the one looked for.
  const listbox = () => cy.get('[role="listbox"]').filter(':visible').last();
  (value ? listbox().contains('li', value) : listbox().find('li').not('[data-value=""]').first())
    .scrollIntoView()
    .click({ force: true });
};

// The Insuree field is a generic Picker: clicking it opens a search dialog, where a
// row is picked by double-click.
const pickInsuree = (label, chfId) => {
  fieldIn(label).find('input').first().click({ force: true });
  dialog().within(() => {
    cy.contains('label', 'Insurance No.').parent().find('input').first().type(chfId);
    // Each result is a read-only input ("Name (chfId)"): picked by double-click.
    cy.get('tbody tr', { timeout: 15000 })
      .filter((_, tr) => [...tr.querySelectorAll('input')].some((input) => input.value.includes(chfId)))
      .first()
      .dblclick();
  });
  fieldIn(label).find('input').first().should('contain.value', chfId);
};

// The Location field is a LocationCascader (rc-cascader, no combobox role): open it and
// take the first location of the first level (changeOnSelect makes it a valid pick).
// Where the report takes a single location level instead, the field is an Autocomplete
// labelled by the level (District, Municipality), searched by name: the baseline location
// of that level is typed (r1d1 for a district, r1d1m1 for a municipality).
const LOCATION = 'Location|Region|District|Municipality';
const pickLocation = () => fieldIn(LOCATION).then(($field) => {
  const level = $field.children('label').text();
  if (!/location/i.test(level)) {
    const { locations } = baseline();
    const loc = /municipality/i.test(level) ? locations.r1d1m1 : /region/i.test(level) ? locations.r1 : locations.r1d1;
    choose(LOCATION, loc.name);
    fieldIn(LOCATION).find('input').first().should(($input) => expect($input.val(), 'location picked').to.not.be.empty);
  } else pickCascader(LOCATION);
});
const pickCascader = (label) => {
  fieldIn(label).find('input').first().click({ force: true });
  cy.get('.openimis-location-cascader-dropdown .rc-cascader-menu-item', { timeout: 15000 })
    .filter(':visible').first().click();
  // Escape would close the report dialog too: click outside the dropdown instead. While
  // the dropdown is open it covers the dialog (same z-index), so Cypress does not count
  // the dialog as ':visible': reach the title without dialog(), then wait for it to close.
  cy.contains('[role="dialog"] h2', 'Configure Report Generation').click({ force: true });
  cy.get('.openimis-location-cascader-dropdown:visible').should('not.exist');
  fieldIn(label).find('input').first().should(($input) => expect($input.val(), `${label} picked`).to.not.be.empty);
};

const openReport = (description) => {
  cy.visit('/front/tools/reports');
  cy.contains('tr', description).should('exist').within(() => cy.contains('button', 'Generate Report').click());
  dialog().should('contain', 'Configure Report Generation');
  dialog().contains('label', 'Output Format').should('exist');
};

const generateButton = () => dialog().contains('button', /^Generate$/);

// Clicks Generate and checks the opened URL returns the PDF, then the XLSX variant.
const generateAndCheck = (name) => {
  cy.window().then((win) => cy.stub(win, 'open').as('open'));
  generateButton().should('not.be.disabled').click();
  cy.get('@open').should('have.been.calledOnce').then((stub) => {
    const url = stub.firstCall.args[0];
    expect(url, 'report URL').to.match(new RegExp(`/api/report/${name}/pdf/`));
    cy.request({ url, encoding: 'binary', timeout: 120000 }).then((res) => {
      expect(res.status, 'PDF status').to.eq(200);
      expect(res.headers['content-type'], 'PDF content type').to.contain('application/pdf');
      expect(res.body.length, 'PDF size').to.be.greaterThan(500);
      expect(res.body.slice(0, 4), 'PDF signature').to.eq('%PDF');
    });
    cy.request({ url: url.replace('/pdf/', '/xlsx/'), encoding: 'binary', timeout: 120000 }).then((res) => {
      expect(res.status, 'XLSX status').to.eq(200);
      expect(res.headers['content-type'], 'XLSX content type').to.match(/spreadsheet|excel|octet-stream/);
      expect(res.body.slice(0, 2), 'XLSX (zip) signature').to.eq('PK');
    });
  });
};

// description in the list, report name, required-parameter filler.
// Record parameters are read from the baseline when fill() runs, not at import.
// The claim-history insuree is the insured family head (village r1d1m1v1), coherent
// with officer r1d1. The referrals report uses region r1 and its district r1d1.
// Product reports use the national basic product. Pickers with no value take the
// first option; the PDF content is not asserted.
const REPORTS = [
  { ocm: 789, title: 'Generates the claim history report', description: 'Claim history', name: 'claim_history',
    fill: () => { dateRange('Date From', 'Date To'); pickInsuree('Insuree', baseline().families.insured.head.chfId); } },
  { ocm: 788, title: 'Generates the claims overview report', description: 'Overview of the processing of claims', name: 'claims_overview',
    fill: () => dateRange('Date From', 'Date To') },
  { ocm: 787, title: 'Generates the claim percentage referrals report', description: 'Percentage of referrals in claims', name: 'claim_percentage_referrals',
    fill: () => {
      const B = baseline();
      choose('Region', B.locations.r1.name);
      choose('District', B.locations.r1d1.name);
      dateRange('Date From', 'Date To');
    } },
  { ocm: 786, title: 'Generates the claims primary operational indicators report', description: 'Claims Primary operational indicators', name: 'claims_primary_operational_indicators',
    fill: () => { choose('Year', String(TODAY.getFullYear())); choose('Region', baseline().locations.r1.name); } },
  { ocm: 785, title: 'Generates the insuree family overview report', description: 'Simple claim report', name: 'insuree_family_overview',
    fill: () => dateRange('From Date', 'To Date') },
  { ocm: 784, title: 'Generates the premium collection report', description: 'Premium collection', name: 'premium_collection',
    fill: () => dateRange('Date From', 'Date To') },
  { ocm: 783, title: 'Generates the insurees pending enrollment report', description: 'Insurees pending enrollment', name: 'insurees_pending_enrollment',
    fill: () => {
      // Officer r1d1 is the insured family's officer (district r1d1).
      dateRange('From Date', 'To Date');
      choose('Officer', baseline().users.officerR1d1.code);
      pickLocation();
    } },
  { ocm: 782, title: 'Generates the payment category overview report', description: 'Payment category overview', name: 'payment_category_overview',
    fill: () => dateRange('Date From', 'Date To') },
  { ocm: 781, title: 'Generates the policy renewals report', description: 'Policy renewals', name: 'policy_renewals',
    fill: () => dateRange('Date From', 'Date To') },
  { ocm: 780, title: 'Generates the insuree missing photo report', description: 'Missing insuree photos', name: 'insuree_missing_photo',
    fill: () => {} },
  { ocm: 779, title: 'Generates the user activity report', description: 'User activity', name: 'user_activity',
    fill: () => dateRange('From', 'To') },
  { ocm: 778, title: 'Generates the registers status report', description: 'Registers status', name: 'registers_status',
    fill: () => {} },
  { ocm: 776, title: 'Generates the enrolled families report', description: 'Enrolled families', name: 'enrolled_families',
    fill: () => { pickLocation(); dateRange('From Date', 'To Date'); } },
  { ocm: 775, title: 'Generates the contributions distribution report', description: 'Contributions distribution', name: 'contributions_distribution',
    fill: () => { choose('Product', baseline().products.basic.code); choose('Year', String(TODAY.getFullYear())); } },
  { ocm: 327, title: 'Generates the product sales report', description: 'Product sales', name: 'product_sales',
    fill: () => dateRange('From', 'To') },
  { ocm: 774, title: 'Generates the product derived operational indicators report', description: 'Product Derived operational indicators', name: 'product_derived_operational_indicators',
    fill: () => { choose('Product', baseline().products.basic.code); choose('Year', String(TODAY.getFullYear())); } },
];

describe('UAT Analytics - Reports', () => {
  beforeEach(() => cy.login());

  REPORTS.forEach(({ ocm, title, description, name, fill }) => {
    it(`${title} (OCM-${ocm})`, () => {
      openReport(description);
      cy.get(`:is(span,svg):is([aria-label="${name}"],[title="${name}"])`).should('exist');
      fill();
      generateAndCheck(name);
    });
  });

  // Partial: only the designer dialog is checked; editing the ReportBro canvas and the
  // modified PDF are manual.
  it('Opens the report designer of a report (OCM-328)', () => {
    cy.visit('/front/tools/reports');
    cy.contains('tr', 'Product sales').within(() => cy.contains('button', 'Edit').click());
    dialog().should('contain', 'Report Designer');
    dialog().contains('button', 'Reset to default').should('exist');
    dialog().find('iframe[src*="/api/report/reportbro/designer"]').should('exist');
    dialog().contains('button', 'Cancel').click();
  });
});
