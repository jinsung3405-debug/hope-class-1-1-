import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { fetchCurrentMonthlyCounselForm } from '../lib/apiClient';
import {
  formatMonthLabel,
  getCurrentMonthKey,
  shiftMonthKey,
  validateAndNormalizeGoogleFormUrl,
} from '../lib/googleForms';
import type { MonthlyCounselForm, SessionUser } from '../types/counsel';

interface NoteCounselViewProps {
  user: SessionUser;
}

export function NoteCounselView({ user }: NoteCounselViewProps) {
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentMonthKey());
  const [form, setForm] = useState<MonthlyCounselForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEmbed, setShowEmbed] = useState(true);

  const loadForm = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCurrentMonthlyCounselForm(user, selectedMonth);
      setForm(res.form);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '이달의 쪽지상담 양식을 불러오지 못했습니다.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, selectedMonth]);

  useEffect(() => {
    void loadForm();
  }, [loadForm]);

  const validatedUrl = useMemo(() => {
    if (!form?.form_url) return null;
    const result = validateAndNormalizeGoogleFormUrl(form.form_url);
    return result.valid ? result : null;
  }, [form]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <section className="rounded-xl border border-stone-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-4 border-b border-stone-100 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-orange-700">
              Mind-LINK-App · 월간 구글 폼즈 쪽지상담
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-stone-900">
              {formatMonthLabel(selectedMonth)} 쪽지상담 참여하기
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
              매월 담임 선생님이 열어주시는 구글 폼즈 쪽지상담을 작성해 주세요. 응답 내용은{' '}
              <strong className="font-semibold text-stone-900">담임 선생님만</strong> 확인하며,
              우리반 교우 관계 이해와 도움 지원에만 안전하게 활용됩니다.
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              aria-label="이전 달 보기"
              className="rounded-lg border border-stone-200 bg-white p-2 text-stone-600 hover:bg-stone-50 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <label className="relative inline-flex items-center">
              <span className="sr-only">상담 월 선택</span>
              <Calendar
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-orange-700"
                aria-hidden="true"
              />
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                className="rounded-lg border border-stone-200 bg-stone-50 py-1.5 pl-8 pr-2.5 text-xs font-semibold text-stone-900 focus:border-orange-600 focus:bg-white focus:outline-none tabular-nums"
              />
            </label>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              aria-label="다음 달 보기"
              className="rounded-lg border border-stone-200 bg-white p-2 text-stone-600 hover:bg-stone-50 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void loadForm()}
              aria-label="새로고침"
              className="rounded-lg border border-stone-200 bg-white p-2 text-stone-600 hover:bg-stone-50 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-orange-200 bg-orange-50/70 px-4 py-3 text-xs text-orange-950">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-orange-700" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong>비밀 보장 안내:</strong> 내가 적은 친구 이름과 고민 이야기는 다른 친구들에게 절대 공개되지 않습니다.
            관계망 지도 역시 담임 선생님 화면에서만 열람됩니다.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            {error}
          </p>
        )}

        {loading ? (
          <div className="mt-6 rounded-lg border border-stone-100 bg-stone-50 py-14 text-center text-xs text-stone-500">
            이달의 쪽지상담 구글 폼즈 링크를 불러오는 중...
          </div>
        ) : !form || !validatedUrl ? (
          <div className="mt-6 rounded-xl border border-stone-200 bg-stone-50/80 px-6 py-14 text-center">
            <FileSpreadsheet className="mx-auto h-8 w-8 text-orange-600/70" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-bold text-stone-900">
              {formatMonthLabel(selectedMonth)} 쪽지상담 구글 폼즈가 아직 등록되지 않았어요
            </h2>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-stone-600">
              담임 선생님께서 이달의 구글 폼즈 설문 링크를 등록하시면 이곳에 바로 참여 화면과 버튼이 나타납니다.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="flex flex-col gap-4 rounded-xl border border-stone-200 bg-stone-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-stone-900">
                  {form.title || `${formatMonthLabel(selectedMonth)} 월간 쪽지상담`}
                </h2>
                {form.description && (
                  <p className="text-xs leading-relaxed text-stone-600 whitespace-pre-wrap">
                    {form.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {validatedUrl.embedUrl && (
                  <button
                    type="button"
                    onClick={() => setShowEmbed((v) => !v)}
                    className="rounded-lg border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 whitespace-nowrap cursor-pointer"
                  >
                    {showEmbed ? '화면 내 설문 접기' : '화면 안에서 바로 작성'}
                  </button>
                )}
                <a
                  href={validatedUrl.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-orange-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-orange-800 transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  구글 폼즈 새 창에서 열기
                </a>
              </div>
            </div>

            {validatedUrl.embedUrl && showEmbed && (
              <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
                <iframe
                  src={validatedUrl.embedUrl}
                  title={form.title || `${formatMonthLabel(selectedMonth)} 쪽지상담`}
                  className="h-[680px] w-full border-0"
                  loading="lazy"
                />
              </div>
            )}

            {!validatedUrl.embedUrl && (
              <p className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-600">
                단축 링크(<code className="font-mono">forms.gle</code>)로 등록되어 있어, 위의{' '}
                <strong>「구글 폼즈 새 창에서 열기」</strong> 버튼을 눌러 설문을 작성해 주세요.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
