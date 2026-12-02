const BLOCKED_TERMS = [
  '시발',
  '씨발',
  'ㅅㅂ',
  '병신',
  'ㅂㅅ',
  '개새끼',
  '새끼',
  '존나',
  'ㅈㄴ',
  '미친놈',
  '미친년',
  '창녀',
  '느금마',
  '꺼져',
  '죽어라',
  '자살해',
  '왕따',
  '찐따',
  '장애인',
  'retard',
  'fuck',
  'bitch',
];

export function findBlockedTerm(text: string): string | null {
  const normalized = text.toLowerCase().replace(/\s+/g, '');
  for (const term of BLOCKED_TERMS) {
    if (normalized.includes(term)) {
      return term;
    }
  }
  return null;
}

export function validateRespectfulText(text: string): string | null {
  const matched = findBlockedTerm(text);
  if (matched) {
    return '서로에게 상처가 될 수 있는 표현이 포함되어 있습니다. 따뜻한 말로 다시 작성해 주세요.';
  }
  return null;
}
