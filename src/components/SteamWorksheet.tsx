import { Check, Plus } from 'lucide-react';
import {
  MEASUREMENT_CONDITIONS,
  SCHOOL_SPACES,
  TEAM_ROLE_COLUMNS,
  type MeasurementCondition,
  type SchoolSpace,
  type SteamWorksheetData,
  type TeamRoleKey,
} from '../types/steam';

interface SteamWorksheetProps {
  data: SteamWorksheetData;
  onChange: (next: SteamWorksheetData) => void;
}

export function SteamWorksheet({ data, onChange }: SteamWorksheetProps) {
  const toggleSpace = (space: SchoolSpace) => {
    const exists = data.selectedSpaces.includes(space);
    const nextSpaces = exists
      ? data.selectedSpaces.filter((s) => s !== space)
      : [...data.selectedSpaces, space];
    onChange({ ...data, selectedSpaces: nextSpaces });
  };

  const toggleCondition = (cond: MeasurementCondition) => {
    const exists = data.recordConditions.includes(cond);
    const nextConditions = exists
      ? data.recordConditions.filter((c) => c !== cond)
      : [...data.recordConditions, cond];
    onChange({ ...data, recordConditions: nextConditions });
  };

  const updatePmiItem = (
    field: 'pmiPlus' | 'pmiMinus' | 'pmiInteresting',
    index: number,
    value: string
  ) => {
    const next = [...data[field]];
    next[index] = value;
    onChange({ ...data, [field]: next });
  };

  const addPmiRow = (field: 'pmiPlus' | 'pmiMinus' | 'pmiInteresting') => {
    if (data[field].length >= 6) return;
    onChange({ ...data, [field]: [...data[field], ''] });
  };

  const updateRole = (key: TeamRoleKey, value: string) => {
    onChange({
      ...data,
      roles: {
        ...data.roles,
        [key]: value,
      },
    });
  };

  const assembledQuestion =
    data.questionPlace.trim() && data.questionCondition.trim() && data.questionTarget.trim()
      ? `우리 팀은 ${data.questionPlace.trim()}에서 ${data.questionCondition.trim()}에 따라 ${data.questionTarget.trim()}이/가 어떻게 달라지는지 알아보고 싶다.`
      : '';

  return (
    <article
      id="top"
      className="worksheet-paper mx-auto max-w-4xl rounded-xl border-[1.5px] border-[#93C5FD] bg-white p-5 sm:p-8 space-y-6"
    >
      {/* 상단 활동지 헤더 */}
      <header className="space-y-4">
        <div className="text-center space-y-2">
          <div className="inline-block border-[2.5px] border-[#7C3AED] bg-white px-5 py-2 sm:px-7 sm:py-2.5">
            <h1 className="font-display text-2xl sm:text-4xl tracking-tight text-slate-900">
              우리 학교 공기질 탐구팀 출동!
            </h1>
          </div>
          <p className="text-base sm:text-lg font-bold tracking-tight text-[#1D6FE2]">
            STEAM 1차시 <span aria-hidden="true">|</span> 문제 발견과 탐구 준비
          </p>
        </div>

        {/* 학년/반 · 이름 · 팀 이름 입력 줄 */}
        <div className="grid gap-3 sm:grid-cols-3 pt-1">
          <label className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <span className="shrink-0 whitespace-nowrap">학년/반</span>
            <input
              type="text"
              value={data.gradeClass}
              onChange={(e) => onChange({ ...data, gradeClass: e.target.value })}
              placeholder="예: 2학년 3반"
              className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1D6FE2] focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/20"
            />
          </label>

          <label className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <span className="shrink-0 whitespace-nowrap">이름</span>
            <input
              type="text"
              value={data.studentName}
              onChange={(e) => onChange({ ...data, studentName: e.target.value })}
              placeholder="이름 입력"
              className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1D6FE2] focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/20"
            />
          </label>

          <label className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <span className="shrink-0 whitespace-nowrap">팀 이름</span>
            <input
              type="text"
              value={data.teamName}
              onChange={(e) => onChange({ ...data, teamName: e.target.value })}
              placeholder="예: 맑은숨 탐구팀"
              className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#1D6FE2] focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/20"
            />
          </label>
        </div>

        {/* 목표 · 진행 시간 파란 라벨 바 */}
        <div className="space-y-2 text-sm">
          <div className="flex flex-col sm:flex-row sm:items-stretch gap-2">
            <div className="flex items-center justify-center rounded-lg bg-[#1D6FE2] px-4 py-1.5 text-xs font-bold text-white sm:w-24 shrink-0 whitespace-nowrap">
              목표
            </div>
            <div className="flex-1 rounded-lg border border-[#93C5FD] bg-[#F8FBFF] px-3.5 py-2 font-medium text-slate-800">
              학교 공기질에 관한 궁금증을 구체적인 탐구 질문으로 만들 수 있다.
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-stretch gap-2">
            <div className="flex items-center justify-center rounded-lg bg-[#1D6FE2] px-4 py-1.5 text-xs font-bold text-white sm:w-24 shrink-0 whitespace-nowrap">
              진행 시간
            </div>
            <div className="flex-1 rounded-lg border border-[#93C5FD] bg-[#F8FBFF] px-3.5 py-2 font-medium text-slate-800 tabular-nums">
              45분 진행: 영상 5분 → 문제 발견 10분 → PMI 10분 → 질문·역할 15분 → 성찰 5분
            </div>
          </div>
        </div>
      </header>

      {/* 01 단계 카드 */}
      <section
        id="step-01"
        aria-labelledby="step-01-title"
        className="scroll-mt-20 rounded-xl border-[1.5px] border-[#93C5FD] bg-white p-4 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#1D6FE2] font-mono text-sm font-bold text-white tabular-nums">
            01
          </span>
          <h2 id="step-01-title" className="text-lg sm:text-xl font-bold text-slate-900">
            영상 속 히어로처럼, 문제 발견하기
          </h2>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          희망 어벤져스 영상을 보고, 공기질이 궁금한 학교 공간 한 곳을 골라 보자.
        </p>

        {/* 체크박스 선택지 */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-6">
          {SCHOOL_SPACES.map((space) => {
            const checked = data.selectedSpaces.includes(space);
            return (
              <button
                key={space}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggleSpace(space)}
                className={`min-h-[42px] flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  checked
                    ? 'border-[#1D6FE2] bg-[#EBF4FF] text-[#1E3A8A]'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#93C5FD] hover:bg-[#F8FBFF]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    checked
                      ? 'border-[#1D6FE2] bg-[#1D6FE2] text-white'
                      : 'border-[#60A5FA] bg-white'
                  }`}
                >
                  {checked && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <span>{space}</span>
              </button>
            );
          })}
        </div>

        {data.selectedSpaces.includes('기타') && (
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              기타 공간 직접 쓰기
            </label>
            <input
              type="text"
              value={data.otherSpaceText}
              onChange={(e) => onChange({ ...data, otherSpaceText: e.target.value })}
              placeholder="예: 과학실, 도서관, 미술실 등"
              className="min-h-[40px] w-full sm:max-w-xs rounded-md border border-[#93C5FD] bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D6FE2] focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/20"
            />
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="space-reason" className="inline-block bg-[#FEF08A] px-2.5 py-1 text-sm font-bold text-slate-900">
            내가 고른 곳이 궁금한 이유는?
          </label>
          <div className="rounded-lg border border-slate-300 bg-white p-3 focus-within:border-[#1D6FE2] focus-within:ring-2 focus-within:ring-[#1D6FE2]/20">
            <textarea
              id="space-reason"
              rows={3}
              value={data.spaceReason}
              onChange={(e) => onChange({ ...data, spaceReason: e.target.value })}
              placeholder="그 공간에서 언제 공기가 답답하거나 먼지가 많다고 느꼈는지 구체적으로 적어 보세요."
              className="w-full resize-y bg-transparent text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <div className="mt-2 flex justify-end">
              <span className="bg-[#FEF08A] px-2.5 py-0.5 text-xs font-bold text-slate-900">
                예상과 실제 측정 결과는 구분해서 적자.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 02 단계 카드: 3열 PMI 표 */}
      <section
        id="step-02"
        aria-labelledby="step-02-title"
        className="scroll-mt-20 rounded-xl border-[1.5px] border-[#93C5FD] bg-white p-4 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#1D6FE2] font-mono text-sm font-bold text-white tabular-nums">
            02
          </span>
          <h2 id="step-02-title" className="text-lg sm:text-xl font-bold text-slate-900">
            PMI로 생각 넓히기
          </h2>
        </div>

        <div className="overflow-hidden rounded-lg border border-[#93C5FD]">
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#93C5FD]">
            {/* P 좋은 점 */}
            <div className="flex flex-col">
              <div className="border-b border-[#93C5FD] bg-[#EBF4FF] px-3.5 py-2.5 text-center">
                <p className="text-sm font-bold text-slate-900">P 좋은 점</p>
                <p className="mt-0.5 text-xs text-slate-600">이 문제를 알아보면 좋은 점</p>
              </div>
              <div className="flex-1 p-3 space-y-2 bg-white">
                {data.pmiPlus.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-2 border-b border-slate-200 pb-1">
                    <input
                      type="text"
                      aria-label={`P 좋은 점 ${idx + 1}`}
                      value={val}
                      onChange={(e) => updatePmiItem('pmiPlus', idx, e.target.value)}
                      placeholder={`좋은 점 ${idx + 1}`}
                      className="min-h-[36px] w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                ))}
                {data.pmiPlus.length < 6 && (
                  <button
                    type="button"
                    onClick={() => addPmiRow('pmiPlus')}
                    className="no-print inline-flex items-center gap-1 pt-1 text-xs font-medium text-[#1D6FE2] hover:text-[#1558B8] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    줄 추가
                  </button>
                )}
              </div>
            </div>

            {/* M 걱정되는 점 */}
            <div className="flex flex-col">
              <div className="border-b border-[#93C5FD] bg-[#EBF4FF] px-3.5 py-2.5 text-center">
                <p className="text-sm font-bold text-slate-900">M 걱정되는 점</p>
                <p className="mt-0.5 text-xs text-slate-600">미세먼지로 생길 수 있는 불편</p>
              </div>
              <div className="flex-1 p-3 space-y-2 bg-white">
                {data.pmiMinus.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-2 border-b border-slate-200 pb-1">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 bg-[#1E3A8A]"
                    />
                    <input
                      type="text"
                      aria-label={`M 걱정되는 점 ${idx + 1}`}
                      value={val}
                      onChange={(e) => updatePmiItem('pmiMinus', idx, e.target.value)}
                      placeholder={`걱정되는 점 ${idx + 1}`}
                      className="min-h-[36px] w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                ))}
                {data.pmiMinus.length < 6 && (
                  <button
                    type="button"
                    onClick={() => addPmiRow('pmiMinus')}
                    className="no-print inline-flex items-center gap-1 pt-1 text-xs font-medium text-[#1D6FE2] hover:text-[#1558B8] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    줄 추가
                  </button>
                )}
              </div>
            </div>

            {/* I 궁금한 점 */}
            <div className="flex flex-col">
              <div className="border-b border-[#93C5FD] bg-[#EBF4FF] px-3.5 py-2.5 text-center">
                <p className="text-sm font-bold text-slate-900">I 궁금한 점</p>
                <p className="mt-0.5 text-xs text-slate-600">직접 확인해 보고 싶은 것</p>
              </div>
              <div className="flex-1 p-3 space-y-2 bg-white">
                {data.pmiInteresting.map((val, idx) => (
                  <div key={idx} className="flex items-center gap-2 border-b border-slate-200 pb-1">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 bg-[#1E3A8A]"
                    />
                    <input
                      type="text"
                      aria-label={`I 궁금한 점 ${idx + 1}`}
                      value={val}
                      onChange={(e) => updatePmiItem('pmiInteresting', idx, e.target.value)}
                      placeholder={`궁금한 점 ${idx + 1}`}
                      className="min-h-[36px] w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                ))}
                {data.pmiInteresting.length < 6 && (
                  <button
                    type="button"
                    onClick={() => addPmiRow('pmiInteresting')}
                    className="no-print inline-flex items-center gap-1 pt-1 text-xs font-medium text-[#1D6FE2] hover:text-[#1558B8] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    줄 추가
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 03 단계 카드: 우리 팀의 질문과 역할 정하기 */}
      <section
        id="step-03"
        aria-labelledby="step-03-title"
        className="scroll-mt-20 rounded-xl border-[1.5px] border-[#93C5FD] bg-white p-4 sm:p-6 space-y-5"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#1D6FE2] font-mono text-sm font-bold text-white tabular-nums">
              03
            </span>
            <h2 id="step-03-title" className="text-lg sm:text-xl font-bold text-slate-900">
              우리 팀의 질문과 역할 정하기
            </h2>
          </div>
          <p className="inline-block bg-[#EBF4FF] border border-[#93C5FD] rounded-md px-3 py-1 text-xs font-semibold text-[#1E3A8A]">
            예시: 체육관의 운동 전과 후에 미세먼지 측정값은 어떻게 달라질까?
          </p>
        </div>

        {/* 노란 형광펜 빈칸 채우기 문장 */}
        <div className="rounded-lg border border-slate-200 bg-[#F8FBFF] p-4 leading-loose text-base font-bold text-slate-900">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5">
            <span>우리 팀은</span>
            <input
              type="text"
              aria-label="탐구 장소"
              value={data.questionPlace}
              onChange={(e) => onChange({ ...data, questionPlace: e.target.value })}
              placeholder="예: 학교 체육관"
              className="min-h-[40px] w-44 sm:w-52 rounded border-b-2 border-[#1D6FE2] bg-[#FEF08A] px-3 py-1 text-sm sm:text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/30"
            />
            <span>에서</span>
            <input
              type="text"
              aria-label="비교 조건이나 상황"
              value={data.questionCondition}
              onChange={(e) => onChange({ ...data, questionCondition: e.target.value })}
              placeholder="예: 운동 전과 후"
              className="min-h-[40px] w-48 sm:w-56 rounded border-b-2 border-[#1D6FE2] bg-[#FEF08A] px-3 py-1 text-sm sm:text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/30"
            />
            <span>에 따라</span>
            <input
              type="text"
              aria-label="측정 대상"
              value={data.questionTarget}
              onChange={(e) => onChange({ ...data, questionTarget: e.target.value })}
              placeholder="예: 미세먼지 농도"
              className="min-h-[40px] w-56 sm:w-72 rounded border-b-2 border-[#1D6FE2] bg-[#FEF08A] px-3 py-1 text-sm sm:text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/30"
            />
            <span>이/가 어떻게 달라지는지 알아보고 싶다.</span>
          </div>

          {assembledQuestion && (
            <p className="mt-3 border-t border-[#BFDBFE] pt-2.5 text-sm font-semibold text-[#1D6FE2]">
              완성된 탐구 질문: {assembledQuestion}
            </p>
          )}
        </div>

        {/* 기록 항목 + 5열 팀 역할 분담표 */}
        <div className="overflow-hidden rounded-lg border border-[#93C5FD]">
          {/* 기록 항목 (측정 조건) 행 */}
          <div className="grid grid-cols-1 md:grid-cols-12 border-b border-[#93C5FD]">
            <div className="md:col-span-3 flex flex-col justify-center bg-[#EBF4FF] px-3.5 py-3 text-center border-b md:border-b-0 md:border-r border-[#93C5FD]">
              <span className="text-sm font-bold text-slate-900">기록 항목</span>
              <span className="text-xs font-medium text-slate-600">(측정 조건)</span>
            </div>
            <div className="md:col-span-9 grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-white">
              {MEASUREMENT_CONDITIONS.map((cond) => {
                const checked = data.recordConditions.includes(cond);
                return (
                  <button
                    key={cond}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleCondition(cond)}
                    className={`min-h-[40px] flex items-center justify-center gap-2 rounded-md border px-2.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      checked
                        ? 'border-[#1D6FE2] bg-[#EBF4FF] text-[#1E3A8A]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-[#93C5FD]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? 'border-[#1D6FE2] bg-[#1D6FE2] text-white'
                          : 'border-[#60A5FA] bg-white'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <span>{cond}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5열 역할 정하기 (이름 쓰기) 표 */}
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-3 flex flex-col justify-center bg-[#EBF4FF] px-3.5 py-3 text-center border-b md:border-b-0 md:border-r border-[#93C5FD]">
              <span className="text-sm font-bold text-slate-900">역할 정하기</span>
              <span className="text-xs font-medium text-slate-600">(이름 쓰기)</span>
            </div>
            <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#93C5FD]">
              {TEAM_ROLE_COLUMNS.map((col) => (
                <div key={col.key} className="flex flex-col">
                  <div className="border-b border-[#93C5FD] bg-[#EBF4FF] px-2 py-2 text-center">
                    <p className="text-xs font-bold text-slate-900 whitespace-nowrap">
                      {col.label}
                    </p>
                  </div>
                  <div className="flex-1 bg-white p-2 flex flex-col justify-center">
                    <input
                      type="text"
                      aria-label={`${col.label} 담당 학생 이름`}
                      value={data.roles[col.key]}
                      onChange={(e) => updateRole(col.key, e.target.value)}
                      placeholder="이름 입력"
                      className="min-h-[44px] w-full rounded border border-transparent bg-transparent px-2 py-1.5 text-center text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 hover:border-slate-200 focus:border-[#1D6FE2] focus:bg-[#F8FBFF] focus:outline-none"
                    />
                    <span className="mt-0.5 text-center text-[11px] text-slate-400">
                      {col.hint}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 04 단계 카드: 오늘의 한 줄 성찰 */}
      <section
        id="step-04"
        aria-labelledby="step-04-title"
        className="scroll-mt-20 rounded-xl border-[1.5px] border-[#93C5FD] bg-white p-4 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#1D6FE2] font-mono text-sm font-bold text-white tabular-nums">
            04
          </span>
          <h2 id="step-04-title" className="text-lg sm:text-xl font-bold text-slate-900">
            오늘의 한 줄 성찰
          </h2>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F8FBFF] p-4 leading-loose text-base font-bold text-slate-900">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5">
            <span>처음에는</span>
            <input
              type="text"
              aria-label="처음 생각"
              value={data.reflectionBefore}
              onChange={(e) => onChange({ ...data, reflectionBefore: e.target.value })}
              placeholder="예: 실내 공기는 항상 깨끗할 것"
              className="min-h-[40px] w-56 sm:w-64 rounded border-b-2 border-[#1D6FE2] bg-[#FEF08A] px-3 py-1 text-sm sm:text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/30"
            />
            <span>라고 생각했는데, 이제는</span>
            <input
              type="text"
              aria-label="새로 확인하고 싶은 것"
              value={data.reflectionAfter}
              onChange={(e) => onChange({ ...data, reflectionAfter: e.target.value })}
              placeholder="예: 환기 전후 실제 수치 차이"
              className="min-h-[40px] w-56 sm:w-64 rounded border-b-2 border-[#1D6FE2] bg-[#FEF08A] px-3 py-1 text-sm sm:text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/30"
            />
            <span>을/를 확인해 보고 싶다.</span>
          </div>
        </div>

        <div>
          <label htmlFor="reflection-note" className="sr-only">
            추가 성찰 메모
          </label>
          <textarea
            id="reflection-note"
            rows={2}
            value={data.reflectionNote}
            onChange={(e) => onChange({ ...data, reflectionNote: e.target.value })}
            placeholder="오늘 활동에서 느낀 점이나 다음 차시에 준비할 내용을 한 줄 더 적어 보세요."
            className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#1D6FE2] focus:outline-none focus:ring-2 focus:ring-[#1D6FE2]/20"
          />
        </div>
      </section>

      {/* 하단 학교 동아리 서명 */}
      <footer className="pt-2 text-center">
        <p className="text-sm font-bold tracking-tight text-slate-800">
          무안희망중학교 <span aria-hidden="true">·</span> STEAM 동아리
        </p>
      </footer>
    </article>
  );
}
