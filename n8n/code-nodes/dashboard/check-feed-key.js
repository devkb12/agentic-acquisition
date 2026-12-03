// Checks the site's access key before any sheet data is read. Keys are compared as SHA-256 fingerprints only.
const crypto = require('crypto');
const KEY_HASHES = ['b6c003c7b79c37c261a20dd4b47053b5081b5ea3dd40b02abcba1d74df3a5063', '5ebd2ff0494f6ab6b07c7b1375d8b8d82273f66f9ab28eb6f65e57b6783cc66d']; // second entry = previous key, removed once the site switched
function keyOk(k) { return !!k && KEY_HASHES.indexOf(crypto.createHash('sha256').update(String(k)).digest('hex')) > -1; }
const j = $input.first().json || {};
const headerKey = (j.headers || {})['x-access-key'];
const queryKey = (j.query || {}).key; // accepted only until the site switched to the header
return [{ json: { key_ok: keyOk(headerKey) || keyOk(queryKey) } }];
