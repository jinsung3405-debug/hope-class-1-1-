// 참가자 명단을 돌려주는 Vercel 함수입니다. 값은 Vercel 환경 변수에만 저장합니다.
import { createHash, timingSafeEqual } from 'node:crypto';

const hash = (value) => createHash('sha256').update(String(value)).digest();

export default async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method' });
  }

  const { CREW_CODE, CREW_LIST, CREW_TEACHERS } = process.env;
  if (!CREW_CODE || !CREW_LIST) return res.status(503).json({ error: 'not-ready' });

  let code = '';
  try {
    code = req.body?.code ?? '';
  } catch {
    return res.status(400).json({ error: 'body' });
  }
  if (!timingSafeEqual(hash(code), hash(CREW_CODE))) {
    await new Promise((done) => setTimeout(done, 700));
    return res.status(401).json({ error: 'code' });
  }

  // 형식: 이름,반,동아리;이름,반,동아리
  const members = CREW_LIST.split(';').filter((row) => row.trim()).map((row) => {
    const [name = '', room = '', club = ''] = row.split(',').map((cell) => cell.trim());
    return { name, room, club };
  });
  return res.status(200).json({ leaders: CREW_TEACHERS || '인솔교사 2명', members });
};
