// Input fields some assemblies require on mutations that the specs and seed scripts
// write without them, filled from the UAT baseline. Used by Api.mutate (Node side) and
// by the cy.request overwrite in cypress/support/csrf.js (spec side). Pure: no Node
// imports, so the Cypress bundle can import it too.
//
// - The "program" module (Cameroon CSU) requires a program on medical items and
//   services, products and claims: the baseline program (scripts/baseline.mjs).
// - Some releases (e.g. 24.04) require cardIssued on insurees; false is the default
//   everywhere else.
// A dotted key ("headInsuree.cardIssued") is a field of a nested input object.
const PROGRAM_MUTATIONS = [
  "createItem", "updateItem", "createService", "updateService",
  "createProduct", "updateProduct", "createClaim", "updateClaim",
];

const INSUREE_DEFAULTS = {
  createFamily: { "headInsuree.cardIssued": false },
  createInsuree: { cardIssued: false },
};

// { mutationName: { field: value } } for this baseline.
export function inputDefaults(baseline) {
  const defaults = { ...INSUREE_DEFAULTS };
  const program = baseline?.program;
  if (program) for (const name of PROGRAM_MUTATIONS) defaults[name] = { ...defaults[name], program: program.id };
  return defaults;
}

const literal = (value) => JSON.stringify(value);

// Sets the defaults on an input object (Api.mutate, GraphQL variables), keeping what
// the caller set; a nested default applies only when the nested object is there.
export function applyDefaults(input, fields = {}) {
  const out = { ...input };
  for (const [key, value] of Object.entries(fields)) {
    const [head, ...rest] = key.split(".");
    if (!rest.length) {
      if (!(head in out)) out[head] = value;
    } else if (out[head] && typeof out[head] === "object") {
      out[head] = applyDefaults(out[head], { [rest.join(".")]: value });
    }
  }
  return out;
}

// The text of the input object opening at `open` (index of its "{"), braces balanced.
const objectAt = (text, open) => {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === "{") depth += 1;
    else if (text[i] === "}" && (depth -= 1) === 0) return text.slice(open, i + 1);
  }
  return text.slice(open);
};

// Writes the missing defaults into an input object written in the query.
function inlineDefaults(query, open, fields) {
  const inserts = []; // [index after "{", text]
  for (const [key, value] of Object.entries(fields)) {
    const path = key.split(".");
    const field = path.pop();
    let at = open;
    for (const name of path) {
      const m = new RegExp(`\\b${name}\\s*:\\s*\\{`).exec(objectAt(query, at));
      if (!m) { at = -1; break; }
      at += m.index + m[0].length - 1;
    }
    if (at < 0) continue;
    const object = objectAt(query, at);
    // Only the object's own fields: nested objects are blanked out first.
    let own = object.slice(1);
    for (let i = own.indexOf("{"); i >= 0; i = own.indexOf("{", i + 1)) {
      const inner = objectAt(own, i);
      own = own.slice(0, i) + " ".repeat(inner.length) + own.slice(i + inner.length);
    }
    if (!new RegExp(`\\b${field}\\s*:`).test(own)) inserts.push([at + 1, ` ${field}: ${literal(value)}`]);
  }
  let out = query;
  for (const [at, text] of inserts.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + text + out.slice(at);
  return out;
}

// Adds the defaults of the mutation a GraphQL request runs, unless the request sets
// them: in `variables.input` (mutation($input: ...!) { name(input: $input) ... }), or
// in the input written into the query (mutation { name(input: { ... }) ... }).
// Returns the request body unchanged when nothing applies.
export function withInputDefaults(body, defaults) {
  const query = body?.query;
  if (typeof query !== "string" || !/^\s*mutation\b/.test(query)) return body;
  const match = /\b(\w+)\s*\(\s*input\s*:\s*(\$\w+|\{)/.exec(query);
  const fields = match && defaults[match[1]];
  if (!fields) return body;
  if (match[2].startsWith("$")) {
    const name = match[2].slice(1);
    const input = body.variables?.[name];
    if (!input || typeof input !== "object") return body;
    return { ...body, variables: { ...body.variables, [name]: applyDefaults(input, fields) } };
  }
  const out = inlineDefaults(query, match.index + match[0].length - 1, fields);
  return out === query ? body : { ...body, query: out };
}
