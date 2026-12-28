import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ArrowLeftRight, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { ConflictReason, EvidenceItem, ForensicComparisonResult } from '../types/game';
import { EvidenceCard } from './EvidenceCard';

const CONFLICT_REASONS: { id: ConflictReason; label: string; desc: string }[] = [
  { id: 'spacetime', label: '時空矛盾', desc: '時間偏移、跨區耗時不可能，或兩地紀錄互斥' },
  { id: 'physical', label: '物理矛盾', desc: '物件痕跡、環境條件、序號或生理特徵與表面紀錄不符' },
  { id: 'cognition', label: '認知矛盾', desc: '當事人說辭隱瞞或扭曲已知事實／他人操作' },
];

interface CompareModalProps {
  items: EvidenceItem[];
  analyzedEvidenceIds: string[];
  comparisons?: ForensicComparisonResult[];
  linkedSourceIds: Set<string>;
  initialAId?: string | null;
  initialBId?: string | null;
  headerTitle?: string;
  headerSubtitle?: string;
  errorMessage?: string | null;
  onClearError?: () => void;
  onConfirmCombine: (idA: string, idB: string, reason: ConflictReason) => void;
  onClose: () => void;
}

export const CompareModal: React.FC<CompareModalProps> = ({
  items,
  analyzedEvidenceIds,
  comparisons = [],
  linkedSourceIds,
  initialAId = null,
  initialBId = null,
  headerTitle = 'A / B 證據對比工作台',
  headerSubtitle = '從左側目錄分別選入證據 A 與證據 B 並排細閱，核對衝突後於下方判定矛盾類型。',
  errorMessage = null,
  onClearError,
  onConfirmCombine,
  onClose,
}) => {
  const comparableItems = useMemo(
    () => items.filter((e) => e.role !== 'contradiction'),
    [items]
  );

  const [slotAId, setSlotAId] = useState<string | null>(initialAId);
  const [slotBId, setSlotBId] = useState<string | null>(initialBId);
  const [activeSlot, setActiveSlot] = useState<'A' | 'B'>(() => {
    if (!initialAId) return 'A';
    if (!initialBId) return 'B';
    return 'A';
  });

  const itemA = slotAId ? comparableItems.find((e) => e.id === slotAId) ?? null : null;
  const itemB = slotBId ? comparableItems.find((e) => e.id === slotBId) ?? null : null;

  const groupedSidebar = useMemo(() => {
    const sortCode = (list: EvidenceItem[]) =>
      [...list].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    return [
      {
        label: '實體證物與化驗結果',
        items: sortCode(comparableItems.filter((e) => e.type === 'physical')),
      },
      {
        label: '數碼裝置與紀錄',
        items: sortCode(
          comparableItems.filter((e) => e.type === 'device' || e.type === 'record')
        ),
      },
      {
        label: '警方與法醫鑑識報告',
        items: sortCode(comparableItems.filter((e) => e.type === 'report')),
      },
      {
        label: '關係人口供筆錄',
        items: sortCode(comparableItems.filter((e) => e.type === 'testimony')),
      },
    ].filter((g) => g.items.length > 0);
  }, [comparableItems]);

  const handlePickFromSidebar = (id: string) => {
    onClearError?.();
    if (activeSlot === 'A') {
      if (slotBId === id) setSlotBId(null);
      setSlotAId(id);
      if (!slotBId || slotBId === id) setActiveSlot('B');
    } else {
      if (slotAId === id) setSlotAId(null);
      setSlotBId(id);
      if (!slotAId || slotAId === id) setActiveSlot('A');
    }
  };

  const handleSwap = () => {
    onClearError?.();
    setSlotAId(slotBId);
    setSlotBId(slotAId);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="A/B 證據對比視窗"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1360px] h-[92vh] bg-[#111720] border border-[#2E3B4E] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <header className="px-4 sm:px-6 py-3.5 bg-[#151C26] border-b border-[#253040] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="font-serif-tc text-lg sm:text-xl font-bold text-[#F4EFE6]">
              {headerTitle}
            </h2>
            <p className="text-[12px] text-[#9AA8BA] mt-0.5">
              {headerSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(itemA || itemB) && (
              <button
                type="button"
                onClick={() => {
                  onClearError?.();
                  setSlotAId(null);
                  setSlotBId(null);
                  setActiveSlot('A');
                }}
                className="h-9 px-3 bg-[#1B2430] hover:bg-[#253142] border border-[#344256] text-[#C5D0DF] text-[12px] flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">清空</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center bg-[#1B2430] hover:bg-[#253142] border border-[#344256] text-[#F4EFE6]"
              aria-label="關閉對比視窗"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body: Left Sidebar Menu + Right A/B Split Workspace */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] overflow-hidden">
          {/* Left Categorized Sidebar Menu */}
          <aside className="border-b lg:border-b-0 lg:border-r border-[#253040] bg-[#0E141C] flex flex-col min-h-0 max-h-[220px] lg:max-h-none">
            {/* Active Slot Selector */}
            <div className="p-3 border-b border-[#253040] grid grid-cols-2 gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveSlot('A')}
                className={`h-8 text-[12px] font-mono-tabular font-semibold border transition-colors ${
                  activeSlot === 'A'
                    ? 'bg-[#EFE6D5] text-[#1F1B18] border-[#EFE6D5]'
                    : 'bg-[#141B24] text-[#9AA8BA] border-[#2B3646] hover:text-[#EFE6D5]'
                }`}
              >
                選取證據 A
              </button>
              <button
                type="button"
                onClick={() => setActiveSlot('B')}
                className={`h-8 text-[12px] font-mono-tabular font-semibold border transition-colors ${
                  activeSlot === 'B'
                    ? 'bg-[#C9A063] text-[#1F1B18] border-[#C9A063]'
                    : 'bg-[#141B24] text-[#9AA8BA] border-[#2B3646] hover:text-[#EFE6D5]'
                }`}
              >
                選取證據 B
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-4" aria-label="證據目錄">
              {groupedSidebar.map((group) => (
                <div key={group.label} className="space-y-1.5">
                  <p className="px-1.5 text-[11px] font-mono-tabular text-[#8C9BB0] tracking-wide">
                    {group.label}（{group.items.length}）
                  </p>
                  <div className="space-y-1">
                    {group.items.map((ev) => {
                      const isA = slotAId === ev.id;
                      const isB = slotBId === ev.id;
                      const analyzed = analyzedEvidenceIds.includes(ev.id);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => handlePickFromSidebar(ev.id)}
                          className={`w-full text-left px-2.5 py-2 border transition-colors flex items-start justify-between gap-2 ${
                            isA
                              ? 'bg-[#26211A] border-[#EFE6D5] text-[#F4EFE6]'
                              : isB
                                ? 'bg-[#241E15] border-[#C9A063] text-[#F4EFE6]'
                                : 'bg-[#131922] border-[#222D3C] text-[#C5D0DF] hover:border-[#4B5E78] hover:text-[#F4EFE6]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular">
                              <span className="font-semibold text-[#EFE6D5]">{ev.code}</span>
                              {ev.isPhysical && analyzed && (
                                <CheckCircle2 className="w-3 h-3 text-[#86C99E] shrink-0" />
                              )}
                              {ev.isPhysical && !analyzed && (
                                <span className="text-[10px] text-[#C9A063]">未化驗</span>
                              )}
                            </div>
                            <p className="text-[12px] leading-snug truncate mt-0.5">{ev.title}</p>
                          </div>
                          {isA && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono-tabular font-bold bg-[#EFE6D5] text-[#1F1B18] shrink-0">
                              A
                            </span>
                          )}
                          {isB && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono-tabular font-bold bg-[#C9A063] text-[#1F1B18] shrink-0">
                              B
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>

          {/* Right Comparison Stage */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-4 items-start">
              {/* Slot A */}
              <div className="space-y-2 min-w-0">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#253040]">
                  <button
                    type="button"
                    onClick={() => setActiveSlot('A')}
                    className={`text-[12px] font-mono-tabular font-semibold ${
                      activeSlot === 'A' ? 'text-[#EFE6D5]' : 'text-[#8C9BB0]'
                    }`}
                  >
                    證據 A {activeSlot === 'A' ? '（目前選取欄）' : ''}
                  </button>
                  {itemA && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlotAId(null);
                        setActiveSlot('A');
                      }}
                      className="text-[11px] text-[#8C9BB0] hover:text-[#F4EFE6]"
                    >
                      移除
                    </button>
                  )}
                </div>
                {itemA ? (
                  <EvidenceCard
                    item={itemA}
                    isAnalyzed={analyzedEvidenceIds.includes(itemA.id)}
                    comparisons={comparisons.filter((r) => r.evidenceId === itemA.id)}
                    linkedContradiction={linkedSourceIds.has(itemA.id)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveSlot('A')}
                    className={`w-full min-h-[220px] border border-dashed p-6 text-center text-[13px] transition-colors ${
                      activeSlot === 'A'
                        ? 'border-[#EFE6D5] bg-[#18202B] text-[#EFE6D5]'
                        : 'border-[#344256] bg-[#131922] text-[#8C9BB0] hover:border-[#6A7F9B]'
                    }`}
                  >
                    請從左側目錄點選要放入「證據 A」的項目
                  </button>
                )}
              </div>

              {/* Swap Button */}
              <div className="flex md:pt-10 justify-center">
                <button
                  type="button"
                  onClick={handleSwap}
                  disabled={!itemA && !itemB}
                  className="h-9 px-2.5 bg-[#17202B] hover:bg-[#222F40] disabled:opacity-40 border border-[#344256] text-[#C9A063] flex items-center gap-1 text-[11.5px]"
                  title="對調 A 與 B"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span className="md:hidden">對調 A / B</span>
                </button>
              </div>

              {/* Slot B */}
              <div className="space-y-2 min-w-0">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#253040]">
                  <button
                    type="button"
                    onClick={() => setActiveSlot('B')}
                    className={`text-[12px] font-mono-tabular font-semibold ${
                      activeSlot === 'B' ? 'text-[#C9A063]' : 'text-[#8C9BB0]'
                    }`}
                  >
                    證據 B {activeSlot === 'B' ? '（目前選取欄）' : ''}
                  </button>
                  {itemB && (
                    <button
                      type="button"
                      onClick={() => {
                        setSlotBId(null);
                        setActiveSlot('B');
                      }}
                      className="text-[11px] text-[#8C9BB0] hover:text-[#F4EFE6]"
                    >
                      移除
                    </button>
                  )}
                </div>
                {itemB ? (
                  <EvidenceCard
                    item={itemB}
                    isAnalyzed={analyzedEvidenceIds.includes(itemB.id)}
                    comparisons={comparisons.filter((r) => r.evidenceId === itemB.id)}
                    linkedContradiction={linkedSourceIds.has(itemB.id)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveSlot('B')}
                    className={`w-full min-h-[220px] border border-dashed p-6 text-center text-[13px] transition-colors ${
                      activeSlot === 'B'
                        ? 'border-[#C9A063] bg-[#18202B] text-[#C9A063]'
                        : 'border-[#344256] bg-[#131922] text-[#8C9BB0] hover:border-[#6A7F9B]'
                    }`}
                  >
                    請從左側目錄點選要放入「證據 B」的項目
                  </button>
                )}
              </div>
            </div>

            </div>

            {/* Conflict Reason Selector stays visible without scrolling the evidence cards */}
            <div className="shrink-0 border-t border-[#253040] bg-[#111720] px-4 sm:px-6 py-3 space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-serif-tc text-[15px] font-bold text-[#F4EFE6]">
                  判定兩項證據的衝突原因
                </h3>
                {!itemA || !itemB ? (
                  <span className="text-[12px] text-[#9AA8BA]">
                    請先選齊證據 A 與證據 B，再點選衝突原因進行簽發
                  </span>
                ) : (
                  <span className="text-[12px] font-mono-tabular text-[#C9A063]">
                    {itemA.code} × {itemB.code}
                  </span>
                )}
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 bg-[#2A1C16] border border-[#C98A2E] text-[#FBF0D9] text-[12.5px] leading-snug flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-[#E5B45B] shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {CONFLICT_REASONS.map((r) => {
                  const ready = Boolean(itemA && itemB);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={!ready}
                      onClick={() => itemA && itemB && onConfirmCombine(itemA.id, itemB.id, r.id)}
                      className="text-left px-3 py-2.5 bg-[#151C26] hover:bg-[#1E2938] disabled:opacity-45 disabled:hover:bg-[#151C26] border border-[#2B3646] hover:border-[#C9A063] transition-colors"
                    >
                      <span className="block text-[13.5px] font-semibold text-[#F4EFE6]">
                        {r.label}
                      </span>
                      <span className="block text-[11px] text-[#9AA8BA] leading-snug">
                        {r.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
