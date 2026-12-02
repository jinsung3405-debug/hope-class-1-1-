import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import {
  createPoll,
  deletePoll,
  fetchPolls,
  fetchTodayMoods,
  submitMoodCheckin,
  togglePollClosed,
  votePoll,
} from '../lib/apiClient';
import { validateRespectfulText } from '../lib/contentFilter';
import {
  MOOD_OPTIONS,
  type ClassPoll,
  type MoodCheckinEntry,
  type MoodCode,
  type SessionUser,
} from '../types/counsel';

interface ClassPulseViewProps {
  user: SessionUser;
  onOpenPrivateCounsel: () => void;
}

export function ClassPulseView({ user, onOpenPrivateCounsel }: ClassPulseViewProps) {
  const [todayDate, setTodayDate] = useState('');
  const [moodEntries, setMoodEntries] = useState<MoodCheckinEntry[]>([]);
  const [selectedMood, setSelectedMood] = useState<MoodCode>('sunny');
  const [moodNote, setMoodNote] = useState('');
  const [moodSaving, setMoodSaving] = useState(false);
  const [moodMessage, setMoodMessage] = useState<string | null>(null);
  const [moodError, setMoodError] = useState<string | null>(null);

  const [polls, setPolls] = useState<ClassPoll[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreatePoll, setShowCreatePoll] = useState(false);
  const [pollTitle, setPollTitle] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollError, setPollError] = useState<string | null>(null);
  const [pollSubmitting, setPollSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [moodRes, pollList] = await Promise.all([
        fetchTodayMoods(user),
        fetchPolls(user),
      ]);
      setTodayDate(moodRes.date);
      setMoodEntries(moodRes.entries);
      const mine = moodRes.entries.find((e) => e.is_mine);
      if (mine) {
        setSelectedMood(mine.mood);
        setMoodNote(mine.note);
      }
      setPolls(pollList);
    } catch {
      // Keep current state on transient failure
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const moodCounts = useMemo(() => {
    const total = moodEntries.length;
    return MOOD_OPTIONS.map((opt) => {
      const count = moodEntries.filter((e) => e.mood === opt.code).length;
      const percent = total > 0 ? Math.round((count / total) * 100) : 0;
      return { ...opt, count, percent };
    });
  }, [moodEntries]);

  const myExistingMood = useMemo(
    () => moodEntries.find((e) => e.is_mine) ?? null,
    [moodEntries]
  );

  const handleSaveMood = async (e: React.FormEvent) => {
    e.preventDefault();
    setMoodError(null);
    setMoodMessage(null);
    const filterError = validateRespectfulText(moodNote);
    if (filterError) {
      setMoodError(filterError);
      return;
    }

    setMoodSaving(true);
    try {
      await submitMoodCheckin(user, selectedMood, moodNote);
      setMoodMessage('오늘의 마음 날씨가 기록되었습니다.');
      await loadData();
    } catch (err) {
      setMoodError(err instanceof Error ? err.message : '저장에 실패했습니다.');
    } finally {
      setMoodSaving(false);
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    setPollError(null);
    const cleanedOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollTitle.trim()) {
      setPollError('투표 주제를 입력해 주세요.');
      return;
    }
    if (cleanedOptions.length < 2) {
      setPollError('선택지는 최소 2개 이상 입력해 주세요.');
      return;
    }

    setPollSubmitting(true);
    try {
      const created = await createPoll(user, pollTitle.trim(), cleanedOptions);
      setPolls((prev) => [created, ...prev]);
      setPollTitle('');
      setPollOptions(['', '']);
      setShowCreatePoll(false);
    } catch (err) {
      setPollError(err instanceof Error ? err.message : '투표를 만들지 못했습니다.');
    } finally {
      setPollSubmitting(false);
    }
  };

  const handleVote = async (pollId: number, optionId: string) => {
    try {
      const updated = await votePoll(user, pollId, optionId);
      if (updated) {
        setPolls((prev) => prev.map((p) => (p.id === pollId ? updated : p)));
      } else {
        const latest = await fetchPolls(user);
        setPolls(latest);
      }
    } catch (err) {
      setPollError(err instanceof Error ? err.message : '투표에 실패했습니다.');
    }
  };

  const handleTogglePollClosed = async (poll: ClassPoll) => {
    try {
      await togglePollClosed(user, poll.id, !poll.is_closed);
      setPolls((prev) =>
        prev.map((p) => (p.id === poll.id ? { ...p, is_closed: !p.is_closed } : p))
      );
    } catch (err) {
      setPollError(err instanceof Error ? err.message : '상태 변경에 실패했습니다.');
    }
  };

  const handleDeletePoll = async (pollId: number) => {
    try {
      await deletePoll(user, pollId);
      setPolls((prev) => prev.filter((p) => p.id !== pollId));
    } catch (err) {
      setPollError(err instanceof Error ? err.message : '투표 삭제에 실패했습니다.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-orange-800 tabular-nums">
              {todayDate || '오늘'} · 우리반 30명(남 13 · 여 17) 익명 마음 날씨
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              오늘의 마음 날씨 체크인
            </h1>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            오늘 참여 {moodEntries.length} / 30명
          </span>
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <form onSubmit={handleSaveMood} className="lg:col-span-6 space-y-4">
            <span className="block text-sm font-medium text-slate-700">
              지금 내 마음은 어떤 날씨인가요?
            </span>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {MOOD_OPTIONS.map((opt) => {
                const active = selectedMood === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setSelectedMood(opt.code)}
                    className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-orange-700 bg-orange-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-xl" aria-hidden="true">
                      {opt.emoji}
                    </span>
                    <span className="mt-1.5 text-sm font-semibold text-slate-900">
                      {opt.label}
                    </span>
                    <span className="mt-0.5 text-[11px] leading-snug text-slate-500">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedMood === 'storm' && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 space-y-2">
                <p className="font-medium">
                  많이 힘든 하루를 보내고 있군요. 혼자 버티지 않아도 괜찮아요.
                </p>
                <button
                  type="button"
                  onClick={onOpenPrivateCounsel}
                  className="font-semibold text-orange-800 underline underline-offset-4 cursor-pointer"
                >
                  선생님 1:1 비밀상담으로 바로 이야기하기
                </button>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="mood-note"
                  className="block text-xs font-medium text-slate-700"
                >
                  오늘의 한 줄 기분 (선택 · 익명 공개)
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {moodNote.length} / 80자
                </span>
              </div>
              <input
                id="mood-note"
                type="text"
                maxLength={80}
                value={moodNote}
                onChange={(e) => setMoodNote(e.target.value)}
                placeholder="예: 오늘 체육 시간 기대돼요! 또는 시험 공부 때문에 조금 피곤해요."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none"
              />
            </div>

            {moodError && <p className="text-xs text-red-700">{moodError}</p>}
            {moodMessage && (
              <p className="text-xs font-medium text-orange-800">{moodMessage}</p>
            )}

            <button
              type="submit"
              disabled={moodSaving}
              className="rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {moodSaving
                ? '저장 중...'
                : myExistingMood
                ? '내 오늘 기분 수정하기'
                : '오늘 마음 날씨 남기기'}
            </button>
          </form>

          <div className="lg:col-span-6 space-y-4 border-t border-slate-100 pt-6 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
            <h2 className="text-sm font-semibold text-slate-900">
              오늘 우리반 마음 분포
            </h2>

            <div className="space-y-3">
              {moodCounts.map((item) => (
                <div key={item.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      <span aria-hidden="true" className="mr-1.5">
                        {item.emoji}
                      </span>
                      {item.label}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {item.count}명 ({item.percent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-orange-700 transition-all duration-200"
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700">
                친구들이 남긴 오늘의 한 줄
              </p>
              {moodEntries.filter((e) => e.note.trim().length > 0).length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  아직 남겨진 한 줄 기분이 없습니다.
                </p>
              ) : (
                <ul className="mt-2.5 max-h-44 space-y-2 overflow-y-auto pr-1">
                  {moodEntries
                    .filter((e) => e.note.trim().length > 0)
                    .map((entry) => {
                      const info = MOOD_OPTIONS.find((m) => m.code === entry.mood);
                      return (
                        <li
                          key={entry.id}
                          className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                        >
                          <span aria-hidden="true" className="mr-1.5">
                            {info?.emoji}
                          </span>
                          <span className="font-medium text-slate-900 mr-1.5">
                            {info?.label}
                          </span>
                          <span className="text-slate-400 mr-1.5">·</span>
                          <span>{entry.note}</span>
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-orange-700" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                우리반 익명 투표
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              누가 어디에 투표했는지 공개되지 않으며, 1인 1표로 참여할 수 있습니다.
            </p>
          </div>

          {user.role === 'teacher' && (
            <button
              type="button"
              onClick={() => setShowCreatePoll((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-800 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {showCreatePoll ? '작성 닫기' : '새 익명 투표 만들기'}
            </button>
          )}
        </div>

        {pollError && (
          <p className="mt-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {pollError}
          </p>
        )}

        {user.role === 'teacher' && showCreatePoll && (
          <form
            onSubmit={handleCreatePoll}
            className="mt-5 rounded-lg border border-slate-200 bg-slate-50/70 p-5 space-y-4"
          >
            <div>
              <label
                htmlFor="poll-title"
                className="block text-xs font-medium text-slate-700"
              >
                투표 질문
              </label>
              <input
                id="poll-title"
                type="text"
                maxLength={100}
                required
                value={pollTitle}
                onChange={(e) => setPollTitle(e.target.value)}
                placeholder="예: 이번 주 학급 자치 시간에 다루고 싶은 주제는?"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-orange-700 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700">
                선택지 (2~6개)
              </span>
              {pollOptions.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={50}
                    value={opt}
                    onChange={(e) =>
                      setPollOptions((prev) =>
                        prev.map((v, i) => (i === idx ? e.target.value : v))
                      )
                    }
                    placeholder={`선택지 ${idx + 1}`}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-700 focus:outline-none"
                  />
                  {pollOptions.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-xs text-slate-500 hover:text-red-600 px-2 cursor-pointer"
                    >
                      삭제
                    </button>
                  )}
                </div>
              ))}
              {pollOptions.length < 6 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((prev) => [...prev, ''])}
                  className="text-xs font-medium text-orange-800 hover:underline cursor-pointer"
                >
                  + 선택지 추가
                </button>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreatePoll(false)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                disabled={pollSubmitting}
                className="rounded-lg bg-orange-700 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-800 disabled:opacity-50 cursor-pointer"
              >
                {pollSubmitting ? '생성 중...' : '투표 시작하기'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="mt-6 text-xs text-slate-500">투표 목록을 불러오는 중...</p>
        ) : polls.length === 0 ? (
          <div className="mt-6 rounded-lg border border-slate-100 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
            진행 중인 익명 투표가 없습니다.
            {user.role === 'teacher' && ' 상단의 새 익명 투표 만들기로 시작해 보세요.'}
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {polls.map((poll) => (
              <div
                key={poll.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span
                        className={`font-semibold ${
                          poll.is_closed ? 'text-slate-500' : 'text-orange-800'
                        }`}
                      >
                        {poll.is_closed ? '투표 마감' : '투표 진행 중'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>총 {poll.total_votes}표 참여</span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      {poll.title}
                    </h3>
                  </div>

                  {user.role === 'teacher' && (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => void handleTogglePollClosed(poll)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {poll.is_closed ? (
                          <>
                            <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                            다시 열기
                          </>
                        ) : (
                          <>
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            마감하기
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePoll(poll.id)}
                        aria-label="투표 삭제"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-500 hover:bg-slate-100 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        삭제
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  {poll.options.map((opt) => {
                    const percent =
                      poll.total_votes > 0
                        ? Math.round((opt.votes / poll.total_votes) * 100)
                        : 0;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={poll.is_closed}
                        onClick={() => void handleVote(poll.id, opt.id)}
                        className={`relative w-full overflow-hidden rounded-lg border p-3 text-left transition-colors ${
                          poll.is_closed ? 'cursor-default' : 'cursor-pointer'
                        } ${
                          opt.voted_by_me
                            ? 'border-orange-700 bg-orange-50/40'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div
                          className={`absolute inset-y-0 left-0 transition-all duration-200 ${
                            opt.voted_by_me ? 'bg-orange-100/70' : 'bg-slate-100/80'
                          }`}
                          style={{ width: `${percent}%` }}
                          aria-hidden="true"
                        />
                        <div className="relative flex items-center justify-between gap-4 text-sm">
                          <span className="font-medium text-slate-900">
                            {opt.label}
                            {opt.voted_by_me && (
                              <span className="ml-2 text-xs font-semibold text-orange-800">
                                (내 선택)
                              </span>
                            )}
                          </span>
                          <span className="text-xs font-medium text-slate-600 tabular-nums shrink-0">
                            {opt.votes}표 ({percent}%)
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
