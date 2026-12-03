// Adds firms that became High/Moderate to the review queue and updates the fit on queued firms whose fit changed.
// Reviewer columns are never written, so a human decision is never overwritten.
return $('Rescore Firms').all().filter(function (i) { return i.json.queue; }).map(function (i) { return { json: i.json.queue }; });
