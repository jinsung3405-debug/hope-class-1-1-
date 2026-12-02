import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Flag,
  Heart,
  Lock,
  Megaphone,
  MessageCircle,
  PenLine,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  createCounsel,
  createReply,
  deleteCounsel,
  deleteReply,
  fetchTeacherReports,
  markCounselSeen,
  resolveTeacherReport,
  saveClassNotice,
  submitReport,
  toggleEmpathy,
  toggleResolveCounsel,
} from '../lib/apiClient';
import { validateRespectfulText } from '../lib/contentFilter';
import {
  COUNSEL_CATEGORIES,
  REPORT_REASONS,
  type ClassNotice,
  type ContentReport,
  type CounselCategory,
  type CounselPost,
  type ReportReason,
  type SessionUser,
} from '../types/counsel';

interface CounselBoardProps {
  user: SessionUser;
  posts: CounselPost[];
  notice: ClassNotice | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onOpenCompose: () => void;
  onPostsChange: (updater: (prev: CounselPost[]) => CounselPost[]) => void;
  onNoticeChange: (next: ClassNotice | null) => void;
}

type VisibilityFilter = 'all' | 'public' | 'private' | 'mine' | 'unanswered' | 'unread';

function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(diffSec) || diffSec < 60) return '방금 전';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}분 전`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}시간 전`;
  return date.toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
  });
}

