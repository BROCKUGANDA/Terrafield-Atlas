import { apiHandler, errorResponse, jsonResponse } from '@/lib/api/helpers';
import { resolveTenantContext } from '@/lib/tenancy';
import { findOwnedAlert, serializeAlert } from '@/lib/hazards/service';

type AlertCtx = { params: Promise<{ id: string }> };

export const GET = apiHandler<AlertCtx>(async (req, { correlationId, params }) => {
  const { id } = await params;
  const context = await resolveTenantContext(req);
  if (!context.userId) return errorResponse(401, 'AUTH_REQUIRED', 'a verified account is required', correlationId);
  const alert = await findOwnedAlert(id, context);
  if (!alert) return errorResponse(404, 'NOT_FOUND', 'intelligence alert not found', correlationId);
  return jsonResponse({ alert: serializeAlert(alert) }, { correlationId });
});
