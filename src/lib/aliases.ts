const ADJECTIVES = [
  '따뜻한',
  '조용한',
  '씩씩한',
  '다정한',
  '반짝이는',
  '차분한',
  '포근한',
  '솔직한',
  '용감한',
  '맑은',
  '부드러운',
  '든든한',
  '잔잔한',
  '기분좋은',
  '하늘빛',
];

const NOUNS = [
  '수달',
  '반달곰',
  '고래',
  '참새',
  '소나무',
  '구름',
  '다람쥐',
  '여우',
  '해바라기',
  '강아지풀',
  '별빛',
  '고슴도치',
  '토끼',
  '부엉이',
  '물결',
];

export function generateAnonymousAlias(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const num = Math.floor(Math.random() * 90) + 10;
  return `${adj} ${noun} #${num}`;
}
