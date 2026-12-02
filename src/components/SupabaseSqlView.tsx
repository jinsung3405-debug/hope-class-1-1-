import { useState } from 'react';
import { Check, Copy, Database } from 'lucide-react';
import { connectedSupabaseUrl } from '../lib/supabaseClient';
import {
  ADDITIONAL_FEATURES_SUPABASE_SQL,
  BASIC_COUNCELS_SQL,
  FULL_APP_SUPABASE_SQL,
  SAMPLE_INSERT_SQL,
} from '../lib/supabaseSql';

type SqlTab = 'full' | 'addon' | 'basic' | 'insert';

interface SupabaseSqlViewProps {
  supabaseConfigured: boolean;
}

export function SupabaseSqlView({ supabaseConfigured }: SupabaseSqlViewProps) {
  const [activeTab, setActiveTab] = useState<SqlTab>('full');
  const [copied, setCopied] = useState(false);

  const currentSql =
    activeTab === 'addon'
      ? ADDITIONAL_FEATURES_SUPABASE_SQL
      : activeTab === 'basic'
      ? BASIC_COUNCELS_SQL
      : activeTab === 'insert'
      ? SAMPLE_INSERT_SQL
      : FULL_APP_SUPABASE_SQL;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentSql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium text-orange-800">
              {supabaseConfigured
                ? `현재 상태: Supabase 실연동 활성화됨 (${connectedSupabaseUrl})`
                : '현재 상태: 학급 서버 모드 · Secrets에 새 Supabase URL/Anon Key를 등록하면 실연동됩니다'}
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-bold text-slate-900">
              Supabase SQL Editor 테이블 생성 스크립트
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              요청하신 <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">counsels</code> 테이블과 답글·익명 인증·실시간 톡·투표, 그리고{' '}
              <strong>월간 구글 폼즈 쪽지상담(<code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">monthly_counsel_forms</code>) · 교사 전용 관계망 지도</strong> 정책까지 바로 복사해 실행할 수 있습니다. (기존 프로젝트 업데이트 시 <strong>「추가 기능만 (톡·투표·관계망)」</strong> 탭을 실행해 주세요.)
            </p>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="px-4 py-2.5 font-semibold">컬럼명 (Column)</th>
                <th className="px-4 py-2.5 font-semibold">데이터 타입</th>
                <th className="px-4 py-2.5 font-semibold">설명</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-600">
              <tr>
                <td className="px-4 py-2.5 font-mono font-medium text-slate-900">id</td>
                <td className="px-4 py-2.5 font-mono">bigint (identity PK)</td>
                <td className="px-4 py-2.5">고유번호 (자동 1씩 증가)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-medium text-slate-900">created_at</td>
                <td className="px-4 py-2.5 font-mono">timestamptz</td>
                <td className="px-4 py-2.5">작성시간 (기본값 now())</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-medium text-slate-900">student_name</td>
                <td className="px-4 py-2.5 font-mono">text</td>
                <td className="px-4 py-2.5">학생 익명 별명 (기본값 &apos;익명의 친구&apos;)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-medium text-slate-900">content</td>
                <td className="px-4 py-2.5 font-mono">text</td>
                <td className="px-4 py-2.5">고민 내용</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="SQL 스크립트 종류"
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 overflow-x-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'full'}
              onClick={() => {
                setActiveTab('full');
                setCopied(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'full'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              전체 기능형 (최초 1회)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'addon'}
              onClick={() => {
                setActiveTab('addon');
                setCopied(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'addon'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              추가 기능만 (톡·투표·관계망)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'basic'}
              onClick={() => {
                setActiveTab('basic');
                setCopied(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'basic'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              기본형 (4개 컬럼 + INSERT)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'insert'}
              onClick={() => {
                setActiveTab('insert');
                setCopied(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'insert'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              테스트 INSERT 1건
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange-700 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                복사 완료
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                SQL 복사하기
              </>
            )}
          </button>
        </div>

        <pre className="mt-3 max-h-[460px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
          <code>{currentSql}</code>
        </pre>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-orange-700" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-slate-900">
            새 Supabase 프로젝트 연동 및 기존 연동 교체 순서
          </h2>
        </div>

        <ol className="mt-4 space-y-3 text-sm text-slate-700">
          <li className="flex gap-3">
            <span className="font-mono text-xs font-semibold text-orange-800 pt-0.5 tabular-nums">
              01
            </span>
            <span>
              <strong>기존 연동 지우기 / 새 키 등록:</strong> AI Studio 화면의 <strong>Secrets(환경 변수)</strong> 설정에서 기존 <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">VITE_SUPABASE_URL</code>과 <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">VITE_SUPABASE_ANON_KEY</code>를 삭제하거나, 새 Supabase 프로젝트의 <strong>Project URL</strong>과 <strong>anon public key</strong>로 수정해 주세요. (모바일·학생 공유 주소에도 동일하게 반영됩니다.)
            </span>
          </li>
          <li className="flex gap-3">
            <span className="font-mono text-xs font-semibold text-orange-800 pt-0.5 tabular-nums">
              02
            </span>
            <span>
              새 Supabase 프로젝트 대시보드의 <strong>Authentication &gt; Sign In / Providers</strong>에서 <strong>Anonymous Sign-Ins</strong>를 켜고(교사 코드 로그인용), <strong>Email</strong> 항목의 <strong>Confirm email</strong> 옵션을 꺼서(학생 개인계정 즉시 가입용) 저장합니다.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="font-mono text-xs font-semibold text-orange-800 pt-0.5 tabular-nums">
              03
            </span>
            <span>
              새 프로젝트의 <strong>SQL Editor</strong>에 위 <strong>전체 기능형 (최초 1회)</strong> 스크립트를 붙여넣고, <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">CHANGE_STUDENT_JOIN_CODE</code>와 <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">CHANGE_TEACHER_CODE</code>를 우리반 코드로 바꾼 뒤 <strong>Run</strong>을 누릅니다.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="font-mono text-xs font-semibold text-orange-800 pt-0.5 tabular-nums">
              04
            </span>
            <span>
              앱을 새로고침한 뒤 이 화면 상단에 <strong>새 Project URL</strong>이 표시되면 새 데이터베이스 연동이 완료된 것입니다.
            </span>
          </li>
        </ol>
      </div>
    </div>
  );
}
