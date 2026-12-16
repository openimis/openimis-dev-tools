// The openIMIS assembly under test: UAT_ASSEMBLY, else the one the running UAT stack was
// started with, else the dev-tools checkout around uat-test/. Another checkout of the
// same layout can be given in UAT_ASSEMBLY (e.g. a country
// assembly on an older release). Its backend/openimis.json lists the backend modules
// it installs; a spec or baseline step needing a module the assembly lacks does not
// apply there (uat/spec-modules.json), instead of failing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
// The assembly a running stack was started with (start-uat-stack.sh), so that a runner
// started from another shell without UAT_ASSEMBLY tests the backend that is running.
const STACK_ASSEMBLY = path.join(ROOT, "logs", "stack-assembly");
const stackAssembly = () =>
  (fs.existsSync(STACK_ASSEMBLY) ? fs.readFileSync(STACK_ASSEMBLY, "utf8").trim() : "") || undefined;
export const ASSEMBLY_DIR = path.resolve(process.env.UAT_ASSEMBLY ?? stackAssembly() ?? path.join(ROOT, ".."));
const SPEC_MODULES = path.join(ROOT, "uat", "spec-modules.json");

let cached;

// Names of the backend modules of the assembly, or null when it has no
// backend/openimis.json (then every spec and step is assumed to apply).
export function backendModules() {
  if (cached !== undefined) return cached;
  const file = path.join(ASSEMBLY_DIR, "backend", "openimis.json");
  cached = fs.existsSync(file)
    ? new Set(JSON.parse(fs.readFileSync(file, "utf8")).modules.map((m) => m.name))
    : null;
  return cached;
}

// The modules of `required` the assembly does not install.
export function missingModules(required = []) {
  const installed = backendModules();
  return installed ? required.filter((m) => !installed.has(m)) : [];
}

export const hasModules = (...required) => missingModules(required).length === 0;

// Backend modules each spec needs, keyed by spec file name (uat/spec-modules.json).
export function specRequirements() {
  return fs.existsSync(SPEC_MODULES) ? JSON.parse(fs.readFileSync(SPEC_MODULES, "utf8")).specs : {};
}

// The modules a spec needs and the assembly lacks; empty when the spec applies.
export const specMissingModules = (spec) => missingModules(specRequirements()[path.basename(spec)]);
