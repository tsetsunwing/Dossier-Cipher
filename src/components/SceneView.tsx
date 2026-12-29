import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Eye, FileSearch, Lock, PackageCheck, Search, X } from 'lucide-react';
import {
  ActiveSession,
  CaseData,
  EvidenceItem,
  Hotspot,
  SceneAction,
  SceneZone,
} from '../types/game';
import { CharacterPortrait } from './visuals/CharacterPortrait';
import { ApBadge } from './visuals/ApBadge';
import { soundManager } from '../utils/soundManager';

const INSPECT_ICON = Eye;
const COLLECT_ICON = PackageCheck;

interface SceneViewProps {
  caseData: CaseData;
  session: ActiveSession;
  unreadEvidenceIds: string[];
  onChangeZone: (zone: SceneZone) => void;
  onDismissIntro: () => void;
  onInspectHotspot: (hs: Hotspot) => { allowed: boolean; isNew: boolean };
  onCollectAction: (
    hs: Hotspot,
    action: SceneAction
  ) => { ok: boolean; message: string; evidence: EvidenceItem | null };
  onInspectEvidence: (item: EvidenceItem) => void;
  onGoLocation: (loc: 'office' | 'lab' | 'police') => void;
}

export const SceneView: React.FC<SceneViewProps> = ({
  caseData,
  session,
  unreadEvidenceIds,
  onChangeZone,
  onDismissIntro,
  onInspectHotspot,
  onCollectAction,
  onInspectEvidence,
  onGoLocation,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const retryTimerRef = useRef<number | null>(null);
  const [activeHs, setActiveHs] = useState<Hotspot | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [apWarning, setApWarning] = useState<string | null>(null);

  const activeZone: SceneZone = session.activeSceneZone ?? 'primary';
  const primaryHotspots = caseData.hotspots.filter((h) => (h.zone ?? 'primary') === 'primary');
  const secondaryHotspots = caseData.hotspots.filter((h) => h.zone === 'secondary');
  const visibleHotspots = activeZone === 'primary' ? primaryHotspots : secondaryHotspots;
  const activeImage = activeZone === 'primary' ? caseData.sceneImage : caseData.secondarySceneImage;
  const activeZoneLabel = activeZone === 'primary' ? caseData.crimeZone : caseData.secondaryZoneName;
  const imgSrc =
    retryCount > 0 && activeImage && !activeImage.startsWith('data:')
      ? `${activeImage}${activeImage.includes('?') ? '&' : '?'}retry=${retryCount}`
      : activeImage;

  useEffect(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setImgFailed(false);
    setImgLoaded(false);
    setRetryCount(0);
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [activeImage]);

  const handleImageError = () => {
    if (retryCount < 2) {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      const nextRetry = retryCount + 1;
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        setRetryCount(nextRetry);
      }, 600 * nextRetry);
      return;
    }
    setImgFailed(true);
  };

  const handleOpenHotspot = (hs: Hotspot) => {
    setActionFeedback(null);
    setApWarning(null);
    const res = onInspectHotspot(hs);
    if (!res.allowed) {
      setApWarning('行動力（AP）已不足以勘察新熱點，請先運用已掌握之線索前往事務所或結案指認。');
      return;
    }
    soundManager.playSfx('paper');
    setActiveHs(hs);
  };

  const handleChooseAction = (action: SceneAction) => {
    if (!activeHs) return;
    const res = onCollectAction(activeHs, action);
    setActionFeedback({ ok: res.ok, message: res.message });
  };

  const doneActions: SceneAction[] = activeHs
    ? session.hotspotActionsByHotspot?.[activeHs.id] ?? []
    : [];
  const hasInspected = doneActions.includes('observe') || doneActions.includes('check');
  const activeCollected = Boolean(
    activeHs?.evidenceId && session.collectedEvidenceIds.includes(activeHs.evidenceId)
  );
  const isExclusionaryRevealed = Boolean(hasInspected && !activeHs?.evidenceId);

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 space-y-5 animate-fade-up">
      {/* Top strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif-tc text-xl sm:text-2xl font-bold text-[#F4EFE6]">
            {activeZone === 'primary' ? '主現場' : '次要地點'}：{caseData.backgroundName}（{activeZoneLabel}）
          </h1>
          <p className="text-[12.5px] text-[#9AA8BA] mt-0.5">
            點開熱點免費查看表面情況；每處先「細緻檢視（1 AP）」確認是否有異常，再決定是否「收存／移交化驗（1 AP）」。
          </p>
        </div>
      </div>

      {/* Dual-Scene Zone Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {([
          {
            id: 'primary' as SceneZone,
            title: `主現場：${caseData.crimeZone}`,
            subtitle: '核心區域現場勘察',
            list: primaryHotspots,
          },
          {
            id: 'secondary' as SceneZone,
            title: `次要地點：${caseData.secondaryZoneName}`,
            subtitle: '周邊空間與遺留物件',
            list: secondaryHotspots,
          },
        ]).map((z) => {
          const isCurrent = activeZone === z.id;
          const inspectedCount = z.list.filter((h) => {
            const actions = session.hotspotActionsByHotspot?.[h.id] ?? [];
            return actions.includes('observe') || actions.includes('check');
          }).length;
          return (
            <button
              key={z.id}
              type="button"
              onClick={() => {
                soundManager.playSfx('paper');
                setActiveHs(null);
                onChangeZone(z.id);
              }}
              className={`p-3 border text-left flex items-center justify-between gap-3 transition-colors ${
                isCurrent
                  ? 'bg-[#1D2835] border-[#C9A063] text-[#F4EFE6]'
                  : 'bg-[#121821] border-[#2B3646] text-[#B6C2D2] hover:border-[#4B5E78]'
              }`}
            >
              <div className="min-w-0">
                <p className="font-serif-tc text-[14px] font-bold truncate">{z.title}</p>
                <p className="text-[11.5px] text-[#9AA8BA] truncate">{z.subtitle}</p>
              </div>
              <span className="shrink-0 font-mono-tabular text-[11.5px] px-2 py-0.5 bg-[#0E141C] border border-[#2B3646]">
                已查 {inspectedCount}/{z.list.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* Officer Intro Card */}
      {!session.sceneIntroSeen && (
        <div className="bg-[#141C26] border border-[#3B4C62] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <CharacterPortrait
            spec={caseData.liaisonPortrait}
            expression="calm"
            name={caseData.liaisonName}
            size="sm"
            className="shrink-0"
          />
          <div className="flex-1 space-y-2">
            <span className="text-[11px] font-mono-tabular text-[#C9A063]">
              {caseData.liaisonName} · 現場交接
            </span>
            <p className="text-[14px] text-[#EFE6D5] leading-relaxed">
              {caseData.sceneIntroLine}
            </p>
            {(() => {
              const prelimReports = caseData.evidence
                .filter((e) => (e.code === 'F-01' || e.code === 'F-02') && session.collectedEvidenceIds.includes(e.id))
                .sort((a, b) => a.code.localeCompare(b.code));
              if (prelimReports.length === 0) return null;
              return (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {prelimReports.map((rep) => {
                    const isUnread = unreadEvidenceIds.includes(rep.id);
                    return (
                      <button
                        key={rep.id}
                        type="button"
                        onClick={() => onInspectEvidence(rep)}
                        className="relative h-8 px-3 bg-[#1A2431] hover:bg-[#233142] border border-[#3B4C62] hover:border-[#C9A063] text-[#EFE6D5] text-[12px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <span className="font-mono-tabular text-[#C9A063]">{rep.code}</span>
                        <span>{rep.code === 'F-01' ? '勘察單' : '法醫報告'}</span>
                        {isUnread && (
                          <span
                            aria-label="未讀"
                            className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#D64B4B] ring-2 ring-[#141C26]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })()}
          </div>
          <button
            type="button"
            onClick={onDismissIntro}
            className="h-9 px-4 bg-[#EFE6D5] hover:bg-[#F7F1E5] text-[#1F1B18] text-[12.5px] font-medium shrink-0"
          >
            開始勘察
          </button>
        </div>
      )}

      {apWarning && (
        <div className="px-4 py-3 bg-[#2A1718] border border-[#B93838] text-[#F6D5D5] text-[13px]">
          {apWarning}
        </div>
      )}

      {/* Scene Photo Stage */}
      <div className="relative w-full aspect-[16/9] max-h-[620px] bg-[#10161F] border border-[#2B3646] overflow-hidden">
        {!imgFailed ? (
          <>
            {!imgLoaded && (
              <div className="absolute inset-0 z-[1] flex items-center justify-center bg-[#10161F] text-[#C5D0DF] text-[13px]">
                現場背景載入中…
              </div>
            )}
            <img
              key={imgSrc}
              src={imgSrc}
              alt={`${caseData.backgroundName} ${activeZoneLabel}`}
              onLoad={() => setImgLoaded(true)}
              onError={handleImageError}
              className={`w-full h-full object-cover transition-opacity duration-200 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
            />
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#141D28] via-[#0F151D] to-[#1A2430] text-[#8C9BB0]">
            {caseData.backgroundName} · {activeZoneLabel}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/25 pointer-events-none" />

        {visibleHotspots.map((hs, idx) => {
          const actions = session.hotspotActionsByHotspot?.[hs.id] ?? [];
          const inspected = actions.includes('observe') || actions.includes('check');
          const collected = Boolean(hs.evidenceId && session.collectedEvidenceIds.includes(hs.evidenceId));
          return (
            <button
              key={hs.id}
              type="button"
              onClick={() => handleOpenHotspot(hs)}
              style={{ left: `${hs.x}%`, top: `${hs.y}%` }}
              aria-label={`檢查 ${hs.label}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 h-9 px-2.5 border text-[11.5px] font-mono-tabular flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap ${
                collected
                  ? 'bg-[#17261D]/90 text-[#9AD1AE] border-[#3E644D] z-10'
                  : inspected
                    ? 'bg-[#121821]/85 text-[#9AA8BA] border-[#435368] z-10'
                    : 'bg-[#11161D]/90 text-[#F4EFE6] border-[#C9BEA8]/80 hover:bg-[#EFE6D5] hover:text-[#1F1B18] z-10 animate-hotspot-pulse'
              }`}
            >
              {inspected ? <Check className="w-3 h-3 shrink-0" /> : <Search className="w-3 h-3 shrink-0" />}
              <span className="hidden sm:inline">{hs.label}</span>
              <span className="sm:hidden">{idx + 1}</span>
            </button>
          );
        })}
      </div>

      {/* Bottom quick nav */}
      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => onGoLocation('lab')}
          className="h-9 px-4 bg-[#1B2430] hover:bg-[#243040] border border-[#344256] text-[#EFE6D5] text-[12.5px] flex items-center gap-1.5"
        >
          帶物證前往化驗所
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onGoLocation('police')}
          className="h-9 px-4 bg-[#1B2430] hover:bg-[#243040] border border-[#344256] text-[#EFE6D5] text-[12.5px] flex items-center gap-1.5"
        >
          前往警署問話
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Close-Up Hotspot & 3-Option Interactive Modal */}
      {activeHs && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 animate-fade-up"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveHs(null)}
        >
          <div
            className="w-full max-w-[580px] bg-[#131922] border border-[#2B3646] p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#253040]">
              <div>
                <p className="font-mono-tabular text-[11px] text-[#C9A063]">近距勘察</p>
                <h2 className="font-serif-tc text-lg font-bold text-[#F4EFE6]">{activeHs.label}</h2>
              </div>
              <div className="flex items-center gap-3">
                <ApBadge current={session.ap} max={session.maxAp} size="sm" />
                <button
                  type="button"
                  onClick={() => setActiveHs(null)}
                  className="w-9 h-9 flex items-center justify-center text-[#9AA8BA] hover:text-[#F4EFE6] border border-[#2B3646]"
                  aria-label="關閉"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="bg-[#EFE6D5] text-[#1F1B18] border border-[#C9BEA8] p-4 space-y-2.5 text-[14px] leading-relaxed">
              <p>
                {hasInspected
                  ? activeHs.observation
                  : activeHs.surfaceObservation ?? activeHs.observation}
              </p>
              {hasInspected && (activeHs.observeDetail || activeHs.checkDetail) && (
                <div className="pt-2 border-t border-[#CFC4AE] text-[13px] text-[#352E26] space-y-1.5">
                  {activeHs.observeDetail && (
                    <p>
                      <strong>細緻檢視：</strong>
                      {activeHs.observeDetail}
                    </p>
                  )}
                  {activeHs.checkDetail && (
                    <p>{activeHs.checkDetail}</p>
                  )}
                </div>
              )}
            </div>

            {actionFeedback && (
              <div
                className={`px-3.5 py-2.5 border text-[13px] ${
                  actionFeedback.ok
                    ? 'bg-[#18261E] border-[#3E644D] text-[#D7ECDE]'
                    : 'bg-[#2A1C16] border-[#9C6538] text-[#F5DFC6]'
                }`}
              >
                {actionFeedback.message}
              </div>
            )}

            <div className="space-y-2.5">
              <p className="text-[12.5px] text-[#DCE4EE]">勘察步驟：</p>
              <div className="space-y-2">
                {/* Step 1: Uniform Inspect Action (1 AP) */}
                {(() => {
                  const disabled = hasInspected || session.ap < 1;
                  return (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleChooseAction('observe')}
                      className={`w-full px-3.5 py-3 border text-left transition-colors flex items-center justify-between gap-3 ${
                        hasInspected
                          ? 'bg-[#18261E]/70 border-[#3E644D] text-[#9AD1AE] cursor-default'
                          : disabled
                            ? 'bg-[#141A23] border-[#253040] text-[#6B7A8F] cursor-not-allowed'
                            : 'bg-[#0F151D] hover:bg-[#1D2835] border-[#2B3646] hover:border-[#C9A063] text-[#F4EFE6]'
                      }`}
                    >
                      <div className="min-w-0 flex items-start gap-2.5">
                        {hasInspected ? (
                          <Check className="w-4 h-4 text-[#86C99E] shrink-0 mt-0.5" />
                        ) : (
                          <INSPECT_ICON className="w-4 h-4 text-[#C9A063] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-medium leading-tight">1. 細緻檢視</p>
                          <p className="text-[11.5px] text-[#9AA8BA] leading-snug mt-0.5">
                            {hasInspected
                              ? '已完成檢視並記錄詳細情況'
                              : '近距觀察表面痕跡、翻檢背面與夾層標記'}
                          </p>
                        </div>
                      </div>
                      {hasInspected ? (
                        <span className="text-[11px] font-mono-tabular text-[#9AD1AE] shrink-0">
                          已完成
                        </span>
                      ) : (
                        <ApBadge cost={1} disabled={disabled} />
                      )}
                    </button>
                  );
                })()}

                {/* Step 2: Uniform Collect Action (1 AP) — identical pre-inspect look on ALL hotspots! */}
                {isExclusionaryRevealed ? (
                  <div className="w-full px-3.5 py-3 border border-[#2C3646] bg-[#141A23] flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-start gap-2.5">
                      <FileSearch className="w-4 h-4 text-[#8C9BB0] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium leading-tight text-[#C5D0DF]">
                          2. 無可收存物件
                        </p>
                        <p className="text-[11.5px] text-[#8C9BB0] leading-snug mt-0.5">
                          此處未發現需移交之物證。
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveHs(null)}
                      className="h-8 px-3.5 bg-[#1E2733] hover:bg-[#283445] border border-[#3B4C62] text-[#F4EFE6] text-[12px] shrink-0 whitespace-nowrap"
                    >
                      記下並繼續
                    </button>
                  </div>
                ) : (() => {
                  const locked = !hasInspected && !activeCollected;
                  const disabled = activeCollected || locked || session.ap < 1;
                  return (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleChooseAction('collect')}
                      className={`w-full px-3.5 py-3 border text-left transition-colors flex items-center justify-between gap-3 ${
                        activeCollected
                          ? 'bg-[#18261E]/70 border-[#3E644D] text-[#9AD1AE] cursor-default'
                          : disabled
                            ? 'bg-[#141A23] border-[#253040] text-[#6B7A8F] cursor-not-allowed'
                            : 'bg-[#0F151D] hover:bg-[#1D2835] border-[#2B3646] hover:border-[#C9A063] text-[#F4EFE6]'
                      }`}
                    >
                      <div className="min-w-0 flex items-start gap-2.5">
                        {activeCollected ? (
                          <Check className="w-4 h-4 text-[#86C99E] shrink-0 mt-0.5" />
                        ) : locked ? (
                          <Lock className="w-4 h-4 text-[#6B7A8F] shrink-0 mt-0.5" />
                        ) : (
                          <COLLECT_ICON className="w-4 h-4 text-[#C9A063] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-medium leading-tight">
                            2. 收存「{activeHs.label}」
                          </p>
                          <p className="text-[11.5px] text-[#9AA8BA] leading-snug mt-0.5">
                            {activeCollected
                              ? '已收入卷宗，可於事務所或化驗所查閱'
                              : locked
                                ? '請先完成「細緻檢視」後再決定是否收存'
                                : `將「${activeHs.label}」收入卷宗；若屬實體物證可於化驗所檢驗`}
                          </p>
                        </div>
                      </div>
                      {activeCollected ? (
                        <span className="text-[11px] font-mono-tabular text-[#9AD1AE] shrink-0">
                          已收存
                        </span>
                      ) : locked ? (
                        <span className="text-[11px] font-mono-tabular text-[#7A8798] shrink-0">
                          待檢視
                        </span>
                      ) : (
                        <ApBadge cost={1} disabled={disabled} />
                      )}
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
