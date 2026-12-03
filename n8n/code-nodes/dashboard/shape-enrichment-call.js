// Discovery returns many items; the enrichment pass needs to start once.
return [{ json: { from: 'on-demand search', request: $('Validate Search Request').first().json.request } }];
