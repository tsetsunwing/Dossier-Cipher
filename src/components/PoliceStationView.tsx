import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  MessageSquare,
  Send,
} from 'lucide-react';
import {
  ActiveSession,
  CaseData,
  ConflictReason,
  EvidenceItem,
  InterrogationTopic,
  QuestionCategory,
  SuspectMood,
} from '../types/game';
import { CharacterPortrait } from './visuals/CharacterPortrait';
import { ApBadge } from './visuals/ApBadge';
import { CompareModal } from './CompareModal';
import {
  QUESTION_CATEGORY_META,
  buildCategorizedTopics,
} from '../utils/interrogationBuilder';
import { soundManager } from '../utils/soundManager';

function getMoodMeta(trust: number): { mood: SuspectMood; label: string; textClass: string; barClass: string } {
  if (trust >= 70) {
    return { mood: 'cooperative', label: '合作', textClass: 'text-[#86C99E]', barClass: 'bg-[#5E9A74]' };
  }
  if (trust < 35) {
    return { mood: 'hostile', label: '敵對', textClass: 'text-[#F28B82]', barClass: 'bg-[#D64B4B]' };
  }
  return { mood: 'guarded', label: '戒備', textClass: 'text-[#E5B45B]', barClass: 'bg-[#C9963B]' };
}

interface PoliceStationViewProps {
  caseData: CaseData;
  session: ActiveSession;
  visibleEvidence: EvidenceItem[];
  recentCardReveal?: {
    id: number;
    suspectId: string;
    cardCode: string;
    title: string;
    isNew: boolean;
  } | null;
  onSelectSuspect: (suspectId: string) => void;
  onAskTopic: (suspectId: string, topic: InterrogationTopic) => void;
  onPresentEvidence: (suspectId: string, evidenceId: string) => void;
  onConfirmCombineInStation: (
    suspectId: string,
    idA: string,
    idB: string,
    reason: ConflictReason
  ) => { ok: boolean; error?: string };
}

