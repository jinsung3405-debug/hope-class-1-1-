import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

const DEVICE_SEC = 60 * 60 * 24 * 7; // 기기 잠금 해제 유지: 7일
const TEACHER_SEC = 60 * 30; // 선생님 권한 유지: 30분

const sha = (s) => createHash('sha256').update(String(s)).digest();
const same = (a, b) => timingSafeEqual(sha(a), sha(b));

export function env(name) {
  const v = process.env[name];
  if (!v) throw new Error(`환경변수 ${name} 이(가) 없습니다.`);
  return v.trim();
}

// 비밀번호를 서명 키에 섞어, 비밀번호를 바꾸면 기존 로그인이 모두 풀리게 한다
const sign = (text) =>
  createHmac('sha256', `${env('SHEET_TOKEN')}:${env('TEACHER_PASSWORD')}`).update(text).digest('hex');

export const checkPassword = (pw) => same(pw ?? '', env('TEACHER_PASSWORD'));

function cookie(role, sec) {
  const exp = Date.now() + sec * 1000;
  return `booth_${role}=${exp}.${sign(`${role}.${exp}`)}; Path=/; Max-Age=${sec}; HttpOnly; Secure; SameSite=Strict`;
}
export const loginCookies = () => [cookie('device', DEVICE_SEC), cookie('teacher', TEACHER_SEC)];
export const logoutCookies = () =>
  ['device', 'teacher'].map((r) => `booth_${r}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`);

export function hasRole(req, role) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)booth_${role}=(\\d+)\\.([0-9a-f]{64})(?:;|$)`));
  return !!m && Number(m[1]) > Date.now() && same(m[2], sign(`${role}.${m[1]}`));
}

export function send(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}

// 환경변수 누락 같은 설정 오류를 화면에서 구분할 수 있게 한다 (값은 노출하지 않음)
export const guard = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    console.error(e);
    send(res, 500, { ok: false, error: 'config' });
  }
};
