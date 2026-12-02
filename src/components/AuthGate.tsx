import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, RefreshCw, ShieldCheck, User, UserPlus } from 'lucide-react';
import { generateAnonymousAlias } from '../lib/aliases';
import {
  loginStudentAccount,
  loginTeacherCode,
  registerStudentAccount,
  setupInitialCodes,
} from '../lib/apiClient';
import type { AuthStatusInfo, SessionUser } from '../types/counsel';

interface AuthGateProps {
  authStatus: AuthStatusInfo;
  onAuthenticated: (user: SessionUser) => void;
  onSetupComplete: () => Promise<void>;
  onOpenSql: () => void;
}

type AuthTab = 'student-login' | 'student-register' | 'teacher-login';

export function AuthGate({
  authStatus,
  onAuthenticated,
  onSetupComplete,
  onOpenSql,
}: AuthGateProps) {
  const [tab, setTab] = useState<AuthTab>('student-login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [classCode, setClassCode] = useState('');
  const [teacherCode, setTeacherCode] = useState('');
  const [alias, setAlias] = useState(() => generateAnonymousAlias());
  const [showPassword, setShowPassword] = useState(false);

  const [setupTeacherCode, setSetupTeacherCode] = useState('');
  const [setupStudentCode, setSetupStudentCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await setupInitialCodes(setupTeacherCode, setupStudentCode);
      await onSetupComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : '초기 코드 설정에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await loginStudentAccount({ username, password, alias });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleStudentRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('비밀번호 확인이 일치하지 않습니다.');
      return;
    }
    setLoading(true);
    try {
      const session = await registerStudentAccount({
        classCode,
        username,
        password,
        alias,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : '회원가입에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleTeacherLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await loginTeacherCode(teacherCode);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : '교사용 코드 확인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-16">
      <div className="grid gap-8 lg:grid-cols-12 lg:items-stretch">
        <section className="lg:col-span-6 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-8">
          <div>
            <p className="text-xs font-medium text-orange-800">
              중학교 우리반 30명 · 남 13명 · 여 17명
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 leading-snug">
              혼자 담아두기 힘든 고민, 익명으로 편하게 나누세요
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600">
              학생은 본인만의 개인 아이디와 비밀번호로 로그인해 내가 쓴 글과 1:1 비밀 상담을 언제든 이어서 확인할 수 있고, 게시판에는 익명 별명만 표시됩니다.
            </p>
          </div>

          <div className="mt-8 space-y-4 border-t border-slate-100 pt-6 text-sm text-slate-600">
            <div className="flex items-start gap-3">
              <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-orange-700" aria-hidden="true" />
              <div>
                <p className="font-medium text-slate-900">학생 개인 계정 + 우리반 가입 코드</p>
                <p className="mt-0.5 text-slate-500">
                  처음 한 번 우리반 가입 코드로 내 계정을 만들면, 다음부터는 내 아이디·비밀번호로 바로 입장합니다.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-orange-700" aria-hidden="true" />
              <div>
                <p className="font-medium text-slate-900">계정과 익명 글의 완전한 분리</p>
                <p className="mt-0.5 text-slate-500">
                  로그인 아이디와 게시판 익명 글은 서로 연결되어 노출되지 않으며, 선생님도 글쓴이가 누구인지 알 수 없습니다.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onOpenSql}
              className="text-sm font-medium text-orange-800 hover:text-orange-900 underline underline-offset-4 cursor-pointer"
            >
              Supabase SQL Editor 테이블 생성 스크립트 보기
            </button>
          </div>
        </section>

        <section className="lg:col-span-6 flex flex-col justify-center rounded-xl border border-slate-200 bg-white p-8">
          {authStatus.needsSetup ? (
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                최초 우리반 입장 코드 설정
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                선생님께서 먼저 교사용 로그인 코드와 학생 회원가입용 반 코드를 정해주세요.
              </p>

              <form onSubmit={handleSetupSubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="setup-teacher-code"
                    className="block text-sm font-medium text-slate-700"
                  >
                    교사용 로그인 코드 (담임 선생님 전용)
                  </label>
                  <input
                    id="setup-teacher-code"
                    type="password"
                    required
                    minLength={4}
                    maxLength={32}
                    value={setupTeacherCode}
                    onChange={(e) => setSetupTeacherCode(e.target.value)}
                    placeholder="4자 이상 입력 (예: tech2026)"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="setup-student-code"
                    className="block text-sm font-medium text-slate-700"
                  >
                    학생 회원가입용 반 코드 (외부인 가입 방지용)
                  </label>
                  <input
                    id="setup-student-code"
                    type="text"
                    required
                    minLength={4}
                    maxLength={32}
                    value={setupStudentCode}
                    onChange={(e) => setSetupStudentCode(e.target.value)}
                    placeholder="4자 이상 입력 (예: class205)"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                  />
                </div>

                {error && (
                  <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {loading ? '저장하는 중...' : '입장 코드 설정 완료'}
                </button>
              </form>
            </div>
          ) : (
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                상담소 입장하기
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                학생은 개인 계정으로 로그인하거나 가입하고, 선생님은 교사용 코드로 입장하세요.
              </p>

              <div
                role="tablist"
                aria-label="입장 방식"
                className="mt-5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'student-login'}
                  onClick={() => switchTab('student-login')}
                  className={`rounded-md py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    tab === 'student-login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  학생 로그인
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'student-register'}
                  onClick={() => switchTab('student-register')}
                  className={`rounded-md py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    tab === 'student-register'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  학생 회원가입
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'teacher-login'}
                  onClick={() => switchTab('teacher-login')}
                  className={`rounded-md py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    tab === 'teacher-login'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  선생님 입장
                </button>
              </div>

              {tab === 'student-login' && (
                <form onSubmit={handleStudentLogin} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="login-username"
                      className="block text-sm font-medium text-slate-700"
                    >
                      개인 아이디
                    </label>
                    <div className="relative mt-1.5">
                      <User
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="login-username"
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="가입한 아이디 입력"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-medium text-slate-700"
                    >
                      비밀번호
                    </label>
                    <div className="relative mt-1.5">
                      <Lock
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="비밀번호 입력"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="login-alias"
                        className="block text-sm font-medium text-slate-700"
                      >
                        게시판에서 쓸 익명 별명
                      </label>
                      <button
                        type="button"
                        onClick={() => setAlias(generateAnonymousAlias())}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-800 hover:text-orange-900 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        다른 별명 뽑기
                      </button>
                    </div>
                    <input
                      id="login-alias"
                      type="text"
                      required
                      maxLength={24}
                      value={alias}
                      onChange={(e) => setAlias(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {loading ? '로그인 중...' : '개인 계정으로 익명 입장'}
                  </button>

                  <p className="text-center text-xs text-slate-500">
                    아직 계정이 없나요?{' '}
                    <button
                      type="button"
                      onClick={() => switchTab('student-register')}
                      className="font-semibold text-orange-800 hover:underline cursor-pointer"
                    >
                      학생 회원가입 하기
                    </button>
                  </p>
                </form>
              )}

              {tab === 'student-register' && (
                <form onSubmit={handleStudentRegister} className="mt-5 space-y-3.5">
                  <div>
                    <label
                      htmlFor="reg-class-code"
                      className="block text-sm font-medium text-slate-700"
                    >
                      우리반 가입 코드 (선생님께 안내받은 코드)
                    </label>
                    <input
                      id="reg-class-code"
                      type="text"
                      required
                      value={classCode}
                      onChange={(e) => setClassCode(e.target.value)}
                      placeholder="우리반 가입 코드를 입력하세요"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-username"
                      className="block text-sm font-medium text-slate-700"
                    >
                      새 개인 아이디 (2~20자, 공백 없이)
                    </label>
                    <input
                      id="reg-username"
                      type="text"
                      required
                      minLength={2}
                      maxLength={20}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="예: 20514 또는 myname"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="reg-password"
                        className="block text-sm font-medium text-slate-700"
                      >
                        비밀번호 (6자 이상)
                      </label>
                      <input
                        id="reg-password"
                        type="password"
                        required
                        minLength={6}
                        maxLength={64}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="6자 이상 입력"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-password-confirm"
                        className="block text-sm font-medium text-slate-700"
                      >
                        비밀번호 확인
                      </label>
                      <input
                        id="reg-password-confirm"
                        type="password"
                        required
                        minLength={6}
                        maxLength={64}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="다시 한 번 입력"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="reg-alias"
                        className="block text-sm font-medium text-slate-700"
                      >
                        기본 익명 별명
                      </label>
                      <button
                        type="button"
                        onClick={() => setAlias(generateAnonymousAlias())}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-800 hover:text-orange-900 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        다른 별명 뽑기
                      </button>
                    </div>
                    <input
                      id="reg-alias"
                      type="text"
                      required
                      maxLength={24}
                      value={alias}
                      onChange={(e) => setAlias(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {loading ? '계정 생성 중...' : '개인 계정 만들고 입장'}
                  </button>
                </form>
              )}

              {tab === 'teacher-login' && (
                <form onSubmit={handleTeacherLogin} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="teacher-code"
                      className="block text-sm font-medium text-slate-700"
                    >
                      교사용 입장 코드
                    </label>
                    <div className="relative mt-1.5">
                      <KeyRound
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="teacher-code"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={teacherCode}
                        onChange={(e) => setTeacherCode(e.target.value)}
                        placeholder="교사용 코드를 입력하세요"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? '코드 숨기기' : '코드 보기'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-orange-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {loading ? '인증 확인 중...' : '담임 선생님으로 입장'}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
