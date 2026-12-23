import { env, guard, hasRole, send } from './_auth.js';

export default guard(async (req, res) => {
  if (!hasRole(req, 'device')) return send(res, 401, { ok: false, error: 'auth' });
  send(res, 200, { ok: true, roster: JSON.parse(env('ROSTER_JSON')) });
});
