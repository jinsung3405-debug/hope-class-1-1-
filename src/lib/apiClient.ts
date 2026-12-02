import type {
  AuthStatusInfo,
  ClassNotice,
  ClassPoll,
  ContentReport,
  CounselCategory,
  CounselPost,
  CounselReply,
  MonthlyCounselForm,
  MoodCheckinEntry,
  MoodCode,
  NetworkEdge,
  NetworkStudentNode,
  RelationType,
  ReportReason,
  SessionUser,
  StudentAccountSummary,
  StudentGender,
} from '../types/counsel';
import { getCurrentMonthKey, validateAndNormalizeGoogleFormUrl } from './googleForms';
import {
  createSupabaseCounsel,
  createSupabaseReply,
  deleteSupabaseCounsel,
  deleteSupabaseReply,
  fetchSupabaseCounsels,
  formatSupabaseDbError,
  isSupabaseConfigured,
  loginWithSupabaseStudentAccount,
  loginWithSupabaseTeacherCode,
  logoutSupabase,
  registerWithSupabaseAccount,
  toggleSupabaseEmpathy,
  toggleSupabaseResolve,
} from './supabaseClient';

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(url, { ...options, headers });
  } catch {
    await new Promise((r) => setTimeout(r, 600));
    try {
      res = await fetch(url, { ...options, headers });
    } catch {
      throw new Error('서버와 연결하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.');
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || '요청을 처리하지 못했습니다.');
  }
  return data as T;
}

export async function getAuthStatus(): Promise<AuthStatusInfo> {
  if (isSupabaseConfigured) {
    return {
      backend: 'supabase',
      needsSetup: false,
      envManaged: true,
      supabaseConfigured: true,
    };
  }
  const serverStatus = await apiRequest<{ needsSetup: boolean; envManaged: boolean }>(
    '/api/auth/status'
  );
  return {
    backend: 'server',
    needsSetup: serverStatus.needsSetup,
    envManaged: serverStatus.envManaged,
    supabaseConfigured: false,
  };
}

export async function setupInitialCodes(
  teacherCode: string,
  studentCode: string
): Promise<void> {
  await apiRequest('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify({ teacherCode, studentCode }),
  });
}

export async function registerStudentAccount(input: {
  classCode: string;
  username: string;
  password: string;
  alias: string;
}): Promise<SessionUser> {
  if (isSupabaseConfigured) {
    return registerWithSupabaseAccount(input);
  }
  return apiRequest<SessionUser>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function loginStudentAccount(input: {
  username: string;
  password: string;
  alias: string;
}): Promise<SessionUser> {
  if (isSupabaseConfigured) {
    return loginWithSupabaseStudentAccount(input);
  }
  return apiRequest<SessionUser>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      role: 'student',
      username: input.username,
      password: input.password,
      alias: input.alias,
    }),
  });
}

export async function loginTeacherCode(code: string): Promise<SessionUser> {
  if (isSupabaseConfigured) {
    return loginWithSupabaseTeacherCode(code);
  }
  return apiRequest<SessionUser>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ role: 'teacher', code }),
  });
}

export async function logoutSession(user: SessionUser | null): Promise<void> {
  if (user?.backend === 'supabase') {
    await logoutSupabase();
  }
}

export async function updateClassCodes(
  user: SessionUser,
  teacherCode: string,
  studentCode: string
): Promise<void> {
  if (user.backend === 'supabase') {
    throw new Error('Supabase 연동 모드에서는 Supabase SQL Editor에서 입장 코드를 변경할 수 있습니다.');
  }
  await apiRequest(
    '/api/auth/codes',
    {
      method: 'POST',
      body: JSON.stringify({ teacherCode, studentCode }),
    },
    user.token
  );
}

export async function fetchStudentAccounts(
  user: SessionUser
): Promise<StudentAccountSummary[]> {
  if (user.backend === 'supabase') return [];
  const res = await apiRequest<{ students: StudentAccountSummary[] }>(
    '/api/teacher/students',
    {},
    user.token
  );
  return res.students;
}

export async function resetStudentPassword(
  user: SessionUser,
  studentId: string,
  newPassword: string
): Promise<void> {
  await apiRequest(
    `/api/teacher/students/${studentId}/reset-password`,
    {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    },
    user.token
  );
}

