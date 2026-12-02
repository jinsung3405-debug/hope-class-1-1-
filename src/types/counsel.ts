export type UserRole = 'student' | 'teacher';

export type CounselCategory =
  | '친구·교우'
  | '학업·진로'
  | '가족'
  | '마음·감정'
  | '학교생활'
  | '기타';

export const COUNSEL_CATEGORIES: readonly CounselCategory[] = [
  '친구·교우',
  '학업·진로',
  '가족',
  '마음·감정',
  '학교생활',
  '기타',
] as const;

export const ALLOWED_CHAT_REACTIONS = ['👍', '❤️', '🫂', '😂', '👏', '✨'] as const;
export type ChatReactionEmoji = (typeof ALLOWED_CHAT_REACTIONS)[number];

export type MoodCode = 'sunny' | 'breeze' | 'cloudy' | 'rainy' | 'storm';

export const MOOD_OPTIONS: readonly {
  code: MoodCode;
  emoji: string;
  label: string;
  hint: string;
}[] = [
  { code: 'sunny', emoji: '☀️', label: '맑음', hint: '기분이 좋고 편안해요' },
  { code: 'breeze', emoji: '🌤️', label: '산들바람', hint: '무난하고 괜찮아요' },
  { code: 'cloudy', emoji: '☁️', label: '흐림', hint: '조금 피곤하거나 심란해요' },
  { code: 'rainy', emoji: '🌧️', label: '비', hint: '속상하거나 우울해요' },
  { code: 'storm', emoji: '⚡', label: '도움 필요', hint: '많이 힘들어서 이야기가 필요해요' },
] as const;

export type ReportReason =
  | '비난·욕설'
  | '실명·신상 노출'
  | '도배·장난'
  | '긴급 도움 필요';

export const REPORT_REASONS: readonly ReportReason[] = [
  '비난·욕설',
  '실명·신상 노출',
  '도배·장난',
  '긴급 도움 필요',
] as const;

export interface ClassNotice {
  id: number;
  content: string;
  updated_at: string;
}

export interface MoodCheckinEntry {
  id: number;
  check_date: string;
  mood: MoodCode;
  note: string;
  is_mine: boolean;
  created_at: string;
}

export interface ClassPollOption {
  id: string;
  label: string;
  votes: number;
  voted_by_me: boolean;
}

export interface ClassPoll {
  id: number;
  title: string;
  is_closed: boolean;
  created_at: string;
  total_votes: number;
  options: ClassPollOption[];
}

export interface ContentReport {
  id: number;
  created_at: string;
  target_type: 'counsel' | 'chat';
  target_id: number;
  target_preview: string;
  reason: ReportReason;
  status: 'pending' | 'resolved';
}

export interface ChatReactionSummary {
  emoji: ChatReactionEmoji;
  count: number;
  reacted: boolean;
}

export interface ChatReplyPreview {
  id: number;
  author_name: string;
  content: string;
}

export interface ChatMessage {
  id: number;
  created_at: string;
  author_name: string;
  author_role: UserRole;
  is_mine: boolean;
  content: string;
  reply_to?: ChatReplyPreview | null;
  reactions: ChatReactionSummary[];
}

export interface CounselReply {
  id: number;
  created_at: string;
  counsel_id: number;
  author_name: string;
  author_role: UserRole;
  author_anon_id: string;
  is_mine?: boolean;
  content: string;
}

export interface CounselPost {
  id: number;
  created_at: string;
  student_name: string;
  content: string;
  category: CounselCategory;
  is_private_to_teacher: boolean;
  is_resolved: boolean;
  empathy_count: number;
  has_empathized?: boolean;
  author_anon_id: string;
  is_mine?: boolean;
  has_unread_reply?: boolean;
  replies: CounselReply[];
}

export interface SessionUser {
  anonId: string;
  role: UserRole;
  alias: string;
  username?: string;
  token: string;
  backend: 'supabase' | 'server';
}

export interface StudentAccountSummary {
  id: string;
  username: string;
  created_at: string;
}

export interface AuthStatusInfo {
  backend: 'supabase' | 'server';
  needsSetup: boolean;
  envManaged: boolean;
  supabaseConfigured: boolean;
}

export type StudentGender = 'male' | 'female';

export type RelationType = 'close' | 'hangout' | 'wish' | 'caution';

export const RELATION_TYPE_OPTIONS: readonly {
  code: RelationType;
  label: string;
  description: string;
}[] = [
  { code: 'close', label: '단짝·친밀', description: '마음이 잘 맞고 자주 이야기하는 친구' },
  { code: 'hangout', label: '함께 어울림', description: '쉬는 시간·모둠 활동을 같이 하는 친구' },
  { code: 'wish', label: '가까워지고 싶음', description: '앞으로 더 친해지고 싶은 친구' },
  { code: 'caution', label: '어색함·관심 필요', description: '갈등이 있거나 관계 회복이 필요한 경우' },
] as const;

export interface NetworkStudentNode {
  id: number;
  label: string;
  gender: StudentGender;
  group_name: string;
  created_at: string;
}

export interface NetworkEdge {
  id: number;
  month_key: string;
  source_student: string;
  target_student: string;
  relation_type: RelationType;
  note: string;
  created_by_role: UserRole;
  is_mine: boolean;
  created_at: string;
}

export interface MonthlyCounselForm {
  month_key: string;
  title: string;
  form_url: string;
  description: string;
  updated_at: string;
}

export type ActiveView =
  | 'board'
  | 'chat'
  | 'pulse'
  | 'note-counsel'
  | 'network'
  | 'compose'
  | 'guide'
  | 'sql';
