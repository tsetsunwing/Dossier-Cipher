import React from 'react';
import { Clock, FlaskConical, Lock, ShieldAlert } from 'lucide-react';
import { EvidenceItem, ForensicComparisonResult } from '../../types/game';

interface StorageChipCardProps {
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

const ChipContactsSvg: React.FC<{ analyzed: boolean }> = ({ analyzed }) => (
  <svg
    viewBox="0 0 40 30"
    className="w-10 h-7 shrink-0"
    aria-hidden="true"
  >
    <rect
      x="1"
      y="1"
      width="38"
      height="28"
      rx="4"
      fill={analyzed ? '#231D15' : '#1E242D'}
      stroke={analyzed ? '#C9A063' : '#6A7B90'}
      strokeWidth="1.2"
    />
    <path
      d="M1 10h12 M1 20h12 M27 10h12 M27 20h12 M13 1v28 M27 1v28"
      stroke={analyzed ? '#C9A063' : '#7C8FA6'}
      strokeWidth="1"
      opacity="0.7"
    />
    <rect
      x="13"
      y="9"
      width="14"
      height="12"
      rx="1.5"
      fill={analyzed ? '#3A2E1E' : '#253140'}
      stroke={analyzed ? '#E5B869' : '#8FA3BA'}
      strokeWidth="0.9"
    />
  </svg>
);

export const StorageChipCard: React.FC<StorageChipCardProps> = ({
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
  const view = item.chipView;
  if (!view) return null;

  const ringClass = selected ? 'ring-2 ring-[#C9A063]' : '';

  const headers = view.forensicEventHeaders ?? [
    '本地時間',
    '地點',
    '動作',
    '換算後（主伺服器）',
    '時差',
  ];

  // Full Metallic Split View (Surface left/top vs Raw Forensic right/bottom)
  return (
    <article
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={onClick}
      className={`@container w-full max-w-full border border-[#3A495C] bg-gradient-to-br from-[#16202C] via-[#111822] to-[#0C1118] text-[#E6EDF5] overflow-x-auto ${ringClass} ${
        justStamped ? 'animate-card-stamp' : ''
      } ${draggable ? 'cursor-grab active:cursor-grabbing' : ''}`}
    >
      {/* Header strip resembling metallic hardware label */}
      <div className="px-5 py-4 bg-[#0D131B] border-b border-[#2A3748] flex items-center gap-3.5">
        <ChipContactsSvg analyzed={isAnalyzed} />
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="font-serif-tc text-base sm:text-lg font-bold text-[#F4EFE6] tracking-wide flex flex-wrap items-baseline gap-x-2">
            <span className="font-mono-tabular font-semibold text-[#E5B869]">{item.code}</span>
            <span>{view.deviceLabel}</span>
            <span className="text-[#6F849E]" aria-hidden="true">·</span>
            <span className="text-[#D4DFEC] font-medium">{view.capturedPlace}</span>
          </h2>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] font-mono-tabular text-[#8FA4BE]">
            <span>
              採集時間：<span className="text-[#CBD7E6]">{view.capturedAt}</span>
            </span>
            <span>
              硬體序號：<span className="text-[#9DC3E6]">{view.uidPreview}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Two-Column Split Comparison */}
      <div className="grid grid-cols-1 @[680px]:grid-cols-[0.84fr_1.16fr] divide-y @[680px]:divide-y-0 @[680px]:divide-x divide-[#2A3748]">
        {/* Left / Top: Surface data */}
        <section className={`p-5 space-y-3 ${isAnalyzed ? 'bg-[#0F151D]' : 'bg-[#121A24]'}`}>
          <div className="flex items-center justify-between gap-2 text-[12px] font-mono-tabular">
            <span className="flex items-center gap-1.5 text-[#9DC3E6] font-semibold">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>表面資料（初次讀取）</span>
            </span>
            {!isAnalyzed && (
              <span className="text-[11px] text-[#86C99E]">{view.surfaceStatus}</span>
            )}
          </div>

          <p className="text-[12.5px] leading-relaxed text-[#C5D0DF]">
            {view.surfaceSubtitle ?? item.description}
          </p>

          <div className="border border-[#243244] bg-[#0A1017] px-3.5 py-3 font-mono-tabular text-[12px] leading-relaxed overflow-x-auto">
            <div className="space-y-1.5 min-w-0">
              {view.surfaceRows.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-[minmax(8.75rem,auto)_minmax(5.5rem,auto)_1fr] gap-x-3 items-baseline"
                >
                  <span className="text-[#E5B869] whitespace-nowrap">{row.time}</span>
                  <span className="text-[#AFC0D4]">{row.zone}</span>
                  <span className="text-[#E4ECF5]">
                    {row.subject}
                    {row.note ? ` · ${row.note}` : ''}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {view.surfaceHint && (
            <p className="pt-0.5 text-[12px] text-[#8D9EB3] leading-relaxed">
              備註：{view.surfaceHint}
            </p>
          )}
        </section>

        {/* Right / Bottom: Raw / Forensic Partition (locked pre-lab, unlocked post-lab) */}
        <section className="p-5 space-y-3.5 bg-[#121923]">
          <div className="flex items-center justify-between gap-2 text-[12px] font-mono-tabular">
            <span className={`flex items-center gap-1.5 font-semibold ${isAnalyzed ? 'text-[#E5B869]' : 'text-[#7F90A6]'}`}>
              {isAnalyzed ? (
                <FlaskConical className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>底層原始紀錄（化驗分區）</span>
            </span>
            <span className={isAnalyzed ? 'text-[#E5B869]' : 'text-[#8FA4BE]'}>
              {isAnalyzed ? '已讀取' : '待化驗'}
            </span>
          </div>

          {!isAnalyzed ? (
            <div className="py-10 px-4 border border-dashed border-[#344459] bg-[#0E141C] text-center space-y-2">
              <Lock className="w-5 h-5 text-[#7F90A6] mx-auto" />
              <p className="text-[13px] text-[#C5D0DF] font-medium">
                隱藏分區與硬體校驗碼尚未讀取
              </p>
              <p className="text-[11.5px] text-[#8C9BB0] leading-relaxed">
                請攜帶此證物前往「政府化驗所」進行初檢，方可解鎖批次、金鑰狀態、同步影像與時間差紀錄。
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {view.forensicStatusLines && view.forensicStatusLines.length > 0 && (
                <div className="border border-[#2C3A4E] bg-[#0D131C] px-3.5 py-2.5 space-y-1">
                  <div className="text-[11.5px] font-mono-tabular text-[#9DC3E6] font-semibold">
                    {view.forensicStatusTitle ?? '本地時鐘狀態'}
                  </div>
                  <ul className="space-y-0.5 text-[12.5px] leading-relaxed">
                    {view.forensicStatusLines.map((line, idx) => (
                      <li
                        key={idx}
                        className={
                          line.isHighlight
                            ? 'text-[#F2B5A7] font-medium'
                            : 'text-[#DCE5F0]'
                        }
                      >
                        {line.text}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {view.forensicEventRows && view.forensicEventRows.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-[11.5px] font-mono-tabular text-[#AFC0D4] font-semibold">
                    {view.forensicEventTitle ?? '原始事件（本地時間 → 換算後）'}
                  </div>
                  <div className="overflow-x-auto border border-[#2C3A4E] bg-[#0D131C]">
                    <table className="w-full text-left border-collapse font-mono-tabular text-[12px]">
                      <thead>
                        <tr className="border-b border-[#253142] bg-[#101822] text-[#8FA4BE]">
                          <th className="px-2.5 py-1.5 font-medium whitespace-nowrap">{headers[0]}</th>
                          <th className="px-2.5 py-1.5 font-medium whitespace-nowrap">{headers[1]}</th>
                          <th className="px-2.5 py-1.5 font-medium whitespace-nowrap">{headers[2]}</th>
                          <th className="px-2.5 py-1.5 font-medium whitespace-nowrap">{headers[3]}</th>
                          <th className="px-2.5 py-1.5 font-medium text-right whitespace-nowrap">{headers[4]}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222D3C]">
                        {view.forensicEventRows.map((row, idx) => (
                          <tr
                            key={idx}
                            className={row.isAnomaly ? 'bg-[#261918]/75' : ''}
                          >
                            <td className={`px-2.5 py-1.5 whitespace-nowrap ${row.isAnomaly ? 'text-[#F2B5A7]' : 'text-[#D7E2EE]'}`}>
                              {row.localTime}
                            </td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap text-[#CBD7E6]">
                              {row.location}
                            </td>
                            <td className="px-2.5 py-1.5 whitespace-nowrap text-[#E4ECF5]">
                              {row.action}
                            </td>
                            <td className={`px-2.5 py-1.5 whitespace-nowrap font-semibold ${row.isAnomaly ? 'text-[#E5B869]' : 'text-[#D7E2EE]'}`}>
                              {row.serverTime}
                            </td>
                            <td className={`px-2.5 py-1.5 text-right whitespace-nowrap font-semibold ${row.isAnomaly ? 'text-[#F2B5A7]' : 'text-[#8FA4BE]'}`}>
                              {row.offsetLabel}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <dl className="divide-y divide-[#253142] font-mono-tabular text-[12px] border border-[#2C3A4E] bg-[#0D131C]">
                  {view.forensicRows.map((row, idx) => (
                    <div
                      key={idx}
                      className={`px-3 py-2 flex items-start justify-between gap-3 ${
                        row.isAnomaly ? 'bg-[#261918]/75' : ''
                      }`}
                    >
                      <dt className="text-[#95A6BC] shrink-0">{row.label}</dt>
                      <dd
                        className={`text-right min-w-0 break-words ${
                          row.isAnomaly ? 'text-[#F2B5A7] font-semibold' : 'text-[#E4ECF5]'
                        }`}
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              <div className="p-3 border border-[#C9A063]/65 bg-[#1F1B14] flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[#E5B869] shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <span className="block text-[10.5px] font-mono-tabular text-[#C9A063]">
                    鑑識結論
                  </span>
                  <p className="text-[12.5px] leading-snug text-[#F5E9D3] font-medium">
                    {view.forensicConclusion}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </article>
  );
};