export async function deleteStudentAccount(
  user: SessionUser,
  studentId: string
): Promise<void> {
  await apiRequest(`/api/teacher/students/${studentId}`, { method: 'DELETE' }, user.token);
}

export async function fetchClassNotice(user: SessionUser): Promise<ClassNotice | null> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const { data } = await supabase.from('class_notices').select('*').eq('id', 1).maybeSingle();
    return (data as ClassNotice | null) ?? null;
  }
  const res = await apiRequest<{ notice: ClassNotice | null }>('/api/notice', {}, user.token);
  return res.notice;
}

export async function saveClassNotice(
  user: SessionUser,
  content: string
): Promise<ClassNotice | null> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    if (!content.trim()) {
      await supabase.from('class_notices').delete().eq('id', 1);
      return null;
    }
    const { data, error } = await supabase
      .from('class_notices')
      .upsert({ id: 1, content: content.trim(), updated_at: new Date().toISOString() })
      .select('*')
      .single();
    if (error) throw new Error(formatSupabaseDbError(error));
    return data as ClassNotice;
  }
  const res = await apiRequest<{ notice: ClassNotice | null }>(
    '/api/notice',
    { method: 'PUT', body: JSON.stringify({ content }) },
    user.token
  );
  return res.notice;
}

export async function fetchCounsels(user: SessionUser): Promise<CounselPost[]> {
  if (user.backend === 'supabase') {
    return fetchSupabaseCounsels(user.anonId);
  }
  const res = await apiRequest<{ posts: CounselPost[] }>('/api/counsels', {}, user.token);
  return res.posts;
}

export async function markCounselSeen(user: SessionUser, id: number): Promise<void> {
  if (user.backend === 'supabase') return;
  await apiRequest(`/api/counsels/${id}/mark-seen`, { method: 'POST' }, user.token);
}

export async function createCounsel(
  user: SessionUser,
  input: {
    student_name: string;
    content: string;
    category: CounselCategory;
    is_private_to_teacher: boolean;
  }
): Promise<CounselPost> {
  if (user.backend === 'supabase') {
    return createSupabaseCounsel({
      ...input,
      anonId: user.anonId,
    });
  }
  const res = await apiRequest<{ post: CounselPost }>(
    '/api/counsels',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    user.token
  );
  return res.post;
}

export async function deleteCounsel(user: SessionUser, id: number): Promise<void> {
  if (user.backend === 'supabase') {
    return deleteSupabaseCounsel(id);
  }
  await apiRequest(`/api/counsels/${id}`, { method: 'DELETE' }, user.token);
}

export async function toggleResolveCounsel(
  user: SessionUser,
  id: number,
  nextResolved: boolean
): Promise<void> {
  if (user.backend === 'supabase') {
    return toggleSupabaseResolve(id, nextResolved);
  }
  await apiRequest(
    `/api/counsels/${id}/resolve`,
    {
      method: 'PATCH',
      body: JSON.stringify({ is_resolved: nextResolved }),
    },
    user.token
  );
}

export async function toggleEmpathy(
  user: SessionUser,
  id: number
): Promise<{ empathy_count: number; has_empathized: boolean }> {
  if (user.backend === 'supabase') {
    const count = await toggleSupabaseEmpathy(id);
    return { empathy_count: count, has_empathized: true };
  }
  return apiRequest<{ empathy_count: number; has_empathized: boolean }>(
    `/api/counsels/${id}/empathy`,
    { method: 'POST' },
    user.token
  );
}

export async function createReply(
  user: SessionUser,
  counselId: number,
  content: string
): Promise<CounselReply> {
  if (user.backend === 'supabase') {
    return createSupabaseReply({
      counsel_id: counselId,
      author_name: user.alias,
      author_role: user.role,
      author_anon_id: user.anonId,
      content,
    });
  }
  const res = await apiRequest<{ reply: CounselReply }>(
    `/api/counsels/${counselId}/replies`,
    {
      method: 'POST',
      body: JSON.stringify({ content }),
    },
    user.token
  );
  return res.reply;
}

