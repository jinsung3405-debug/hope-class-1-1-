import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, Trash2, Users } from 'lucide-react';
import {
  deleteStudentAccount,
  fetchStudentAccounts,
  resetStudentPassword,
  updateClassCodes,
} from '../lib/apiClient';
import type {
  AuthStatusInfo,
  SessionUser,
  StudentAccountSummary,
} from '../types/counsel';

interface ClassGuideViewProps {
  user: SessionUser | null;
  authStatus: AuthStatusInfo;
}

export function ClassGuideView({ user, authStatus }: ClassGuideViewProps) {
  const [newTeacherCode, setNewTeacherCode] = useState('');
  const [newStudentCode, setNewStudentCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [students, setStudents] = useState<StudentAccountSummary[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [studentActionMsg, setStudentActionMsg] = useState<string | null>(null);

  const loadStudents = useCallback(async () => {
    if (!user || user.role !== 'teacher' || authStatus.backend !== 'server') return;
    setStudentsLoading(true);
    try {
      const list = await fetchStudentAccounts(user);
      setStudents(list);
    } catch {
      // Ignore if unable to fetch
    } finally {
      setStudentsLoading(false);
    }
  }, [user, authStatus.backend]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const handleUpdateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      await updateClassCodes(user, newTeacherCode, newStudentCode);
      setMessage('입장 코드가 안전하게 변경되었습니다.');
      setNewTeacherCode('');
      setNewStudentCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '코드 변경에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent, studentId: string) => {
    e.preventDefault();
    if (!user) return;
    setStudentActionMsg(null);
    try {
      await resetStudentPassword(user, studentId, tempPassword);
      setResetTargetId(null);
      setTempPassword('');
      setStudentActionMsg('임시 비밀번호로 재설정되었습니다.');
    } catch (err) {
      setStudentActionMsg(
        err instanceof Error ? err.message : '비밀번호 재설정에 실패했습니다.'
      );
    }
  };

  const handleDeleteStudent = async (studentId: string) => {
    if (!user) return;
    setStudentActionMsg(null);
    try {
      await deleteStudentAccount(user, studentId);
      setConfirmDeleteId(null);
      setStudents((prev) => prev.filter((s) => s.id !== studentId));
      setStudentActionMsg('학생 계정이 삭제되었습니다.');
    } catch (err) {
      setStudentActionMsg(err instanceof Error ? err.message : '계정 삭제에 실패했습니다.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <p className="text-xs font-medium text-orange-800">
          중학교 우리반 30명 · 남학생 13명 · 여학생 17명
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">
          Mind-LINK-App 운영 안내
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          우리 반 친구들이 학교생활, 교우관계, 학업, 가족 고민을 누구의 시선도 의식하지 않고 털어놓을 수 있도록 만든 익명 공간입니다.
        </p>

        <div className="mt-8 grid gap-6 sm:grid-cols-3 border-t border-slate-100 pt-6">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-orange-700" aria-hidden="true" />
              개인 계정과 익명 분리
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              내 개인 아이디로 로그인해 내가 쓴 글과 비밀 상담을 이어서 볼 수 있지만, 게시글에는 아이디나 실명이 절대 표시되지 않습니다.
            </p>
          </div>

          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Lock className="h-4 w-4 text-amber-700" aria-hidden="true" />
              선생님 1:1 비밀 상담
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              친구들에게 공개하기 조심스러운 이야기는 비밀 상담 옵션을 선택하세요. 담임 선생님과 본인만 볼 수 있습니다.
            </p>
          </div>

          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-orange-700" aria-hidden="true" />
              월간 쪽지상담 · 교사 전용 관계망
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              매월 구글 폼즈 쪽지상담으로 마음을 전하면, 담임 선생님만 월별 관계망 지도를 확인해 우리반 30명의 교우 관계를 세심히 살핍니다.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <h2 className="font-display text-lg font-bold text-slate-900">
          서로를 지키는 우리반 약속
        </h2>
        <ol className="mt-4 space-y-3 text-sm text-slate-700">
          <li className="flex gap-3">
            <span className="font-mono text-xs font-semibold text-orange-800 pt-0.5 tabular-nums">
              01
            </span>
            <span>특정 친구나 선생님의 실명, 별명, 반 번호를 유추할 수 있는 내용은 적지 않아요.</span>
          </li>
          <li className="flex gap-3">
            <span className="font-mono text-xs font-semibold text-orange-800 pt-0.5 tabular-nums">
              02
            </span>
            <span>친구의 고민을 읽고 나서 교실에서 누구 글인지 추측하거나 소문내지 않아요.</span>
          </li>
          <li className="flex gap-3">
            <span className="font-mono text-xs font-semibold text-orange-800 pt-0.5 tabular-nums">
              03
            </span>
            <span>장난스러운 비난이나 상처 주는 댓글 대신, 마음을 다독이는 따뜻한 답글을 남겨요.</span>
          </li>
          <li className="flex gap-3">
            <span className="font-mono text-xs font-semibold text-orange-800 pt-0.5 tabular-nums">
              04
            </span>
            <span>도움이 급하거나 혼자 해결하기 어려운 일은 망설이지 말고 1:1 비밀 상담으로 선생님께 알려주세요.</span>
          </li>
        </ol>
      </section>

      {user?.role === 'teacher' && authStatus.backend === 'server' && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                우리반 학생 개인 계정 관리
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                익명성 보호를 위해 어떤 계정이 어떤 글을 썼는지는 표시되지 않으며, 비밀번호 분실 지원만 가능합니다.
              </p>
            </div>
            <span className="font-mono text-sm font-semibold text-orange-800 tabular-nums">
              가입 계정 {students.length} / 30명
            </span>
          </div>

          {studentActionMsg && (
            <p className="mt-3 rounded-lg bg-orange-50 px-3.5 py-2 text-xs font-medium text-orange-900">
              {studentActionMsg}
            </p>
          )}

          {studentsLoading ? (
            <p className="mt-4 text-xs text-slate-500">계정 목록 불러오는 중...</p>
          ) : students.length === 0 ? (
            <p className="mt-4 rounded-lg border border-slate-100 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
              아직 회원가입한 학생 계정이 없습니다. 학생들에게 우리반 가입 코드를 안내해 주세요.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">개인 아이디</th>
                    <th className="px-4 py-2.5 font-semibold">가입일</th>
                    <th className="px-4 py-2.5 text-right font-semibold">관리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((st) => (
                    <tr key={st.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{st.username}</td>
                      <td className="px-4 py-3 text-slate-500 tabular-nums">
                        {new Date(st.created_at).toLocaleDateString('ko-KR')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {resetTargetId === st.id ? (
                          <form
                            onSubmit={(e) => handleResetPassword(e, st.id)}
                            className="inline-flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              required
                              minLength={6}
                              value={tempPassword}
                              onChange={(e) => setTempPassword(e.target.value)}
                              placeholder="새 비밀번호 (6자+)"
                              className="w-32 rounded border border-slate-300 px-2 py-1 text-xs"
                            />
                            <button
                              type="submit"
                              className="rounded bg-orange-700 px-2.5 py-1 font-medium text-white hover:bg-orange-800 cursor-pointer"
                            >
                              저장
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetTargetId(null);
                                setTempPassword('');
                              }}
                              className="text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              취소
                            </button>
                          </form>
                        ) : confirmDeleteId === st.id ? (
                          <span className="inline-flex items-center gap-2">
                            <span className="text-slate-600">삭제할까요?</span>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              취소
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteStudent(st.id)}
                              className="font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                            >
                              삭제 확인
                            </button>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setResetTargetId(st.id);
                                setConfirmDeleteId(null);
                                setTempPassword('');
                              }}
                              className="font-medium text-orange-800 hover:underline cursor-pointer"
                            >
                              비밀번호 재설정
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(st.id);
                                setResetTargetId(null);
                              }}
                              aria-label={`${st.username} 계정 삭제`}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              삭제
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {user?.role === 'teacher' && authStatus.backend === 'server' && !authStatus.envManaged && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-orange-700" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              담임 선생님용 입장·가입 코드 변경
            </h2>
          </div>
          <p className="mt-1.5 text-sm text-slate-600">
            학생 회원가입용 반 코드 또는 교사용 로그인 코드를 새로 설정할 수 있습니다.
          </p>

          <form onSubmit={handleUpdateCodes} className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="update-student-code"
                className="block text-xs font-medium text-slate-700"
              >
                새 학생 가입용 반 코드 (4자 이상)
              </label>
              <input
                id="update-student-code"
                type="text"
                minLength={4}
                maxLength={32}
                value={newStudentCode}
                onChange={(e) => setNewStudentCode(e.target.value)}
                placeholder="변경할 반 코드 입력"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-orange-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="update-teacher-code"
                className="block text-xs font-medium text-slate-700"
              >
                새 교사용 로그인 코드 (4자 이상)
              </label>
              <input
                id="update-teacher-code"
                type="password"
                minLength={4}
                maxLength={32}
                value={newTeacherCode}
                onChange={(e) => setNewTeacherCode(e.target.value)}
                placeholder="변경할 교사 코드 입력"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-orange-700 focus:outline-none"
              />
            </div>

            {(error || message) && (
              <div className="sm:col-span-2">
                {error && <p className="text-sm text-red-700">{error}</p>}
                {message && <p className="text-sm text-orange-800 font-medium">{message}</p>}
              </div>
            )}

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={saving || (!newStudentCode.trim() && !newTeacherCode.trim())}
                className="rounded-lg bg-orange-700 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {saving ? '변경 중...' : '코드 저장'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