export function CounselBoard({
  user,
  posts,
  notice,
  loading,
  error,
  onRefresh,
  onOpenCompose,
  onPostsChange,
  onNoticeChange,
}: CounselBoardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'전체' | CounselCategory>('전체');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');
  const [expandedPostIds, setExpandedPostIds] = useState<Set<number>>(() => new Set());
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [replySubmittingId, setReplySubmittingId] = useState<number | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<number | null>(null);
  const [confirmDeleteReplyId, setConfirmDeleteReplyId] = useState<number | null>(null);
  const [reportingPostId, setReportingPostId] = useState<number | null>(null);
  const [reportedMessage, setReportedMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [seedingSample, setSeedingSample] = useState(false);

  const [editingNotice, setEditingNotice] = useState(false);
  const [noticeDraft, setNoticeDraft] = useState(notice?.content || '');
  const [noticeSaving, setNoticeSaving] = useState(false);

  const [reports, setReports] = useState<ContentReport[]>([]);
  const [showReportsPanel, setShowReportsPanel] = useState(false);

  const loadReports = useCallback(async () => {
    if (user.role !== 'teacher') return;
    try {
      const list = await fetchTeacherReports(user);
      setReports(list);
    } catch {
      // Ignore transient error
    }
  }, [user]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  useEffect(() => {
    setNoticeDraft(notice?.content || '');
  }, [notice?.content]);

  const stats = useMemo(() => {
    const total = posts.length;
    const teacherReplied = posts.filter((p) =>
      p.replies.some((r) => r.author_role === 'teacher')
    ).length;
    const totalEmpathy = posts.reduce((sum, p) => sum + p.empathy_count, 0);
    const unreadMyPosts = posts.filter((p) => p.has_unread_reply).length;
    const pendingPrivate = posts.filter(
      (p) => p.is_private_to_teacher && !p.replies.some((r) => r.author_role === 'teacher')
    ).length;
    const pendingReports = reports.filter((r) => r.status === 'pending').length;
    return {
      total,
      teacherReplied,
      totalEmpathy,
      unreadMyPosts,
      pendingPrivate,
      pendingReports,
    };
  }, [posts, reports]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      if (categoryFilter !== '전체' && post.category !== categoryFilter) {
        return false;
      }
      if (visibilityFilter === 'public' && post.is_private_to_teacher) return false;
      if (visibilityFilter === 'private' && !post.is_private_to_teacher) return false;
      if (
        visibilityFilter === 'mine' &&
        !(post.is_mine ?? post.author_anon_id === user.anonId)
      ) {
        return false;
      }
      if (visibilityFilter === 'unread' && !post.has_unread_reply) return false;
      if (
        visibilityFilter === 'unanswered' &&
        post.replies.some((r) => r.author_role === 'teacher')
      ) {
        return false;
      }
      if (q) {
        const inContent = post.content.toLowerCase().includes(q);
        const inName = post.student_name.toLowerCase().includes(q);
        const inReplies = post.replies.some((r) => r.content.toLowerCase().includes(q));
        return inContent || inName || inReplies;
      }
      return true;
    });
  }, [posts, categoryFilter, visibilityFilter, searchQuery, user.anonId]);

  const toggleExpand = (post: CounselPost) => {
    const willExpand = !expandedPostIds.has(post.id);
    setExpandedPostIds((prev) => {
      const next = new Set(prev);
      if (next.has(post.id)) {
        next.delete(post.id);
      } else {
        next.add(post.id);
      }
      return next;
    });

    if (willExpand && post.has_unread_reply) {
      void markCounselSeen(user, post.id).catch(() => {});
      onPostsChange((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, has_unread_reply: false } : p))
      );
    }
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeSaving(true);
    setActionError(null);
    try {
      const saved = await saveClassNotice(user, noticeDraft);
      onNoticeChange(saved);
      setEditingNotice(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '공지 저장에 실패했습니다.');
    } finally {
      setNoticeSaving(false);
    }
  };

  const handleClearNotice = async () => {
    setNoticeSaving(true);
    setActionError(null);
    try {
      await saveClassNotice(user, '');
      onNoticeChange(null);
      setNoticeDraft('');
      setEditingNotice(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '공지 내리기에 실패했습니다.');
    } finally {
      setNoticeSaving(false);
    }
  };

  const handleEmpathy = async (postId: number) => {
    setActionError(null);
    try {
      const result = await toggleEmpathy(user, postId);
      onPostsChange((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                empathy_count: result.empathy_count,
                has_empathized:
                  user.backend === 'supabase' ? !p.has_empathized : result.has_empathized,
              }
            : p
        )
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '공감 처리 중 오류가 발생했습니다.');
    }
  };

  const handleToggleResolve = async (post: CounselPost) => {
    setActionError(null);
    const nextResolved = !post.is_resolved;
    try {
      await toggleResolveCounsel(user, post.id, nextResolved);
      onPostsChange((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, is_resolved: nextResolved } : p))
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '상태 변경에 실패했습니다.');
    }
  };

  const handleDeletePost = async (postId: number) => {
    setActionError(null);
    try {
      await deleteCounsel(user, postId);
      setConfirmDeletePostId(null);
      onPostsChange((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '삭제하지 못했습니다.');
    }
  };

  const handleReplySubmit = async (e: React.FormEvent, postId: number) => {
    e.preventDefault();
    const draft = (replyDrafts[postId] || '').trim();
    if (!draft) return;

    const filterError = validateRespectfulText(draft);
    if (filterError) {
      setActionError(filterError);
      return;
    }

    setActionError(null);
    setReplySubmittingId(postId);
    try {
      const createdReply = await createReply(user, postId, draft);
      onPostsChange((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, replies: [...p.replies, createdReply] } : p
        )
      );
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
      setExpandedPostIds((prev) => new Set(prev).add(postId));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '답글을 등록하지 못했습니다.');
    } finally {
      setReplySubmittingId(null);
    }
  };

  const handleDeleteReply = async (postId: number, replyId: number) => {
    setActionError(null);
    try {
      await deleteReply(user, replyId);
      setConfirmDeleteReplyId(null);
      onPostsChange((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, replies: p.replies.filter((r) => r.id !== replyId) }
            : p
        )
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '답글 삭제에 실패했습니다.');
    }
  };

  const handleReportPost = async (post: CounselPost, reason: ReportReason) => {
    setActionError(null);
    try {
      await submitReport(user, 'counsel', post.id, reason, post.content);
      setReportingPostId(null);
      setReportedMessage('신고가 담임 선생님에게 조용히 전달되었습니다.');
      setTimeout(() => setReportedMessage(null), 3500);
      if (user.role === 'teacher') {
        void loadReports();
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '신고 접수에 실패했습니다.');
    }
  };

  const handleResolveReport = async (report: ContentReport, deleteTarget: boolean) => {
    setActionError(null);
    try {
      await resolveTeacherReport(user, report.id, deleteTarget);
      if (deleteTarget && report.target_type === 'counsel') {
        onPostsChange((prev) => prev.filter((p) => p.id !== report.target_id));
      }
      await loadReports();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '신고 처리에 실패했습니다.');
    }
  };

  const handleInsertSample = async () => {
    setSeedingSample(true);
    setActionError(null);
    try {
      const created = await createCounsel(user, {
        student_name: '따뜻한 수달 #14',
        content:
          '새 학기 적응은 잘 했는데, 요즘 시험 성적 때문에 부모님께 죄송한 마음이 커서 잠이 잘 안 와요.',
        category: '학업·진로',
        is_private_to_teacher: false,
      });
      onPostsChange((prev) => [created, ...prev]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '테스트 글을 등록하지 못했습니다.');
    } finally {
      setSeedingSample(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-orange-800">
            {user.role === 'teacher'
              ? '담임 선생님 관리 모드 · 우리반 30명(남 13 · 여 17)'
              : `익명 접속 중: ${user.alias} · 우리반 30명(남 13 · 여 17)`}
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            익명 고민 상담 게시판
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>등록된 고민 {stats.total}건</span>
            <span aria-hidden="true">·</span>
            <span>선생님 답변 완료 {stats.teacherReplied}건</span>
            <span aria-hidden="true">·</span>
            <span>마음 공감 {stats.totalEmpathy}회</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {user.role === 'teacher' && (
            <button
              type="button"
              onClick={() => setEditingNotice((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Megaphone className="h-4 w-4 text-orange-700" aria-hidden="true" />
              {notice ? '공지 수정' : '공지 고정'}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCompose}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PenLine className="h-4 w-4" aria-hidden="true" />
            익명 고민 남기기
          </button>
        </div>
      </div>

      {(notice || editingNotice) && (
        <section className="mt-5 rounded-xl border border-orange-200 bg-orange-50/50 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-orange-900">
              <Megaphone className="h-4 w-4 text-orange-700" aria-hidden="true" />
              <span>담임 선생님 고정 공지</span>
              {notice && (
                <span className="font-normal text-orange-700 tabular-nums">
                  · {formatRelativeTime(notice.updated_at)}
                </span>
              )}
            </div>
            {user.role === 'teacher' && !editingNotice && notice && (
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setEditingNotice(true)}
                  className="font-medium text-orange-800 hover:underline cursor-pointer"
                >
                  수정
                </button>
                <button
                  type="button"
                  onClick={() => void handleClearNotice()}
                  className="text-slate-500 hover:text-red-700 cursor-pointer"
                >
                  고정 해제
                </button>
              </div>
            )}
          </div>

          {editingNotice ? (
            <form onSubmit={handleSaveNotice} className="mt-3 space-y-2.5">
              <textarea
                rows={2}
                maxLength={300}
                value={noticeDraft}
                onChange={(e) => setNoticeDraft(e.target.value)}
                placeholder="우리반 친구들에게 상단에 고정해 알릴 내용을 적어주세요. (최대 300자)"
                className="w-full rounded-lg border border-orange-200 bg-white p-3 text-sm text-slate-900 focus:border-orange-700 focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2">
                {notice && (
                  <button
                    type="button"
                    disabled={noticeSaving}
                    onClick={() => void handleClearNotice()}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    공지 내리기
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingNotice(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={noticeSaving}
                  className="rounded-lg bg-orange-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-50 cursor-pointer"
                >
                  {noticeSaving ? '저장 중...' : '공지 고정하기'}
                </button>
              </div>
            </form>
          ) : (
            notice && (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                {notice.content}
              </p>
            )
          )}
        </section>
      )}

      {user.role === 'student' && stats.unreadMyPosts > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200 bg-white px-4 py-3 text-xs">
          <div className="flex items-center gap-2 font-medium text-slate-800 tabular-nums">
            <Bell className="h-4 w-4 text-orange-700" aria-hidden="true" />
            <span>
              내가 남긴 고민 {stats.unreadMyPosts}건에 새로운 답글이 달렸습니다.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setVisibilityFilter('unread')}
            className="font-semibold text-orange-800 hover:underline cursor-pointer"
          >
            새 답글 글만 보기
          </button>
        </div>
      )}

      {user.role === 'teacher' &&
        (stats.pendingPrivate > 0 || stats.pendingReports > 0) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 font-medium text-amber-950 tabular-nums">
              <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
              {stats.pendingPrivate > 0 && (
                <span>답변 대기 중인 1:1 비밀 상담 {stats.pendingPrivate}건</span>
              )}
              {stats.pendingPrivate > 0 && stats.pendingReports > 0 && (
                <span aria-hidden="true">·</span>
              )}
              {stats.pendingReports > 0 && (
                <span>확인 대기 신고 {stats.pendingReports}건</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              {stats.pendingPrivate > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibilityFilter('unanswered')}
                  className="font-semibold text-orange-800 hover:underline cursor-pointer"
                >
                  답변 대기 보기
                </button>
              )}
              {stats.pendingReports > 0 && (
                <button
                  type="button"
                  onClick={() => setShowReportsPanel((v) => !v)}
                  className="font-semibold text-amber-900 hover:underline cursor-pointer"
                >
                  {showReportsPanel ? '신고함 닫기' : '신고함 열기'}
                </button>
              )}
            </div>
          </div>
        )}

      {user.role === 'teacher' && showReportsPanel && (
        <section className="mt-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              접수된 신고 내역 (담임 선생님 전용)
            </h2>
            <button
              type="button"
              onClick={() => setShowReportsPanel(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              닫기
            </button>
          </div>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-500">접수된 신고가 없습니다.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {reports.map((rep) => (
                <li
                  key={rep.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-slate-500 tabular-nums">
                      <span className="font-semibold text-amber-800">{rep.reason}</span>
                      <span aria-hidden="true">·</span>
                      <span>{rep.target_type === 'counsel' ? '상담 게시글' : '우리반 톡'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{rep.status === 'pending' ? '확인 대기' : '처리 완료'}</span>
                    </div>
                    <p className="text-slate-800">{rep.target_preview}</p>
                  </div>
                  {rep.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep, false)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        문제 없음
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep, true)}
                        className="rounded-lg bg-red-600 px-2.5 py-1.5 font-medium text-white hover:bg-red-700 cursor-pointer"
                      >
                        해당 글 삭제
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {reportedMessage && (
        <div className="mt-4 rounded-lg border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs font-medium text-orange-900">
          {reportedMessage}
        </div>
      )}

      <div className="mt-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="고민 내용이나 익명 별명으로 검색..."
              aria-label="고민 검색"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
            />
          </div>

          <div
            role="tablist"
            aria-label="공개 범위 필터"
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 overflow-x-auto"
          >
            {(
              [
                { id: 'all', label: '전체' },
                { id: 'public', label: '공개 상담' },
                { id: 'private', label: '선생님 1:1' },
                user.role === 'teacher'
                  ? { id: 'unanswered', label: '답변 대기' }
                  : { id: 'mine', label: '내 글만' },
                ...(user.role === 'student' && stats.unreadMyPosts > 0
                  ? [{ id: 'unread' as VisibilityFilter, label: `새 답글 ${stats.unreadMyPosts}` }]
                  : []),
              ] as { id: VisibilityFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={visibilityFilter === tab.id}
                onClick={() => setVisibilityFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  visibilityFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['전체', ...COUNSEL_CATEGORIES] as const).map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-orange-700 bg-orange-50 text-orange-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {(error || actionError) && (
        <div
          role="alert"
          className="mt-5 flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{actionError || error}</span>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              void onRefresh();
            }}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            새로고침
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-6 space-y-4" aria-busy="true" aria-label="고민 목록 불러오는 중">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-3"
            >
              <div className="h-4 w-48 rounded bg-slate-100" />
              <div className="h-5 w-full rounded bg-slate-100" />
              <div className="h-5 w-3/4 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            {posts.length === 0
              ? '아직 올라온 고민이 없습니다'
              : '조건에 맞는 고민이 없습니다'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            {posts.length === 0
              ? '마음속에 담아둔 이야기가 있다면 첫 번째 익명 고민을 남겨보세요. 친구들과 선생님이 따뜻하게 답해줍니다.'
              : '검색어나 카테고리 필터를 바꾸면 다른 고민들을 확인할 수 있습니다.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenCompose}
              className="rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 transition-colors cursor-pointer"
            >
              첫 번째 고민 남기기
            </button>
            {posts.length === 0 && (
              <button
                type="button"
                disabled={seedingSample}
                onClick={handleInsertSample}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {seedingSample ? '등록 중...' : '테스트용 샘플 고민 1건 넣어보기'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filteredPosts.map((post) => {
            const isExpanded = expandedPostIds.has(post.id);
            const isMinePost = post.is_mine ?? post.author_anon_id === user.anonId;
            const canDeletePost = user.role === 'teacher' || isMinePost;
            const hasTeacherReply = post.replies.some((r) => r.author_role === 'teacher');

            return (
              <article
                key={post.id}
                className="rounded-xl border border-slate-200 bg-white p-6 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-800">{post.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.student_name}</span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={post.created_at} className="tabular-nums">
                      {formatRelativeTime(post.created_at)}
                    </time>
                    {isMinePost && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-orange-800">내가 쓴 글</span>
                      </>
                    )}
                    {post.has_unread_reply && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-orange-700">새 답글 도착</span>
                      </>
                    )}
                    {post.is_private_to_teacher && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          선생님 1:1 비밀
                        </span>
                      </>
                    )}
                    {post.is_resolved && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-orange-700">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          상담 완료
                        </span>
                      </>
                    )}
                    {!post.is_resolved && hasTeacherReply && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-orange-700">선생님 답변 완료</span>
                      </>
                    )}
                  </div>

                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    #{post.id}
                  </span>
                </div>

                <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">
                  {post.content}
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleEmpathy(post.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                        post.has_empathized
                          ? 'border-orange-700 bg-orange-50 text-orange-900'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${
                          post.has_empathized ? 'fill-orange-700 text-orange-700' : ''
                        }`}
                        aria-hidden="true"
                      />
                      공감해요 {post.empathy_count}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleExpand(post)}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer tabular-nums"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      답글 {post.replies.length}개 {isExpanded ? '접기' : '보기 및 쓰기'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isMinePost && (
                      <button
                        type="button"
                        onClick={() =>
                          setReportingPostId((curr) =>
                            curr === post.id ? null : post.id
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-amber-800 transition-colors cursor-pointer"
                      >
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        신고
                      </button>
                    )}

                    {user.role === 'teacher' && (
                      <button
                        type="button"
                        onClick={() => handleToggleResolve(post)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        {post.is_resolved ? '상담 다시 열기' : '상담 완료 표시'}
                      </button>
                    )}

                    {canDeletePost &&
                      (confirmDeletePostId === post.id ? (
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-slate-600">삭제할까요?</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePostId(null)}
                            className="rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            취소
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePost(post.id)}
                            className="rounded bg-red-600 px-2 py-1 font-medium text-white hover:bg-red-700 cursor-pointer"
                          >
                            삭제 확인
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePostId(post.id)}
                          aria-label="고민 글 삭제"
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-red-700 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          삭제
                        </button>
                      ))}
                  </div>
                </div>

                {reportingPostId === post.id && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-amber-950">
                      신고 사유를 선택하면 선생님에게만 전달됩니다:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {REPORT_REASONS.map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => void handleReportPost(post, reason)}
                          className="rounded border border-amber-300 bg-white px-2.5 py-1 font-medium text-amber-950 hover:bg-amber-100 cursor-pointer"
                        >
                          {reason}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setReportingPostId(null)}
                        className="px-2 py-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        닫기
                      </button>
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div className="mt-5 border-t border-slate-100 pt-5 space-y-4">
                    {post.replies.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        아직 답글이 없습니다. 따뜻한 위로와 조언을 첫 번째로 남겨보세요.
                      </p>
                    ) : (
                      <ul className="space-y-3">
                        {post.replies.map((reply) => {
                          const canDeleteReply =
                            user.role === 'teacher' ||
                            (reply.is_mine ?? reply.author_anon_id === user.anonId);

                          return (
                            <li
                              key={reply.id}
                              className={`rounded-lg border px-4 py-3 ${
                                reply.author_role === 'teacher'
                                  ? 'border-orange-200 bg-orange-50/40'
                                  : 'border-slate-100 bg-slate-50/70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2">
                                  {reply.author_role === 'teacher' ? (
                                    <span className="inline-flex items-center gap-1 font-semibold text-orange-800">
                                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                      담임 선생님
                                    </span>
                                  ) : (
                                    <span className="font-medium text-slate-700">
                                      {reply.author_name}
                                    </span>
                                  )}
                                  <span aria-hidden="true" className="text-slate-400">
                                    ·
                                  </span>
                                  <time
                                    dateTime={reply.created_at}
                                    className="text-slate-500 tabular-nums"
                                  >
                                    {formatRelativeTime(reply.created_at)}
                                  </time>
                                </div>

                                {canDeleteReply &&
                                  (confirmDeleteReplyId === reply.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteReplyId(null)}
                                        className="text-slate-500 hover:text-slate-800 cursor-pointer"
                                      >
                                        취소
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteReply(post.id, reply.id)}
                                        className="font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                                      >
                                        삭제
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteReplyId(reply.id)}
                                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                                    >
                                      삭제
                                    </button>
                                  ))}
                              </div>
                              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                                {reply.content}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <form
                      onSubmit={(e) => handleReplySubmit(e, post.id)}
                      className="flex flex-col gap-2 sm:flex-row sm:items-end"
                    >
                      <div className="flex-1">
                        <label htmlFor={`reply-input-${post.id}`} className="sr-only">
                          답글 입력
                        </label>
                        <textarea
                          id={`reply-input-${post.id}`}
                          rows={2}
                          maxLength={1000}
                          value={replyDrafts[post.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [post.id]: e.target.value,
                            }))
                          }
                          placeholder={
                            user.role === 'teacher'
                              ? '담임 선생님으로 따뜻한 답변을 남겨주세요...'
                              : `${user.alias} 이름으로 따뜻한 응원이나 공감을 남겨보세요...`
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={
                          replySubmittingId === post.id ||
                          !(replyDrafts[post.id] || '').trim()
                        }
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        {replySubmittingId === post.id ? '등록 중...' : '답글 등록'}
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