export async function deleteReply(user: SessionUser, replyId: number): Promise<void> {
  if (user.backend === 'supabase') {
    return deleteSupabaseReply(replyId);
  }
  await apiRequest(`/api/replies/${replyId}`, { method: 'DELETE' }, user.token);
}

export async function fetchTodayMoods(
  user: SessionUser
): Promise<{ date: string; entries: MoodCheckinEntry[] }> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const koreaDate = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from('daily_mood_checkins')
      .select('*')
      .eq('check_date', koreaDate)
      .order('created_at', { ascending: false });
    if (error) throw new Error(formatSupabaseDbError(error));
    return {
      date: koreaDate,
      entries: (data || []).map((row: Record<string, unknown>) => ({
        id: Number(row.id),
        check_date: String(row.check_date),
        mood: row.mood as MoodCode,
        note: String(row.note || ''),
        is_mine: row.author_anon_id === user.anonId,
        created_at: String(row.created_at),
      })),
    };
  }
  return apiRequest<{ date: string; entries: MoodCheckinEntry[] }>(
    '/api/moods',
    {},
    user.token
  );
}

export async function submitMoodCheckin(
  user: SessionUser,
  mood: MoodCode,
  note: string
): Promise<void> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const koreaDate = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { error } = await supabase.from('daily_mood_checkins').upsert(
      {
        check_date: koreaDate,
        mood,
        note: note.trim().slice(0, 80),
        author_anon_id: user.anonId,
      },
      { onConflict: 'check_date,author_anon_id' }
    );
    if (error) throw new Error(formatSupabaseDbError(error));
    return;
  }
  await apiRequest(
    '/api/moods',
    { method: 'POST', body: JSON.stringify({ mood, note }) },
    user.token
  );
}

export async function fetchPolls(user: SessionUser): Promise<ClassPoll[]> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { data: polls, error } = await supabase
      .from('class_polls')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(formatSupabaseDbError(error));
    const { data: votes } = await supabase.from('class_poll_votes').select('*');
    return (polls || []).map((p: Record<string, unknown>) => {
      const pollVotes = (votes || []).filter(
        (v: Record<string, unknown>) => Number(v.poll_id) === Number(p.id)
      );
      const rawOptions = Array.isArray(p.options)
        ? (p.options as { id: string; label: string }[])
        : [];
      return {
        id: Number(p.id),
        title: String(p.title),
        is_closed: Boolean(p.is_closed),
        created_at: String(p.created_at),
        total_votes: pollVotes.length,
        options: rawOptions.map((opt) => {
          const matched = pollVotes.filter(
            (v: Record<string, unknown>) => v.option_id === opt.id
          );
          return {
            id: opt.id,
            label: opt.label,
            votes: matched.length,
            voted_by_me: matched.some(
              (v: Record<string, unknown>) => v.user_id === user.anonId
            ),
          };
        }),
      };
    });
  }
  const res = await apiRequest<{ polls: ClassPoll[] }>('/api/polls', {}, user.token);
  return res.polls;
}

export async function createPoll(
  user: SessionUser,
  title: string,
  options: string[]
): Promise<ClassPoll> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const formatted = options.map((label, idx) => ({ id: `opt_${idx + 1}`, label }));
    const { data, error } = await supabase
      .from('class_polls')
      .insert({ title: title.trim(), options: formatted })
      .select('*')
      .single();
    if (error) throw new Error(formatSupabaseDbError(error));
    return {
      id: Number(data.id),
      title: String(data.title),
      is_closed: false,
      created_at: String(data.created_at),
      total_votes: 0,
      options: formatted.map((o) => ({ ...o, votes: 0, voted_by_me: false })),
    };
  }
  const res = await apiRequest<{ poll: ClassPoll }>(
    '/api/polls',
    { method: 'POST', body: JSON.stringify({ title, options }) },
    user.token
  );
  return res.poll;
}

