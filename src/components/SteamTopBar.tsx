import { Printer } from 'lucide-react';

interface SteamTopBarProps {
  onPrint: () => void;
}

export function SteamTopBar({ onPrint }: SteamTopBarProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-[#BFDBFE] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <a
          href="#top"
          className="font-sans text-base font-bold tracking-tight text-[#1E3A8A] whitespace-nowrap shrink-0"
        >
          STEAM 공기질 탐구
        </a>

        <nav
          aria-label="활동지 단계 이동"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <a
            href="#step-01"
            className="hover:text-[#1D6FE2] transition-colors whitespace-nowrap shrink-0"
          >
            01 문제 발견
          </a>
          <a
            href="#step-02"
            className="hover:text-[#1D6FE2] transition-colors whitespace-nowrap shrink-0"
          >
            02 PMI
          </a>
          <a
            href="#step-03"
            className="hover:text-[#1D6FE2] transition-colors whitespace-nowrap shrink-0"
          >
            03 질문·역할
          </a>
          <a
            href="#step-04"
            className="hover:text-[#1D6FE2] transition-colors whitespace-nowrap shrink-0"
          >
            04 한 줄 성찰
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D6FE2] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1558B8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D6FE2]/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            활동지 인쇄 · PDF
          </button>
        </div>
      </div>
    </header>
  );
}
