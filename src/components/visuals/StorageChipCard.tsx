import React from 'react';
import { Clock, DoorOpen, FlaskConical, Lock, Package, ShieldAlert, Smartphone, Thermometer } from 'lucide-react';
import { EvidenceCardStyle, EvidenceItem, ForensicComparisonResult } from '../../types/game';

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

const NON_CHIP_STYLE_META: Record<
  Exclude<EvidenceCardStyle, 'chip' | 'receipt'>,
  {
    badgeLabel: string;
    surfaceHeading: string;
    forensicHeading: string;
    lockedTitle: string;
    lockedBody: string;
    Icon: React.FC<{ className?: string }>;
    frameClass: string;
    headerClass: string;
  }
> = {
  device_log: {
    badgeLabel: '裝置底層日誌',
    surfaceHeading: '表層訊息與時間',
    forensicHeading: '同步佇列與觸控紀錄（化驗）',
    lockedTitle: '同步草稿與觸控日誌尚未讀取',
    lockedBody: '請將此裝置送交「政府化驗所」提取雲端佇列建立時間與最後實體觸控紀錄。',
    Icon: Smartphone,
    frameClass: 'border-[#334B46] bg-gradient-to-br from-[#12201E] via-[#0F1918] to-[#0B1212] text-[#E3EFEA]',
    headerClass: 'bg-[#0C1514] border-[#253B37]',
  },
  temp_log: {
    badgeLabel: '溫控環境日誌',
    surfaceHeading: '表層室溫讀數',
    forensicHeading: '連續溫度曲線與冷卻修正（化驗）',
    lockedTitle: '完整歷史溫度曲線尚未匯出',
    lockedBody: '請將模組送交「政府化驗所」讀取連續溫控紀錄並重算死亡時間窗口。',
    Icon: Thermometer,
    frameClass: 'border-[#4D3D2E] bg-gradient-to-br from-[#201A14] via-[#171310] to-[#110E0B] text-[#F1E8DE]',
    headerClass: 'bg-[#14100C] border-[#382C21]',
  },
  door_mag: {
    badgeLabel: '消防門磁力紀錄 · 無身份辨識',
    surfaceHeading: '門扇狀態摘要',
    forensicHeading: '磁力啟閉秒數紀錄（化驗）',
    lockedTitle: '歷史啟閉時間尚未提取',
    lockedBody: '此感應器不具讀卡辨識功能；請送交「政府化驗所」提取案發時段開門秒數與折返耗時。',
    Icon: DoorOpen,
    frameClass: 'border-[#3E4652] bg-gradient-to-br from-[#1A1F26] via-[#14181E] to-[#0E1116] text-[#E6EAF0]',
    headerClass: 'bg-[#10141A] border-[#2D3440]',
  },
  fiber_bag: {
    badgeLabel: '衣料纖維證物袋',
    surfaceHeading: '目視採集摘要',
    forensicHeading: '纖維與袖口磨損分析（化驗）',
    lockedTitle: '微物纖維結構尚未檢測',
    lockedBody: '請將樣本袋送交「政府化驗所」分析布料成分、身高刮附範圍與慣用手磨損位置。',
    Icon: Package,
    frameClass: 'border-[#4F4838] bg-gradient-to-br from-[#211E17] via-[#181611] to-[#110F0C] text-[#EFEAE0]',
    headerClass: 'bg-[#15130E] border-[#3B3529]',
  },
};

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

  const cardStyle: EvidenceCardStyle = item.cardStyle ?? 'chip';
  const isChip = cardStyle === 'chip';
  const nonChipMeta = !isChip && cardStyle !== 'receipt' ? NON_CHIP_STYLE_META[cardStyle] : null;
  const NonChipIcon = nonChipMeta?.Icon;

  const ringClass = selected ? 'ring-2 ring-[#C9A063]' : '';

  const headers = view.forensicEventHeaders ?? [
    '本地時間',
    '地點',
    '動作',
    '換算後（主伺服器）',
    '時差',
  ];

  return (
    <article
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={onClick}
      className={`@container w-full max-w-full border overflow-x-auto ${
        nonChipMeta
          ? nonChipMeta.frameClass
          : 'border-[#3A495C] bg-gradient-to-br from-[#16202C] via-[#111822] to-[#0C1118] text-[#E6EDF5]'
      } ${ringClass} ${justStamped ? 'animate-card-stamp' : ''} ${
        draggable ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      {/* Header strip */}
      <div
        className={`px-5 py-4 border-b flex items-center gap-3.5 ${
          nonChipMeta ? nonChipMeta.headerClass : 'bg-[#0D131B] border-[#2A3748]'
        }`}
      >
        {isChip ? (
          <ChipContactsSvg analyzed={isAnalyzed} />
        ) : NonChipIcon ? (
          <div className="w-10 h-10 shrink-0 border border-white/15 bg-black/25 flex items-center justify-center text-[#E5B869]">
            <NonChipIcon className="w-5 h-5" />
          </div>
        ) : null}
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
            {isChip && view.uidPreview ? (
              <span>
                硬體序號：<span className="text-[#9DC3E6]">{view.uidPreview}</span>
              </span>
            ) : nonChipMeta ? (
              <span className="text-[#C9B38C]">{nonChipMeta.badgeLabel}</span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Two-Column Split Comparison */}
      <div className="grid grid-cols-1 @[680px]:grid-cols-[0.9fr_1.1fr] divide-y @[680px]:divide-y-0 @[680px]:divide-x divide-[#2A3748]">
        {/* Left / Top: Surface data */}
        <section className={`p-5 space-y-3 ${isAnalyzed ? 'bg-[#0F151D]' : 'bg-[#121A24]'}`}>
          <div className="flex items-center justify-between gap-2 text-[12px] font-mono-tabular">
            <span className="flex items-center gap-1.5 text-[#9DC3E6] font-semibold">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{nonChipMeta ? nonChipMeta.surfaceHeading : '表面資料（初次讀取）'}</span>
            </span>
            {!isAnalyzed && (
              <span className="text-[11px] text-[#86C99E]">{view.surfaceStatus}</span>
            )}
          </div>

          <p className="text-[12.5px] leading-relaxed text-[#C5D0DF]">
            {view.surfaceSubtitle ?? item.description}
          </p>

          <div className="border border-[#243244] bg-[#0A1017] overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono-tabular text-[12px] leading-relaxed">
              <thead>
                <tr className="border-b border-[#243244] bg-[#0F1722] text-[#8FA4BE]">
                  <th className="px-3 py-1.5 font-medium whitespace-nowrap">
                    {view.surfaceHeaders?.[0] ?? '時間'}
                  </th>
                  <th className="px-3 py-1.5 font-medium whitespace-nowrap">
                    {view.surfaceHeaders?.[1] ?? '位置／項目'}
                  </th>
                  <th className="px-3 py-1.5 font-medium whitespace-nowrap">
                    {view.surfaceHeaders?.[2] ?? '內容／狀態'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C2836]">
                {view.surfaceRows.map((row, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 text-[#E5B869] whitespace-nowrap align-top">
                      {row.time}
                    </td>
                    <td className="px-3 py-2 text-[#AFC0D4] align-top">
                      {row.zone}
                    </td>
                    <td className="px-3 py-2 text-[#E4ECF5] align-top">
                      {row.subject}
                      {row.note ? ` · ${row.note}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
              <span>{nonChipMeta ? nonChipMeta.forensicHeading : '底層原始紀錄（化驗分區）'}</span>
            </span>
            <span className={isAnalyzed ? 'text-[#E5B869]' : 'text-[#8FA4BE]'}>
              {isAnalyzed ? '已讀取' : '待化驗'}
            </span>
          </div>

          {!isAnalyzed ? (
            <div className="py-10 px-4 border border-dashed border-[#344459] bg-[#0E141C] text-center space-y-2">
              <Lock className="w-5 h-5 text-[#7F90A6] mx-auto" />
              <p className="text-[13px] text-[#C5D0DF] font-medium">
                {nonChipMeta ? nonChipMeta.lockedTitle : '隱藏分區與硬體校驗碼尚未讀取'}
              </p>
              <p className="text-[11.5px] text-[#8C9BB0] leading-relaxed">
                {nonChipMeta
                  ? nonChipMeta.lockedBody
                  : view.lockedBody ??
                    '請攜帶此證物前往「政府化驗所」進行初檢，方可讀取此裝置的底層紀錄。'}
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