export async function votePoll(
  user: SessionUser,
  pollId: number,
  optionId: string
): Promise<ClassPoll | null> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { error } = await supabase
      .from('class_poll_votes')
      .upsert(
        { poll_id: pollId, user_id: user.anonId, option_id: optionId },
        { onConflict: 'poll_id,user_id' }
      );
    if (error) throw new Error(formatSupabaseDbError(error));
    return null;
  }
  const res = await apiRequest<{ poll: ClassPoll }>(
    `/api/polls/${pollId}/vote`,
    { method: 'POST', body: JSON.stringify({ optionId }) },
    user.token
  );
  return res.poll;
}

export async function togglePollClosed(
  user: SessionUser,
  pollId: number,
  isClosed: boolean
): Promise<void> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { error } = await supabase
      .from('class_polls')
      .update({ is_closed: isClosed })
      .eq('id', pollId);
    if (error) throw new Error(formatSupabaseDbError(error));
    return;
  }
  await apiRequest(
    `/api/polls/${pollId}/close`,
    { method: 'PATCH', body: JSON.stringify({ is_closed: isClosed }) },
    user.token
  );
}

export async function deletePoll(user: SessionUser, pollId: number): Promise<void> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { error } = await supabase.from('class_polls').delete().eq('id', pollId);
    if (error) throw new Error(formatSupabaseDbError(error));
    return;
  }
  await apiRequest(`/api/polls/${pollId}`, { method: 'DELETE' }, user.token);
}

export async function submitReport(
  user: SessionUser,
  targetType: 'counsel' | 'chat',
  targetId: number,
  reason: ReportReason,
  targetPreview?: string
): Promise<void> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { error } = await supabase.from('content_reports').insert({
      target_type: targetType,
      target_id: targetId,
      target_preview: (targetPreview || '').slice(0, 80),
      reason,
      reporter_anon_id: user.anonId,
    });
    if (error) throw new Error(formatSupabaseDbError(error));
    return;
  }
  await apiRequest(
    '/api/reports',
    { method: 'POST', body: JSON.stringify({ targetType, targetId, reason }) },
    user.token
  );
}

export async function fetchTeacherReports(user: SessionUser): Promise<ContentReport[]> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('content_reports')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(formatSupabaseDbError(error));
    return (data || []) as ContentReport[];
  }
  const res = await apiRequest<{ reports: ContentReport[] }>(
    '/api/teacher/reports',
    {},
    user.token
  );
  return res.reports;
}

export async function resolveTeacherReport(
  user: SessionUser,
  reportId: number,
  deleteTarget: boolean
): Promise<void> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { error } = await supabase
      .from('content_reports')
      .update({ status: 'resolved' })
      .eq('id', reportId);
    if (error) throw new Error(formatSupabaseDbError(error));
    return;
  }
  await apiRequest(
    `/api/teacher/reports/${reportId}/resolve`,
    { method: 'PATCH', body: JSON.stringify({ deleteTarget }) },
    user.token
  );
}

export async function fetchCurrentMonthlyCounselForm(
  user: SessionUser,
  monthKey?: string
): Promise<{ monthKey: string; form: MonthlyCounselForm | null }> {
  const targetMonth = monthKey || getCurrentMonthKey();
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { data, error } = await supabase
      .from('monthly_counsel_forms')
      .select('*')
      .eq('month_key', targetMonth)
      .maybeSingle();
    if (error) throw new Error(formatSupabaseDbError(error));
    return {
      monthKey: targetMonth,
      form: (data as MonthlyCounselForm | null) ?? null,
    };
  }
  return apiRequest<{ monthKey: string; form: MonthlyCounselForm | null }>(
    `/api/counsel-forms/current?month=${encodeURIComponent(targetMonth)}`,
    {},
    user.token
  );
}

export async function fetchAllMonthlyCounselForms(
  user: SessionUser
): Promise<MonthlyCounselForm[]> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { data, error } = await supabase
      .from('monthly_counsel_forms')
      .select('*')
      .order('month_key', { ascending: false });
    if (error) throw new Error(formatSupabaseDbError(error));
    return (data || []) as MonthlyCounselForm[];
  }
  const res = await apiRequest<{ forms: MonthlyCounselForm[] }>(
    '/api/counsel-forms',
    {},
    user.token
  );
  return res.forms;
}

