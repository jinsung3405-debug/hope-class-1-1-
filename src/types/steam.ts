export type SchoolSpace = '교실' | '체육관' | '급식실' | '특별실' | '복도' | '기타';

export type MeasurementCondition = '장소' | '시각' | '주변 활동' | '환기 상태';

export type TeamRoleKey = 'sensor' | 'circuit' | 'data' | 'design3d' | 'presenter';

export interface SteamWorksheetData {
  gradeClass: string;
  studentName: string;
  teamName: string;
  selectedSpaces: SchoolSpace[];
  otherSpaceText: string;
  spaceReason: string;
  pmiPlus: string[];
  pmiMinus: string[];
  pmiInteresting: string[];
  questionPlace: string;
  questionCondition: string;
  questionTarget: string;
  recordConditions: MeasurementCondition[];
  roles: Record<TeamRoleKey, string>;
  reflectionBefore: string;
  reflectionAfter: string;
  reflectionNote: string;
  updatedAt: string;
}

export interface LessonStage {
  id: string;
  label: string;
  minutes: number;
  anchorId: string;
}

export const LESSON_STAGES: LessonStage[] = [
  { id: 'video', label: '영상', minutes: 5, anchorId: 'step-01' },
  { id: 'discover', label: '문제 발견', minutes: 10, anchorId: 'step-01' },
  { id: 'pmi', label: 'PMI', minutes: 10, anchorId: 'step-02' },
  { id: 'question', label: '질문·역할', minutes: 15, anchorId: 'step-03' },
  { id: 'reflect', label: '성찰', minutes: 5, anchorId: 'step-04' },
];

export const SCHOOL_SPACES: SchoolSpace[] = [
  '교실',
  '체육관',
  '급식실',
  '특별실',
  '복도',
  '기타',
];

export const MEASUREMENT_CONDITIONS: MeasurementCondition[] = [
  '장소',
  '시각',
  '주변 활동',
  '환기 상태',
];

export const TEAM_ROLE_COLUMNS: { key: TeamRoleKey; label: string; hint: string }[] = [
  { key: 'sensor', label: '센서·코딩', hint: '아두이노·코드' },
  { key: 'circuit', label: '회로·조립', hint: '배선·전원 연결' },
  { key: 'data', label: '자료 수집·분석', hint: '측정값 정리' },
  { key: 'design3d', label: '3D 설계', hint: '케이스 모델링' },
  { key: 'presenter', label: '기록·발표', hint: '활동지·공유' },
];

export function createEmptyWorksheet(): SteamWorksheetData {
  return {
    gradeClass: '',
    studentName: '',
    teamName: '',
    selectedSpaces: [],
    otherSpaceText: '',
    spaceReason: '',
    pmiPlus: ['', '', ''],
    pmiMinus: ['', '', ''],
    pmiInteresting: ['', '', ''],
    questionPlace: '',
    questionCondition: '',
    questionTarget: '',
    recordConditions: [],
    roles: {
      sensor: '',
      circuit: '',
      data: '',
      design3d: '',
      presenter: '',
    },
    reflectionBefore: '',
    reflectionAfter: '',
    reflectionNote: '',
    updatedAt: '',
  };
}

export function createExampleWorksheet(): SteamWorksheetData {
  return {
    gradeClass: '2학년 3반',
    studentName: '김하늘',
    teamName: '맑은숨 탐구팀',
    selectedSpaces: ['체육관'],
    otherSpaceText: '',
    spaceReason:
      '점심시간에 배드민턴과 농구 활동이 끝나면 바닥 먼지가 많이 날리고 창문이 닫혀 있을 때 공기가 답답하게 느껴져서 실제 미세먼지 수치가 궁금합니다.',
    pmiPlus: [
      '우리가 자주 쓰는 체육관 공기 상태를 직접 데이터로 알 수 있다.',
      '환기 타이밍을 수치로 제안해 친구들의 건강을 지킬 수 있다.',
      '측정 전 예상과 실제 결과를 비교하며 과학적 근거를 세울 수 있다.',
    ],
    pmiMinus: [
      '미세먼지가 높으면 운동 중 목이 따갑거나 기침이 날 수 있다.',
      '창문을 열면 바깥 바람이나 온도에 따라 수업 집중이 흐트러질 수 있다.',
      '사람이 한꺼번에 움직일 때 측정값이 크게 흔들릴 수 있다.',
    ],
    pmiInteresting: [
      '운동 전(쉬는 시간)과 운동 후(체육 수업 직후) PM2.5 수치 차이',
      '양쪽 창문을 모두 열었을 때 공기가 맑아지는 데 걸리는 시간',
      '체육관 입구와 코트 중앙의 공기질 차이 여부',
    ],
    questionPlace: '학교 체육관 중앙',
    questionCondition: '체육 수업 운동 전과 후, 환기 여부',
    questionTarget: '미세먼지(PM2.5)와 이산화탄소 농도',
    recordConditions: ['장소', '시각', '주변 활동', '환기 상태'],
    roles: {
      sensor: '박서준',
      circuit: '이도현',
      data: '김하늘',
      design3d: '최유진',
      presenter: '정민지',
    },
    reflectionBefore: '실내니까 체육관 공기는 바깥보다 항상 깨끗할 것',
    reflectionAfter: '활동 인원과 환기 횟수에 따른 실제 미세먼지 변화량',
    reflectionNote: '다음 시간에는 측정 시각을 5분 간격으로 통제해서 기록표를 만들어 보고 싶다.',
    updatedAt: new Date().toISOString(),
  };
}
