// One Run_Log row and one email per failed production run. Error text is clipped; no secrets are included.
const e = $input.first().json || {};
const ex = e.execution || {};
const wf = e.workflow || {};
const err = ex.error || e.trigger && e.trigger.error || {};
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
const row = {
  run_id: 'error-' + clip(ex.id || Date.now(), 40),
  finished_at: new Date().toISOString(),
  run_mode: clip(ex.mode || 'unknown', 20),
  data_mode: 'LIVE',
  status: 'failed',
  error_workflow: clip(wf.name || wf.id || '', 120),
  error_node: clip(ex.lastNodeExecuted || err.node && err.node.name || '', 120),
  error_message: clip(err.message || err.description || 'Unknown error', 500),
  error_url: clip(ex.url || '', 300),
};
return [{ json: row }];
