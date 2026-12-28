import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowRight, ArrowUp, Clock, FileText, FlaskConical, MessageSquare, Smartphone, X } from 'lucide-react';
import { EvidenceItem, TimelineEventEntry } from '../types/game';

interface TimelineModalProps {
  visibleEvidence: EvidenceItem[];
  analyzedEvidenceIds: string[];
  discoveredContradictionIds?: string[];
  extraEntries?: TimelineEventEntry[];
  onClose: () => void;
}

const KIND_META: Record<
  TimelineEventEntry['kind'],
  { label: string; badgeClass: string; Icon: React.FC<{ className?: string }> }
> = {
  forensic: {
    label: '鑑識推估',
    badgeClass: 'bg-[#2B1D16] border-[#A86B38] text-[#F4D0A8]',
    Icon: FlaskConical,
  },
  record: {
    label: '系統紀錄',
    badgeClass: 'bg-[#172330] border-[#446787] text-[#BBD7F0]',
    Icon: FileText,
  },
  device: {
    label: '裝置資料',
    badgeClass: 'bg-[#182722] border-[#3F705D] text-[#B5E2CE]',
    Icon: Smartphone,
  },
  testimony: {
    label: '人物口供',
    badgeClass: 'bg-[#242018] border-[#8A7448] text-[#E9D7B2]',
    Icon: MessageSquare,
  },
};

