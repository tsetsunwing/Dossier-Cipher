import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, ArrowRight, BookOpen, Clock, History, Phone, PhoneCall, RotateCcw } from 'lucide-react';
import {
  ActiveSession,
  CaseData,
  ConflictReason,
  EvidenceItem,
  EvidenceType,
} from '../types/game';
import { CharacterPortrait } from './visuals/CharacterPortrait';
import { EvidenceCard } from './EvidenceCard';
import { CompareModal } from './CompareModal';
import { TimelineModal } from './TimelineModal';
import { ApBadge } from './visuals/ApBadge';
import { buildInterrogationTimelineEntries } from '../utils/interrogationBuilder';
import { soundManager } from '../utils/soundManager';

type DeskFilter = 'all' | EvidenceType | 'contradiction';

const FILTER_TABS: { id: DeskFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'contradiction', label: '矛盾卡' },
  { id: 'physical', label: '實體證物' },
  { id: 'testimony', label: '口供' },
  { id: 'device', label: '數碼裝置' },
  { id: 'report', label: '報告' },
];

interface OfficeViewProps {
  caseData: CaseData;
  session: ActiveSession;
  visibleEvidence: EvidenceItem[];
  unreadEvidenceIds: string[];
  onAskCallTopic: (topicId: string) => void;
  onAcceptCall: (target: 'office' | 'scene') => void;
  onMarkRead: (evidenceId: string) => void;
  onRequestHint: () => void;
  onDismissHint: () => void;
  onCardClick: (evidenceId: string) => void;
  onStartCombine: (idA: string, idB: string) => void;
  onConfirmCombine: (
    idA: string,
    idB: string,
    reason: ConflictReason
  ) => { ok: boolean; error?: string };
  onCancelCombine: () => void;
  onCancelSelect: () => void;
  onInspectEvidence: (item: EvidenceItem) => void;
  onOpenLocation: (loc: 'scene' | 'police' | 'lab') => void;
  onOpenHandbook: () => void;
  onOpenHistory: () => void;
}

