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
  '/account/password-change': {
    post: { summary: 'POST /account/password-change', security: [{ sessionCookie: [] }], responses: { '200': { description: 'OK' }, '400': { description: 'Invalid request' }, '401': { description: 'Authentication required' }, '403': { description: 'Insufficient permission' } } },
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

const scopeNames = ['farms.read', 'observations.read', 'analyses.read', 'reports.read', 'sources.read'] as const;

const oauthScopes = Object.fromEntries(scopeNames.map((scope) => [scope, `Read access to ${scope.split('.')[0]}`]));

const domainPaths = {
  '/fields': {
    get: { summary: 'List authorized fields', responses: { '200': { description: 'Field page' } } },
    post: { summary: 'Create a validated field boundary', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Field created' }, '400': { description: 'Invalid geometry' } } },
  },
  '/activities': {
    get: { summary: 'List authorized farm activities', responses: { '200': { description: 'Activity page' } } },
    post: { summary: 'Record an idempotent farm activity', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Activity recorded' }, '409': { description: 'Version conflict' } } },
  },
  '/community/reports': {
    get: { summary: 'List public reports and authorized private reports', responses: { '200': { description: 'Report page' } } },
    post: { summary: 'Create a consented community report', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Report created' }, '400': { description: 'Consent, location or content validation failed' } } },
  },
  '/community/reports/{reportId}/review': {
    parameters: [{ name: 'reportId', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'Record a human verification decision and rationale', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Review recorded' }, '403': { description: 'community.review required' } } },
  },
  '/incidents': {
    get: { summary: 'List authorized incidents', responses: { '200': { description: 'Incident page' } } },
    post: { summary: 'Create an incident from verified evidence or analyst observation', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Incident created' } } },
  },
  '/field-assessments': {
    get: { summary: 'List authorized field assessments', responses: { '200': { description: 'Assessment page' } } },
    post: { summary: 'Create and assign a field assessment', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Assessment created' } } },
  },
  '/interventions': {
    get: { summary: 'List authorized interventions', responses: { '200': { description: 'Intervention page' } } },
    post: { summary: 'Draft a human-authorized intervention', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Intervention drafted' } } },
  },
  '/hazards': {
    get: { summary: 'List authorized hazard assessments', responses: { '200': { description: 'Hazard assessment page' } } },
    post: { summary: 'Create an evidence-backed hazard assessment draft', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Draft created' }, '400': { description: 'Evidence, method or limitations missing' } } },
  },
  '/hazards/{id}/publish': {
    parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
    post: { summary: 'Publish a reviewer-approved hazard assessment', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Assessment published' }, '403': { description: 'hazard.review required' } } },
  },
  '/alerts': {
    get: { summary: 'List authorized alerts', responses: { '200': { description: 'Alert page' } } },
    post: { summary: 'Issue an alert from a published assessment', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Alert issued' }, '409': { description: 'Alert already issued' } } },
  },
  '/food-security': {
    get: { summary: 'List published food-security assessments and authorized drafts', responses: { '200': { description: 'Assessment page' } } },
    post: { summary: 'Compile a food-security evidence brief from stored data', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Draft created' } } },
  },
  '/water': {
    get: { summary: 'List published water assessments and authorized drafts', responses: { '200': { description: 'Assessment page' } } },
    post: { summary: 'Record a qualified water assessment', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Draft created' } } },
  },
  '/ecosystems/restoration': {
    get: { summary: 'List restoration projects', responses: { '200': { description: 'Restoration project page' } } },
    post: { summary: 'Register a restoration project', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Project registered' } } },
  },
  '/impact': { get: { summary: 'List evidence-backed impact metrics for a period', responses: { '200': { description: 'Metric definitions and observations' } } } },
  '/sync/enqueue': { post: { summary: 'Queue an offline mutation for idempotent replay', security: [{ sessionCookie: [] }], responses: { '201': { description: 'Mutation queued' } } } },
  '/sync/replay': { post: { summary: 'Replay pending mutations and surface version conflicts', security: [{ sessionCookie: [] }], responses: { '200': { description: 'Per-mutation sync outcomes' }, '409': { description: 'Conflicts require human resolution' } } } },
} as const;

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'TerraField Atlas Developer API',
    version: '1.1.0',
    description: 'Permission-scoped, tenant-aware access to farms, observations, analyses, reports, and data sources. Authenticate with a console-issued API key or an OAuth 2.0 client-credentials access token. No NASA endorsement is implied.',
  },
  servers: [{ url: 'https://terrafieldatlas.us/api/v1', description: 'Production' }, { url: '/api/v1', description: 'Same-origin TerraField API' }],
  security: [{ bearerAuth: [] }],
  paths: {
    ...domainPaths,
    ...internalPaths,
    '/developer/farms': { get: { summary: 'List authorized farms', parameters: [{ name: 'cursor', in: 'query', schema: { type: 'string' } }, { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } }], responses: { '200': { description: 'Farm page' }, '401': { description: 'Invalid API key or access token' }, '402': { description: 'Plan quota reached' }, '429': { description: 'Rate limited' } } } },
    '/developer/observations': { get: { summary: 'List stored real observations', parameters: [{ name: 'farmId', in: 'query', schema: { type: 'string' } }, { name: 'variable', in: 'query', schema: { type: 'string' } }, { name: 'from', in: 'query', schema: { type: 'string', format: 'date' } }, { name: 'to', in: 'query', schema: { type: 'string', format: 'date' } }, { name: 'cursor', in: 'query', schema: { type: 'string' } }, { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 10000 } }], responses: { '200': { description: 'Observation page' } } } },
    '/developer/analyses': { get: { summary: 'List authorized trend analyses', responses: { '200': { description: 'Analysis page' } } } },
    '/developer/reports': { get: { summary: 'List persisted report records', responses: { '200': { description: 'Report page' } } } },
    '/developer/sources': { get: { summary: 'List the governed data-source register', responses: { '200': { description: 'Source register' } } } },
    '/oauth/token': {
      post: {
        summary: 'Exchange client credentials for an access token',
        description: 'OAuth 2.0 client-credentials grant (RFC 6749 §4.4). Access tokens are opaque, expire after 3600 seconds, and carry the scopes frozen at issuance.',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/x-www-form-urlencoded': {
              schema: {
                type: 'object',
                required: ['grant_type', 'client_id', 'client_secret'],
                properties: {
                  grant_type: { type: 'string', const: 'client_credentials' },
                  client_id: { type: 'string' },
                  client_secret: { type: 'string', format: 'password' },
                  scope: { type: 'string', description: 'Optional space-delimited subset of the scopes granted to the client.' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Access token issued', content: { 'application/json': { schema: { $ref: '#/components/schemas/OAuthToken' } } } },
          '400': { description: 'invalid_request, unsupported_grant_type, or invalid_scope', content: { 'application/json': { schema: { $ref: '#/components/schemas/OAuthError' } } } },
          '401': { description: 'invalid_client', content: { 'application/json': { schema: { $ref: '#/components/schemas/OAuthError' } } } },
          '429': { description: 'Rate limited per client id' },
        },
      },
    },
    '/organizations/{id}/oauth-clients': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      get: {
        summary: 'List OAuth clients (secrets are never returned)',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'OAuth client list' }, '403': { description: 'org.manage permission required' } },
      },
      post: {
        summary: 'Create an OAuth client; the secret is returned exactly once',
        security: [{ sessionCookie: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'scopes'],
                properties: {
                  name: { type: 'string', minLength: 1, maxLength: 80 },
                  scopes: { type: 'array', minItems: 1, items: { type: 'string', enum: scopeNames } },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'Client created and secret disclosed once', content: { 'application/json': { schema: { $ref: '#/components/schemas/OAuthClientSecret' } } } },
          '403': { description: 'org.manage permission required' },
        },
      },
    },
    '/organizations/{id}/oauth-clients/{clientId}': {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        { name: 'clientId', in: 'path', required: true, schema: { type: 'string' }, description: 'Record id or public tf_oauth_... identifier.' },
      ],
      delete: {
        summary: 'Revoke an OAuth client and every access token it issued',
        security: [{ sessionCookie: [] }],
        responses: { '200': { description: 'Client revoked' }, '404': { description: 'OAuth client not found in this organization' } },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'TerraField API key or OAuth access token', description: 'Send `tf_live_...` API keys or `tf_oauth_at_...` access tokens. Required scopes: farms.read, observations.read, analyses.read, reports.read, sources.read.' },
      oauth2: { type: 'oauth2', flows: { clientCredentials: { tokenUrl: '/api/v1/oauth/token', scopes: oauthScopes } } },
      sessionCookie: { type: 'apiKey', in: 'cookie', name: '__Secure-next-auth.session-token', description: 'Browser session used by the console to manage OAuth clients.' },
    },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' }, correlationId: { type: 'string' } } } } },
      OAuthError: { type: 'object', required: ['error'], properties: { error: { type: 'string' }, error_description: { type: 'string' } } },
      OAuthToken: {
        type: 'object',
        required: ['access_token', 'token_type', 'expires_in', 'scope'],
        properties: {
          access_token: { type: 'string' },
          token_type: { type: 'string', const: 'Bearer' },
          expires_in: { type: 'integer', const: 3600 },
          scope: { type: 'string', description: 'Space-delimited granted scopes.' },
        },
      },
      OAuthClient: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          clientId: { type: 'string' },
          scopes: { type: 'array', items: { type: 'string', enum: scopeNames } },
          active: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
          lastUsedAt: { type: ['string', 'null'], format: 'date-time' },
        },
      },
      OAuthClientSecret: {
        type: 'object',
        properties: {
          client: { $ref: '#/components/schemas/OAuthClient' },
          client_secret: { type: 'string', description: 'Shown only on the initial creation response.' },
          note: { type: 'string' },
        },
      },
    },
  },
} as const;