export const TimelineModal: React.FC<TimelineModalProps> = ({
  visibleEvidence,
  analyzedEvidenceIds,
  discoveredContradictionIds = [],
  extraEntries = [],
  onClose,
}) => {
  const analyzedSet = useMemo(() => new Set(analyzedEvidenceIds), [analyzedEvidenceIds]);
  const discoveredCxSet = useMemo(() => new Set(discoveredContradictionIds), [discoveredContradictionIds]);

  const entries = useMemo(() => {
    const out: TimelineEventEntry[] = [];
    const seenIds = new Set<string>();
    for (const ev of visibleEvidence) {
      if (!ev.timelineEvents?.length) continue;
      for (const evt of ev.timelineEvents) {
        if (evt.requiresLab && !analyzedSet.has(ev.id)) continue;
        if (seenIds.has(evt.id)) continue;
        seenIds.add(evt.id);
        out.push(evt);
      }
    }
    for (const evt of extraEntries) {
      if (seenIds.has(evt.id)) continue;
      seenIds.add(evt.id);
      out.push(evt);
    }
    return out.sort((a, b) => a.sortMinutes - b.sortMinutes);
  }, [visibleEvidence, analyzedSet, extraEntries]);

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="案件時間軸"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1120px] max-h-[88vh] bg-[#111720] border border-[#2E3B4E] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-5 py-4 bg-[#151C26] border-b border-[#253040] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-serif-tc text-lg sm:text-xl font-bold text-[#F4EFE6] flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#C9A063]" />
              <span>案件時間軸</span>
            </h2>
            <p className="text-[12px] text-[#9AA8BA] mt-0.5">
              依日期與時間順序橫向排列已收集證物、化驗紀錄與嫌疑人「時空座標」口供。虛線為表面未驗證紀錄；化驗後保留原事件並並列「化驗修正」實線節點。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center text-[#9AA8BA] hover:text-[#F4EFE6] border border-[#2B3646] shrink-0"
            aria-label="關閉"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-auto p-5">
          {entries.length === 0 ? (
            <div className="py-12 text-center text-[13px] text-[#8C9BB0]">
              目前尚無附帶時間資訊的已收集證據或問話紀錄。
            </div>
          ) : (
            <div className="overflow-x-auto pb-3">
              <div
                className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-mono-tabular text-[#9AA8BA] mb-3 px-2"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 border border-dashed border-[#4D5D73] bg-[#131922] inline-block" />
                  <span>表面紀錄（未驗證）</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 border border-dashed border-[#5A677A] bg-[#11161E] opacity-70 inline-block" />
                  <span>已修正（原紀錄）</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 border-2 border-[#C9A063] bg-[#1B222D] inline-block" />
                  <span>化驗修正（實線金框）</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 border border-[#446787] bg-[#172330] inline-block" />
                  <span>客觀核對備註</span>
                </span>
              </div>
              <div
                className="inline-flex items-stretch gap-0 px-2 py-2"
                style={{ minWidth: `${entries.length * 256}px` }}
              >
                {entries.map((entry, idx) => {
                  const meta = KIND_META[entry.kind];
                  const Icon = meta.Icon;
                  const isTop = idx % 2 === 0;
                  const isSupersededByCx = Boolean(
                    entry.supersededByContradictionIds &&
                      entry.supersededByContradictionIds.some((cid) => discoveredCxSet.has(cid))
                  );
                  const isSuperseded = Boolean(
                    (entry.supersededByEvidenceId && analyzedSet.has(entry.supersededByEvidenceId)) ||
                      isSupersededByCx
                  );
                  const isRevised = entry.layer === 'revised' || Boolean(entry.requiresLab);
                  const isSurface = entry.layer === 'surface' || isSuperseded;

                  const bubbleClass = isRevised
                    ? 'p-3 bg-[#1B222D] border-2 border-[#C9A063] text-[12px] leading-snug space-y-1.5 shadow-md'
                    : isSuperseded
                      ? 'p-3 bg-[#11161E] border border-dashed border-[#5A677A] text-[12px] leading-snug space-y-1.5 opacity-70'
                      : isSurface
                        ? 'p-3 bg-[#131922] border border-dashed border-[#4D5D73] text-[12px] leading-snug space-y-1.5 opacity-90'
                        : 'p-3 bg-[#151D28] border border-[#2B384A] text-[12px] leading-snug space-y-1.5';

                  const nodeClass = isRevised
                    ? 'w-[78px] h-[78px] rounded-full border-2 border-[#E5B869] bg-[#241E15] text-[#F9EEDB] flex flex-col items-center justify-center font-mono-tabular text-[11px] font-bold text-center leading-tight px-1 shrink-0 z-10 shadow-md'
                    : isSuperseded
                      ? 'w-[78px] h-[78px] rounded-full border-2 border-dashed border-[#5A677A] bg-[#141922] text-[#8C9BB0] line-through flex flex-col items-center justify-center font-mono-tabular text-[11px] font-medium text-center leading-tight px-1 shrink-0 z-10'
                      : isSurface
                        ? 'w-[78px] h-[78px] rounded-full border-2 border-dashed border-[#6D7D94] bg-[#171F2A] text-[#C8D3E1] flex flex-col items-center justify-center font-mono-tabular text-[11px] font-bold text-center leading-tight px-1 shrink-0 z-10'
                        : 'w-[78px] h-[78px] rounded-full border-2 border-[#C9A063] bg-[#1A2430] text-[#F4EFE6] flex flex-col items-center justify-center font-mono-tabular text-[11px] font-bold text-center leading-tight px-1 shrink-0 z-10 shadow-md';

                  const bubble = (
                    <div className={bubbleClass}>
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 border text-[10.5px] font-mono-tabular ${meta.badgeClass}`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{meta.label}</span>
                        </span>
                        <span className="text-[10.5px] font-mono-tabular text-[#C9A063]">
                          {entry.sourceCode}
                        </span>
                      </div>
                      {(isRevised || isSurface) && (
                        <span
                          className={`inline-block text-[10px] font-mono-tabular px-1.5 py-0.5 border ${
                            isRevised
                              ? 'border-[#C9A063] bg-[#2D2418] text-[#F3D7A0]'
                              : isSuperseded
                                ? 'border-[#5A677A] bg-[#171C24] text-[#9AA8BA]'
                                : 'border-[#4D5D73] bg-[#141B25] text-[#B6C2D2]'
                          }`}
                        >
                          {isRevised ? (entry.kind === 'testimony' ? '筆錄更正' : '化驗修正') : isSuperseded ? '已修正（原紀錄）' : '表面紀錄 · 未驗證'}
                        </span>
                      )}
                      <p className="text-[11px] text-[#9AA8BA] truncate">
                        {entry.actor} · {entry.location}
                      </p>
                      <p className={`${isSuperseded ? 'text-[#A0ACB9] line-through decoration-[#667488]' : 'text-[#E4E9F0]'} line-clamp-3`}>
                        {entry.summary}
                      </p>
                      {(entry.verificationNote || isSuperseded) && (
                        <p className="pt-1 border-t border-white/10 text-[10.5px] leading-snug text-[#BBD7F0]">
                          {entry.verificationNote ??
                            (isSupersededByCx
                              ? '已透過矛盾組合推翻此口供陳述。'
                              : '化驗結果已修正此紀錄，詳見對應實線金框節點。')}
                        </p>
                      )}
                    </div>
                  );

                  return (
                    <div
                      key={entry.id}
                      className="w-[256px] shrink-0 grid grid-rows-[168px_84px_168px] items-center relative"
                    >
                      <div className={`px-2 flex flex-col justify-end ${isTop ? '' : 'invisible'}`}>
                        {bubble}
                        <div className={`flex justify-center py-0.5 ${isRevised ? 'text-[#E5B869]' : 'text-[#6D7D94]'}`}>
                          <ArrowUp className="w-3.5 h-3.5" />
                        </div>
                      </div>

                      <div className="relative h-full flex items-center justify-center">
                        <div className={`h-[3px] flex-1 ${idx === 0 ? 'bg-transparent' : isSuperseded ? 'bg-[#3C4655]' : 'bg-[#4B5E78]'}`} />
                        <div className={nodeClass}>
                          {entry.dateLabel && (
                            <span className="text-[9.5px] font-normal opacity-75 leading-none mb-0.5">
                              {entry.dateLabel}
                            </span>
                          )}
                          <span>{entry.time}</span>
                        </div>
                        <div className={`h-[3px] flex-1 ${idx === entries.length - 1 ? 'bg-transparent' : isSuperseded ? 'bg-[#3C4655]' : 'bg-[#4B5E78]'}`} />
                        {idx < entries.length - 1 && (
                          <ArrowRight className="w-3.5 h-3.5 text-[#8FA4BE] absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 z-20" />
                        )}
                      </div>

                      <div className={`px-2 flex flex-col justify-start ${isTop ? 'invisible' : ''}`}>
                        <div className={`flex justify-center py-0.5 ${isRevised ? 'text-[#E5B869]' : 'text-[#6D7D94]'}`}>
                          <ArrowDown className="w-3.5 h-3.5" />
                        </div>
                        {bubble}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
