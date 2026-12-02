import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  ALLOWED_CHAT_REACTIONS,
  type ChatMessage,
  type ChatReactionEmoji,
  type ChatReactionSummary,
  type CounselCategory,
  type CounselPost,
  type CounselReply,
  type SessionUser,
  type UserRole,
} from '../types/counsel';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const supabaseUrl =
  rawSupabaseUrl && !/^https?:\/\//i.test(rawSupabaseUrl)
    ? `https://${rawSupabaseUrl}`
    : rawSupabaseUrl;
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const connectedSupabaseUrl = supabaseUrl;

let cachedClient: SupabaseClient | null = null;

function isDashboardUrlMistake(url: string): boolean {
  return /supabase\.com\/dashboard/i.test(url);
}

function isNetworkFetchError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /failed to fetch|load failed|networkerror|network request failed|err_connection|err_name_not_resolved/i.test(
    msg
  );
}

function formatSupabaseNetworkError(): string {
  if (isDashboardUrlMistake(supabaseUrl)) {
    return 'Secrets의 VITE_SUPABASE_URL에 대시보드 주소가 아니라 API Project URL(https://프로젝트ID.supabase.co)을 입력해 주세요.';
  }
  return 'Supabase 서버에 연결하지 못했습니다. ① Supabase 프로젝트가 일시 중지(Paused) 상태가 아닌지, ② Secrets의 VITE_SUPABASE_URL이 "https://프로젝트ID.supabase.co" 형식인지, ③ 브라우저 광고 차단/보안 프로그램이 supabase.co를 막고 있지 않은지 확인한 뒤 새로고침 후 다시 시도해 주세요.';
}

export function formatSupabaseDbError(err: { message?: string; code?: string } | null | undefined): string {
  const raw = err?.message || '데이터베이스 요청에 실패했습니다.';
  const lower = raw.toLowerCase();
  if (
    err?.code === 'PGRST205' ||
    lower.includes('could not find the table') ||
    lower.includes('schema cache') ||
    lower.includes('does not exist')
  ) {
    return `Supabase에 필요한 테이블이 아직 생성되지 않았습니다. 하단 「Supabase SQL 스크립트」 → 「추가 기능만 (톡·투표·관계망)」 탭의 SQL을 Supabase SQL Editor에서 실행한 뒤 새로고침해 주세요. (원본: ${raw})`;
  }
  return raw;
}

async function resilientSupabaseFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  try {
    const res = await fetch(input, init);
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      await new Promise((r) => setTimeout(r, 700));
      return await fetch(input, init);
    }
    return res;
  } catch (err) {
    if (isNetworkFetchError(err)) {
      await new Promise((r) => setTimeout(r, 700));
      return await fetch(input, init);
    }
    throw err;
  }
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: true,
      },
      global: {
        fetch: resilientSupabaseFetch,
      },
    });
  }
  return cachedClient;
}

