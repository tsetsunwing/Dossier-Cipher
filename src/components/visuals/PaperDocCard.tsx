import React, { useEffect, useState } from 'react';
import { FlaskConical, Paperclip } from 'lucide-react';
import { EvidenceItem, ForensicComparisonResult } from '../../types/game';

interface PaperDocCardProps {
  item: EvidenceItem;
  isAnalyzed?: boolean;
  expanded?: boolean;
  compact?: boolean;
  selected?: boolean;
  justStamped?: boolean;
  linkedContradiction?: boolean;
  comparisons?: ForensicComparisonResult[];
  draggable?: boolean;
  onClick?: () => void;
  onInspect?: () => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: () => void;
  onDrop?: (e: React.DragEvent) => void;
}

export const PaperDocCard: React.FC<PaperDocCardProps> = ({
  item,
  isAnalyzed = false,
  selected = false,
  justStamped = false,
  draggable = false,
  onClick,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
}) => {
  const view = item.paperView;
  const [overlayMode, setOverlayMode] = useState<'original' | 'annotated'>(
    isAnalyzed ? 'annotated' : 'original'
  );
  useEffect(() => {
    if (isAnalyzed) setOverlayMode('annotated');
  }, [isAnalyzed, item.id]);
  if (!view) return null;

  const isComplaint = view.docStyle === 'complaint';
  const showOverlay = isAnalyzed && overlayMode === 'annotated';
  const ringClass = selected ? 'ring-2 ring-[#B93838]' : '';

  // Full Aged Paper Document Viewer with Switchable Forensic Overlay
  return (
    <article
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={onClick}
      className={`bg-[#121821] border border-[#303E50] overflow-hidden ${ringClass} ${
        justStamped ? 'animate-card-stamp' : ''
      } ${draggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      {/* Top toolbar with clean segmented toggle post-lab */}
      <div className="px-5 py-3 bg-[#151D27] border-b border-[#2A3748] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[12px] font-mono-tabular text-[#B6C4D4]">
          <span className="font-semibold text-[#C9A063]">{item.code}</span>
          <span aria-hidden="true">·</span>
          <span>
            {view.logTable
              ? '紙本登記簿影本'
              : view.docStyle === 'complaint'
                ? '紙本函件影本'
                : '內部紙本備忘'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{view.dateStamp}</span>
        </div>

        {isAnalyzed ? (
          <div className="inline-flex items-center gap-1 p-0.5 bg-[#0D1219] border border-[#2C3A4D]">
            <button
              type="button"
              onClick={() => setOverlayMode('original')}
              className={`px-3 py-1 text-[11.5px] transition-colors whitespace-nowrap ${
                overlayMode === 'original'
                  ? 'bg-[#EFE5D1] text-[#1F1914] font-medium'
                  : 'text-[#9AA8BA] hover:text-[#F4EFE6]'
              }`}
            >
              原始紙面
            </button>
            <button
              type="button"
              onClick={() => setOverlayMode('annotated')}
              className={`px-3 py-1 text-[11.5px] transition-colors whitespace-nowrap flex items-center gap-1 ${
                overlayMode === 'annotated'
                  ? 'bg-[#B93838] text-[#FAF3EC] font-medium'
                  : 'text-[#9AA8BA] hover:text-[#F4EFE6]'
              }`}
            >
              <FlaskConical className="w-3 h-3" />
              鑑識標註
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-mono-tabular text-[#8C9BB0]">
            尚未送交化驗 · 僅顯示原始紙面
          </span>
        )}
      </div>

      {/* Paper sheet + optional right-side forensic basis panel */}
      <div className={`grid grid-cols-1 ${showOverlay ? 'md:grid-cols-[minmax(0,1.4fr)_minmax(240px,0.9fr)]' : ''}`}>
        {/* Warm aged paper surface */}
        <div className="relative p-6 sm:p-8 bg-gradient-to-b from-[#F4ECDA] via-[#EFE3CA] to-[#E7D8BA] text-[#241E18]">
          {/* Subtle fold creases */}
          <div className="absolute inset-x-0 top-1/3 h-[1px] bg-gradient-to-r from-transparent via-[#9A8565]/22 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 top-2/3 h-[1px] bg-gradient-to-r from-transparent via-[#9A8565]/18 to-transparent pointer-events-none" />

          {/* Corner paperclip & official stamp */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#BFA988]">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#6C5B44]">
                <Paperclip className="w-3.5 h-3.5 -rotate-12 shrink-0" aria-hidden="true" />
                <span>檔案編號 {item.data.reportCode ?? item.code}</span>
              </div>
              <h2 className="font-serif-tc text-xl font-bold text-[#1D1712] text-balance">
                {item.title}
              </h2>
            </div>

            <div className="shrink-0 border border-[#963838]/75 text-[#8E2F2F] px-2.5 py-1 text-center font-mono-tabular -rotate-3 bg-[#F6ECDB]/60">
              <span className="block text-[10.5px] font-semibold tracking-wider">
                {view.stampLabel}
              </span>
              <span className="block text-[10px] opacity-85">{view.dateStamp}</span>
            </div>
          </div>

          {/* Header metadata fields */}
          <dl className="mt-4 pb-3 border-b border-dashed border-[#BFA988] space-y-1 text-[12.5px] font-mono-tabular">
            {view.headerLines.map((line, i) => (
              <div key={i} className="flex items-baseline gap-2.5">
                <dt className="text-[#695944] shrink-0 min-w-[68px]">{line.label}</dt>
                <dd className="text-[#1F1914] font-semibold min-w-0 break-words">{line.value}</dd>
              </div>
            ))}
          </dl>

          {/* Structured Logbook / Ledger Table (Show facts directly instead of prose) */}
          {view.logTable && (
            <div className="mt-5 space-y-2">
              {view.logTable.caption && (
                <p className="font-mono-tabular text-[11.5px] font-semibold text-[#5C4B36] tracking-wide">
                  {view.logTable.caption}
                </p>
              )}
              <div className="overflow-x-auto border border-[#BFA988] bg-[#FAF4E8]/80">
                <table className="w-full text-left border-collapse font-mono-tabular text-[12px]">
                  <thead>
                    <tr className="border-b border-[#BFA988] bg-[#EAE0C9]/80 text-[#5C4B36]">
                      {view.logTable.headers.map((h, i) => (
                        <th key={i} className="px-3 py-2 font-semibold whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D3C4A8]">
                    {view.logTable.rows.map((row, ri) => (
                      <tr key={ri}>
                        {row.cells.map((cell, ci) => (
                          <td
                            key={ci}
                            className="px-3 py-2 text-[#1F1914] align-top whitespace-nowrap first:text-[#4F4030]"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {view.logTable.footnote && (
                <p className="pt-1 font-serif-tc text-[12.5px] text-[#4E4031] leading-relaxed whitespace-pre-line">
                  {view.logTable.footnote}
                </p>
              )}
            </div>
          )}

          {/* Document Body */}
          {view.paragraphs.length > 0 && (
            <div className="mt-5 space-y-3.5 text-[#241E18] font-serif-tc text-[14.5px] leading-[1.85] tracking-[0.015em]">
              {view.paragraphs.map((p, idx) => {
                const flagged = showOverlay && Boolean(p.flagNote);
                return (
                  <div
                    key={idx}
                    className={
                      flagged
                        ? 'bg-[#D97706]/14 border border-[#B45309]/45 px-3 py-2 space-y-1 transition-colors'
                        : ''
                    }
                  >
                    <p className="whitespace-pre-line">{p.text}</p>
                    {flagged && (
                      <p className="font-mono-tabular text-[11.5px] text-[#8E2F2F] font-medium">
                        批註：{p.flagNote}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Sign-off */}
          <div className="mt-6 pt-3 border-t border-[#C4B294]/70 flex flex-wrap items-end justify-between gap-3">
            <p className="font-serif-tc text-[13px] text-[#352B21] whitespace-pre-line">
              {view.signOff}
            </p>
          </div>
        </div>

        {/* Side Forensic Panel (only shown when lab completed AND annotated overlay is toggled on) */}
        {showOverlay && (
          <aside className="p-5 bg-[#121923] border-t md:border-t-0 md:border-l border-[#2A3748] space-y-4 text-[#DCE5F0]">
            <div className="flex items-center gap-1.5 text-[11.5px] font-mono-tabular text-[#E5B869]">
              <FlaskConical className="w-3.5 h-3.5 shrink-0" />
              <span>紙張與內容比對依據</span>
            </div>

            <ul className="space-y-2 text-[12.5px] leading-relaxed text-[#CBD6E4]">
              {view.forensicNotes.map((note, idx) => (
                <li key={idx} className="pb-2 border-b border-[#222E3E] last:border-b-0 last:pb-0">
                  {note}
                </li>
              ))}
            </ul>

            <div className="p-3 border border-[#C9A063]/65 bg-[#1F1B14] space-y-1">
              <span className="block text-[10.5px] font-mono-tabular text-[#C9A063]">
                鑑識結論
              </span>
              <p className="text-[12.5px] leading-snug text-[#F5E9D3] font-medium">
                {view.forensicConclusion}
              </p>
            </div>
          </aside>
        )}
      </div>
    </article>
  );
};
