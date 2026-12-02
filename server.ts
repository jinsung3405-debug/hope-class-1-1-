import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { validateRespectfulText } from './src/lib/contentFilter.ts';
import {
  ALLOWED_CHAT_REACTIONS,
  MOOD_OPTIONS,
  RELATION_TYPE_OPTIONS,
  REPORT_REASONS,
  type ChatMessage,
  type ChatReactionSummary,
  type ChatReplyPreview,
  type ClassNotice,
  type ClassPoll,
  type ContentReport,
  type CounselCategory,
  type CounselPost,
  type CounselReply,
  type MonthlyCounselForm,
  type MoodCheckinEntry,
  type MoodCode,
  type NetworkEdge,
  type NetworkStudentNode,
  type RelationType,
  type ReportReason,
  type StudentAccountSummary,
  type StudentGender,
  type UserRole,
} from './src/types/counsel.ts';

dotenv.config();

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'classroom-store.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const VALID_CATEGORIES = new Set<CounselCategory>([
  '친구·교우',
  '학업·진로',
  '가족',
  '마음·감정',
  '학교생활',
  '기타',
]);

const VALID_REACTIONS = new Set<string>(ALLOWED_CHAT_REACTIONS);
const VALID_MOODS = new Set<string>(MOOD_OPTIONS.map((m) => m.code));
const VALID_REPORT_REASONS = new Set<string>(REPORT_REASONS);
const VALID_RELATION_TYPES = new Set<string>(RELATION_TYPE_OPTIONS.map((r) => r.code));

interface StoredStudentAccount {
  id: string;
  username: string;
  passwordHash: string;
  preferredAlias: string;
  created_at: string;
}

interface StoredPost {
  id: number;
  created_at: string;
  student_name: string;
  content: string;
  category: CounselCategory;
  is_private_to_teacher: boolean;
  is_resolved: boolean;
  author_anon_id: string;
  empathy_user_ids: string[];
}

interface StoredReply {
  id: number;
  created_at: string;
  counsel_id: number;
  author_name: string;
  author_role: UserRole;
  author_anon_id: string;
  content: string;
}

interface StoredChatMessage {
  id: number;
  created_at: string;
  author_name: string;
  author_role: UserRole;
  author_anon_id: string;
  content: string;
  reply_to?: ChatReplyPreview | null;
  reactions: Record<string, string[]>;
}

interface StoredMoodCheckin {
  id: number;
  check_date: string;
  mood: MoodCode;
  note: string;
  author_anon_id: string;
  created_at: string;
}

interface StoredPollOption {
  id: string;
  label: string;
  voter_anon_ids: string[];
}

interface StoredPoll {
  id: number;
  title: string;
  is_closed: boolean;
  created_at: string;
  options: StoredPollOption[];
}

interface StoredReport {
  id: number;
  created_at: string;
  target_type: 'counsel' | 'chat';
  target_id: number;
  target_preview: string;
  reason: ReportReason;
  reporter_anon_id: string;
  status: 'pending' | 'resolved';
}

interface StoredNetworkStudent {
  id: number;
  label: string;
  gender: StudentGender;
  group_name: string;
  created_at: string;
}

interface StoredNetworkLink {
  id: number;
  month_key?: string;
  created_at: string;
  source_student: string;
  target_student: string;
  relation_type: RelationType;
  note: string;
  created_by_role: UserRole;
  submitted_by: string;
}

interface StoredMonthlyCounselForm {
  month_key: string;
  title: string;
  form_url: string;
  description: string;
  updated_at: string;
}

interface ClassroomStore {
  nextPostId: number;
  nextReplyId: number;
  nextChatId: number;
  nextMoodId: number;
  nextPollId: number;
  nextReportId: number;
  nextNetworkStudentId: number;
  nextNetworkLinkId: number;
  anonSalt: string;
  studentCodeHash: string | null;
  teacherCodeHash: string | null;
  classNotice: ClassNotice | null;
  studentAccounts: StoredStudentAccount[];
  posts: StoredPost[];
  replies: StoredReply[];
  chatMessages: StoredChatMessage[];
  moodCheckins: StoredMoodCheckin[];
  polls: StoredPoll[];
  reports: StoredReport[];
  networkStudents: StoredNetworkStudent[];
  networkLinks: StoredNetworkLink[];
  monthlyForms: StoredMonthlyCounselForm[];
  userLastSeen: Record<string, Record<string, string>>;
}

interface AuthenticatedUser {
  anonId: string;
  role: UserRole;
  alias: string;
  username?: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
}

interface ChatSocketClient {
  ws: WebSocket;
  user: AuthenticatedUser | null;
}

function getTodayDateString(): string {
  const now = new Date();
  const koreaTime = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return koreaTime.toISOString().slice(0, 10);
}

function getCurrentMonthKey(): string {
  return getTodayDateString().slice(0, 7);
}

function isValidMonthKey(raw: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(raw.trim());
}

function sanitizeGoogleFormUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      (host === 'docs.google.com' && parsed.pathname.startsWith('/forms/')) ||
      (host === 'forms.gle' && parsed.pathname.length > 1)
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function ensureStoreFile(): ClassroomStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: ClassroomStore = {
      nextPostId: 1,
      nextReplyId: 1,
      nextChatId: 1,
      nextMoodId: 1,
      nextPollId: 1,
      nextReportId: 1,
      nextNetworkStudentId: 1,
      nextNetworkLinkId: 1,
      anonSalt: crypto.randomBytes(32).toString('hex'),
      studentCodeHash: null,
      teacherCodeHash: null,
      classNotice: null,
      studentAccounts: [],
      posts: [],
      replies: [],
      chatMessages: [],
      moodCheckins: [],
      polls: [],
      reports: [],
      networkStudents: [],
      networkLinks: [],
      monthlyForms: [],
      userLastSeen: {},
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const raw = fs.readFileSync(STORE_PATH, 'utf8');
  const parsed = JSON.parse(raw) as Partial<ClassroomStore>;
  let mutated = false;
  if (!parsed.anonSalt) {
    parsed.anonSalt = crypto.randomBytes(32).toString('hex');
    mutated = true;
  }
  const ensureArray = <T>(val: T[] | undefined): T[] => {
    if (!Array.isArray(val)) {
      mutated = true;
      return [];
    }
    return val;
  };
  const store: ClassroomStore = {
    nextPostId: parsed.nextPostId ?? 1,
    nextReplyId: parsed.nextReplyId ?? 1,
    nextChatId: parsed.nextChatId ?? 1,
    nextMoodId: parsed.nextMoodId ?? 1,
    nextPollId: parsed.nextPollId ?? 1,
    nextReportId: parsed.nextReportId ?? 1,
    nextNetworkStudentId: parsed.nextNetworkStudentId ?? 1,
    nextNetworkLinkId: parsed.nextNetworkLinkId ?? 1,
    anonSalt: parsed.anonSalt,
    studentCodeHash: parsed.studentCodeHash ?? null,
    teacherCodeHash: parsed.teacherCodeHash ?? null,
    classNotice: parsed.classNotice ?? null,
    studentAccounts: ensureArray(parsed.studentAccounts),
    posts: ensureArray(parsed.posts),
    replies: ensureArray(parsed.replies),
    chatMessages: ensureArray(parsed.chatMessages),
    moodCheckins: ensureArray(parsed.moodCheckins),
    polls: ensureArray(parsed.polls),
    reports: ensureArray(parsed.reports),
    networkStudents: ensureArray(parsed.networkStudents),
    networkLinks: ensureArray(parsed.networkLinks),
    monthlyForms: ensureArray(parsed.monthlyForms),
    userLastSeen: parsed.userLastSeen ?? {},
  };
  if (mutated) {
    writeStoreFile(store);
  }
  return store;
}