async function usernameToSyntheticEmail(username: string): Promise<string> {
  const bytes = new TextEncoder().encode(username.trim().toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `s${hex}@classcounsel.app`;
}

export async function registerWithSupabaseAccount(input: {
  classCode: string;
  username: string;
  password: string;
  alias: string;
}): Promise<SessionUser> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 환경 변수가 설정되지 않았습니다.');
  if (isDashboardUrlMistake(supabaseUrl)) {
    throw new Error(formatSupabaseNetworkError());
  }

  const cleanUsername = input.username.trim();
  const cleanCode = input.classCode.trim();
  if (cleanUsername.length < 2 || cleanUsername.length > 20 || /\s/.test(cleanUsername)) {
    throw new Error('아이디는 공백 없이 2~20자로 입력해 주세요.');
  }
  if (input.password.length < 6) {
    throw new Error('비밀번호는 6자 이상으로 입력해 주세요.');
  }

  const email = await usernameToSyntheticEmail(cleanUsername);
  let signUpResult: Awaited<ReturnType<typeof supabase.auth.signUp>>;
  try {
    signUpResult = await supabase.auth.signUp({
      email,
      password: input.password,
    });
  } catch (err) {
    if (isNetworkFetchError(err)) {
      throw new Error(formatSupabaseNetworkError());
    }
    throw err;
  }
  const { data, error } = signUpResult;

  if (error) {
    const msg = error.message.toLowerCase();
    const errCode = (error as { code?: string }).code?.toLowerCase() || '';

    if (isNetworkFetchError(error)) {
      throw new Error(formatSupabaseNetworkError());
    }

    if (msg.includes('already registered')) {
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: input.password,
      });

      if (signInError?.message.toLowerCase().includes('email not confirmed')) {
        throw new Error(
          '이 아이디는 이전에 "Confirm email"이 켜진 상태에서 생성되어 미인증 상태입니다. Supabase > Authentication > Sign In / Providers > Email에서 "Confirm email"을 끄고(Save), Authentication > Users에서 해당 계정을 삭제하거나 새 아이디로 가입해 주세요.'
        );
      }

      if (!signInError && signInData.user && signInData.session) {
        const { data: membership } = await supabase
          .from('class_memberships')
          .select('role')
          .eq('user_id', signInData.user.id)
          .maybeSingle();

        if (!membership) {
          const { data: verifiedRole, error: rpcError } = await supabase.rpc('verify_class_code', {
            input_code: cleanCode,
          });
          if (rpcError || verifiedRole !== 'student') {
            await supabase.auth.signOut();
            throw new Error(rpcError?.message || '우리반 가입 코드가 올바르지 않습니다.');
          }
          return {
            anonId: signInData.user.id,
            role: 'student',
            alias: input.alias.trim() || '익명의 친구',
            username: cleanUsername,
            token: signInData.session.access_token,
            backend: 'supabase',
          };
        }
        await supabase.auth.signOut();
      }
      throw new Error('이미 가입된 아이디입니다. 「학생 로그인」 탭에서 로그인해 주세요.');
    }

    if (
      errCode === 'over_email_send_rate_limit' ||
      msg.includes('email rate limit') ||
      msg.includes('email_send')
    ) {
      throw new Error(
        'Supabase 이메일 발송 제한(시간당 2회)에 걸렸습니다. 대시보드 > Authentication > Sign In / Providers > Email에서 "Confirm email"을 반드시 끄고(Save) 저장한 뒤 다시 시도해 주세요.'
      );
    }

    if (msg.includes('signups not allowed') || msg.includes('email logins are disabled')) {
      throw new Error(
        'Supabase 대시보드 > Authentication > Sign In / Providers > Email이 활성화되어 있는지 확인해 주세요.'
      );
    }

    if (msg.includes('rate limit') || msg.includes('security purposes')) {
      throw new Error(
        `짧은 시간에 요청이 여러 번 발생해 제한되었습니다. 약 1분 뒤 다시 시도해 주세요. (${error.message})`
      );
    }
    throw new Error(error.message);
  }

  if (!data.user || !data.session) {
    throw new Error(
      'Supabase 대시보드 > Authentication > Sign In / Providers > Email에서 "Confirm email" 옵션을 끄고(Save) 다시 시도해 주세요.'
    );
  }

  const { data: verifiedRole, error: rpcError } = await supabase.rpc('verify_class_code', {
    input_code: cleanCode,
  });

  if (rpcError || verifiedRole !== 'student') {
    await supabase.auth.signOut();
    if (rpcError && isNetworkFetchError(rpcError)) {
      throw new Error(formatSupabaseNetworkError());
    }
    throw new Error(rpcError?.message || '우리반 가입 코드가 올바르지 않습니다.');
  }

  return {
    anonId: data.user.id,
    role: 'student',
    alias: input.alias.trim() || '익명의 친구',
    username: cleanUsername,
    token: data.session.access_token,
    backend: 'supabase',
  };
}

export async function loginWithSupabaseStudentAccount(input: {
  username: string;
  password: string;
  alias: string;
}): Promise<SessionUser> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 환경 변수가 설정되지 않았습니다.');
  if (isDashboardUrlMistake(supabaseUrl)) {
    throw new Error(formatSupabaseNetworkError());
  }

  const cleanUsername = input.username.trim();
  const email = await usernameToSyntheticEmail(cleanUsername);
  let signInResult: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>;
  try {
    signInResult = await supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });
  } catch (err) {
    if (isNetworkFetchError(err)) {
      throw new Error(formatSupabaseNetworkError());
    }
    throw err;
  }
  const { data, error } = signInResult;

  if (error || !data.user || !data.session) {
    if (error && isNetworkFetchError(error)) {
      throw new Error(formatSupabaseNetworkError());
    }
    const msg = (error?.message || '').toLowerCase();
    if (msg.includes('email not confirmed')) {
      throw new Error(
        '이메일 인증 대기 상태입니다. Supabase Authentication > Sign In / Providers > Email에서 "Confirm email"을 끄고, Users 목록에서 이 계정을 삭제 후 다시 가입해 주세요.'
      );
    }
    if (msg.includes('email logins are disabled')) {
      throw new Error(
        'Supabase Authentication > Sign In / Providers > Email 로그인이 비활성화되어 있습니다.'
      );
    }
    throw new Error('아이디 또는 비밀번호가 올바르지 않습니다.');
  }

  const { data: membership } = await supabase
    .from('class_memberships')
    .select('role')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (!membership || membership.role !== 'student') {
    await supabase.auth.signOut();
    throw new Error(
      '우리반 가입 코드 인증이 완료되지 않은 계정입니다. 「학생 회원가입」 탭에서 가입 코드를 입력해 완료해 주세요.'
    );
  }

  return {
    anonId: data.user.id,
    role: 'student',
    alias: input.alias.trim() || '익명의 친구',
    username: cleanUsername,
    token: data.session.access_token,
    backend: 'supabase',
  };
}

