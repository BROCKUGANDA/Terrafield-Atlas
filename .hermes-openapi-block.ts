// Generated from src/app/api/v1 route files (every exported HTTP method).
// Path parameters use OpenAPI {name} syntax. Keep in sync when routes change;
// `bun run test:openapi` fails when a route is missing from this map.
const internalPaths = {
  '/account/capabilities': {
    get: { summary: 'GET /account/capabilities', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/account/delete': {
    post: { summary: 'POST /account/delete', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/account/password-reset/confirm': {
    post: { summary: 'POST /account/password-reset/confirm', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/account/password-reset/request': {
    post: { summary: 'POST /account/password-reset/request', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/account/register': {
    post: { summary: 'POST /account/register', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/account/verify': {
    post: { summary: 'POST /account/verify', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/activities': {
    get: { summary: 'GET /activities', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /activities', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/activities/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    delete: { summary: 'DELETE /activities/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    get: { summary: 'GET /activities/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /activities/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/admin/feature-flags': {
    patch: { summary: 'PATCH /admin/feature-flags', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/admin/overview': {
    get: { summary: 'GET /admin/overview', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/alerts': {
    get: { summary: 'GET /alerts', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /alerts', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/alerts/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /alerts/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/alerts/{id}/acknowledge': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /alerts/{id}/acknowledge', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/alerts/{id}/close': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /alerts/{id}/close', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/alerts/{id}/deliveries': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /alerts/{id}/deliveries', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /alerts/{id}/deliveries', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/analysis/jobs/{jobId}': {
    parameters: [{ name: 'jobId', in: 'path', required: true, schema: { type: 'string' } }],
    delete: { summary: 'DELETE /analysis/jobs/{jobId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    get: { summary: 'GET /analysis/jobs/{jobId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/analysis/trends': {
    post: { summary: 'POST /analysis/trends', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/api-keys': {
    get: { summary: 'GET /api-keys', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /api-keys', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/api-keys/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    delete: { summary: 'DELETE /api-keys/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/billing': {
    get: { summary: 'GET /billing', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /billing', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/billing/invoices': {
    get: { summary: 'GET /billing/invoices', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /billing/invoices', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/billing/invoices/{invoiceId}/settle': {
    parameters: [{ name: 'invoiceId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /billing/invoices/{invoiceId}/settle', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/billing/invoices/{invoiceId}/void': {
    parameters: [{ name: 'invoiceId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /billing/invoices/{invoiceId}/void', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/billing/onchain/config': {
    get: { summary: 'GET /billing/onchain/config', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/billing/onchain/intents': {
    post: { summary: 'POST /billing/onchain/intents', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/billing/onchain/intents/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /billing/onchain/intents/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/billing/onchain/intents/{id}/verify': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /billing/onchain/intents/{id}/verify', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/community/reports': {
    get: { summary: 'GET /community/reports', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /community/reports', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/community/reports/{reportId}': {
    parameters: [{ name: 'reportId', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /community/reports/{reportId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/community/reports/{reportId}/attachments': {
    parameters: [{ name: 'reportId', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /community/reports/{reportId}/attachments', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /community/reports/{reportId}/attachments', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/community/reports/{reportId}/attachments/{attachmentId}/scan': {
    parameters: [{ name: 'reportId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'attachmentId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /community/reports/{reportId}/attachments/{attachmentId}/scan', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/community/reports/{reportId}/consent/withdraw': {
    parameters: [{ name: 'reportId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /community/reports/{reportId}/consent/withdraw', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/community/reports/{reportId}/duplicate': {
    parameters: [{ name: 'reportId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /community/reports/{reportId}/duplicate', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/community/reports/{reportId}/review': {
    parameters: [{ name: 'reportId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /community/reports/{reportId}/review', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/community/reports/{reportId}/submit': {
    parameters: [{ name: 'reportId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /community/reports/{reportId}/submit', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/crops': {
    get: { summary: 'GET /crops', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/csp-report': {
    post: { summary: 'POST /csp-report', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/datasets': {
    get: { summary: 'GET /datasets', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/developer/analyses': {
    get: { summary: 'GET /developer/analyses', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/developer/farms': {
    get: { summary: 'GET /developer/farms', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/developer/observations': {
    get: { summary: 'GET /developer/observations', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/developer/reports': {
    get: { summary: 'GET /developer/reports', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/developer/sources': {
    get: { summary: 'GET /developer/sources', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/ecosystems': {
    get: { summary: 'GET /ecosystems', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /ecosystems', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/ecosystems/restoration/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /ecosystems/restoration/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /ecosystems/restoration/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/ecosystems/restoration/{id}/transition': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /ecosystems/restoration/{id}/transition', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/experiments': {
    get: { summary: 'GET /experiments', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /experiments', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/farms': {
    get: { summary: 'GET /farms', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /farms', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/farms/{farmId}': {
    parameters: [{ name: 'farmId', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /farms/{farmId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /farms/{farmId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/farms/{farmId}/soil-tests': {
    parameters: [{ name: 'farmId', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /farms/{farmId}/soil-tests', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /farms/{farmId}/soil-tests', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/farms/{farmId}/soil-tests/soilgrids': {
    parameters: [{ name: 'farmId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /farms/{farmId}/soil-tests/soilgrids', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/field-assessments': {
    get: { summary: 'GET /field-assessments', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /field-assessments', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/field-assessments/{assessmentId}': {
    parameters: [{ name: 'assessmentId', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /field-assessments/{assessmentId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/field-assessments/{assessmentId}/transition': {
    parameters: [{ name: 'assessmentId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /field-assessments/{assessmentId}/transition', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fields': {
    get: { summary: 'GET /fields', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /fields', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fields/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    delete: { summary: 'DELETE /fields/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    get: { summary: 'GET /fields/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /fields/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fires': {
    get: { summary: 'GET /fires', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /fires', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fires/recent': {
    get: { summary: 'GET /fires/recent', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fires/watchlists': {
    get: { summary: 'GET /fires/watchlists', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /fires/watchlists', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fires/watchlists/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    delete: { summary: 'DELETE /fires/watchlists/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    get: { summary: 'GET /fires/watchlists/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /fires/watchlists/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fires/watchlists/{id}/digest': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /fires/watchlists/{id}/digest', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fires/watchlists/{id}/evaluate': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /fires/watchlists/{id}/evaluate', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fires/watchlists/{id}/runs': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /fires/watchlists/{id}/runs', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/fires/watchlists/digest-stream': {
    get: { summary: 'GET /fires/watchlists/digest-stream', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/food-security': {
    get: { summary: 'GET /food-security', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /food-security', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/food-security/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /food-security/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /food-security/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/food-security/{id}/close': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /food-security/{id}/close', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/food-security/{id}/publish': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /food-security/{id}/publish', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/food-security/{id}/review': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /food-security/{id}/review', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/hazards': {
    get: { summary: 'GET /hazards', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /hazards', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/hazards/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    delete: { summary: 'DELETE /hazards/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    get: { summary: 'GET /hazards/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /hazards/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/hazards/{id}/close': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /hazards/{id}/close', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/hazards/{id}/publish': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /hazards/{id}/publish', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/hazards/{id}/review': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /hazards/{id}/review', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/health': {
    get: { summary: 'GET /health', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/healthz': {
    get: { summary: 'GET /healthz', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/impact': {
    get: { summary: 'GET /impact', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/impact/metrics/{key}': {
    parameters: [{ name: 'key', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /impact/metrics/{key}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/incidents': {
    get: { summary: 'GET /incidents', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /incidents', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/incidents/{incidentId}': {
    parameters: [{ name: 'incidentId', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /incidents/{incidentId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/incidents/{incidentId}/transition': {
    parameters: [{ name: 'incidentId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /incidents/{incidentId}/transition', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/intelligence/plans': {
    get: { summary: 'GET /intelligence/plans', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /intelligence/plans', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/intelligence/runs/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /intelligence/runs/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/intelligence/runs/{id}/approve': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /intelligence/runs/{id}/approve', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/interventions': {
    get: { summary: 'GET /interventions', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /interventions', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/interventions/{interventionId}': {
    parameters: [{ name: 'interventionId', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /interventions/{interventionId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/interventions/{interventionId}/transition': {
    parameters: [{ name: 'interventionId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /interventions/{interventionId}/transition', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/markets/ingest': {
    post: { summary: 'POST /markets/ingest', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/markets/prices': {
    get: { summary: 'GET /markets/prices', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/metrics': {
    get: { summary: 'GET /metrics', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/oauth/token': {
    post: { summary: 'POST /oauth/token', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/observations': {
    get: { summary: 'GET /observations', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/observations/ingest': {
    post: { summary: 'POST /observations/ingest', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/observations/sources': {
    get: { summary: 'GET /observations/sources', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/openapi.json': {
    get: { summary: 'GET /openapi.json', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/organizations': {
    get: { summary: 'GET /organizations', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /organizations', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/organizations/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /organizations/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /organizations/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/organizations/{id}/invitations': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /organizations/{id}/invitations', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/organizations/{id}/members/{membershipId}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'membershipId', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /organizations/{id}/members/{membershipId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /organizations/{id}/members/{membershipId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/organizations/{id}/oauth-clients': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /organizations/{id}/oauth-clients', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /organizations/{id}/oauth-clients', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/organizations/{id}/oauth-clients/{clientId}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'clientId', in: 'path', required: true, schema: { type: 'string' } }],
    delete: { summary: 'DELETE /organizations/{id}/oauth-clients/{clientId}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/organizations/{id}/workspaces': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /organizations/{id}/workspaces', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /organizations/{id}/workspaces', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/organizations/invitations/accept': {
    post: { summary: 'POST /organizations/invitations/accept', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/provenance': {
    get: { summary: 'GET /provenance', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/raster/assets': {
    get: { summary: 'GET /raster/assets', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/raster/dataset': {
    post: { summary: 'POST /raster/dataset', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/raster/stats': {
    post: { summary: 'POST /raster/stats', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/readyz': {
    get: { summary: 'GET /readyz', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/regions': {
    get: { summary: 'GET /regions', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/reports': {
    get: { summary: 'GET /reports', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /reports', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/reports/{id}/csv': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /reports/{id}/csv', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/reports/{id}/pdf': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /reports/{id}/pdf', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/rotation/compare': {
    post: { summary: 'POST /rotation/compare', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/rotation/scenarios': {
    get: { summary: 'GET /rotation/scenarios', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /rotation/scenarios', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/session': {
    delete: { summary: 'DELETE /session', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    get: { summary: 'GET /session', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /session', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/stac/search': {
    get: { summary: 'GET /stac/search', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/sync/enqueue': {
    post: { summary: 'POST /sync/enqueue', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/sync/mutations': {
    get: { summary: 'GET /sync/mutations', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/sync/mutations/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    delete: { summary: 'DELETE /sync/mutations/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /sync/mutations/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/sync/replay': {
    post: { summary: 'POST /sync/replay', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/system/queue': {
    get: { summary: 'GET /system/queue', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/system/sources': {
    get: { summary: 'GET /system/sources', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/system/status': {
    get: { summary: 'GET /system/status', responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /system/status', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/water': {
    get: { summary: 'GET /water', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /water', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/water/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    get: { summary: 'GET /water/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /water/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/water/{id}/close': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /water/{id}/close', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/water/{id}/publish': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /water/{id}/publish', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/water/{id}/review': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'POST /water/{id}/review', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/webhooks': {
    get: { summary: 'GET /webhooks', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    post: { summary: 'POST /webhooks', security: [{ sessionCookie: [] }], responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/webhooks/{id}': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    delete: { summary: 'DELETE /webhooks/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    get: { summary: 'GET /webhooks/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
    patch: { summary: 'PATCH /webhooks/{id}', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
  '/webhooks/digests': {
    post: { summary: 'POST /webhooks/digests', responses: { '201': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
  },
} as const;