export const PoliceStationView: React.FC<PoliceStationViewProps> = ({
  caseData,
  session,
  visibleEvidence,
  recentCardReveal = null,
  onSelectSuspect,
  onAskTopic,
  onPresentEvidence,
  onConfirmCombineInStation,
}) => {
  const activeSuspectId = session.activeSuspectId ?? caseData.suspects[0].id;
  const suspect =
    caseData.suspects.find((s) => s.id === activeSuspectId) ?? caseData.suspects[0];
  const askedTopics = session.askedTopicsBySuspect[suspect.id] ?? [];
  const canConfront = askedTopics.length >= 1;
  const chatHistory = session.chatHistoryBySuspect?.[suspect.id] ?? [];

  const [category, setCategory] = useState<QuestionCategory>('spacetime');
  const [chosenEvidenceId, setChosenEvidenceId] = useState<string>(
    () =>
      visibleEvidence.find((e) => e.role === 'contradiction')?.id ??
      visibleEvidence[0]?.id ??
      ''
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [showRevealCard, setShowRevealCard] = useState(false);
  const [shaking, setShaking] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const linkedSourceIds = useMemo(() => {
    const s = new Set<string>();
    for (const cpId of session.discoveredContradictionIds) {
      const cp = caseData.contradictionPairs.find((p) => p.id === cpId);
      if (cp) {
        s.add(cp.evidenceAId);
        s.add(cp.evidenceBId);
      }
    }
    return s;
  }, [session.discoveredContradictionIds, caseData.contradictionPairs]);

  const storedExpression = session.suspectExpressions[suspect.id];
  const trustForPortrait = session.suspectTrust?.[suspect.id] ?? 55;
  const expression =
    storedExpression === 'broken' || storedExpression === 'nervous'
      ? storedExpression
      : trustForPortrait >= 70
        ? 'calm'
        : trustForPortrait < 35
          ? 'angry'
          : 'guarded';

  const expandedTopics = useMemo(
    () => buildCategorizedTopics(caseData, suspect, session),
    [caseData, suspect, session]
  );
  const activeCategoryTopics = expandedTopics.filter((t) => t.category === category);
  const activeCategoryMeta =
    QUESTION_CATEGORY_META.find((c) => c.id === category) ?? QUESTION_CATEGORY_META[0];

  const suspectLogs = session.confrontLog.filter((entry) => entry.suspectId === suspect.id);
  const latestLog = suspectLogs[0] ?? null;

  const sortedEvidence = [...visibleEvidence].sort((a, b) => {
    if (a.role === 'contradiction' && b.role !== 'contradiction') return -1;
    if (a.role !== 'contradiction' && b.role === 'contradiction') return 1;
    return a.code.localeCompare(b.code, undefined, { numeric: true });
  });

  const handlePresent = () => {
    if (!canConfront) return;
    const idToUse =
      sortedEvidence.some((e) => e.id === chosenEvidenceId)
        ? chosenEvidenceId
        : sortedEvidence[0]?.id;
    if (!idToUse) return;
    onPresentEvidence(suspect.id, idToUse);
  };

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chatHistory.length, suspect.id, showRevealCard]);

  useEffect(() => {
    if (latestLog && latestLog.result === 'miss') {
      setShaking(true);
      const t = setTimeout(() => setShaking(false), 350);
      return () => clearTimeout(t);
    }
  }, [latestLog?.id]);

  // Stage 2 reveal: briefly let the suspect's reaction land first, then display the issued contradiction card
  useEffect(() => {
    if (!recentCardReveal || recentCardReveal.suspectId !== suspect.id) {
      setShowRevealCard(false);
      return;
    }
    setShowRevealCard(false);
    const t = window.setTimeout(() => {
      setShowRevealCard(true);
      soundManager.playSfx('match_chime');
    }, 650);
    return () => window.clearTimeout(t);
  }, [recentCardReveal?.id, suspect.id]);

  return (
    <div className="max-w-[1340px] mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 space-y-5 animate-fade-up">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#253040]">
        <div>
          <h1 className="font-serif-tc text-2xl font-bold text-[#F4EFE6]">警署問話室</h1>
          <p className="text-[13px] text-[#9AA8BA] mt-1">
            請按分類挑選關鍵問題盤問；至少問過 1 題後即開放出示證據對質，無關指證扣 2 AP。
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-6 items-start">
        {/* Suspect Picker List */}
        <aside className="space-y-2">
          {caseData.suspects.map((s) => {
            const active = s.id === suspect.id;
            const exp = session.suspectExpressions[s.id] ?? 'calm';
            const updated = session.updatedSuspectIds.includes(s.id);
            const askedCount = (session.askedTopicsBySuspect[s.id] ?? []).length;
            const trustVal = session.suspectTrust?.[s.id] ?? 55;
            const moodMeta = getMoodMeta(trustVal);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id !== suspect.id) soundManager.playSfx('paper');
                  onSelectSuspect(s.id);
                }}
                className={`w-full text-left p-3 border flex items-center gap-3 transition-colors ${
                  active
                    ? 'bg-[#1D2736] border-[#C9A063]'
                    : 'bg-[#141B24] border-[#2B3646] hover:border-[#4B5E78]'
                }`}
              >
                <CharacterPortrait
                  spec={s.portrait}
                  expression={exp}
                  name={s.name}
                  size="sm"
                  className="shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-serif-tc text-[14px] font-bold text-[#F4EFE6] truncate">
                      {s.name}
                    </p>
                    <span className={`text-[10.5px] font-mono-tabular shrink-0 ${moodMeta.textClass}`}>
                      {moodMeta.label}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[#9AA8BA] truncate">
                    {s.role} · {s.relation}
                  </p>
                  <p className="text-[11px] font-mono-tabular mt-0.5 text-[#8C9BB0]">
                    {updated ? (
                      <span className="text-[#8CC6A0]">口供已更新</span>
                    ) : (
                      <span>已提問 {askedCount} 題</span>
                    )}
                  </p>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Interrogation Stage */}
        <section
          className={`bg-[#131922] border border-[#2D394A] p-5 sm:p-7 grid grid-cols-1 md:grid-cols-[220px_minmax(0,1fr)] gap-6 items-start ${
            shaking ? 'animate-noir-shake' : ''
          }`}
        >
          {/* Portrait */}
          <div className="flex flex-col items-center space-y-2.5">
            <div key={`${suspect.id}-${expression}`} className="animate-portrait-shift">
              <CharacterPortrait
                spec={suspect.portrait}
                expression={expression}
                name={suspect.name}
                size="lg"
              />
            </div>
            <div className="text-center space-y-0.5">
              <h2 className="font-serif-tc text-xl font-bold text-[#F4EFE6]">
                {suspect.name}
                <span className="ml-2 font-mono-tabular text-[12px] font-normal text-[#8C9BB0]">
                  {suspect.age} 歲
                </span>
              </h2>
              <p className="text-[12px] text-[#9AA8BA]">{suspect.role} · {suspect.relation}</p>
              {(suspect.heightCm || suspect.handedness) && (
                <p className="text-[11px] font-mono-tabular text-[#8C9BB0]">
                  {suspect.heightCm ? `${suspect.heightCm} cm` : ''}
                  {suspect.heightCm && suspect.handedness ? ' · ' : ''}
                  {suspect.handedness === 'left' ? '慣用左手' : suspect.handedness === 'right' ? '慣用右手' : ''}
                </p>
              )}
            </div>
            {(() => {
              const trustVal = session.suspectTrust?.[suspect.id] ?? 55;
              const moodMeta = getMoodMeta(trustVal);
              return (
                <div className="w-full max-w-[200px] pt-1 space-y-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                      <span className="text-[#9AA8BA]">態度：{moodMeta.label}</span>
                      <span className={moodMeta.textClass}>信任 {trustVal}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[#0E141C] border border-[#253040] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${moodMeta.barClass}`}
                        style={{ width: `${Math.max(4, Math.min(100, trustVal))}%` }}
                      />
                    </div>
                    <p className="text-[10.5px] text-[#7D8DA3] leading-snug">
                      信任越高越易透露他人私事；敵對時會拒絕回答八卦追問。
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Categorized Question Menu + Chronological Transcript + Confront */}
          <div className="space-y-4 min-w-0">
            {/* Step 1: Category tabs + specific questions */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#9AA8BA]">
                <span className="flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#C9A063]" />
                  <span>詢問分類與問題</span>
                </span>
                <span className="font-mono-tabular text-[11.5px]">
                  已問 {askedTopics.length} 題
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 bg-[#0E141C] p-1 border border-[#253040]">
                {QUESTION_CATEGORY_META.map((cat) => {
                  const list = expandedTopics.filter((t) => t.category === cat.id);
                  const unlockedCount = list.filter((t) => !t.locked).length;
                  const askedInCat = list.filter((t) => askedTopics.includes(t.id)).length;
                  const isActive = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`px-2.5 py-1.5 text-[12px] flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-[#EFE6D5] text-[#1F1B18] font-medium'
                          : 'text-[#B6C2D2] hover:text-[#F4EFE6] bg-[#141C27]'
                      }`}
                    >
                      {cat.id === 'targeted' && unlockedCount === 0 && (
                        <Lock className="w-3 h-3 opacity-75 shrink-0" />
                      )}
                      <span>{cat.label}</span>
                      <span className="font-mono-tabular text-[10.5px] opacity-75">
                        {cat.id === 'targeted'
                          ? `${unlockedCount}/${list.length}`
                          : `${askedInCat}/${list.length}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11.5px] text-[#8C9BB0]">{activeCategoryMeta.hint}</p>

              <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                {activeCategoryTopics.map((topic) => {
                  const isAsked = askedTopics.includes(topic.id);
                  const isLocked = topic.locked && !isAsked;
                  const noAp = !isAsked && !isLocked && session.ap < 1;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      disabled={isAsked || isLocked || noAp}
                      onClick={() => onAskTopic(suspect.id, topic)}
                      className={`w-full px-3.5 py-2.5 text-left border flex items-center justify-between gap-3 transition-colors ${
                        isAsked
                          ? 'bg-[#18212C] border-[#2E3C4E] text-[#8899AE] cursor-default'
                          : isLocked
                            ? 'bg-[#10151D] border-[#222C3A] text-[#6B7A8F] cursor-not-allowed'
                            : noAp
                              ? 'bg-[#141A23] border-[#253040] text-[#6B7A8F] cursor-not-allowed'
                              : 'bg-[#0F151D] border-[#C9A063]/55 text-[#F4EFE6] hover:bg-[#1D2835] hover:border-[#C9A063]'
                      }`}
                    >
                      <div className="min-w-0 flex items-start gap-2">
                        {isAsked ? (
                          <Check className="w-3.5 h-3.5 text-[#8CC6A0] shrink-0 mt-0.5" />
                        ) : isLocked ? (
                          <Lock className="w-3.5 h-3.5 text-[#6B7A8F] shrink-0 mt-0.5" />
                        ) : (
                          <MessageSquare className="w-3.5 h-3.5 text-[#C9A063] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium leading-snug">{topic.label}</p>
                          {isLocked && topic.lockedReason && (
                            <p className="text-[11px] text-[#7A8798] mt-0.5">
                              解鎖條件：{topic.lockedReason}
                            </p>
                          )}
                        </div>
                      </div>
                      {isAsked ? (
                        <span className="inline-flex items-center rounded-full border border-[#3E644D] bg-[#16231C] px-2 h-5 text-[10px] font-mono-tabular text-[#9AD1AE] shrink-0">
                          已問
                        </span>
                      ) : isLocked ? (
                        <span className="inline-flex items-center rounded-full border border-[#2C3646] bg-[#151B24] px-2 h-5 text-[10px] font-mono-tabular text-[#7A8798] shrink-0">
                          未解鎖
                        </span>
                      ) : (
                        <ApBadge cost={1} disabled={noAp} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Chronological Chat History Transcript */}
            <div className="bg-[#0E141C] border border-[#253040] p-3.5 sm:p-4 max-h-[300px] overflow-y-auto space-y-3">
              {chatHistory.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-[#8C9BB0]">
                  尚未開始問話。請先從上方分類挑選 1 條感興趣的問題開始盤問。
                </p>
              ) : (
                chatHistory.map((entry) => {
                  const playerText =
                    entry.questionLine ||
                    (entry.kind === 'confront' ? entry.label : entry.label);
                  const playerTag =
                    entry.kind === 'confront'
                      ? entry.label.startsWith('出示') || entry.label.startsWith('雙證')
                        ? '偵探 · 證據對質'
                        : `偵探 · ${entry.label}`
                      : `偵探 · ${entry.label}`;

                  return (
                    <div
                      key={entry.id}
                      className="space-y-2 pb-3 border-b border-[#1E2836] last:border-b-0 last:pb-0"
                    >
                      {/* Player chatbox */}
                      <div className="flex items-start justify-end gap-2">
                        <div className="max-w-[88%] px-3 py-2 bg-[#1D2835] border border-[#34465E] text-[12.5px] text-[#DCE6F2] leading-relaxed">
                          <span className="block text-[10.5px] font-mono-tabular text-[#8FA4BE] mb-0.5">
                            {playerTag}
                          </span>
                          <p>{playerText}</p>
                        </div>
                      </div>

                      {/* Suspect chatbox */}
                      <div className="flex items-start justify-start">
                        <div className="max-w-[92%] space-y-1">
                          <blockquote className="bg-[#EFE6D5] text-[#1F1B18] border border-[#C9BEA8] px-3.5 py-2.5 font-serif-tc text-[14.5px] leading-relaxed">
                            <span className="block font-sans text-[10.5px] font-mono-tabular text-[#6C6155] mb-0.5">
                              {suspect.name}
                            </span>
                            {entry.replyLine}
                          </blockquote>
                          {entry.unlocksNote && (
                            <p className="text-[11px] text-[#8CC6A0]">{entry.unlocksNote}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              {showRevealCard && recentCardReveal && recentCardReveal.suspectId === suspect.id && (
                <div className="px-4 py-3 bg-[#241517] border border-[#C9A063] text-[#FAF1E4] flex items-start gap-2.5 animate-fade-up">
                  <CheckCircle2 className="w-4 h-4 text-[#E5B869] shrink-0 mt-0.5" />
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[11px] font-mono-tabular text-[#E5B869]">
                      {recentCardReveal.isNew
                        ? '矛盾卡已自動生成 · 已加入結案可用證據'
                        : '已引用先前簽發之矛盾卡'}
                    </p>
                    <p className="text-[13px] font-medium">
                      ★ {recentCardReveal.cardCode} {recentCardReveal.title}
                    </p>
                  </div>
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>

            {/* Step 2: Present Evidence via Visual Evidence Card Picker */}
            <div className="pt-3 border-t border-[#253040] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-medium text-[#DCE4EE]">
                <span className="flex items-center gap-1.5">
                  {!canConfront && <Lock className="w-3.5 h-3.5 text-[#C9A063]" />}
                  <span>出示證據或矛盾卡對質</span>
                </span>
                {canConfront && (
                  <span className="flex items-center gap-1 text-[11px] text-[#9AA8BA] font-normal">
                    若出示無關證物
                    <ApBadge cost={2} />
                  </span>
                )}
              </div>

              {!canConfront ? (
                <p className="px-3.5 py-2.5 bg-[#0F151D] border border-[#2B3646] text-[12.5px] text-[#9AA8BA]">
                  請先於上方分類詢問至少 1 條問題建立基本筆錄，即可出示證據或矛盾卡對質。
                </p>
              ) : (() => {
                const selectedEv =
                  sortedEvidence.find((e) => e.id === chosenEvidenceId) ??
                  sortedEvidence[0] ??
                  null;
                const getStatusLabel = (ev: EvidenceItem) => {
                  if (ev.role === 'contradiction') return '矛盾卡';
                  if (ev.isPhysical) {
                    const hasMatch = (session.labComparisons ?? []).some(
                      (r) => r.evidenceId === ev.id && r.isMatch
                    );
                    if (hasMatch) return '樣本吻合';
                    return session.analyzedEvidenceIds.includes(ev.id) ? '已化驗' : '未化驗';
                  }
                  if (ev.type === 'testimony') return '口供';
                  if (ev.type === 'device') return '裝置';
                  return '報告';
                };
                const isSelectedCx = selectedEv?.role === 'contradiction';

                return (
                  <div className="space-y-2.5">
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        aria-expanded={pickerOpen}
                        onClick={() => setPickerOpen((open) => !open)}
                        className={`w-full px-3.5 py-2.5 border text-left flex items-center justify-between gap-3 transition-colors ${
                          isSelectedCx
                            ? 'bg-[#2B1719] border-[#B93838] text-[#FFF4EE] hover:border-[#F28B82]'
                            : 'bg-[#0F151D] border-[#3B4C62] text-[#F4EFE6] hover:border-[#C9A063]'
                        }`}
                      >
                        {selectedEv ? (
                          <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span
                              className={`text-[11px] font-mono-tabular font-semibold shrink-0 ${
                                isSelectedCx ? 'text-[#F28B82]' : 'text-[#C9A063]'
                              }`}
                            >
                              {isSelectedCx ? '★ ' : ''}
                              {selectedEv.code}
                            </span>
                            <span className="text-[12.5px] font-medium truncate">
                              {selectedEv.title}
                            </span>
                            <span className="text-[10.5px] font-mono-tabular text-[#9AA8BA] shrink-0">
                              {getStatusLabel(selectedEv)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[12.5px] text-[#8C9BB0]">尚無可選證物</span>
                        )}
                        <span className="flex items-center gap-1 text-[11px] font-mono-tabular text-[#9AA8BA] shrink-0">
                          <span>{pickerOpen ? '收合' : `展開清單 (${sortedEvidence.length})`}</span>
                          {pickerOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>
                      </button>

                      {pickerOpen && (
                        <div className="max-h-[232px] overflow-y-auto border border-[#2D3A4D] bg-[#0B1017] divide-y divide-[#1C2533]">
                          {sortedEvidence.map((ev) => {
                            const active = selectedEv?.id === ev.id;
                            const isCx = ev.role === 'contradiction';
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => {
                                  setChosenEvidenceId(ev.id);
                                  setPickerOpen(false);
                                }}
                                className={`w-full text-left px-3.5 py-2 flex items-center justify-between gap-3 transition-colors ${
                                  active
                                    ? isCx
                                      ? 'bg-[#3A1B1E] text-[#FFF4EE]'
                                      : 'bg-[#262018] text-[#FFF8EC]'
                                    : isCx
                                      ? 'bg-[#1D1315] text-[#F5DDD6] hover:bg-[#2A181B]'
                                      : 'bg-transparent text-[#C5D0DF] hover:bg-[#151E2A]'
                                }`}
                              >
                                <div className="min-w-0 flex items-center gap-2">
                                  <span
                                    className={`text-[11px] font-mono-tabular font-semibold shrink-0 w-[46px] ${
                                      isCx ? 'text-[#F28B82]' : 'text-[#C9A063]'
                                    }`}
                                  >
                                    {isCx ? '★' : ''}
                                    {ev.code}
                                  </span>
                                  <span className="text-[12.5px] truncate">{ev.title}</span>
                                </div>
                                <span className="flex items-center gap-2 shrink-0 text-[10.5px] font-mono-tabular text-[#8C9BB0]">
                                  <span>{getStatusLabel(ev)}</span>
                                  {active && <Check className="w-3.5 h-3.5 text-[#C9A063]" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {isSelectedCx ? (
                        <p className="text-[11.5px] text-[#E89B9B] flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>將以已組合的「矛盾卡」直接指證（成立可獲 AP +1）。</span>
                        </p>
                      ) : (
                        <span className="text-[11.5px] text-[#8C9BB0]">
                          已選：{selectedEv?.code ?? '—'}
                        </span>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={visibleEvidence.filter((e) => e.role !== 'contradiction').length < 2}
                          onClick={() => {
                            setCompareError(null);
                            setCompareOpen(true);
                          }}
                          className="h-9 px-3.5 bg-[#1B2635] hover:bg-[#243347] disabled:opacity-45 border border-[#496380] text-[#E6EDF5] text-[12.5px] font-medium flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <ArrowLeftRight className="w-3.5 h-3.5 text-[#C9A063]" />
                          當場雙證對質 (A/B)
                        </button>
                        <button
                          type="button"
                          disabled={sortedEvidence.length === 0}
                          onClick={handlePresent}
                          className="h-9 px-5 bg-[#B93838] hover:bg-[#C94444] disabled:bg-[#2C3542] text-[#F9F4EC] text-[13px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          出示對質
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </section>
      </div>

      {/* Full A/B Comparison Modal directly inside Police Station for on-the-spot contradiction breakdown */}
      {compareOpen && (
        <CompareModal
          items={visibleEvidence}
          analyzedEvidenceIds={session.analyzedEvidenceIds}
          comparisons={session.labComparisons ?? []}
          linkedSourceIds={linkedSourceIds}
          initialAId={
            selectedEvInit(visibleEvidence, chosenEvidenceId)
          }
          headerTitle={`當場雙證對質 · ${suspect.name}`}
          headerSubtitle="直接挑選兩項互相衝突的證據並判定矛盾類型；成立後將當場觸發對質反應，並自動生成矛盾卡加入結案證據。"
          errorMessage={compareError}
          onClearError={() => setCompareError(null)}
          onConfirmCombine={(idA, idB, reason) => {
            const res = onConfirmCombineInStation(suspect.id, idA, idB, reason);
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
          }}
        />
      )}
    </div>
  );
};

function selectedEvInit(items: EvidenceItem[], chosenId: string): string | null {
  const ev = items.find((e) => e.id === chosenId && e.role !== 'contradiction');
  return ev?.id ?? null;
}