export async function loginWithSupabaseTeacherCode(code: string): Promise<SessionUser> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase 환경 변수가 설정되지 않았습니다.');
  }
  if (isDashboardUrlMistake(supabaseUrl)) {
    throw new Error(formatSupabaseNetworkError());
  }

  let { data: sessionData } = await supabase.auth.getSession();
  if (!sessionData.session) {
    let anonResult: Awaited<ReturnType<typeof supabase.auth.signInAnonymously>>;
    try {
      anonResult = await supabase.auth.signInAnonymously();
    } catch (err) {
      if (isNetworkFetchError(err)) {
        throw new Error(formatSupabaseNetworkError());
      }
      throw err;
    }
    const { data, error } = anonResult;
    if (error || !data.user || !data.session) {
      if (error && isNetworkFetchError(error)) {
        throw new Error(formatSupabaseNetworkError());
      }
      const msg = (error?.message || '').toLowerCase();
      if (msg.includes('anonymous')) {
        throw new Error(
          'Supabase 대시보드 > Authentication > Sign In / Providers(또는 Settings)에서 "Allow anonymous sign-ins"를 켜고(Save) 다시 시도해 주세요.'
        );
      }
      throw new Error(
        error?.message || 'Supabase 익명 로그인(Anonymous Sign-Ins)이 활성화되어 있는지 확인해주세요.'
      );
    }
    sessionData = { session: data.session };
  }

  const { data: verifiedRole, error: rpcError } = await supabase.rpc('verify_class_code', {
    input_code: code.trim(),
  });

  if (rpcError) {
    await supabase.auth.signOut();
    throw new Error(rpcError.message || '교사용 코드 확인에 실패했습니다.');
  }

  const role = verifiedRole as UserRole;
  if (role !== 'teacher') {
    await supabase.auth.signOut();
    throw new Error('교사용 입장 코드가 아닙니다.');
  }

  const userId = sessionData.session!.user.id;
  return {
    anonId: userId,
    role: 'teacher',
    alias: '담임 선생님',
    token: sessionData.session!.access_token,
    backend: 'supabase',
  };
}

export async function logoutSupabase(): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function fetchSupabaseCounsels(anonId: string): Promise<CounselPost[]> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { data: posts, error: postsError } = await supabase
    .from('counsels')
    .select('*')
    .order('created_at', { ascending: false });

  if (postsError) throw new Error(postsError.message);

  const { data: replies, error: repliesError } = await supabase
    .from('counsel_replies')
    .select('*')
    .order('created_at', { ascending: true });

  if (repliesError) throw new Error(repliesError.message);

  const { data: empathies } = await supabase
    .from('counsel_empathies')
    .select('counsel_id')
    .eq('user_id', anonId);

  const likedIds = new Set((empathies || []).map((e: { counsel_id: number }) => e.counsel_id));
  const repliesByCounsel = new Map<number, CounselReply[]>();

  for (const r of (replies || []) as CounselReply[]) {
    const list = repliesByCounsel.get(r.counsel_id) || [];
    list.push({
      ...r,
      is_mine: r.author_anon_id === anonId,
    });
    repliesByCounsel.set(r.counsel_id, list);
  }

  return ((posts || []) as Omit<CounselPost, 'replies'>[]).map((post) => ({
    ...post,
    category: (post.category || '기타') as CounselCategory,
    is_private_to_teacher: Boolean(post.is_private_to_teacher),
    is_resolved: Boolean(post.is_resolved),
    empathy_count: Number(post.empathy_count || 0),
    author_anon_id: post.author_anon_id || '',
    is_mine: post.author_anon_id === anonId,
    has_empathized: likedIds.has(post.id),
    replies: repliesByCounsel.get(post.id) || [],
  }));
}

