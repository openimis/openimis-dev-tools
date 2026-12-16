// Mutation arguments that differ between releases, read from the GraphQL schema.

const inputFieldsOf = {};

// Yields the input field names of a GraphQL input type (cached per spec run).
export const inputFields = (type) => {
  if (inputFieldsOf[type]) return cy.wrap(inputFieldsOf[type], { log: false });
  return cy.request({
    method: 'POST',
    url: '/api/graphql',
    body: { query: `{ __type(name: "${type}") { inputFields { name } } }` },
    log: false,
  }).then(({ body }) => {
    inputFieldsOf[type] = (body?.data?.__type?.inputFields ?? []).map((f) => f.name);
    return inputFieldsOf[type];
  });
};

// The benefit plan type argument of createContributionPlan: `benefitPlanType_Model` on
// develop, `benefitPlanType` (the model name, matched case-insensitively) on 24.04.
export const contributionPlanTypeArg = (model) => inputFields('CreateContributionPlanMutationInput')
  .then((fields) => (fields.includes('benefitPlanType_Model')
    ? `benefitPlanType_Model: "${model}"`
    : `benefitPlanType: "${model}"`));