function writeStoreFile(store: ClassroomStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyScryptSecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(secret, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function deriveAnonId(anonSalt: string, accountId: string): string {
  return crypto.createHmac('sha256', anonSalt).update(accountId).digest('hex').slice(0, 32);
}

function signSessionToken(user: AuthenticatedUser): string {
  const payload = {
    anonId: user.anonId,
    role: user.role,
    alias: user.alias,
    username: user.username,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): AuthenticatedUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      anonId?: string;
      role?: UserRole;
      alias?: string;
      username?: string;
      exp?: number;
    };
    if (!parsed.anonId || !parsed.role || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    if (parsed.role !== 'student' && parsed.role !== 'teacher') {
      return null;
    }
    return {
      anonId: parsed.anonId,
      role: parsed.role,
      alias: parsed.alias || (parsed.role === 'teacher' ? '담임 선생님' : '익명의 친구'),
      username: parsed.username,
    };
  } catch {
    return null;
  }
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: '로그인이 필요합니다.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: '세션이 만료되었거나 유효하지 않습니다. 다시 로그인해주세요.' });
    return;
  }
  req.authUser = user;
  next();
}

function formatReplyForUser(reply: StoredReply, user: AuthenticatedUser): CounselReply {
  return {
    id: reply.id,
    created_at: reply.created_at,
    counsel_id: reply.counsel_id,
    author_name: reply.author_name,
    author_role: reply.author_role,
    author_anon_id: reply.author_anon_id === user.anonId ? user.anonId : '',
    is_mine: reply.author_anon_id === user.anonId,
    content: reply.content,
  };
}