export async function saveMonthlyCounselForm(
  user: SessionUser,
  input: {
    month_key: string;
    title: string;
    form_url: string;
    description: string;
  }
): Promise<MonthlyCounselForm | null> {
  const trimmedUrl = input.form_url.trim();
  if (trimmedUrl) {
    const check = validateAndNormalizeGoogleFormUrl(trimmedUrl);
    if (!check.valid) {
      throw new Error(check.error);
    }
  }

  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');

    if (!trimmedUrl) {
      const { error } = await supabase
        .from('monthly_counsel_forms')
        .delete()
        .eq('month_key', input.month_key);
      if (error) throw new Error(formatSupabaseDbError(error));
      return null;
    }

    const { data, error } = await supabase
      .from('monthly_counsel_forms')
      .upsert(
        {
          month_key: input.month_key,
          title: input.title.trim().slice(0, 80) || `${input.month_key} 월간 쪽지상담`,
          form_url: trimmedUrl,
          description: input.description.trim().slice(0, 300),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'month_key' }
      )
      .select('*')
      .single();
    if (error) throw new Error(formatSupabaseDbError(error));
    return data as MonthlyCounselForm;
  }

  const res = await apiRequest<{ form: MonthlyCounselForm | null }>(
    '/api/counsel-forms',
    { method: 'PUT', body: JSON.stringify(input) },
    user.token
  );
  return res.form;
}

export async function fetchClassNetwork(
  user: SessionUser,
  monthKey?: string
): Promise<{
  students: NetworkStudentNode[];
  links: NetworkEdge[];
  availableMonths: string[];
}> {
  const targetMonth = monthKey || getCurrentMonthKey();
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');

    const { data: studentRows, error: studentErr } = await supabase
      .from('class_network_students')
      .select('*')
      .order('id', { ascending: true });
    if (studentErr) throw new Error(formatSupabaseDbError(studentErr));

    const { data: linkRows, error: linkErr } = await supabase
      .from('class_network_links')
      .select('*')
      .order('created_at', { ascending: false });
    if (linkErr) throw new Error(formatSupabaseDbError(linkErr));

    const monthSet = new Set<string>([getCurrentMonthKey(), targetMonth]);
    const normalizedLinks = (linkRows || []).map((row: Record<string, unknown>) => {
      const created = String(row.created_at);
      const rowMonth =
        typeof row.month_key === 'string' && row.month_key
          ? row.month_key
          : created.slice(0, 7);
      monthSet.add(rowMonth);
      return {
        id: Number(row.id),
        month_key: rowMonth,
        source_student: String(row.source_student),
        target_student: String(row.target_student),
        relation_type: row.relation_type as RelationType,
        note: String(row.note || ''),
        created_by_role: row.created_by_role as 'student' | 'teacher',
        is_mine: row.submitted_by === user.anonId,
        created_at: created,
      };
    });

    return {
      students: (studentRows || []) as NetworkStudentNode[],
      links: normalizedLinks.filter((l) => l.month_key === targetMonth),
      availableMonths: Array.from(monthSet).sort((a, b) => b.localeCompare(a)),
    };
  }
  return apiRequest<{
    students: NetworkStudentNode[];
    links: NetworkEdge[];
    availableMonths: string[];
  }>(`/api/network?month=${encodeURIComponent(targetMonth)}`, {}, user.token);
}

export async function addNetworkStudent(
  user: SessionUser,
  input: { label: string; gender: StudentGender; group_name?: string }
): Promise<NetworkStudentNode> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { data, error } = await supabase
      .from('class_network_students')
      .insert({
        label: input.label.trim().slice(0, 24),
        gender: input.gender,
        group_name: (input.group_name || '').trim().slice(0, 24),
      })
      .select('*')
      .single();
    if (error) throw new Error(formatSupabaseDbError(error));
    return data as NetworkStudentNode;
  }
  const res = await apiRequest<{ student: NetworkStudentNode }>(
    '/api/network/students',
    { method: 'POST', body: JSON.stringify(input) },
    user.token
  );
  return res.student;
}

