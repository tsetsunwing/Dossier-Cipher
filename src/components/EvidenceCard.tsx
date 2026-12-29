import React from 'react';
import {
  AlertTriangle,
  Camera,
  FileText,
  FlaskConical,
  MessageSquare,
  Package,
  Smartphone,
  Table2,
} from 'lucide-react';
import { EvidenceItem, EvidenceType, ForensicComparisonResult } from '../types/game';
import { StorageChipCard } from './visuals/StorageChipCard';
import { PaperDocCard } from './visuals/PaperDocCard';

const TYPE_META: Record<EvidenceType, { label: string; Icon: React.FC<{ className?: string }> }> = {
  physical: { label: '實體證物', Icon: Package },
  record: { label: '結構化記錄', Icon: Table2 },
  device: { label: '數碼裝置', Icon: Smartphone },
  testimony: { label: '人物口供', Icon: MessageSquare },
  report: { label: '鑑識報告', Icon: FileText },
};

interface EvidenceCardProps {
  item: EvidenceItem;
  isAnalyzed?: boolean;
  comparisons?: ForensicComparisonResult[];
  selected?: boolean;
  dragOver?: boolean;
  justStamped?: boolean;
  linkedContradiction?: boolean;
  compact?: boolean;
  expanded?: boolean;
  onClick?: () => void;
  onInspect?: () => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: () => void;
  onDrop?: (e: React.DragEvent) => void;
  draggable?: boolean;
}

function postLabCopy(text: string, analyzed: boolean): string {
  if (!analyzed) return text;
  return text
    .replace(/[，,]?\s*須送交(?:政府)?化驗所[^。]*。?/g, '。')
    .replace(/待化驗/g, '已完成初檢')
    .replace(/。{2,}/g, '。')
    .trim();
}