function formatPostForUser(
  post: StoredPost,
  replies: StoredReply[],
  user: AuthenticatedUser,
  userLastSeenMap?: Record<string, string>
): CounselPost {
  const rawReplies = replies
    .filter((r) => r.counsel_id === post.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  const lastSeenIso = userLastSeenMap?.[String(post.id)] || '';
  const hasUnreadReply =
    post.author_anon_id === user.anonId &&
    rawReplies.some(
      (r) =>
        r.author_anon_id !== user.anonId &&
        (!lastSeenIso || r.created_at > lastSeenIso)
    );

  return {
    id: post.id,
    created_at: post.created_at,
    student_name: post.student_name,
    content: post.content,
    category: post.category,
    is_private_to_teacher: post.is_private_to_teacher,
    is_resolved: post.is_resolved,
    empathy_count: post.empathy_user_ids.length,
    has_empathized: post.empathy_user_ids.includes(user.anonId),
    author_anon_id: post.author_anon_id === user.anonId ? user.anonId : '',
    is_mine: post.author_anon_id === user.anonId,
    has_unread_reply: hasUnreadReply,
    replies: rawReplies.map((r) => formatReplyForUser(r, user)),
  };
}

function formatReactionsForUser(
  reactionsMap: Record<string, string[]>,
  viewerAnonId: string
): ChatReactionSummary[] {
  const list: ChatReactionSummary[] = [];
  for (const emoji of ALLOWED_CHAT_REACTIONS) {
    const users = reactionsMap[emoji];
    if (Array.isArray(users) && users.length > 0) {
      list.push({
        emoji,
        count: users.length,
        reacted: users.includes(viewerAnonId),
      });
    }
  }
  return list;
}

function formatChatMessageForUser(
  msg: StoredChatMessage,
  viewerAnonId: string
): ChatMessage {
  return {
    id: msg.id,
    created_at: msg.created_at,
    author_name: msg.author_name,
    author_role: msg.author_role,
    is_mine: msg.author_anon_id === viewerAnonId,
    content: msg.content,
    reply_to: msg.reply_to ?? null,
    reactions: formatReactionsForUser(msg.reactions, viewerAnonId),
  };
}

function formatPollForUser(poll: StoredPoll, viewerAnonId: string): ClassPoll {
  const totalVotes = poll.options.reduce((sum, opt) => sum + opt.voter_anon_ids.length, 0);
  return {
    id: poll.id,
    title: poll.title,
    is_closed: poll.is_closed,
    created_at: poll.created_at,
    total_votes: totalVotes,
    options: poll.options.map((opt) => ({
      id: opt.id,
      label: opt.label,
      votes: opt.voter_anon_ids.length,
      voted_by_me: opt.voter_anon_ids.includes(viewerAnonId),
    })),
  };
}

function getEnvCodes(): { teacherCode: string; studentCode: string; envManaged: boolean } {
  const teacherCode = (process.env.TEACHER_ACCESS_CODE || '').trim();
  const studentCode = (process.env.STUDENT_ACCESS_CODE || '').trim();
  return {
    teacherCode,
    studentCode,
    envManaged: Boolean(teacherCode && studentCode),
  };
}

function verifyRoleCode(store: ClassroomStore, role: UserRole, code: string): boolean {
  const envCodes = getEnvCodes();
  if (role === 'teacher') {
    if (envCodes.teacherCode) {
      return timingSafeStringEqual(code, envCodes.teacherCode);
    }
    return store.teacherCodeHash ? verifyScryptSecret(code, store.teacherCodeHash) : false;
  }
  if (envCodes.studentCode) {
    return timingSafeStringEqual(code, envCodes.studentCode);
  }
  return store.studentCodeHash ? verifyScryptSecret(code, store.studentCodeHash) : false;
}

function validateUsername(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9가-힣_-]{2,20}$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const chatClients = new Set<ChatSocketClient>();

  function getOnlineUserCount(): number {
    const uniqueAnonIds = new Set<string>();
    for (const client of chatClients) {
      if (client.user && client.ws.readyState === WebSocket.OPEN) {
        uniqueAnonIds.add(client.user.anonId);
      }
    }
    return uniqueAnonIds.size;
  }

  function sendJson(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastPresence(): void {
    const onlineCount = getOnlineUserCount();
    for (const client of chatClients) {
      if (client.user && client.ws.readyState === WebSocket.OPEN) {
        sendJson(client.ws, { type: 'chat:presence', onlineCount });
      }
    }
  }

  function broadcastNotice(notice: ClassNotice | null): void {
    for (const client of chatClients) {
      if (client.user && client.ws.readyState === WebSocket.OPEN) {
        sendJson(client.ws, { type: 'notice:updated', notice });
      }
    }
  }

  function broadcastChatDeleted(messageId: number): void {
    for (const client of chatClients) {
      if (client.user && client.ws.readyState === WebSocket.OPEN) {
        sendJson(client.ws, { type: 'chat:message:deleted', messageId });
      }
    }
  }

  wss.on('connection', (ws) => {
    const client: ChatSocketClient = { ws, user: null };
    chatClients.add(client);

    const authTimeout = setTimeout(() => {
      if (!client.user && ws.readyState === WebSocket.OPEN) {
        ws.close(4001, 'Authentication timeout');
      }
    }, 8000);

    ws.on('message', (rawData) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (data.type === 'auth') {
        const token = typeof data.token === 'string' ? data.token.trim() : '';
        const user = verifySessionToken(token);
        if (!user) {
          sendJson(ws, { type: 'chat:error', message: '인증에 실패했습니다. 다시 로그인해주세요.' });
          ws.close(4003, 'Unauthorized');
          return;
        }
        clearTimeout(authTimeout);
        client.user = user;
        const store = ensureStoreFile();
        const messages = store.chatMessages.map((m) => formatChatMessageForUser(m, user.anonId));
        sendJson(ws, {
          type: 'chat:init',
          messages,
          onlineCount: getOnlineUserCount(),
          notice: store.classNotice,
        });
        broadcastPresence();
        return;
      }

      if (!client.user) {
        sendJson(ws, { type: 'chat:error', message: '먼저 인증이 필요합니다.' });
        return;
      }

      const activeUser = client.user;

      if (data.type === 'chat:send') {
        const content = typeof data.content === 'string' ? data.content.trim() : '';
        if (!content || content.length > 500) {
          sendJson(ws, {
            type: 'chat:error',
            message: '메시지는 1자 이상 500자 이하로 입력해주세요.',
          });
          return;
        }

        const filterError = validateRespectfulText(content);
        if (filterError) {
          sendJson(ws, { type: 'chat:error', message: filterError });
          return;
        }

        const store = ensureStoreFile();
        let replyPreview: ChatReplyPreview | null = null;
        if (typeof data.replyToId === 'number' && Number.isInteger(data.replyToId)) {
          const target = store.chatMessages.find((m) => m.id === data.replyToId);
          if (target) {
            replyPreview = {
              id: target.id,
              author_name: target.author_name,
              content: target.content.slice(0, 60),
            };
          }
        }

        const newMsg: StoredChatMessage = {
          id: store.nextChatId++,
          created_at: new Date().toISOString(),
          author_name:
            activeUser.role === 'teacher'
              ? '담임 선생님'
              : activeUser.alias || '익명의 친구',
          author_role: activeUser.role,
          author_anon_id: activeUser.anonId,
          content,
          reply_to: replyPreview,
          reactions: {},
        };

        store.chatMessages.push(newMsg);
        if (store.chatMessages.length > 300) {
          store.chatMessages = store.chatMessages.slice(-300);
        }
        writeStoreFile(store);

        for (const peer of chatClients) {
          if (peer.user && peer.ws.readyState === WebSocket.OPEN) {
            sendJson(peer.ws, {
              type: 'chat:message:created',
              message: formatChatMessageForUser(newMsg, peer.user.anonId),
            });
          }
        }
        return;
      }

      if (data.type === 'chat:reaction:toggle') {
        const messageId = typeof data.messageId === 'number' ? data.messageId : -1;
        const emoji = typeof data.emoji === 'string' ? data.emoji : '';
        if (!VALID_REACTIONS.has(emoji)) return;

        const store = ensureStoreFile();
        const target = store.chatMessages.find((m) => m.id === messageId);
        if (!target) return;

        const currentList = Array.isArray(target.reactions[emoji]) ? target.reactions[emoji] : [];
        const existingIdx = currentList.indexOf(activeUser.anonId);
        if (existingIdx >= 0) {
          currentList.splice(existingIdx, 1);
        } else {
          currentList.push(activeUser.anonId);
        }
        if (currentList.length === 0) {
          delete target.reactions[emoji];
        } else {
          target.reactions[emoji] = currentList;
        }
        writeStoreFile(store);

        for (const peer of chatClients) {
          if (peer.user && peer.ws.readyState === WebSocket.OPEN) {
            sendJson(peer.ws, {
              type: 'chat:reaction:updated',
              messageId: target.id,
              reactions: formatReactionsForUser(target.reactions, peer.user.anonId),
            });
          }
        }
        return;
      }

      if (data.type === 'chat:delete') {
        const messageId = typeof data.messageId === 'number' ? data.messageId : -1;
        const store = ensureStoreFile();
        const target = store.chatMessages.find((m) => m.id === messageId);
        if (!target) return;

        if (activeUser.role !== 'teacher' && target.author_anon_id !== activeUser.anonId) {
          sendJson(ws, { type: 'chat:error', message: '본인이 보낸 메시지만 삭제할 수 있습니다.' });
          return;
        }

        store.chatMessages = store.chatMessages.filter((m) => m.id !== messageId);
        writeStoreFile(store);
        broadcastChatDeleted(messageId);
        return;
      }

      if (data.type === 'chat:typing') {
        const isTyping = Boolean(data.isTyping);
        for (const peer of chatClients) {
          if (
            peer.user &&
            peer.user.anonId !== activeUser.anonId &&
            peer.ws.readyState === WebSocket.OPEN
          ) {
            sendJson(peer.ws, {
              type: 'chat:typing',
              alias: activeUser.role === 'teacher' ? '담임 선생님' : activeUser.alias,
              isTyping,
            });
          }
        }
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      chatClients.delete(client);
      broadcastPresence();
    });
  });

  server.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname === '/ws/chat') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  app.get('/api/auth/status', (_req, res) => {
    const store = ensureStoreFile();
    const envCodes = getEnvCodes();
    const hasConfiguredCodes =
      (Boolean(envCodes.teacherCode) || Boolean(store.teacherCodeHash)) &&
      (Boolean(envCodes.studentCode) || Boolean(store.studentCodeHash));

    res.json({
      needsSetup: !hasConfiguredCodes,
      envManaged: envCodes.envManaged,
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const store = ensureStoreFile();
    const envCodes = getEnvCodes();

    if (
      (envCodes.teacherCode || store.teacherCodeHash) &&
      (envCodes.studentCode || store.studentCodeHash)
    ) {
      res.status(409).json({ error: '이미 학급 입장 코드가 설정되어 있습니다.' });
      return;
    }

    const teacherCode = typeof req.body?.teacherCode === 'string' ? req.body.teacherCode.trim() : '';
    const studentCode = typeof req.body?.studentCode === 'string' ? req.body.studentCode.trim() : '';

    if (teacherCode.length < 4 || teacherCode.length > 32) {
      res.status(400).json({ error: '교사용 코드는 4자 이상 32자 이하로 입력해주세요.' });
      return;
    }
    if (studentCode.length < 4 || studentCode.length > 32) {
      res.status(400).json({ error: '학생 가입용 반 코드는 4자 이상 32자 이하로 입력해주세요.' });
      return;
    }
    if (teacherCode === studentCode) {
      res.status(400).json({ error: '교사용 코드와 학생 반 코드는 서로 다르게 설정해야 합니다.' });
      return;
    }

    store.teacherCodeHash = hashSecret(teacherCode);
    store.studentCodeHash = hashSecret(studentCode);
    writeStoreFile(store);

    res.status(201).json({ ok: true });
  });

  app.post('/api/auth/register', (req, res) => {
    const store = ensureStoreFile();
    const classCode = typeof req.body?.classCode === 'string' ? req.body.classCode.trim() : '';
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawAlias = typeof req.body?.alias === 'string' ? req.body.alias.trim() : '';

    if (!verifyRoleCode(store, 'student', classCode)) {
      res.status(401).json({ error: '우리반 가입 코드가 올바르지 않습니다.' });
      return;
    }

    const username = validateUsername(rawUsername);
    if (!username) {
      res.status(400).json({
        error: '개인 아이디는 공백 없이 2~20자(영문, 숫자, 한글, _, -)로 입력해주세요.',
      });
      return;
    }
    if (password.length < 6 || password.length > 64) {
      res.status(400).json({ error: '비밀번호는 6자 이상 64자 이하로 입력해주세요.' });
      return;
    }

    const duplicate = store.studentAccounts.some(
      (acc) => acc.username.toLowerCase() === username.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({ error: '이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.' });
      return;
    }

    const accountId = crypto.randomUUID();
    const preferredAlias = rawAlias.slice(0, 24) || '익명의 친구';
    const newAccount: StoredStudentAccount = {
      id: accountId,
      username,
      passwordHash: hashSecret(password),
      preferredAlias,
      created_at: new Date().toISOString(),
    };

    store.studentAccounts.push(newAccount);
    writeStoreFile(store);

    const anonId = deriveAnonId(store.anonSalt, accountId);
    const user: AuthenticatedUser = {
      anonId,
      role: 'student',
      alias: preferredAlias,
      username,
    };
    const token = signSessionToken(user);

    res.status(201).json({
      anonId,
      role: 'student',
      alias: preferredAlias,
      username,
      token,
      backend: 'server',
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const store = ensureStoreFile();
    const role =
      req.body?.role === 'teacher' ? 'teacher' : req.body?.role === 'student' ? 'student' : null;

    if (!role) {
      res.status(400).json({ error: '입장 역할을 선택해주세요.' });
      return;
    }

    if (role === 'teacher') {
      const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      if (!code || !verifyRoleCode(store, 'teacher', code)) {
        res.status(401).json({ error: '교사용 입장 코드가 일치하지 않습니다.' });
        return;
      }

      const user: AuthenticatedUser = {
        anonId: 'teacher-homeroom',
        role: 'teacher',
        alias: '담임 선생님',
      };
      const token = signSessionToken(user);
      res.json({
        ...user,
        token,
        backend: 'server',
      });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawAlias = typeof req.body?.alias === 'string' ? req.body.alias.trim() : '';

    if (!rawUsername || !password) {
      res.status(400).json({ error: '개인 아이디와 비밀번호를 모두 입력해주세요.' });
      return;
    }

    const account = store.studentAccounts.find(
      (acc) => acc.username.toLowerCase() === rawUsername.toLowerCase()
    );

    if (!account || !verifyScryptSecret(password, account.passwordHash)) {
      res.status(401).json({ error: '아이디 또는 비밀번호가 올바르지 않습니다.' });
      return;
    }

    const alias = rawAlias.slice(0, 24) || account.preferredAlias || '익명의 친구';
    if (alias !== account.preferredAlias) {
      account.preferredAlias = alias;
      writeStoreFile(store);
    }

    const anonId = deriveAnonId(store.anonSalt, account.id);
    const user: AuthenticatedUser = {
      anonId,
      role: 'student',
      alias,
      username: account.username,
    };
    const token = signSessionToken(user);

    res.json({
      ...user,
      token,
      backend: 'server',
    });
  });

  app.post('/api/auth/codes', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 입장 코드를 변경할 수 있습니다.' });
      return;
    }

    const envCodes = getEnvCodes();
    if (envCodes.envManaged) {
      res.status(400).json({ error: '환경 변수(Secrets)로 관리 중인 코드는 설정 패널에서 변경해주세요.' });
      return;
    }

    const teacherCode = typeof req.body?.teacherCode === 'string' ? req.body.teacherCode.trim() : '';
    const studentCode = typeof req.body?.studentCode === 'string' ? req.body.studentCode.trim() : '';

    if ((teacherCode && teacherCode.length < 4) || (studentCode && studentCode.length < 4)) {
      res.status(400).json({ error: '코드는 최소 4자 이상이어야 합니다.' });
      return;
    }
    if (teacherCode && studentCode && teacherCode === studentCode) {
      res.status(400).json({ error: '교사용 코드와 학생 반 코드는 달라야 합니다.' });
      return;
    }

    const store = ensureStoreFile();
    if (teacherCode) store.teacherCodeHash = hashSecret(teacherCode);
    if (studentCode) store.studentCodeHash = hashSecret(studentCode);
    writeStoreFile(store);

    res.json({ ok: true });
  });

  app.get('/api/teacher/students', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 학생 계정 목록을 볼 수 있습니다.' });
      return;
    }
    const store = ensureStoreFile();
    const students: StudentAccountSummary[] = store.studentAccounts
      .map((acc) => ({
        id: acc.id,
        username: acc.username,
        created_at: acc.created_at,
      }))
      .sort((a, b) => a.username.localeCompare(b.username, 'ko'));

    res.json({ students });
  });

  app.post(
    '/api/teacher/students/:id/reset-password',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      if (req.authUser?.role !== 'teacher') {
        res.status(403).json({ error: '담임 선생님만 비밀번호를 초기화할 수 있습니다.' });
        return;
      }
      const newPassword =
        typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (newPassword.length < 6 || newPassword.length > 64) {
        res.status(400).json({ error: '새 비밀번호는 6자 이상이어야 합니다.' });
        return;
      }
      const store = ensureStoreFile();
      const target = store.studentAccounts.find((acc) => acc.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: '학생 계정을 찾을 수 없습니다.' });
        return;
      }
      target.passwordHash = hashSecret(newPassword);
      writeStoreFile(store);
      res.json({ ok: true });
    }
  );

  app.delete('/api/teacher/students/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 학생 계정을 삭제할 수 있습니다.' });
      return;
    }
    const store = ensureStoreFile();
    const before = store.studentAccounts.length;
    store.studentAccounts = store.studentAccounts.filter((acc) => acc.id !== req.params.id);
    if (store.studentAccounts.length === before) {
      res.status(404).json({ error: '학생 계정을 찾을 수 없습니다.' });
      return;
    }
    writeStoreFile(store);
    res.json({ ok: true });
  });

  app.get('/api/notice', requireAuth, (_req: AuthenticatedRequest, res) => {
    const store = ensureStoreFile();
    res.json({ notice: store.classNotice });
  });

  app.put('/api/notice', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 공지를 등록하거나 내릴 수 있습니다.' });
      return;
    }
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const store = ensureStoreFile();

    if (!content) {
      store.classNotice = null;
    } else {
      if (content.length > 300) {
        res.status(400).json({ error: '공지 내용은 300자 이하로 작성해주세요.' });
        return;
      }
      store.classNotice = {
        id: (store.classNotice?.id ?? 0) + 1,
        content,
        updated_at: new Date().toISOString(),
      };
    }

    writeStoreFile(store);
    broadcastNotice(store.classNotice);
    res.json({ notice: store.classNotice });
  });

  app.get('/api/counsels', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = ensureStoreFile();
    const seenMap = store.userLastSeen[user.anonId] || {};

    const visiblePosts = store.posts
      .filter(
        (p) =>
          !p.is_private_to_teacher ||
          user.role === 'teacher' ||
          p.author_anon_id === user.anonId
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => formatPostForUser(p, store.replies, user, seenMap));

    res.json({ posts: visiblePosts });
  });

  app.post('/api/counsels', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const studentName =
      typeof req.body?.student_name === 'string' ? req.body.student_name.trim().slice(0, 30) : '';
    const content =
      typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const categoryInput = req.body?.category as CounselCategory;
    const category: CounselCategory = VALID_CATEGORIES.has(categoryInput) ? categoryInput : '친구·교우';
    const isPrivate = Boolean(req.body?.is_private_to_teacher);

    if (!content || content.length > 2000) {
      res.status(400).json({ error: '고민 내용은 1자 이상 2,000자 이하로 작성해주세요.' });
      return;
    }

    const filterError = validateRespectfulText(content);
    if (filterError) {
      res.status(400).json({ error: filterError });
      return;
    }

    const store = ensureStoreFile();
    const newPost: StoredPost = {
      id: store.nextPostId++,
      created_at: new Date().toISOString(),
      student_name:
        user.role === 'teacher'
          ? '담임 선생님'
          : studentName || user.alias || '익명의 친구',
      content,
      category,
      is_private_to_teacher: isPrivate,
      is_resolved: false,
      author_anon_id: user.anonId,
      empathy_user_ids: [],
    };

    store.posts.push(newPost);
    writeStoreFile(store);

    res.status(201).json({
      post: formatPostForUser(newPost, store.replies, user, store.userLastSeen[user.anonId]),
    });
  });

  app.post('/api/counsels/:id/mark-seen', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const postId = Number(req.params.id);
    if (!Number.isInteger(postId) || postId <= 0) {
      res.status(400).json({ error: '올바르지 않은 게시글 번호입니다.' });
      return;
    }
    const store = ensureStoreFile();
    if (!store.userLastSeen[user.anonId]) {
      store.userLastSeen[user.anonId] = {};
    }
    store.userLastSeen[user.anonId][String(postId)] = new Date().toISOString();
    writeStoreFile(store);
    res.json({ ok: true });
  });

  app.delete('/api/counsels/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const postId = Number(req.params.id);
    if (!Number.isInteger(postId) || postId <= 0) {
      res.status(400).json({ error: '올바르지 않은 게시글 번호입니다.' });
      return;
    }

    const store = ensureStoreFile();
    const target = store.posts.find((p) => p.id === postId);
    if (!target) {
      res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
      return;
    }

    if (user.role !== 'teacher' && target.author_anon_id !== user.anonId) {
      res.status(403).json({ error: '본인이 작성한 글만 삭제할 수 있습니다.' });
      return;
    }

    store.posts = store.posts.filter((p) => p.id !== postId);
    store.replies = store.replies.filter((r) => r.counsel_id !== postId);
    writeStoreFile(store);

    res.json({ ok: true });
  });

  app.patch('/api/counsels/:id/resolve', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 상담 완료 상태를 변경할 수 있습니다.' });
      return;
    }

    const postId = Number(req.params.id);
    const store = ensureStoreFile();
    const target = store.posts.find((p) => p.id === postId);
    if (!target) {
      res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
      return;
    }

    target.is_resolved = Boolean(req.body?.is_resolved);
    writeStoreFile(store);
    res.json({ post: formatPostForUser(target, store.replies, user) });
  });

  app.post('/api/counsels/:id/empathy', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const postId = Number(req.params.id);
    const store = ensureStoreFile();
    const target = store.posts.find((p) => p.id === postId);

    if (!target) {
      res.status(404).json({ error: '게시글을 찾을 수 없습니다.' });
      return;
    }

    if (
      target.is_private_to_teacher &&
      user.role !== 'teacher' &&
      target.author_anon_id !== user.anonId
    ) {
      res.status(403).json({ error: '접근 권한이 없습니다.' });
      return;
    }

    const idx = target.empathy_user_ids.indexOf(user.anonId);
    if (idx >= 0) {
      target.empathy_user_ids.splice(idx, 1);
    } else {
      target.empathy_user_ids.push(user.anonId);
    }

    writeStoreFile(store);
    res.json({
      empathy_count: target.empathy_user_ids.length,
      has_empathized: target.empathy_user_ids.includes(user.anonId),
    });
  });

  app.post('/api/counsels/:id/replies', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const postId = Number(req.params.id);
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';

    if (!content || content.length > 1000) {
      res.status(400).json({ error: '답글은 1자 이상 1,000자 이하로 작성해주세요.' });
      return;
    }

    const filterError = validateRespectfulText(content);
    if (filterError) {
      res.status(400).json({ error: filterError });
      return;
    }

    const store = ensureStoreFile();
    const parent = store.posts.find((p) => p.id === postId);
    if (!parent) {
      res.status(404).json({ error: '원글을 찾을 수 없습니다.' });
      return;
    }

    if (
      parent.is_private_to_teacher &&
      user.role !== 'teacher' &&
      parent.author_anon_id !== user.anonId
    ) {
      res.status(403).json({ error: '1:1 비밀 상담글에는 작성자와 담임 선생님만 답글을 남길 수 있습니다.' });
      return;
    }

    const reply: StoredReply = {
      id: store.nextReplyId++,
      created_at: new Date().toISOString(),
      counsel_id: postId,
      author_name: user.role === 'teacher' ? '담임 선생님' : user.alias || '익명의 친구',
      author_role: user.role,
      author_anon_id: user.anonId,
      content,
    };

    store.replies.push(reply);
    if (!store.userLastSeen[user.anonId]) {
      store.userLastSeen[user.anonId] = {};
    }
    store.userLastSeen[user.anonId][String(postId)] = reply.created_at;
    writeStoreFile(store);
    res.status(201).json({ reply: formatReplyForUser(reply, user) });
  });

  app.delete('/api/replies/:replyId', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const replyId = Number(req.params.replyId);
    const store = ensureStoreFile();
    const reply = store.replies.find((r) => r.id === replyId);

    if (!reply) {
      res.status(404).json({ error: '답글을 찾을 수 없습니다.' });
      return;
    }

    if (user.role !== 'teacher' && reply.author_anon_id !== user.anonId) {
      res.status(403).json({ error: '본인이 작성한 답글만 삭제할 수 있습니다.' });
      return;
    }

    store.replies = store.replies.filter((r) => r.id !== replyId);
    writeStoreFile(store);
    res.json({ ok: true });
  });

  app.get('/api/moods', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const checkDate =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : getTodayDateString();
    const store = ensureStoreFile();

    const entries: MoodCheckinEntry[] = store.moodCheckins
      .filter((m) => m.check_date === checkDate)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((m) => ({
        id: m.id,
        check_date: m.check_date,
        mood: m.mood,
        note: m.note,
        is_mine: m.author_anon_id === user.anonId,
        created_at: m.created_at,
      }));

    res.json({ date: checkDate, entries });
  });

  app.post('/api/moods', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const mood = typeof req.body?.mood === 'string' ? req.body.mood : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 80) : '';

    if (!VALID_MOODS.has(mood)) {
      res.status(400).json({ error: '올바른 마음 날씨를 선택해주세요.' });
      return;
    }
    if (note) {
      const filterError = validateRespectfulText(note);
      if (filterError) {
        res.status(400).json({ error: filterError });
        return;
      }
    }

    const checkDate = getTodayDateString();
    const store = ensureStoreFile();
    const existing = store.moodCheckins.find(
      (m) => m.check_date === checkDate && m.author_anon_id === user.anonId
    );

    if (existing) {
      existing.mood = mood as MoodCode;
      existing.note = note;
      existing.created_at = new Date().toISOString();
    } else {
      store.moodCheckins.push({
        id: store.nextMoodId++,
        check_date: checkDate,
        mood: mood as MoodCode,
        note,
        author_anon_id: user.anonId,
        created_at: new Date().toISOString(),
      });
    }

    writeStoreFile(store);
    res.json({ ok: true, date: checkDate });
  });

  app.get('/api/polls', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const store = ensureStoreFile();
    const polls = store.polls
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((p) => formatPollForUser(p, user.anonId));

    res.json({ polls });
  });

  app.post('/api/polls', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 새 투표를 만들 수 있습니다.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const rawOptions: unknown[] = Array.isArray(req.body?.options) ? req.body.options : [];
    const labels: string[] = rawOptions
      .filter((o: unknown): o is string => typeof o === 'string')
      .map((o: string) => o.trim().slice(0, 50))
      .filter((o: string) => o.length > 0);

    if (!title || title.length > 100) {
      res.status(400).json({ error: '투표 제목을 1~100자로 입력해주세요.' });
      return;
    }
    if (labels.length < 2 || labels.length > 6) {
      res.status(400).json({ error: '투표 선택지는 2개 이상 6개 이하로 입력해주세요.' });
      return;
    }

    const store = ensureStoreFile();
    const newPoll: StoredPoll = {
      id: store.nextPollId++,
      title,
      is_closed: false,
      created_at: new Date().toISOString(),
      options: labels.map((label, idx) => ({
        id: `opt_${idx + 1}`,
        label,
        voter_anon_ids: [],
      })),
    };

    store.polls.push(newPoll);
    writeStoreFile(store);
    res.status(201).json({ poll: formatPollForUser(newPoll, user.anonId) });
  });

  app.post('/api/polls/:id/vote', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const pollId = Number(req.params.id);
    const optionId = typeof req.body?.optionId === 'string' ? req.body.optionId : '';

    const store = ensureStoreFile();
    const poll = store.polls.find((p) => p.id === pollId);
    if (!poll) {
      res.status(404).json({ error: '투표를 찾을 수 없습니다.' });
      return;
    }
    if (poll.is_closed) {
      res.status(400).json({ error: '이미 마감된 투표입니다.' });
      return;
    }
    const targetOpt = poll.options.find((o) => o.id === optionId);
    if (!targetOpt) {
      res.status(400).json({ error: '유효하지 않은 선택지입니다.' });
      return;
    }

    for (const opt of poll.options) {
      opt.voter_anon_ids = opt.voter_anon_ids.filter((id) => id !== user.anonId);
    }
    targetOpt.voter_anon_ids.push(user.anonId);

    writeStoreFile(store);
    res.json({ poll: formatPollForUser(poll, user.anonId) });
  });

  app.patch('/api/polls/:id/close', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 투표를 마감하거나 다시 열 수 있습니다.' });
      return;
    }
    const pollId = Number(req.params.id);
    const store = ensureStoreFile();
    const poll = store.polls.find((p) => p.id === pollId);
    if (!poll) {
      res.status(404).json({ error: '투표를 찾을 수 없습니다.' });
      return;
    }
    poll.is_closed = Boolean(req.body?.is_closed);
    writeStoreFile(store);
    res.json({ poll: formatPollForUser(poll, user.anonId) });
  });

  app.delete('/api/polls/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 투표를 삭제할 수 있습니다.' });
      return;
    }
    const pollId = Number(req.params.id);
    const store = ensureStoreFile();
    store.polls = store.polls.filter((p) => p.id !== pollId);
    writeStoreFile(store);
    res.json({ ok: true });
  });

  app.post('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const targetType =
      req.body?.targetType === 'chat'
        ? 'chat'
        : req.body?.targetType === 'counsel'
        ? 'counsel'
        : null;
    const targetId = Number(req.body?.targetId);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';

    if (!targetType || !Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: '신고 대상을 확인할 수 없습니다.' });
      return;
    }
    if (!VALID_REPORT_REASONS.has(reason)) {
      res.status(400).json({ error: '신고 사유를 선택해주세요.' });
      return;
    }

    const store = ensureStoreFile();
    let preview = '';
    if (targetType === 'counsel') {
      const post = store.posts.find((p) => p.id === targetId);
      if (!post) {
        res.status(404).json({ error: '해당 게시글을 찾을 수 없습니다.' });
        return;
      }
      preview = post.content.slice(0, 80);
    } else {
      const chat = store.chatMessages.find((m) => m.id === targetId);
      if (!chat) {
        res.status(404).json({ error: '해당 채팅 메시지를 찾을 수 없습니다.' });
        return;
      }
      preview = chat.content.slice(0, 80);
    }

    const alreadyReported = store.reports.some(
      (r) =>
        r.target_type === targetType &&
        r.target_id === targetId &&
        r.reporter_anon_id === user.anonId &&
        r.status === 'pending'
    );
    if (alreadyReported) {
      res.json({ ok: true, alreadyReported: true });
      return;
    }

    store.reports.push({
      id: store.nextReportId++,
      created_at: new Date().toISOString(),
      target_type: targetType,
      target_id: targetId,
      target_preview: preview,
      reason: reason as ReportReason,
      reporter_anon_id: user.anonId,
      status: 'pending',
    });

    writeStoreFile(store);
    res.status(201).json({ ok: true });
  });

  app.get('/api/teacher/reports', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 신고 내역을 확인할 수 있습니다.' });
      return;
    }
    const store = ensureStoreFile();
    const reports: ContentReport[] = store.reports
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((r) => ({
        id: r.id,
        created_at: r.created_at,
        target_type: r.target_type,
        target_id: r.target_id,
        target_preview: r.target_preview,
        reason: r.reason,
        status: r.status,
      }));
    res.json({ reports });
  });

  app.patch(
    '/api/teacher/reports/:id/resolve',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      if (req.authUser?.role !== 'teacher') {
        res.status(403).json({ error: '담임 선생님만 신고를 처리할 수 있습니다.' });
        return;
      }
      const reportId = Number(req.params.id);
      const deleteTarget = Boolean(req.body?.deleteTarget);

      const store = ensureStoreFile();
      const targetReport = store.reports.find((r) => r.id === reportId);
      if (!targetReport) {
        res.status(404).json({ error: '신고 내역을 찾을 수 없습니다.' });
        return;
      }

      if (deleteTarget) {
        if (targetReport.target_type === 'counsel') {
          store.posts = store.posts.filter((p) => p.id !== targetReport.target_id);
          store.replies = store.replies.filter((r) => r.counsel_id !== targetReport.target_id);
        } else {
          store.chatMessages = store.chatMessages.filter((m) => m.id !== targetReport.target_id);
          broadcastChatDeleted(targetReport.target_id);
        }
      }

      for (const r of store.reports) {
        if (
          r.id === reportId ||
          (deleteTarget &&
            r.target_type === targetReport.target_type &&
            r.target_id === targetReport.target_id)
        ) {
          r.status = 'resolved';
        }
      }

      writeStoreFile(store);
      res.json({ ok: true });
    }
  );

  app.get('/api/counsel-forms/current', requireAuth, (req: AuthenticatedRequest, res) => {
    const requestedMonth =
      typeof req.query.month === 'string' && isValidMonthKey(req.query.month)
        ? req.query.month.trim()
        : getCurrentMonthKey();
    const store = ensureStoreFile();
    const exact = store.monthlyForms.find((f) => f.month_key === requestedMonth) || null;
    res.json({
      monthKey: requestedMonth,
      form: exact,
    });
  });

  app.get('/api/counsel-forms', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 전체 쪽지상담 기록을 조회할 수 있습니다.' });
      return;
    }
    const store = ensureStoreFile();
    const forms: MonthlyCounselForm[] = store.monthlyForms
      .slice()
      .sort((a, b) => b.month_key.localeCompare(a.month_key));
    res.json({ forms });
  });

  app.put('/api/counsel-forms', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 월간 쪽지상담 구글 폼즈를 설정할 수 있습니다.' });
      return;
    }
    const rawMonth = typeof req.body?.month_key === 'string' ? req.body.month_key.trim() : '';
    const monthKey = isValidMonthKey(rawMonth) ? rawMonth : getCurrentMonthKey();
    const rawUrl = typeof req.body?.form_url === 'string' ? req.body.form_url.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 300) : '';

    const store = ensureStoreFile();
    if (!rawUrl) {
      store.monthlyForms = store.monthlyForms.filter((f) => f.month_key !== monthKey);
      writeStoreFile(store);
      res.json({ form: null });
      return;
    }

    const safeUrl = sanitizeGoogleFormUrl(rawUrl);
    if (!safeUrl) {
      res.status(400).json({
        error: 'Google Forms 공식 https 링크(docs.google.com/forms/... 또는 forms.gle/...)만 등록할 수 있습니다.',
      });
      return;
    }

    const updated: StoredMonthlyCounselForm = {
      month_key: monthKey,
      title: title || `${monthKey} 월간 쪽지상담`,
      form_url: safeUrl,
      description,
      updated_at: new Date().toISOString(),
    };

    const existingIdx = store.monthlyForms.findIndex((f) => f.month_key === monthKey);
    if (existingIdx >= 0) {
      store.monthlyForms[existingIdx] = updated;
    } else {
      store.monthlyForms.push(updated);
    }
    writeStoreFile(store);
    res.json({ form: updated });
  });

  app.get('/api/network', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '학생 관계망 지도는 담임 선생님만 열람할 수 있습니다.' });
      return;
    }

    const store = ensureStoreFile();
    const requestedMonth =
      typeof req.query.month === 'string' && isValidMonthKey(req.query.month)
        ? req.query.month.trim()
        : null;

    const students: NetworkStudentNode[] = store.networkStudents
      .slice()
      .sort((a, b) => a.id - b.id);

    const monthSet = new Set<string>();
    for (const l of store.networkLinks) {
      monthSet.add(l.month_key || l.created_at.slice(0, 7));
    }
    for (const f of store.monthlyForms) {
      monthSet.add(f.month_key);
    }
    monthSet.add(getCurrentMonthKey());

    const visibleLinks: NetworkEdge[] = store.networkLinks
      .map((link) => ({
        ...link,
        month_key: link.month_key || link.created_at.slice(0, 7),
      }))
      .filter((link) => !requestedMonth || link.month_key === requestedMonth)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((link) => ({
        id: link.id,
        month_key: link.month_key,
        source_student: link.source_student,
        target_student: link.target_student,
        relation_type: link.relation_type,
        note: link.note,
        created_by_role: link.created_by_role,
        is_mine: link.submitted_by === user.anonId,
        created_at: link.created_at,
      }));

    res.json({
      students,
      links: visibleLinks,
      availableMonths: Array.from(monthSet).sort((a, b) => b.localeCompare(a)),
    });
  });

  app.post('/api/network/students', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 학생 명단을 등록할 수 있습니다.' });
      return;
    }

    const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 24) : '';
    const gender: StudentGender = req.body?.gender === 'male' ? 'male' : 'female';
    const groupName =
      typeof req.body?.group_name === 'string' ? req.body.group_name.trim().slice(0, 24) : '';

    if (!label) {
      res.status(400).json({ error: '학생 이름 또는 번호를 입력해주세요.' });
      return;
    }

    const store = ensureStoreFile();
    if (store.networkStudents.some((s) => s.label === label)) {
      res.status(409).json({ error: '이미 등록된 학생 이름/번호입니다.' });
      return;
    }

    const created: StoredNetworkStudent = {
      id: store.nextNetworkStudentId++,
      label,
      gender,
      group_name: groupName,
      created_at: new Date().toISOString(),
    };
    store.networkStudents.push(created);
    writeStoreFile(store);
    res.status(201).json({ student: created });
  });

  app.post('/api/network/students/roster', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 우리반 30명 명단을 일괄 생성할 수 있습니다.' });
      return;
    }

    const store = ensureStoreFile();
    const existingLabels = new Set(store.networkStudents.map((s) => s.label));
    const createdList: StoredNetworkStudent[] = [];
    const now = new Date().toISOString();

    for (let i = 1; i <= 30; i += 1) {
      const label = `${i}번 학생`;
      if (existingLabels.has(label)) continue;
      const gender: StudentGender = i <= 13 ? 'male' : 'female';
      const item: StoredNetworkStudent = {
        id: store.nextNetworkStudentId++,
        label,
        gender,
        group_name: `${Math.ceil(i / 5)}모둠`,
        created_at: now,
      };
      store.networkStudents.push(item);
      createdList.push(item);
    }

    writeStoreFile(store);
    res.status(201).json({ students: store.networkStudents, added: createdList.length });
  });

  app.delete('/api/network/students/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 학생 명단을 삭제할 수 있습니다.' });
      return;
    }

    const studentId = Number(req.params.id);
    const store = ensureStoreFile();
    const target = store.networkStudents.find((s) => s.id === studentId);
    if (!target) {
      res.status(404).json({ error: '학생 정보를 찾을 수 없습니다.' });
      return;
    }

    store.networkStudents = store.networkStudents.filter((s) => s.id !== studentId);
    writeStoreFile(store);
    res.json({ ok: true });
  });

  app.post('/api/network/links', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '관계망 데이터는 담임 선생님만 관리할 수 있습니다.' });
      return;
    }

    const rawMonth = typeof req.body?.month_key === 'string' ? req.body.month_key.trim() : '';
    const monthKey = isValidMonthKey(rawMonth) ? rawMonth : getCurrentMonthKey();
    const sourceStudent =
      typeof req.body?.source_student === 'string'
        ? req.body.source_student.trim().slice(0, 24)
        : '';
    const targetStudent =
      typeof req.body?.target_student === 'string'
        ? req.body.target_student.trim().slice(0, 24)
        : '';
    const relationType =
      typeof req.body?.relation_type === 'string' ? req.body.relation_type : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 100) : '';

    if (!sourceStudent || !targetStudent) {
      res.status(400).json({ error: '출발 학생과 연결할 친구 이름을 모두 입력해주세요.' });
      return;
    }
    if (sourceStudent === targetStudent) {
      res.status(400).json({ error: '자기 자신과는 연결할 수 없습니다.' });
      return;
    }
    if (!VALID_RELATION_TYPES.has(relationType)) {
      res.status(400).json({ error: '관계 유형을 선택해주세요.' });
      return;
    }
    if (note) {
      const filterError = validateRespectfulText(note);
      if (filterError) {
        res.status(400).json({ error: filterError });
        return;
      }
    }

    const store = ensureStoreFile();
    const duplicate = store.networkLinks.some(
      (l) =>
        (l.month_key || l.created_at.slice(0, 7)) === monthKey &&
        l.source_student === sourceStudent &&
        l.target_student === targetStudent &&
        l.relation_type === relationType
    );
    if (duplicate) {
      res.status(409).json({ error: '해당 월에 이미 동일한 관계 연결이 등록되어 있습니다.' });
      return;
    }

    const created: StoredNetworkLink = {
      id: store.nextNetworkLinkId++,
      month_key: monthKey,
      created_at: new Date().toISOString(),
      source_student: sourceStudent,
      target_student: targetStudent,
      relation_type: relationType as RelationType,
      note,
      created_by_role: 'teacher',
      submitted_by: user.anonId,
    };

    store.networkLinks.push(created);
    writeStoreFile(store);

    const formatted: NetworkEdge = {
      id: created.id,
      month_key: monthKey,
      source_student: created.source_student,
      target_student: created.target_student,
      relation_type: created.relation_type,
      note: created.note,
      created_by_role: created.created_by_role,
      is_mine: true,
      created_at: created.created_at,
    };

    res.status(201).json({ link: formatted });
  });

  app.post('/api/network/links/bulk', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 구글 폼즈 응답을 일괄 반영할 수 있습니다.' });
      return;
    }

    const rawMonth = typeof req.body?.month_key === 'string' ? req.body.month_key.trim() : '';
    const monthKey = isValidMonthKey(rawMonth) ? rawMonth : getCurrentMonthKey();
    const replaceMonth = Boolean(req.body?.replaceMonth);
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (items.length === 0) {
      res.status(400).json({ error: '반영할 관계 항목이 없습니다.' });
      return;
    }
    if (items.length > 500) {
      res.status(400).json({ error: '한 번에 최대 500건까지 반영할 수 있습니다.' });
      return;
    }

    const store = ensureStoreFile();
    if (replaceMonth) {
      store.networkLinks = store.networkLinks.filter(
        (l) => (l.month_key || l.created_at.slice(0, 7)) !== monthKey
      );
    }

    const existingKeys = new Set(
      store.networkLinks
        .filter((l) => (l.month_key || l.created_at.slice(0, 7)) === monthKey)
        .map((l) => `${l.source_student}|||${l.target_student}|||${l.relation_type}`)
    );

    const addedLinks: NetworkEdge[] = [];
    const now = new Date().toISOString();

    for (const rawItem of items) {
      const sourceStudent =
        typeof rawItem?.source_student === 'string'
          ? rawItem.source_student.trim().slice(0, 24)
          : '';
      const targetStudent =
        typeof rawItem?.target_student === 'string'
          ? rawItem.target_student.trim().slice(0, 24)
          : '';
      const relationType =
        typeof rawItem?.relation_type === 'string' ? rawItem.relation_type : '';
      const note =
        typeof rawItem?.note === 'string' ? rawItem.note.trim().slice(0, 100) : '';

      if (!sourceStudent || !targetStudent || sourceStudent === targetStudent) continue;
      if (!VALID_RELATION_TYPES.has(relationType)) continue;
      const key = `${sourceStudent}|||${targetStudent}|||${relationType}`;
      if (existingKeys.has(key)) continue;
      existingKeys.add(key);

      const created: StoredNetworkLink = {
        id: store.nextNetworkLinkId++,
        month_key: monthKey,
        created_at: now,
        source_student: sourceStudent,
        target_student: targetStudent,
        relation_type: relationType as RelationType,
        note,
        created_by_role: 'teacher',
        submitted_by: user.anonId,
      };
      store.networkLinks.push(created);
      addedLinks.push({
        id: created.id,
        month_key: monthKey,
        source_student: created.source_student,
        target_student: created.target_student,
        relation_type: created.relation_type,
        note: created.note,
        created_by_role: created.created_by_role,
        is_mine: true,
        created_at: created.created_at,
      });
    }

    writeStoreFile(store);
    res.status(201).json({ added: addedLinks.length, links: addedLinks });
  });

  app.delete('/api/network/links/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'teacher') {
      res.status(403).json({ error: '담임 선생님만 관계 연결을 삭제할 수 있습니다.' });
      return;
    }

    const linkId = Number(req.params.id);
    const store = ensureStoreFile();
    const target = store.networkLinks.find((l) => l.id === linkId);

    if (!target) {
      res.status(404).json({ error: '관계 연결 기록을 찾을 수 없습니다.' });
      return;
    }

    store.networkLinks = store.networkLinks.filter((l) => l.id !== linkId);
    writeStoreFile(store);
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
