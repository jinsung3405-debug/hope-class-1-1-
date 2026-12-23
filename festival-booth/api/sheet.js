import { env, guard, hasRole, send } from './_auth.js';

const OPS = { sync: 'device', cancel: 'teacher', reset: 'teacher' };

// 브라우저 대신 구글 앱스스크립트를 호출한다. 시트 주소와 암호는 서버에만 있다.
export default guard(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'method' });
  if (!hasRole(req, 'device')) return send(res, 401, { ok: false, error: 'auth' });
  const { op, id, records, have } = req.body || {};
  if (!Object.hasOwn(OPS, op)) return send(res, 400, { ok: false, error: 'op' });
  if (!hasRole(req, OPS[op])) return send(res, 403, { ok: false, error: 'teacher' });

  const url = env('SHEET_URL');
  const body = JSON.stringify({ token: env('SHEET_TOKEN'), op, id, records, have });
  let data;
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body,
      signal: AbortSignal.timeout(20000),
    });
    data = JSON.parse(await r.text());
  } catch (e) {
    console.error('앱스스크립트 호출 실패:', e.message);
    return send(res, 502, { ok: false, error: 'sheet' });
  }
  if (!data.ok || !Array.isArray(data.visits)) {
    console.error('앱스스크립트 오류:', data.error);
    return send(res, 502, { ok: false, error: data.error === 'token' ? 'token' : 'sheet' });
  }
  send(res, 200, { ok: true, visits: data.visits });
});