const LabResultSvgBlock: React.FC<{
  item: EvidenceItem;
  comparisons?: ForensicComparisonResult[];
}> = ({ item, comparisons = [] }) => {
  const lab = item.labResult;
  if (!lab) return null;
  const sampleCount = item.samples?.length ?? 0;
  const comparedSampleIds = new Set(
    comparisons.filter((r) => r.evidenceId === item.id && r.sampleId).map((r) => r.sampleId)
  );
  const pendingCount = Math.max(0, sampleCount - comparedSampleIds.size);
  const sampleStatusValue =
    lab.normalLabel === '樣本數量'
      ? pendingCount === 0
        ? `${sampleCount} 組已完成比對`
        : `${pendingCount} 組待比對`
      : lab.normalValue;

  const toneBox =
    lab.tone === 'critical'
      ? 'bg-[#2A1718] border-[#B93838] text-[#FCEAEA]'
      : lab.tone === 'warning'
        ? 'bg-[#262014] border-[#C98A2E] text-[#FBF0D9]'
        : lab.tone === 'info'
          ? 'bg-[#17212C] border-[#4B6B8A] text-[#E4EDF6]'
          : 'bg-[#16231B] border-[#3E644D] text-[#D8EFE0]';

  const toneTitle =
    lab.tone === 'critical'
      ? 'text-[#F28B82]'
      : lab.tone === 'warning'
        ? 'text-[#F1C46B]'
        : lab.tone === 'info'
          ? 'text-[#9DC3E6]'
          : 'text-[#86C99E]';

  const barFill =
    lab.tone === 'critical'
      ? '#D64B4B'
      : lab.tone === 'warning'
        ? '#E5B45B'
        : lab.tone === 'info'
          ? '#5F8FB8'
          : '#5E9A74';

  const showBar =
    lab.ratio !== undefined && Boolean(lab.normalLabel) && Boolean(lab.measuredLabel);
  const ratioClamped = Math.max(4, Math.min(100, lab.ratio ?? 0));

  return (
    <div className={`mt-2.5 border p-2.5 space-y-2 ${toneBox}`}>
      <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
        <span className={`flex items-center gap-1 font-semibold ${toneTitle}`}>
          <FlaskConical className="w-3 h-3 shrink-0" />
          <span>{lab.stampText}</span>
        </span>
      </div>

      {/* Colored lab text directly beneath evidence description */}
      <p className={`text-[12.5px] leading-snug font-medium ${toneTitle}`}>{lab.summary}</p>

      {/* Compact inline SVG comparison chart (shown for direct forensic measurements, omitted for neutral raw tables) */}
      {showBar && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono-tabular opacity-90">
            <span>{lab.normalLabel}：{sampleStatusValue}</span>
            <span>{lab.measuredLabel}：{lab.measuredValue}</span>
          </div>
          <svg viewBox="0 0 240 24" className="w-full h-6 block" role="img" aria-label={lab.metricLabel}>
            <rect x="0" y="3" width="240" height="7" fill="#0F141B" opacity="0.55" />
            <rect
              x="0"
              y="3"
              width={lab.chartKind === 'serial' ? 110 : 48}
              height="7"
              fill="#6E8299"
            />
            <rect x="0" y="14" width="240" height="7" fill="#0F141B" opacity="0.55" />
            <rect x="0" y="14" width={(240 * ratioClamped) / 100} height="7" fill={barFill} />
          </svg>
        </div>
      )}

      {/* Mixed neutral table extracted by Lab (ZERO red flags on rows — player reads & compares!) */}
      {lab.headers && lab.extraRows && (
        <div className="overflow-x-auto pt-1 border-t border-white/15">
          <table className="w-full text-left border-collapse font-mono-tabular text-[11.5px]">
            <thead>
              <tr className="border-b border-white/20 opacity-80">
                {lab.headers.map((h, i) => (
                  <th key={i} className="py-1 pr-2 font-normal whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lab.extraRows.map((r, ri) => (
                <tr key={ri} className="border-b border-white/10 last:border-b-0">
                  <td className="py-1 pr-2">{r.colA}</td>
                  <td className="py-1 pr-2">{r.colB}</td>
                  <td className="py-1 pr-2">{r.colC}</td>
                  {r.colD !== undefined && <td className="py-1 pr-2">{r.colD}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const EvidenceCard: React.FC<EvidenceCardProps> = ({
  item,
  isAnalyzed = false,
  comparisons = [],
  selected = false,
  dragOver = false,
  justStamped = false,
  linkedContradiction = false,
  compact = false,
  expanded = true,
  onClick,
  onInspect,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  draggable = false,
}) => {
  if (item.chipView) {
    return (
      <StorageChipCard
        item={item}
        isAnalyzed={isAnalyzed}
        expanded={expanded}
        compact={compact}
        selected={selected}
        justStamped={justStamped}
        linkedContradiction={linkedContradiction}
        comparisons={comparisons}
        draggable={draggable}
        onClick={onClick}
        onInspect={onInspect}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      />
    );
  }
  if (item.paperView) {
    return (
      <PaperDocCard
        item={item}
        isAnalyzed={isAnalyzed}
        expanded={expanded}
        compact={compact}
        selected={selected}
        justStamped={justStamped}
        linkedContradiction={linkedContradiction}
        comparisons={comparisons}
        draggable={draggable}
        onClick={onClick}
        onInspect={onInspect}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      />
    );
  }

  const isReceipt = item.cardStyle === 'receipt';
  const isContradiction = item.role === 'contradiction';
  const meta = TYPE_META[item.type];
  const Icon = isContradiction ? AlertTriangle : meta.Icon;

  const surfaceClass = isContradiction
    ? 'bg-[#2A1718] border-[#B93838] text-[#FCEEE8]'
    : isReceipt
      ? 'bg-[#FAF5E9] border-[#B8AA8F] border-dashed text-[#1F1B18]'
      : item.isPhysical && !isAnalyzed
        ? 'bg-[#E9E2D2] border-[#A89C86] text-[#1F1B18]'
        : 'bg-[#F2EADD] border-[#C9BEA8] text-[#1F1B18]';

  const activeRing = dragOver
    ? 'ring-2 ring-[#E5B45B] scale-[1.015]'
    : selected
      ? 'ring-2 ring-[#B93838] -translate-y-0.5'
      : 'hover:border-[#8C7B63]';

  return (
    <article
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={`group relative border p-3.5 transition-all duration-150 select-none ${surfaceClass} ${activeRing} ${
        justStamped ? 'animate-card-stamp' : ''
      } ${draggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
    >
      {/* Top quiet unboxed metadata row */}
      <div
        className={`flex items-center justify-between gap-2 text-[11.5px] font-mono-tabular ${
          isContradiction ? 'text-[#E89B9B]' : 'text-[#5C5347]'
        }`}
      >
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span className="font-semibold">{item.code}</span>
          <span aria-hidden="true">·</span>
          <span>{isContradiction ? '矛盾發現' : isReceipt ? '紙本收據' : meta.label}</span>
        </span>
        {selected ? (
          <span className="font-semibold text-[#B93838] whitespace-nowrap">已選取</span>
        ) : item.isPhysical && !isAnalyzed ? (
          <span className="text-[#7A5421] whitespace-nowrap">可送交化驗</span>
        ) : linkedContradiction ? (
          <span className="text-[#8E3535] whitespace-nowrap">已關聯矛盾</span>
        ) : null}
      </div>

      {/* Title & subtitle */}
      <h3
        className={`mt-1.5 font-serif-tc text-[15.5px] font-bold leading-snug ${
          isContradiction ? 'text-[#FFF4EE]' : 'text-[#1F1B18]'
        }`}
      >
        {item.title}
      </h3>
      <p
        className={`mt-0.5 text-[12px] font-mono-tabular ${
          isContradiction ? 'text-[#DDB9B2]' : 'text-[#62584D]'
        }`}
      >
        {item.subtitle}
      </p>

      {/* Objective written-Chinese description */}
      {!compact && (
        <p
          className={`mt-2 text-[12.5px] leading-relaxed ${
            isContradiction ? 'text-[#FCEEE8] font-medium' : 'text-[#2D2620]'
          }`}
        >
          {isContradiction ? item.data.clashLine : postLabCopy(item.description, isAnalyzed)}
        </p>
      )}

      {/* Polymorphic raw body preview */}
      {!compact && !isContradiction && (
        <div className="mt-2 pt-2 border-t border-[#1F1B18]/12 text-[12.5px] leading-relaxed">
          {item.data.metaFields && (
            <div className="space-y-1 font-mono-tabular text-[12px] mb-1.5">
              {item.data.metaFields.map((f, i) => (
                <div key={i} className="flex items-start justify-between gap-3 text-[#4B433A]">
                  <span className="shrink-0">{f.label}</span>
                  <span className="font-semibold text-[#1F1B18] text-right min-w-0 break-words">{postLabCopy(f.value, isAnalyzed)}</span>
                </div>
              ))}
            </div>
          )}

          {item.data.headers && item.data.rows && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse font-mono-tabular text-[12px]">
                <thead>
                  <tr className="border-b border-[#B9AD95] text-[#5C5347]">
                    {item.data.headers.map((h, i) => (
                      <th key={i} className="py-1 pr-2 font-normal whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {item.data.rows.map((row, ri) => (
                    <tr key={ri} className="border-b border-[#D9CEB8] last:border-b-0">
                      {row.map((cell, ci) => (
                        <td key={ci} className="py-1 pr-2 text-[#1F1B18] font-medium">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {item.data.exif && (
            <div className="space-y-1 font-mono-tabular text-[12px]">
              {item.data.deviceTitle && (
                <div className="flex items-center gap-1 text-[11.5px] text-[#5C5347] mb-1">
                  <Camera className="w-3 h-3" />
                  <span>{item.data.deviceTitle}</span>
                </div>
              )}
              {item.data.exif.map((row, i) => (
                <div
                  key={i}
                  className="flex justify-between gap-2 border-b border-[#D9CEB8] pb-0.5 last:border-b-0"
                >
                  <span className="text-[#5C5347] shrink-0">{row.label}</span>
                  <span className="text-[#1F1B18] font-semibold text-right">{row.value}</span>
                </div>
              ))}
            </div>
          )}

          {item.data.chat && (
            <div className="space-y-1.5">
              {item.data.chat.map((b, i) => (
                <div
                  key={i}
                  className={`px-2.5 py-1.5 text-[12.5px] leading-relaxed border ${
                    b.mine
                      ? 'bg-[#DED3BD] border-[#C1B49B] ml-4'
                      : 'bg-[#FAF5EB] border-[#D4C8B2] mr-4'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#5C5347] mb-0.5">
                    <span>{b.sender}</span>
                    <span>{b.time}</span>
                  </div>
                  <p className="text-[#1F1B18]">{b.text}</p>
                </div>
              ))}
            </div>
          )}

          {item.data.quote && (
            <blockquote className="text-[12.5px] leading-relaxed text-[#2B251F] bg-[#FAF5EB] border border-[#D4C8B2] px-2.5 py-2">
              {item.data.quote}
            </blockquote>
          )}

          {item.data.reportBody && (
            <div className="space-y-2 text-[#2B251F] text-[12.5px] leading-relaxed">
              {item.data.reportBody
                .filter((line) => !(isAnalyzed && /須送交/.test(line)))
                .map((line, i) => (
                  <p key={i} className="whitespace-pre-line">{postLabCopy(line, isAnalyzed)}</p>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Forensic wound shape correlation note for analyzed weapon */}
      {!compact && isAnalyzed && item.woundMatchNote && (
        <div className="mt-2.5 border border-[#8E5B32] bg-[#F5EBDC] px-3 py-2 text-[12px] leading-relaxed text-[#3E2B19]">
          <span className="font-mono-tabular text-[11px] font-semibold text-[#7A4B22] mr-1.5">
            法醫傷勢形狀核對：
          </span>
          {item.woundMatchNote}
        </div>
      )}

      {/* Lab analysis result rendered right beneath evidence description (Q13) */}
      {!compact && isAnalyzed && item.labResult && (
        <LabResultSvgBlock item={item} comparisons={comparisons} />
      )}
      {!compact && isReceipt && !isAnalyzed && (
        <div className="mt-2.5 border border-dashed border-[#B2A284] bg-[#F1E9D8] px-3 py-2 text-[11.5px] font-mono-tabular text-[#615544]">
          授權批次序號與銀行清算日尚未核驗，請送交政府化驗所讀取商戶結帳批次。
        </div>
      )}

      {/* Interactive Forensic Lab sample comparison records */}
      {!compact && comparisons.length > 0 && (
        <div className="mt-2 border border-[#3E5369] bg-[#141D28] p-2.5 space-y-1 text-[12px] font-mono-tabular">
          <p className="text-[#C9A063] font-semibold">人工樣本比對紀錄：</p>
          {comparisons.map((rec) => (
            <p
              key={rec.id}
              className={rec.isMatch ? 'text-[#F28B82] font-semibold' : 'text-[#9AA8BA]'}
            >
              {rec.isMatch ? '✓ ' : '✕ '}
              {rec.note}
            </p>
          ))}
        </div>
      )}

      {onInspect && !compact && (
        <div className="mt-2 flex items-center justify-end">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect();
            }}
            className={`text-[11px] underline-offset-2 hover:underline ${
              isContradiction ? 'text-[#E8B5B5]' : 'text-[#5C5347]'
            }`}
          >
            放大檢視
          </button>
        </div>
      )}
    </article>
  );
};
