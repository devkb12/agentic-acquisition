const s = ($('Rescore Firms').first().json || {})._stats || {};
return [{ json: Object.assign({ finished_at: new Date().toISOString() }, s) }];
