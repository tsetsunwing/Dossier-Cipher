import React from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import { Difficulty, HistoryRecord } from '../types/game';

interface HistoryViewProps {
  records: HistoryRecord[];
  onReplay: (seed: string, difficulty: Difficulty) => void;
  onClear: () => void;
  onClose: () => void;
}

const DIFF_LABEL: Record<Difficulty, string> = {
  tutorial: '教學案',
  easy: '簡單',
  normal: '普通',
  hard: '困難',
};

export const HistoryView: React.FC<HistoryViewProps> = ({
  records,
  onReplay,
  onClear,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 animate-fade-up"
      role="dialog"
      aria-modal="true"
      aria-label="結案紀錄"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[680px] max-h-[85vh] bg-[#131922] border border-[#2B3646] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-5 py-4 border-b border-[#253040] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-serif-tc text-lg font-bold text-[#F4EFE6]">結案紀錄</h2>
            <p className="text-[12px] text-[#9AA8BA] mt-0.5">
              本地保存最近 30 宗案件，可按編號重玩。
            </p>
          </div>
          <div className="flex items-center gap-2">
            {records.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="h-9 px-3 text-[12px] text-[#9AA8BA] hover:text-[#E07A7A] border border-[#2B3646] flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                清空
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center text-[#9AA8BA] hover:text-[#F4EFE6] border border-[#2B3646]"
              aria-label="關閉"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5">
          {records.length === 0 ? (
            <p className="text-center py-10 text-[13.5px] text-[#8C9BB0]">
              暫時未有結案紀錄。
            </p>
          ) : (
            <div className="space-y-2.5">
              {records.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 bg-[#0F151D] border border-[#253040] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-mono-tabular text-[#9AA8BA]">
                      <span className="text-[#F4EFE6] font-semibold">{r.caseCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{r.backgroundName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{DIFF_LABEL[r.difficulty]}</span>
                      <span aria-hidden="true">·</span>
                      <span>編號 {r.seed}</span>
                    </div>
                    <p className="text-[12.5px] text-[#DCE4EE]">
                      {r.trickLabel} —{' '}
                      <span className={r.outcome === 'solved' ? 'text-[#8CC6A0]' : 'text-[#E07A7A]'}>
                        {r.outcome === 'solved' ? '破案成功' : '調查中止'}（評級 {r.grade}）
                      </span>
                    </p>
                    <p className="text-[11px] font-mono-tabular text-[#7D8DA3]">{r.closedAt}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onReplay(r.seed, r.difficulty)}
                    className="h-8 px-3 bg-[#1E2733] hover:bg-[#283445] border border-[#3B4C62] text-[#F4EFE6] text-[12px] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    重玩
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
