import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, X } from 'lucide-react';
import {
  AccusationPayload,
  CaseData,
  EvidenceItem,
  ForensicComparisonResult,
} from '../types/game';
import { CharacterPortrait } from './visuals/CharacterPortrait';
import { ApBadge } from './visuals/ApBadge';
import { KILLER_REBUTTAL_3A_BY_TRICK } from '../types/factSheet';

interface AccuseModalProps {
  caseData: CaseData;
  evidenceLibrary: EvidenceItem[];
  analyzedEvidenceIds: string[];
  labComparisons?: ForensicComparisonResult[];
  contradictionCards: EvidenceItem[];
  credibility: number;
  maxAp?: number;
  rebuttalMessage: string | null;
  onClose: () => void;
  onSubmit: (payload: AccusationPayload) => void;
}

export const AccuseModal: React.FC<AccuseModalProps> = ({
  caseData,
  evidenceLibrary,
  analyzedEvidenceIds,
  labComparisons = [],
  contradictionCards,
  credibility,
  maxAp,
  rebuttalMessage,
  onClose,
  onSubmit,
}) => {
  const [suspectId, setSuspectId] = useState('');
  const [motiveEvidenceId, setMotiveEvidenceId] = useState('');
  const [trickEvidenceId, setTrickEvidenceId] = useState('');
  const [weaponEvidenceId, setWeaponEvidenceId] = useState('');
  const [contradictionId, setContradictionId] = useState('');
  const [pickNotes, setPickNotes] = useState<Record<string, string>>({});

  const selectedSuspect = suspectId
    ? caseData.suspects.find((s) => s.id === suspectId) ?? null
    : null;

  const sortLibrary = (list: EvidenceItem[]) =>
    [...list].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

  const motiveItems = useMemo(
    () =>
      sortLibrary(
        evidenceLibrary.filter(
          (item) =>
            item.role !== 'contradiction' &&
            (item.type === 'testimony' ||
              item.placementCategory === 'paper_doc' ||
              item.id === 'EV-MOTIVE-DOC' ||
              item.id === 'EV-DECOY-MOTIVE')
        )
      ),
    [evidenceLibrary]
  );

  const trickItems = useMemo(() => {
    const trickIds = new Set<string>([
      'EV-CHIP',
      'EV-W-REVEAL',
      ...caseData.contradictionPairs.flatMap((pair) => [pair.evidenceBId, pair.derivedCardId]),
    ]);
    return sortLibrary(
      evidenceLibrary.filter((item) => trickIds.has(item.id) || item.role === 'contradiction')
    );
  }, [caseData.contradictionPairs, evidenceLibrary]);

  const weaponItems = useMemo(
    () =>
      sortLibrary(
        evidenceLibrary.filter(
          (item) =>
            item.role !== 'contradiction' &&
            (item.placementCategory === 'weapon' ||
              item.id === 'EV-WEAPON' ||
              item.id.startsWith('EV-DECOY-WEAPON'))
        )
      ),
    [evidenceLibrary]
  );

  const selectedCxDerivedCardId = useMemo(() => {
    if (!contradictionId) return null;
    return (
      caseData.contradictionPairs.find((p) => p.id === contradictionId)?.derivedCardId ?? null
    );
  }, [caseData.contradictionPairs, contradictionId]);

  const canSubmit = Boolean(
    suspectId && motiveEvidenceId && trickEvidenceId && weaponEvidenceId && contradictionId
  );

  const renderCardPicker = (
    slot: 'motive' | 'trick' | 'weapon',
    title: string,
    suspectChallenge: string,
    value: string,
    onChange: (next: string) => void,
    items: EvidenceItem[],
    explainPick: (item: EvidenceItem) => string | null,
    disabledIds?: Set<string>
  ) => {
    const picked = value ? evidenceLibrary.find((e) => e.id === value) ?? null : null;
    return (
      <section className="space-y-2.5 bg-[#0F151D] border border-[#253040] p-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-[#F4EFE6]">{title}</h3>
            {picked && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-[#86C99E]">
                <Check className="w-3 h-3" />
                已選 {picked.code}
              </span>
            )}
          </div>
          {selectedSuspect && (
            <blockquote className="px-3 py-2 bg-[#EFE6D5] text-[#1F1B18] border border-[#C9BEA8] font-serif-tc text-[13px] leading-snug">
              <span className="font-sans text-[10.5px] font-mono-tabular text-[#6C6155] mr-1.5">
                {selectedSuspect.name}反問：
              </span>
              {suspectChallenge}
            </blockquote>
          )}
          {pickNotes[slot] && (
            <p role="status" className="text-[12px] text-[#F0D7A2] leading-snug">
              {pickNotes[slot]}
            </p>
          )}
        </div>

        <div className="max-h-[156px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1">
          {items.length === 0 ? (
            <p className="text-[12px] text-[#9AA8BA] col-span-full">此欄目前沒有符合類別的已收集證物。</p>
          ) : items.map((item) => {
            const active = value === item.id;
            const isDisabled = Boolean(disabledIds?.has(item.id));
            const isCx = item.role === 'contradiction';
            const analyzed = analyzedEvidenceIds.includes(item.id);
            const hasMatch = labComparisons.some(
              (r) => r.evidenceId === item.id && r.isMatch
            );
            const hasVictimBio = labComparisons.some(
              (r) => r.evidenceId === item.id && r.personId === 'victim' && r.isMatch
            );
            const hasAccusedForceFp =
              Boolean(suspectId) &&
              labComparisons.some(
                (r) =>
                  r.evidenceId === item.id &&
                  r.personId === suspectId &&
                  r.isMatch &&
                  r.isForceLayer !== false
              );
            const hasAccusedDailyOnly =
              Boolean(suspectId) &&
              !hasAccusedForceFp &&
              labComparisons.some(
                (r) =>
                  r.evidenceId === item.id &&
                  r.personId === suspectId &&
                  r.isMatch &&
                  r.isForceLayer === false
              );
            const weaponBadge =
              slot === 'weapon' && item.isPhysical
                ? !analyzed
                  ? '未化驗'
                  : item.woundMatchNote && item.woundMatchesVictimInjury !== false && hasVictimBio && hasAccusedForceFp
                    ? '三層完備'
                    : hasAccusedDailyOnly
                      ? '僅底層乾紋'
                      : hasVictimBio
                        ? '血跡吻合·待表層'
                        : hasMatch
                          ? '部分吻合'
                          : '已化驗'
                : item.isPhysical
                  ? hasMatch
                    ? '樣本吻合'
                    : analyzed
                      ? '已化驗'
                      : '未化驗'
                  : isCx
                    ? '矛盾卡'
                    : item.type === 'testimony'
                      ? '口供'
                      : item.type === 'device'
                        ? '裝置'
                        : '報告';
            return (
              <button
                key={item.id}
                type="button"
                disabled={isDisabled}
                onClick={() => {
                  const note = explainPick(item);
                  if (slot === 'trick' && note) {
                    onChange('');
                    setPickNotes((prev) => ({ ...prev, [slot]: note }));
                    return;
                  }
                  onChange(item.id);
                  setPickNotes((prev) => ({ ...prev, [slot]: note ?? '' }));
                }}
                className={`text-left px-2.5 py-2 border transition-colors ${
                  active
                    ? 'bg-[#2C2418] border-[#C9A063] text-[#FFF8EC]'
                    : isDisabled
                      ? 'bg-[#10151C] border-[#1F2733] text-[#556377] cursor-not-allowed'
                      : isCx
                        ? 'bg-[#241618] border-[#6E2D31] text-[#F5DDD6] hover:border-[#B93838]'
                        : 'bg-[#141C26] border-[#263242] text-[#C5D0DF] hover:border-[#4B5E78]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-mono-tabular">
                  <span className={isCx ? 'text-[#F28B82] font-semibold' : 'text-[#C9A063] font-semibold'}>
                    {isCx ? '★ ' : ''}
                    {item.code}
                  </span>
                  <span className="opacity-80">
                    {isDisabled ? '已用於第4項' : weaponBadge}
                  </span>
                </div>
                <p className="text-[11.5px] font-medium truncate mt-0.5">{item.title}</p>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-black/78 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="accuse-v3-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[900px] max-h-[92vh] bg-[#131922] border border-[#2B3646] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-5 py-4 border-b border-[#253040] flex items-center justify-between gap-3">
          <div>
            <h2 id="accuse-v3-title" className="font-serif-tc text-lg font-bold text-[#F4EFE6]">
              最終對質與結案指認（四要素）
            </h2>
            <p className="text-[12px] text-[#9AA8BA] mt-0.5">
              先指認真兇，再針對對方就「動機、偽造／嫁禍手法、兇器、致命破綻」的四次反問，逐一提交對應證物卡。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center text-[#9AA8BA] hover:text-[#F4EFE6] border border-[#2B3646]"
            aria-label="關閉"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {rebuttalMessage && (
            <div
              role="alert"
              className="px-4 py-3 bg-[#2B181A] border border-[#963838] text-[#F6D5D5] text-[13px] flex items-start gap-2.5 animate-noir-shake"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#E07A7A]" />
              <span>{rebuttalMessage}</span>
            </div>
          )}

          {/* 1. Suspect */}
          <div className="space-y-2">
            <h3 className="text-[13px] font-medium text-[#E6E8EC]">1. 指認真兇</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {caseData.suspects.map((s) => {
                const active = suspectId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSuspectId(s.id)}
                    className={`p-2.5 border text-left flex items-center gap-2.5 transition-colors ${
                      active
                        ? 'bg-[#2A191B] border-[#B93838] text-[#FFF4EE]'
                        : 'bg-[#0F151D] border-[#253040] text-[#DCE4EE] hover:border-[#4B5E78]'
                    }`}
                  >
                    <CharacterPortrait
                      spec={s.portrait}
                      expression={active ? 'guarded' : 'calm'}
                      name={s.name}
                      size="sm"
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-serif-tc text-[13.5px] font-bold truncate">{s.name}</p>
                      <p className="text-[11px] text-[#9AA8BA] truncate">{s.role}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {!selectedSuspect ? (
            <div className="p-6 text-center bg-[#0F151D] border border-dashed border-[#344256] text-[13px] text-[#9AA8BA]">
              請先於上方指認一位嫌疑人，對方隨即會就四項關鍵要素提出反駁，等待你逐一提交證據擊破。
            </div>
          ) : (
            <div className="space-y-3.5">
              {renderCardPicker(
                'motive',
                '2. 作案動機（提交書證或關係人口供）',
                selectedSuspect.isKiller
                  ? `「我同${caseData.victimName}有咩深仇大恨？你有咩證據證明我有動機？」`
                  : `「我平時都係照規矩做嘢，點解你覺得我有理由對${caseData.victimName}落手？」`,
                motiveEvidenceId,
                setMotiveEvidenceId,
                motiveItems,
                (item) => {
                  if (caseData.solution.motiveEvidenceIds.includes(item.id) && selectedSuspect.isKiller) {
                    return null;
                  }
                  if (item.supportsMotiveOf && item.supportsMotiveOf.length > 0) {
                    const names = item.supportsMotiveOf
                      .map((id) => caseData.suspects.find((s) => s.id === id)?.name ?? id)
                      .join('、');
                    if (item.supportsMotiveOf.includes(selectedSuspect.id)) return null;
                    return `${item.code} 實際指向「${names}」的動機，而非被指認者${selectedSuspect.name}。`;
                  }
                  return `${item.code} 並未支持任何嫌疑人的作案動機。`;
                }
              )}

              {renderCardPicker(
                'trick',
                '3A. 偽造／嫁禍手法（提交已化驗裝置紀錄或證人證物）',
                selectedSuspect.isKiller
                  ? (caseData.factSheet?.trick.killerRebuttal3A ??
                    KILLER_REBUTTAL_3A_BY_TRICK[caseData.trickSubtype] ??
                    '「我當晚嘅說法全部都有依據，你憑咩話係我做假？」')
                  : `「我講嘅行蹤全部都可以核對，邊有做過任何偽造或者嫁禍手腳？」`,
                trickEvidenceId,
                setTrickEvidenceId,
                trickItems,
                (item) => {
                  if (caseData.trickSubtype === 'stolen_card') {
                    if (item.id === 'EV-CHIP') {
                      return `${item.code} 只能證明正本卡曾經開門，未能證明卡主當時不在場。`;
                    }
                    if (item.id === 'EV-W-REVEAL') return null;
                    if (item.role === 'contradiction') {
                      const pair = caseData.contradictionPairs.find((p) => p.derivedCardId === item.id);
                      if (pair?.evidenceBId === 'EV-W-REVEAL') return null;
                      return `${item.code} 未能證明卡主當時不在場。`;
                    }
                    return `${item.code} 與偽造／嫁禍手法無關。`;
                  }
                  if (item.id === 'EV-CHIP' || item.id === 'EV-W-REVEAL') {
                    if (item.needsLabForClue && !analyzedEvidenceIds.includes(item.id)) {
                      return `${item.code} 尚未完成化驗，不能用來證明偽造／嫁禍手法。`;
                    }
                    return null;
                  }
                  if (item.role === 'contradiction') return null;
                  return `${item.code} 與偽造／嫁禍手法無關。`;
                },
                selectedCxDerivedCardId ? new Set([selectedCxDerivedCardId]) : undefined
              )}

              {renderCardPicker(
                'weapon',
                '3B. 關鍵兇器（須齊備：傷勢形狀＋死者跡痕＋被指認者施力層指紋）',
                selectedSuspect.isKiller
                  ? `「就算搵到物件，淨係得血跡定日常指紋就話係我動手？證據喺邊？」`
                  : `「我有掂過呢件嘢都只係平常接觸，你憑咩證明係我用佢傷人？」`,
                weaponEvidenceId,
                setWeaponEvidenceId,
                weaponItems,
                (item) => {
                  if (item.id !== 'EV-WEAPON') {
                    return `${item.code} 不是本案關鍵兇器。請改選已完成三層驗證的兇器物證。`;
                  }
                  if (!analyzedEvidenceIds.includes(item.id)) {
                    return `${item.code} 尚未送交化驗所初檢與傷勢形狀核對。`;
                  }
                  const hasVictimBio = labComparisons.some(
                    (r) => r.evidenceId === item.id && r.personId === 'victim' && r.isMatch
                  );
                  const hasAccusedForceFp = labComparisons.some(
                    (r) =>
                      r.evidenceId === item.id &&
                      r.personId === selectedSuspect.id &&
                      r.isMatch &&
                      r.isForceLayer !== false
                  );
                  const hasAccusedDailyOnly =
                    !hasAccusedForceFp &&
                    labComparisons.some(
                      (r) =>
                        r.evidenceId === item.id &&
                        r.personId === selectedSuspect.id &&
                        r.isMatch &&
                        r.isForceLayer === false
                    );
                  const missing: string[] = [];
                  if (!item.woundMatchNote || item.woundMatchesVictimInjury === false) {
                    missing.push('傷勢形狀相符');
                  }
                  if (!hasVictimBio) missing.push('死者生物跡痕吻合');
                  if (!hasAccusedForceFp) {
                    missing.push(
                      hasAccusedDailyOnly
                        ? `${selectedSuspect.name}僅吻合乾燥底層截斷紋，尚缺拖痕上方表層殘紋`
                        : `${selectedSuspect.name}之拖痕上方表層殘紋吻合`
                    );
                  }
                  return missing.length > 0 ? `兇器三層驗證未齊：尚缺「${missing.join('、')}」。` : null;
                }
              )}

              {/* 4. Fatal Contradiction Card */}
              <section className="space-y-2.5 bg-[#0F151D] border border-[#6E2D31]/80 p-4">
                <div className="space-y-1">
                  <h3 className="text-[13px] font-semibold text-[#FCEEE8]">
                    4. 致命破綻／決定性矛盾卡
                  </h3>
                  <blockquote className="px-3 py-2 bg-[#EFE6D5] text-[#1F1B18] border border-[#C9BEA8] font-serif-tc text-[13px] leading-snug">
                    <span className="font-sans text-[10.5px] font-mono-tabular text-[#6C6155] mr-1.5">
                      {selectedSuspect.name}反問：
                    </span>
                    「就算攞到呢啲嘢，你究竟有冇一組矛盾證據係真正推翻到我嘅口供？」
                  </blockquote>
                </div>

                {contradictionCards.length === 0 ? (
                  <div className="p-3.5 bg-[#1A222D] border border-[#3B4C62] text-[12.5px] text-[#C5D0DF]">
                    尚未組合出任何矛盾卡。請先返回「偵探事務所」透過 A / B 對比視窗簽發矛盾卡。
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {contradictionCards.map((cx) => {
                      const pairId =
                        caseData.contradictionPairs.find((p) => p.derivedCardId === cx.id)?.id ??
                        cx.id;
                      const checked = contradictionId === pairId;
                      return (
                        <button
                          key={cx.id}
                          type="button"
                          onClick={() => {
                            setContradictionId(pairId);
                            if (trickEvidenceId === cx.id) setTrickEvidenceId('');
                          }}
                          className={`w-full text-left px-3.5 py-2.5 border text-[12.5px] transition-colors flex items-start gap-2 ${
                            checked
                              ? 'bg-[#EFE6D5] border-[#EFE6D5] text-[#1F1B18] font-medium'
                              : 'bg-[#241618] border-[#6E2D31] text-[#F5DDD6] hover:border-[#B93838]'
                          }`}
                        >
                          <span className="font-mono-tabular font-semibold shrink-0 opacity-85">{cx.code}</span>
                          <span aria-hidden="true" className="opacity-45 shrink-0">·</span>
                          <span className="min-w-0 leading-snug">{cx.title}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        <footer className="px-5 py-3.5 border-t border-[#253040] bg-[#0F141B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#9AA8BA]">
            <ApBadge current={credibility} max={maxAp} size="sm" />
            <span className="flex items-center gap-1">
              對質駁回
              <ApBadge cost={3} />
            </span>
            {!canSubmit && (
              <span role="status" className="text-[#F0D7A2]">
                尚缺：
                {[
                  !suspectId ? '指認真兇' : null,
                  !motiveEvidenceId ? '作案動機' : null,
                  !trickEvidenceId ? '偽造／嫁禍手法' : null,
                  !weaponEvidenceId ? '關鍵兇器' : null,
                  !contradictionId ? '致命破綻矛盾卡' : null,
                ]
                  .filter(Boolean)
                  .join('、')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 border border-[#2B3646] text-[13px] text-[#B6C2D2] hover:text-[#F4EFE6]"
            >
              返回查證
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() =>
                canSubmit &&
                onSubmit({
                  suspectId,
                  motiveEvidenceId,
                  trickEvidenceId,
                  weaponEvidenceId,
                  contradictionId,
                })
              }
              className="h-9 px-5 bg-[#B93838] hover:bg-[#C94444] disabled:bg-[#2C3542] disabled:text-[#7A8798] text-[#F9F4EC] text-[13px] font-medium transition-colors"
            >
              拍案結案
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
};