export async function createSupabaseCounsel(input: {
  student_name: string;
  content: string;
  category: CounselCategory;
  is_private_to_teacher: boolean;
  anonId: string;
}): Promise<CounselPost> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { data, error } = await supabase
    .from('counsels')
    .insert({
      student_name: input.student_name.trim() || '익명의 친구',
      content: input.content.trim(),
      category: input.category,
      is_private_to_teacher: input.is_private_to_teacher,
      author_anon_id: input.anonId,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return {
    ...(data as Omit<CounselPost, 'replies'>),
    is_mine: true,
    has_empathized: false,
    replies: [],
  };
}

export async function createSupabaseReply(input: {
  counsel_id: number;
  author_name: string;
  author_role: UserRole;
  author_anon_id: string;
  content: string;
}): Promise<CounselReply> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { data, error } = await supabase
    .from('counsel_replies')
    .insert({
      counsel_id: input.counsel_id,
      author_name: input.author_role === 'teacher' ? '담임 선생님' : input.author_name.trim() || '익명의 친구',
      author_role: input.author_role,
      author_anon_id: input.author_anon_id,
      content: input.content.trim(),
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return {
    ...(data as CounselReply),
    is_mine: true,
  };
}

export async function deleteSupabaseCounsel(id: number): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { error } = await supabase.from('counsels').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteSupabaseReply(id: number): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { error } = await supabase.from('counsel_replies').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function toggleSupabaseResolve(id: number, nextResolved: boolean): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { error } = await supabase
    .from('counsels')
    .update({ is_resolved: nextResolved })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function toggleSupabaseEmpathy(id: number): Promise<number> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { data, error } = await supabase.rpc('toggle_counsel_empathy', {
    target_counsel_id: id,
  });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

interface RawSupabaseChatMsg {
  id: number;
  created_at: string;
  author_name: string;
  author_role: UserRole;
  author_anon_id: string;
  content: string;
  reply_to_id: number | null;
  reply_to_author: string | null;
  reply_to_preview: string | null;
}

interface RawSupabaseChatReaction {
  message_id: number;
  user_id: string;
  emoji: string;
}

export async function fetchSupabaseChatMessages(anonId: string): Promise<ChatMessage[]> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { data: rows, error: msgError } = await supabase
    .from('class_chat_messages')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(200);

  if (msgError) throw new Error(formatSupabaseDbError(msgError));

  const { data: reactions, error: reactError } = await supabase
    .from('class_chat_reactions')
    .select('message_id, user_id, emoji');

  if (reactError) throw new Error(formatSupabaseDbError(reactError));

  const reactionsByMsg = new Map<number, RawSupabaseChatReaction[]>();
  for (const r of (reactions || []) as RawSupabaseChatReaction[]) {
    const list = reactionsByMsg.get(r.message_id) || [];
    list.push(r);
    reactionsByMsg.set(r.message_id, list);
  }

  return ((rows || []) as RawSupabaseChatMsg[]).map((m) => {
    const msgReactions = reactionsByMsg.get(m.id) || [];
    const summary: ChatReactionSummary[] = [];
    for (const emoji of ALLOWED_CHAT_REACTIONS) {
      const matched = msgReactions.filter((r) => r.emoji === emoji);
      if (matched.length > 0) {
        summary.push({
          emoji,
          count: matched.length,
          reacted: matched.some((r) => r.user_id === anonId),
        });
      }
    }

    return {
      id: m.id,
      created_at: m.created_at,
      author_name: m.author_name,
      author_role: m.author_role,
      is_mine: m.author_anon_id === anonId,
      content: m.content,
      reply_to:
        m.reply_to_id && m.reply_to_author && m.reply_to_preview
          ? {
              id: m.reply_to_id,
              author_name: m.reply_to_author,
              content: m.reply_to_preview,
            }
          : null,
      reactions: summary,
    };
  });
}

export async function sendSupabaseChatMessage(input: {
  user: SessionUser;
  content: string;
  replyTo?: { id: number; author_name: string; content: string } | null;
}): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { error } = await supabase.from('class_chat_messages').insert({
    author_name:
      input.user.role === 'teacher' ? '담임 선생님' : input.user.alias || '익명의 친구',
    author_role: input.user.role,
    author_anon_id: input.user.anonId,
    content: input.content.trim(),
    reply_to_id: input.replyTo ? input.replyTo.id : null,
    reply_to_author: input.replyTo ? input.replyTo.author_name : null,
    reply_to_preview: input.replyTo ? input.replyTo.content.slice(0, 60) : null,
  });

  if (error) throw new Error(formatSupabaseDbError(error));
}

export async function toggleSupabaseChatReaction(
  messageId: number,
  emoji: ChatReactionEmoji
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { error } = await supabase.rpc('toggle_chat_reaction', {
    target_message_id: messageId,
    target_emoji: emoji,
  });

  if (error) throw new Error(formatSupabaseDbError(error));
}

export async function deleteSupabaseChatMessage(messageId: number): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase 미연결');

  const { error } = await supabase.from('class_chat_messages').delete().eq('id', messageId);
  if (error) throw new Error(formatSupabaseDbError(error));
}