export const OfficeView: React.FC<OfficeViewProps> = ({
  caseData,
  session,
  visibleEvidence,
  unreadEvidenceIds,
  onAskCallTopic,
  onAcceptCall,
  onMarkRead,
  onRequestHint,
  onDismissHint,
  onCardClick,
  onStartCombine,
  onConfirmCombine,
  onCancelCombine,
  onCancelSelect,
  onInspectEvidence,
  onOpenLocation,
  onOpenHandbook,
  onOpenHistory,
}) => {
  const [filter, setFilter] = useState<DeskFilter>('all');
  const [compareOpen, setCompareOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  const selectedItem = session.selectedEvidenceId
    ? visibleEvidence.find((e) => e.id === session.selectedEvidenceId) ?? null
    : null;

  const filtered = [...visibleEvidence]
    .filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'contradiction') return item.role === 'contradiction';
      return item.role !== 'contradiction' && item.type === filter;
    })
    .sort((a, b) => {
      if (a.role === 'contradiction' && b.role !== 'contradiction') return -1;
      if (a.role !== 'contradiction' && b.role === 'contradiction') return 1;
      return a.code.localeCompare(b.code, undefined, { numeric: true });
    });

  const activeItem =
    (previewId && filtered.find((x) => x.id === previewId)) ||
    (selectedItem && filtered.find((x) => x.id === selectedItem.id)) ||
    filtered[0] ||
    null;

  useEffect(() => {
    if (!session.callAccepted || !activeItem) return;
    if (unreadEvidenceIds.includes(activeItem.id)) {
      onMarkRead(activeItem.id);
    }
  }, [session.callAccepted, activeItem, unreadEvidenceIds, onMarkRead]);

  // Incoming Police Call screen before unlocking Scene / Police / Lab (Q1b)
  if (!session.callAccepted) {
    const asked = session.callAskedTopicIds;
    return (
      <div className="max-w-[820px] mx-auto px-4 sm:px-6 py-8 sm:py-12 pb-20 animate-fade-up">
        <section className="bg-[#131922]/95 border border-[#2B3646] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#253040]">
            <div className="flex items-center gap-2 text-[#C9A063] font-mono-tabular text-[12px]">
              <PhoneCall className="w-4 h-4" />
              <span>警署專線來電 · {caseData.caseCode}</span>
            </div>
            <span className="text-[12px] font-mono-tabular text-[#8C9BB0]">
              {caseData.backgroundName}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[160px_minmax(0,1fr)] gap-6 items-start">
            <div className="flex flex-col items-center space-y-2">
              <CharacterPortrait
                spec={caseData.liaisonPortrait}
                expression="calm"
                name={caseData.liaisonName}
                size="md"
              />
              <div className="text-center">
                <p className="font-serif-tc text-[15px] font-bold text-[#F4EFE6]">
                  {caseData.liaisonName}
                </p>
                <p className="text-[11.5px] text-[#9AA8BA]">重案組聯絡警官</p>
              </div>
            </div>

            <div className="space-y-4">
              <blockquote className="bg-[#EFE6D5] text-[#1F1B18] border border-[#C9BEA8] px-4 py-3.5 font-serif-tc text-[15.5px] leading-relaxed">
                {caseData.policeCallIntro}
              </blockquote>

              {/* Optional questions before accepting the case */}
              <div className="space-y-2">
                <p className="text-[12px] text-[#9AA8BA]">可向聯絡警官先確認基本案情（選填）：</p>
                <div className="flex flex-wrap gap-2">
                  {caseData.policeCallTopics.map((topic) => {
                    const isAsked = asked.includes(topic.id);
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() => onAskCallTopic(topic.id)}
                        className={`px-3 py-1.5 text-[12.5px] border transition-colors ${
                          isAsked
                            ? 'bg-[#1D2835] border-[#4B6482] text-[#E6E8EC]'
                            : 'bg-[#0F151D] border-[#2B3646] text-[#C5D0DF] hover:border-[#C9A063]'
                        }`}
                      >
                        {topic.label}
                        {isAsked ? ' · 已問' : ''}
                      </button>
                    );
                  })}
                </div>

                {asked.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {asked.map((tid) => {
                      const t = caseData.policeCallTopics.find((x) => x.id === tid);
                      if (!t) return null;
                      return (
                        <div
                          key={tid}
                          className="px-3.5 py-2.5 bg-[#0F151D] border border-[#253040] text-[13px] leading-relaxed"
                        >
                          <span className="block text-[11px] text-[#8C9BB0] mb-0.5">{t.label}</span>
                          <span className="text-[#E6E8EC]">{t.answerLine}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-3 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#253040]">
                <button
                  type="button"
                  onClick={() => onAcceptCall('office')}
                  className="h-10 px-5 bg-[#EFE6D5] hover:bg-[#F7F1E5] text-[#1F1B18] text-[13.5px] font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4" />
                  先查閱卷宗
                </button>
                <button
                  type="button"
                  onClick={() => onAcceptCall('scene')}
                  className="h-10 px-5 bg-[#B93838] hover:bg-[#C94444] text-[#F9F4EC] text-[13.5px] font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  直接前往現場
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const linkedSourceIds = new Set<string>();
  for (const cpId of session.discoveredContradictionIds) {
    const cp = caseData.contradictionPairs.find((p) => p.id === cpId);
    if (cp) {
      linkedSourceIds.add(cp.evidenceAId);
      linkedSourceIds.add(cp.evidenceBId);
    }
  }

  const unreadSet = new Set(unreadEvidenceIds);
  const hasUnreadForFilter = (f: DeskFilter) =>
    visibleEvidence.some((item) => {
      if (!unreadSet.has(item.id)) return false;
      if (f === 'all') return true;
      if (f === 'contradiction') return item.role === 'contradiction';
      return item.role !== 'contradiction' && item.type === f;
    });

  const showCompareModal = compareOpen || Boolean(session.pendingCombineIds);
  const initialCompareA = session.pendingCombineIds?.[0] ?? session.selectedEvidenceId ?? null;
  const initialCompareB = session.pendingCombineIds?.[1] ?? null;

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 space-y-6 animate-fade-up">
      {/* Compact Header Strip */}
      <section className="space-y-2 pb-4 border-b border-[#253040]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[12px] font-mono-tabular text-[#9AA8BA]">
            <span>{caseData.caseCode}</span>
            <span aria-hidden="true">·</span>
            <span>{caseData.backgroundName}</span>
            <span aria-hidden="true">·</span>
            <span>死亡時間窗 {caseData.deathWindow}</span>
            <span aria-hidden="true">·</span>
            <span>編號 {caseData.seed}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundManager.playSfx('paper');
                setCompareOpen(true);
              }}
              className="h-8 px-3 bg-[#B93838] hover:bg-[#C94444] text-[#F9F4EC] text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>A / B 對比視窗</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundManager.playSfx('paper');
                onOpenHandbook();
              }}
              className="h-8 px-2.5 bg-[#17202B] hover:bg-[#202C3B] border border-[#344256] text-[#EFE6D5] text-[12px] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#C9A063]" />
              <span>鑑識參考書櫃</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundManager.playSfx('paper');
                setTimelineOpen(true);
              }}
              className="h-8 px-2.5 bg-[#17202B] hover:bg-[#202C3B] border border-[#344256] text-[#EFE6D5] text-[12px] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Clock className="w-3.5 h-3.5 text-[#C9A063]" />
              <span>案件時間軸</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundManager.playSfx('phone_pickup');
                onRequestHint();
              }}
              className="h-8 px-2.5 bg-[#17202B] hover:bg-[#202C3B] border border-[#344256] text-[#EFE6D5] text-[12px] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-[#C9A063]" />
              <span>致電警官查詢方向</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundManager.playSfx('paper');
                onOpenHistory();
              }}
              className="h-8 px-2.5 bg-[#141B24] hover:bg-[#1E2733] border border-[#2B3646] text-[#C5D0DF] text-[12px] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              <span>紀錄</span>
            </button>
          </div>
        </div>

        <h1 className="font-serif-tc text-2xl sm:text-[26px] font-bold text-[#F4EFE6]">
          偵探事務所 — {caseData.victimName} 遇害案
        </h1>
        <p className="text-[13.5px] leading-relaxed text-[#C5D0DF] w-full">
          {caseData.briefingSummary}
        </p>
      </section>

      {/* Hint from Liaison Officer (Q14c) */}
      {session.policeHintText && (
        <div className="bg-[#1A2430] border border-[#485E7A] px-4 py-3 flex items-center justify-between gap-4 text-[13px]">
          <div className="flex items-start gap-3 min-w-0">
            <Phone className="w-4 h-4 text-[#C9A063] shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <span className="font-mono-tabular text-[11px] text-[#C9A063]">
                {caseData.liaisonName}（聯絡警官建議）
              </span>
              <p className="text-[#E6E8EC]">{session.policeHintText}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismissHint}
            className="h-8 px-4 bg-[#263547] hover:bg-[#31455C] border border-[#5B7494] text-[#F4EFE6] text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            OK
          </button>
        </div>
      )}

      {/* Master-Detail Left Sidebar Evidence Desk */}
      <section className="space-y-4 min-w-0">
        <div>
          <h2 className="font-serif-tc text-[17px] font-bold text-[#F4EFE6]">
            已收集證物與卷宗
          </h2>
          <p className="text-[12px] text-[#8C9BB0] mt-0.5">
            左側選擇證物即可在右側閱讀完整內容，或點選右上「A / B 對比視窗」並排核對衝突。
          </p>
        </div>

        {selectedItem && (
          <div className="px-3.5 py-2.5 bg-[#1B2430] border border-[#B93838]/70 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
            <span className="text-[#F4EFE6]">
              已選取比對 A：<strong className="font-mono-tabular">{selectedItem.code}</strong>（{selectedItem.title}）— 請點選另一項證物的「配對為 B」或拖曳至左側項目
            </span>
            <button
              type="button"
              onClick={onCancelSelect}
              className="text-[12px] text-[#9AA8BA] hover:text-[#F4EFE6] flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              取消選取
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-5 items-start">
          {/* Left Sidebar: Filter + Grouped Evidence List */}
          <aside className="bg-[#121821] border border-[#2B3646] flex flex-col max-h-[calc(100vh-230px)] overflow-hidden">
            <div className="p-2 border-b border-[#253040] flex flex-nowrap gap-1 bg-[#10161F] overflow-x-auto">
              {FILTER_TABS.map((tab) => {
                const tabUnread = hasUnreadForFilter(tab.id);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`relative px-2 py-1 text-[11.5px] whitespace-nowrap transition-colors ${
                      filter === tab.id
                        ? 'bg-[#EFE6D5] text-[#1F1B18] font-medium'
                        : 'text-[#9AA8BA] hover:text-[#EFE6D5] bg-[#161E29]'
                    }`}
                  >
                    {tab.label}
                    {tabUnread && (
                      <span
                        aria-label="有未讀證物"
                        className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#D64B4B]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto">
              {filtered.length === 0 ? (
                <p className="p-6 text-center text-[12.5px] text-[#8C9BB0]">
                  此分類暫無證據
                </p>
              ) : (
                [
                  {
                    key: 'contradiction',
                    label: '矛盾發現卡',
                    items: filtered.filter((e) => e.role === 'contradiction'),
                  },
                  {
                    key: 'physical',
                    label: '實體證物',
                    items: filtered.filter((e) => e.role !== 'contradiction' && e.type === 'physical'),
                  },
                  {
                    key: 'device',
                    label: '數碼與紀錄',
                    items: filtered.filter(
                      (e) => e.role !== 'contradiction' && (e.type === 'device' || e.type === 'record')
                    ),
                  },
                  {
                    key: 'report',
                    label: '鑑識報告',
                    items: filtered.filter((e) => e.role !== 'contradiction' && e.type === 'report'),
                  },
                  {
                    key: 'testimony',
                    label: '口供筆錄',
                    items: filtered.filter((e) => e.role !== 'contradiction' && e.type === 'testimony'),
                  },
                ]
                  .filter((g) => g.items.length > 0)
                  .map((group) => (
                    <div key={group.key}>
                      <div className="px-3 py-1.5 bg-[#0E141C] border-y border-[#1E2836] flex items-center justify-between text-[11px] font-mono-tabular text-[#8C9BB0]">
                        <span>{group.label}</span>
                        <span>{group.items.length}</span>
                      </div>
                      <div className="divide-y divide-[#1C2532]">
                        {group.items.map((item) => {
                          const activeId =
                            (previewId && filtered.some((x) => x.id === previewId) ? previewId : null) ??
                            (selectedItem && filtered.some((x) => x.id === selectedItem.id)
                              ? selectedItem.id
                              : filtered[0]?.id ?? null);
                          const isViewing = activeId === item.id;
                          const isSelectedA = session.selectedEvidenceId === item.id;
                          const analyzed = session.analyzedEvidenceIds.includes(item.id);
                          const linked = linkedSourceIds.has(item.id);
                          const isUnread = unreadSet.has(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              draggable={item.role !== 'contradiction'}
                              onClick={() => {
                                if (previewId !== item.id) {
                                  soundManager.playSfx('paper');
                                }
                                setPreviewId(item.id);
                                if (isUnread) onMarkRead(item.id);
                              }}
                              onDragStart={(e) => {
                                setDraggedId(item.id);
                                e.dataTransfer.setData('text/plain', item.id);
                              }}
                              onDragOver={(e) => {
                                if (draggedId && draggedId !== item.id && item.role !== 'contradiction') {
                                  e.preventDefault();
                                  setDragOverId(item.id);
                                }
                              }}
                              onDragLeave={() => {
                                if (dragOverId === item.id) setDragOverId(null);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                const src = e.dataTransfer.getData('text/plain') || draggedId;
                                setDragOverId(null);
                                setDraggedId(null);
                                if (src && src !== item.id && item.role !== 'contradiction') {
                                  onStartCombine(src, item.id);
                                }
                              }}
                              className={`relative w-full text-left px-3.5 py-2.5 border-l-2 transition-colors space-y-1 ${
                                dragOverId === item.id && draggedId !== item.id
                                  ? 'bg-[#2A191B] border-l-[#D64B4B] text-[#F4EFE6]'
                                  : isViewing
                                    ? 'bg-[#1D2835] border-l-[#C9A063] text-[#F4EFE6]'
                                    : 'border-l-transparent text-[#C5D0DF] hover:bg-[#17202C]'
                              }`}
                            >
                              {isUnread && (
                                <span
                                  aria-label="未讀"
                                  className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#D64B4B]"
                                />
                              )}
                              <div className="flex items-center justify-between gap-2 pr-3">
                                <span
                                  className={`font-mono-tabular text-[11px] font-semibold ${
                                    item.role === 'contradiction' ? 'text-[#F28B82]' : 'text-[#C9A063]'
                                  }`}
                                >
                                  {item.code}
                                </span>
                                <div className="flex items-center gap-1">
                                  {isSelectedA && (
                                    <span className="rounded-full border border-[#D64B4B] bg-[#2D181A] px-1.5 h-4 inline-flex items-center text-[9.5px] font-mono-tabular text-[#F5B4B0]">
                                      A
                                    </span>
                                  )}
                                  {linked && (
                                    <span className="rounded-full border border-[#4A8A65] bg-[#16261D] px-1.5 h-4 inline-flex items-center text-[9.5px] font-mono-tabular text-[#9BE0B2]">
                                      已配對
                                    </span>
                                  )}
                                  {item.isPhysical && analyzed && (
                                    <span className="rounded-full border border-[#4A708B] bg-[#162430] px-1.5 h-4 inline-flex items-center text-[9.5px] font-mono-tabular text-[#A9D0EE]">
                                      已化驗
                                    </span>
                                  )}
                                </div>
                              </div>
                              <p className="font-serif-tc text-[13px] font-bold leading-snug line-clamp-2 pr-2">
                                {item.title}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </aside>

          {/* Right Detail Panel */}
          {(() => {
            if (!activeItem) {
              return (
                <div className="p-10 text-center border border-[#253040] bg-[#141B24]/70 text-[13px] text-[#8C9BB0]">
                  目前未收集到符合此分類的證據，請先前往「案發現場」採證或到「警署」問話。
                </div>
              );
            }

            const isSelectedA = session.selectedEvidenceId === activeItem.id;
            const canPairAsB =
              Boolean(selectedItem) &&
              selectedItem!.id !== activeItem.id &&
              activeItem.role !== 'contradiction';

            return (
              <div className="space-y-3 min-w-0 max-w-full overflow-x-auto">
                <EvidenceCard
                  item={activeItem}
                  isAnalyzed={session.analyzedEvidenceIds.includes(activeItem.id)}
                  comparisons={(session.labComparisons ?? []).filter(
                    (r) => r.evidenceId === activeItem.id
                  )}
                  draggable={activeItem.role !== 'contradiction'}
                  selected={isSelectedA}
                  justStamped={session.recentStampId === activeItem.id}
                  linkedContradiction={linkedSourceIds.has(activeItem.id)}
                />

                {activeItem.role !== 'contradiction' && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {canPairAsB ? (
                      <button
                        type="button"
                        onClick={() => onStartCombine(selectedItem!.id, activeItem.id)}
                        className="h-9 px-4 bg-[#B93838] hover:bg-[#C94444] text-[#F9F4EC] text-[12.5px] font-medium flex items-center gap-1.5"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>與 {selectedItem!.code} 配對為 B</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onCardClick(activeItem.id)}
                        className={`h-9 px-4 text-[12.5px] font-medium border transition-colors ${
                          isSelectedA
                            ? 'bg-[#2A191B] border-[#B93838] text-[#F5B4B0]'
                            : 'bg-[#1D2835] hover:bg-[#263445] border-[#44627E] text-[#F4EFE6]'
                        }`}
                      >
                        {isSelectedA ? '取消選為 A' : '設為比對項目 A'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCompareOpen(true)}
                      className="h-9 px-3.5 bg-[#1B2430] hover:bg-[#263345] border border-[#C9A063]/60 text-[#F3D8A0] text-[12.5px] flex items-center gap-1.5"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>在對比視窗開啟</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </section>

      {/* Full A/B Evidence Comparison Window with Sidebar Menu */}
      {showCompareModal && (
        <CompareModal
          items={visibleEvidence}
          analyzedEvidenceIds={session.analyzedEvidenceIds}
          comparisons={session.labComparisons ?? []}
          linkedSourceIds={linkedSourceIds}
          initialAId={initialCompareA}
          initialBId={initialCompareB}
          errorMessage={compareError}
          onClearError={() => setCompareError(null)}
          onConfirmCombine={(idA, idB, reason) => {
            const res = onConfirmCombine(idA, idB, reason);
            if (res.ok) {
              setCompareError(null);
              setCompareOpen(false);
            } else {
              setCompareError(res.error ?? '此兩項證據之間並無直接事實衝突。');
            }
          }}
          onClose={() => {
            setCompareError(null);
            setCompareOpen(false);
            onCancelCombine();
          }}
        />
      )}

      {timelineOpen && (
        <TimelineModal
          visibleEvidence={visibleEvidence}
          analyzedEvidenceIds={session.analyzedEvidenceIds}
          discoveredContradictionIds={session.discoveredContradictionIds}
          extraEntries={buildInterrogationTimelineEntries(caseData, session)}
          onClose={() => setTimelineOpen(false)}
        />
      )}
    </div>
  );
};
