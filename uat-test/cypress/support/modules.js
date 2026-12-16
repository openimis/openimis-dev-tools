// Tests needing backend modules the assembly under test may not install. A whole spec
// is gated in uat/spec-modules.json; a spec mixing tests of several modules wraps the
// ones that need more than the spec does:
//
//   itWithModules(['social_protection'], 'creates a Program payment plan (OCM-1227)', () => { ... });
//
// The test is skipped (pending) when one of the modules is missing.
export function hasModules(...modules) {
  const installed = Cypress.env('backendModules');
  return !installed || modules.every((m) => installed.includes(m));
}

export function itWithModules(modules, title, fn) {
  return (hasModules(...modules) ? it : it.skip)(title, fn);
}
