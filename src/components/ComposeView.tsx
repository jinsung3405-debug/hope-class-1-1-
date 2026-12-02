import { useState } from 'react';
import { Lock, RefreshCw, Users } from 'lucide-react';
import { generateAnonymousAlias } from '../lib/aliases';
import { createCounsel } from '../lib/apiClient';
import { validateRespectfulText } from '../lib/contentFilter';
import {
  COUNSEL_CATEGORIES,
  type CounselCategory,
  type CounselPost,
  type SessionUser,
} from '../types/counsel';

interface ComposeViewProps {
  user: SessionUser;
  defaultPrivate?: boolean;
  onCreated: (post: CounselPost) => void;
  onCancel: () => void;
}

export function ComposeView({
  user,
  defaultPrivate = false,
  onCreated,
  onCancel,
}: ComposeViewProps) {
  const [studentName, setStudentName] = useState(
    user.role === 'teacher' ? '담임 선생님' : user.alias
  );
  const [category, setCategory] = useState<CounselCategory>(
    defaultPrivate ? '마음·감정' : '친구·교우'
  );
  const [isPrivate, setIsPrivate] = useState(defaultPrivate);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setError('고민 내용을 입력해주세요.');
      return;
    }
    const filterError = validateRespectfulText(content);
    if (filterError) {
      setError(filterError);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const created = await createCounsel(user, {
        student_name: studentName,
        content,
        category,
        is_private_to_teacher: isPrivate,
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : '고민을 등록하지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="border-b border-slate-100 pb-5">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            익명 고민 남기기
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            작성한 글은 익명 별명으로 올라가며, 다른 친구나 특정인의 실명은 적지 않도록 주의해 주세요.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {user.role === 'student' && (
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="compose-alias"
                  className="block text-sm font-medium text-slate-700"
                >
                  표시될 익명 별명 (student_name)
                </label>
                <button
                  type="button"
                  onClick={() => setStudentName(generateAnonymousAlias())}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-800 hover:text-orange-900 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  새 별명 뽑기
                </button>
              </div>
              <input
                id="compose-alias"
                type="text"
                maxLength={30}
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
              />
            </div>
          )}

          <div>
            <span className="block text-sm font-medium text-slate-700">
              고민 주제
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {COUNSEL_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-orange-700 bg-orange-50 text-orange-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {user.role === 'student' && (
            <div>
              <span className="block text-sm font-medium text-slate-700">
                공개 범위
              </span>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={`flex items-start gap-3 rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                    !isPrivate
                      ? 'border-orange-700 bg-orange-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <Users
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      !isPrivate ? 'text-orange-700' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      우리반 모두와 나누기
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      우리반 30명 친구들과 담임 선생님이 익명으로 읽고 따뜻한 답글을 남길 수 있습니다.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  className={`flex items-start gap-3 rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                    isPrivate
                      ? 'border-amber-600 bg-amber-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <Lock
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      isPrivate ? 'text-amber-700' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      선생님께만 1:1 비밀상담
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      다른 친구들은 볼 수 없으며, 작성자 본인과 담임 선생님만 열람하고 답글을 달 수 있습니다.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="compose-content"
                className="block text-sm font-medium text-slate-700"
              >
                고민 내용 (content)
              </label>
              <span className="text-xs text-slate-500 tabular-nums">
                {content.length} / 2,000자
              </span>
            </div>
            <textarea
              id="compose-content"
              rows={6}
              required
              maxLength={2000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="요즘 마음을 무겁게 하는 일이 있다면 편하게 적어보세요. 사소한 고민도 괜찮아요."
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-700/20"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-orange-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? '등록 중...' : '익명으로 고민 올리기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
