import React, { useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { FORENSIC_HANDBOOK, HandbookEntry } from '../engine/handbook';

const CATEGORIES: ('全部' | HandbookEntry['category'])[] = [
  '全部',
  '現場勘察',
  '化驗與比對',
  '問話與矛盾',
  '結案標準',
];

interface HandbookDrawerProps {
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  hideFloatingButton?: boolean;
}

export const HandbookDrawer: React.FC<HandbookDrawerProps> = ({
  open: controlledOpen,
  onOpenChange,
  hideFloatingButton = true,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const [category, setCategory] = useState<'全部' | HandbookEntry['category']>('全部');

  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setInternalOpen(next);
  };

  const items =
    category === '全部'
      ? FORENSIC_HANDBOOK
      : FORENSIC_HANDBOOK.filter((e) => e.category === category);

  return (
    <>
      {!hideFloatingButton && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-4 right-4 z-30 h-10 px-3.5 bg-[#171E28]/95 hover:bg-[#1E2733] border border-[#344256] text-[#EFE6D5] text-[12.5px] font-medium flex items-center gap-2 shadow-lg transition-colors whitespace-nowrap"
          aria-label="開啟鑑識參考書櫃"
        >
          <BookOpen className="w-4 h-4 text-[#C9A063]" />
          <span>參考書櫃</span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex justify-end animate-fade-up"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="鑑識參考書櫃"
        >
          <aside
            className="w-full max-w-[440px] h-full bg-[#131922] border-l border-[#2B3646] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="px-5 py-4 border-b border-[#253040] flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif-tc text-lg font-bold text-[#F4EFE6]">鑑識參考書櫃</h2>
                <p className="text-[11.5px] text-[#8C9BB0] mt-0.5">客觀標準手冊 · 不含本案提示</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-9 h-9 flex items-center justify-center text-[#9AA8BA] hover:text-[#F4EFE6] border border-[#2B3646]"
                aria-label="關閉參考書櫃"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="px-5 py-3 border-b border-[#253040] flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 text-[12px] whitespace-nowrap transition-colors ${
                    category === cat
                      ? 'bg-[#EFE6D5] text-[#1F1B18] font-medium'
                      : 'text-[#9AA8BA] hover:text-[#EFE6D5] bg-[#1A222E]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {items.map((entry) => (
                <article
                  key={entry.id}
                  className="pb-5 border-b border-[#253040] last:border-b-0 space-y-2"
                >
                  <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-[#8C9BB0]">
                    <span>{entry.code}</span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.category}</span>
                  </div>
                  <h3 className="font-serif-tc text-[15px] font-bold text-[#F4EFE6]">
                    {entry.title}
                  </h3>
                  <p className="text-[13px] leading-relaxed text-[#C5D0DF]">{entry.summary}</p>
                  <ul className="space-y-1 text-[12.5px] leading-relaxed text-[#DCE4EE] list-disc pl-4">
                    {entry.checks.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                  <p className="text-[12px] text-[#C9A063] pt-0.5">注意：{entry.caution}</p>
                </article>
              ))}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