export async function createDefaultClassRoster(user: SessionUser): Promise<void> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const rows = Array.from({ length: 30 }, (_, idx) => {
      const num = idx + 1;
      return {
        label: `${num}번 학생`,
        gender: num <= 13 ? 'male' : 'female',
        group_name: `${Math.ceil(num / 5)}모둠`,
      };
    });
    const { error } = await supabase
      .from('class_network_students')
      .upsert(rows, { onConflict: 'label', ignoreDuplicates: true });
    if (error) throw new Error(formatSupabaseDbError(error));
    return;
  }
  await apiRequest('/api/network/students/roster', { method: 'POST' }, user.token);
}

export async function deleteNetworkStudent(user: SessionUser, id: number): Promise<void> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { error } = await supabase.from('class_network_students').delete().eq('id', id);
    if (error) throw new Error(formatSupabaseDbError(error));
    return;
  }
  await apiRequest(`/api/network/students/${id}`, { method: 'DELETE' }, user.token);
}

export async function createNetworkLink(
  user: SessionUser,
  input: {
    month_key: string;
    source_student: string;
    target_student: string;
    relation_type: RelationType;
    note: string;
  }
): Promise<NetworkEdge> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { data, error } = await supabase
      .from('class_network_links')
      .insert({
        month_key: input.month_key,
        source_student: input.source_student.trim().slice(0, 24),
        target_student: input.target_student.trim().slice(0, 24),
        relation_type: input.relation_type,
        note: input.note.trim().slice(0, 100),
        created_by_role: 'teacher',
        submitted_by: user.anonId,
      })
      .select('*')
      .single();
    if (error) throw new Error(formatSupabaseDbError(error));
    return {
      id: Number(data.id),
      month_key: String(data.month_key || input.month_key),
      source_student: String(data.source_student),
      target_student: String(data.target_student),
      relation_type: data.relation_type as RelationType,
      note: String(data.note || ''),
      created_by_role: data.created_by_role as 'student' | 'teacher',
      is_mine: true,
      created_at: String(data.created_at),
    };
  }
  const res = await apiRequest<{ link: NetworkEdge }>(
    '/api/network/links',
    { method: 'POST', body: JSON.stringify(input) },
    user.token
  );
  return res.link;
}

export async function bulkCreateNetworkLinks(
  user: SessionUser,
  input: {
    month_key: string;
    replaceMonth?: boolean;
    items: {
      source_student: string;
      target_student: string;
      relation_type: RelationType;
      note: string;
    }[];
  }
): Promise<{ added: number; links: NetworkEdge[] }> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');

    if (input.replaceMonth) {
      const { error: delErr } = await supabase
        .from('class_network_links')
        .delete()
        .eq('month_key', input.month_key);
      if (delErr) throw new Error(formatSupabaseDbError(delErr));
    }

    const rows = input.items.map((item) => ({
      month_key: input.month_key,
      source_student: item.source_student.trim().slice(0, 24),
      target_student: item.target_student.trim().slice(0, 24),
      relation_type: item.relation_type,
      note: item.note.trim().slice(0, 100),
      created_by_role: 'teacher' as const,
      submitted_by: user.anonId,
    }));

    const { data, error } = await supabase
      .from('class_network_links')
      .insert(rows)
      .select('*');
    if (error) throw new Error(formatSupabaseDbError(error));

    const links = (data || []).map((row: Record<string, unknown>) => ({
      id: Number(row.id),
      month_key: String(row.month_key || input.month_key),
      source_student: String(row.source_student),
      target_student: String(row.target_student),
      relation_type: row.relation_type as RelationType,
      note: String(row.note || ''),
      created_by_role: 'teacher' as const,
      is_mine: true,
      created_at: String(row.created_at),
    }));
    return { added: links.length, links };
  }

  return apiRequest<{ added: number; links: NetworkEdge[] }>(
    '/api/network/links/bulk',
    { method: 'POST', body: JSON.stringify(input) },
    user.token
  );
}

export async function deleteNetworkLink(user: SessionUser, id: number): Promise<void> {
  if (user.backend === 'supabase') {
    const { getSupabaseClient } = await import('./supabaseClient');
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase 미연결');
    const { error } = await supabase.from('class_network_links').delete().eq('id', id);
    if (error) throw new Error(formatSupabaseDbError(error));
    return;
  }
  await apiRequest(`/api/network/links/${id}`, { method: 'DELETE' }, user.token);
}
