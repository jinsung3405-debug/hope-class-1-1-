import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, RotateCcw, Sparkles, Trash2, Upload } from 'lucide-react';
import { LESSON_STAGES } from '../types/steam';

interface ClassroomTimerBarProps {
  completedSteps: number;
  lastSavedText: string;
  onFillExample: () => void;
  onResetAll: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

export function ClassroomTimerBar({
  completedSteps,
  lastSavedText,
  onFillExample,
  onResetAll,
  onExportJson,
  onImportJson,
}: ClassroomTimerBarProps) {
  const [stageIndex, setStageIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(LESSON_STAGES[0].minutes * 60);
  const [running, setRunning] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const handleSelectStage = (idx: number) => {
    setRunning(false);
    setStageIndex(idx);
    setSecondsLeft(LESSON_STAGES[idx].minutes * 60);
  };

  const handleResetTimer = () => {
    setRunning(false);
    setSecondsLeft(LESSON_STAGES[stageIndex].minutes * 60);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const currentStage = LESSON_STAGES[stageIndex];

  return (
    <div className="no-print mx-auto max-w-4xl px-4 pt-6 sm:px-6">
      <div className="rounded-xl border border-[#93C5FD] bg-white px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#1E3A8A] whitespace-nowrap">
                수업 타이머
              </span>
              <span className="font-mono text-base font-semibold text-[#1D6FE2] tabular-nums">
                {mm}:{ss}
              </span>
            </div>

            <div
              role="tablist"
              aria-label="45분 수업 단계"
              className="flex flex-wrap items-center gap-1 rounded-lg bg-[#EBF4FF] p-1"
            >
              {LESSON_STAGES.map((stage, idx) => (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={stageIndex === idx}
                  onClick={() => handleSelectStage(idx)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    stageIndex === idx
                      ? 'bg-[#1D6FE2] text-white'
                      : 'text-slate-700 hover:text-[#1D6FE2]'
                  }`}
                >
                  {stage.label} {stage.minutes}분
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRunning((v) => !v)}
                aria-label={running ? `${currentStage.label} 타이머 일시정지` : `${currentStage.label} 타이머 시작`}
                className="inline-flex items-center gap-1 rounded-md border border-[#93C5FD] bg-white px-2.5 py-1 text-xs font-semibold text-[#1D6FE2] hover:bg-[#EBF4FF] transition-colors whitespace-nowrap cursor-pointer"
              >
                {running ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    정지
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    시작
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleResetTimer}
                aria-label="타이머 초기화"
                className="inline-flex items-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 tabular-nums whitespace-nowrap mr-1">
              작성 진행 {completedSteps}/4 · {lastSavedText}
            </span>

            <button
              type="button"
              onClick={onFillExample}
              className="inline-flex items-center gap-1 rounded-md bg-[#FEF08A] px-2.5 py-1.5 font-semibold text-slate-900 hover:bg-[#FDE047] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              예시 채우기
            </button>

            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1 rounded-md border border-[#93C5FD] bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-[#EBF4FF] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              파일 저장
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md border border-[#93C5FD] bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-[#EBF4FF] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              불러오기
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportJson(f);
                e.currentTarget.value = '';
              }}
            />

            {confirmReset ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                  }}
                  className="rounded-md bg-red-600 px-2.5 py-1.5 font-semibold text-white hover:bg-red-700 whitespace-nowrap cursor-pointer"
                >
                  정말 비우기
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-md border border-slate-200 px-2 py-1.5 text-slate-600 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  취소
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-600 hover:border-red-300 hover:text-red-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                비우기
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
