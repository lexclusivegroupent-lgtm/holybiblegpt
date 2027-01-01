import { handleAskApi } from './ask.mjs';
import { handleBillingApi } from './billing.mjs';
import { handleJournalApi } from './journal.mjs';
import { handlePushApi } from './push.mjs';
import { handleReportApi } from './reports.mjs';
import { handleUserApi } from './userRoutes.mjs';

// Known /api routes return JSON. /api/esv stays in the Worker entry.
// An unknown /api path returns null and falls through to static assets.

export async function handleApi(request, env, deps = {}) {
  return await handleAskApi(request, env, deps)
    ?? await handleReportApi(request, env, deps)
    ?? await handleUserApi(request, env, deps)
    ?? await handleBillingApi(request, env, deps)
    ?? await handleJournalApi(request, env, deps)
    ?? await handlePushApi(request, env, deps);
}
