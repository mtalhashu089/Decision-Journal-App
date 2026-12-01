const crypto = require('crypto');
class AppError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');
// Turn a zod failure into a friendly 400 with per-field messages.
function parseBody(schema, body) {
  const r = schema.safeParse(body ?? {});
  if (r.success) return r.data;
  const fields = {};
  for (const i of r.error.issues) { const k = i.path.join('.') || '_'; if (!fields[k]) fields[k] = i.message; }
  throw new AppError(400, Object.values(fields)[0] || 'Please check the form.', fields);
}
const toId = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1) throw new AppError(404, 'Not found.'); return n; };
module.exports = { AppError, hash, parseBody, toId };
