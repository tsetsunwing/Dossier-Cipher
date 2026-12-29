import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ClipboardList, Dna, FlaskConical, XCircle } from 'lucide-react';
import { ActiveSession, CaseData, EvidenceItem } from '../types/game';
import { EvidenceCard } from './EvidenceCard';
import { ApBadge } from './visuals/ApBadge';
import { soundManager } from '../utils/soundManager';

type LabMode = 'workbench' | 'records';

interface ForensicLabViewProps {
  caseData: CaseData;
  session: ActiveSession;
  onSubmitToLab: (evidenceId: string) => void;
  onCompareSample: (evidenceId: string, personId: string, sampleId?: string) => void;
  onInspectEvidence: (item: EvidenceItem) => void;
}

export const ForensicLabView: React.FC<ForensicLabViewProps> = ({
  caseData,
  session,
  onSubmitToLab,
  onCompareSample,
  onInspectEvidence,
}) => {
  const [mode, setMode] = useState<LabMode>('workbench');
  const [selectedEvId, setSelectedEvId] = useState<string>('');
  const [selectedSampleId, setSelectedSampleId] = useState<string>('');
  const [selectedPersonId, setSelectedPersonId] = useState<string>('');
  const [scanningId, setScanningId] = useState<string | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const clearScan = () => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    setScanningId(null);
  };

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
        scanTimerRef.current = null;
      }
    };
  }, []);

  const physicalCollected = caseData.evidence
    .filter((e) => e.isPhysical && session.collectedEvidenceIds.includes(e.id))
    .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

  const comparisons = session.labComparisons ?? [];
  const canAffordScreen = session.ap >= 2;
  const canAffordCompare = session.ap >= 1;

  const activeItem =
    physicalCollected.find((e) => e.id === selectedEvId) ?? physicalCollected[0] ?? null;

  const activeAnalyzed = Boolean(
    activeItem && session.analyzedEvidenceIds.includes(activeItem.id)
  );
  const activeComparisons = activeItem
    ? comparisons.filter((r) => r.evidenceId === activeItem.id)
    : [];

  const activeSamples = activeItem?.samples ?? [];
  const activeSample =
    activeSamples.length > 0
      ? activeSamples.find((s) => s.id === selectedSampleId) ?? activeSamples[0]
      : null;

  const peopleOptions = [
    { id: 'victim', name: `死者 ${caseData.victimName}`, subtitle: caseData.victimRole },
    ...caseData.suspects.map((s) => ({
      id: s.id,
      name: s.name,
      subtitle: `${s.role} · ${s.relation}`,
    })),
  ];

  const alreadyCompared =
    Boolean(activeItem && selectedPersonId) &&
    comparisons.some(
      (r) =>
        r.evidenceId === activeItem!.id &&
        r.personId === selectedPersonId &&
        (activeSample ? r.sampleId === activeSample.id : true)
    );

  const handleRunCompare = () => {
    if (!activeItem || !selectedPersonId || alreadyCompared) return;
    onCompareSample(activeItem.id, selectedPersonId, activeSample?.id);
  };

  return (
    <div className="max-w-[1340px] mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-24 space-y-5 animate-fade-up">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#253040]">
        <div>
          <h1 className="font-serif-tc text-2xl font-bold text-[#F4EFE6]">政府化驗所</h1>
          <p className="text-[13px] text-[#9AA8BA] mt-1">
            於左側選單點選已收存之實體證物，右側即可直接執行初檢與樣本交叉比對。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 bg-[#141B24] p-1 border border-[#253040]">
            <button
              type="button"
              onClick={() => {
                if (mode !== 'workbench') {
                  clearScan();
                  soundManager.playSfx('paper');
                }
                setMode('workbench');
              }}
              className={`h-8 px-3 text-[12.5px] flex items-center gap-1.5 transition-colors ${
                mode === 'workbench'
                  ? 'bg-[#EFE6D5] text-[#1F1B18] font-medium'
                  : 'text-[#9AA8BA] hover:text-[#EFE6D5]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>化驗工作台</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (mode !== 'records') {
                  clearScan();
                  soundManager.playSfx('paper');
                }
                setMode('records');
              }}
              className={`h-8 px-3 text-[12.5px] flex items-center gap-1.5 transition-colors ${
                mode === 'records'
                  ? 'bg-[#EFE6D5] text-[#1F1B18] font-medium'
                  : 'text-[#9AA8BA] hover:text-[#EFE6D5]'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>比對紀錄</span>
              <span className="font-mono-tabular text-[11px] opacity-80">({comparisons.length})</span>
            </button>
          </div>
        </div>
      </header>

      {mode === 'workbench' ? (
        physicalCollected.length === 0 ? (
          <div className="p-10 text-center bg-[#131922]/90 border border-[#2B3646] text-[13.5px] text-[#9AA8BA]">
            目前證物袋內尚無實體證物。請先前往「案發現場」收存物件後再提交初檢。
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-5 items-start">
            {/* Left Sidebar: Physical Evidence List */}
            <aside className="bg-[#121821] border border-[#2B3646] flex flex-col max-h-[calc(100vh-220px)] overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[#253040] flex items-center justify-between text-[12px] text-[#9AA8BA]">
                <span>已收存實體證物</span>
                <span className="font-mono-tabular text-[#C9A063]">{physicalCollected.length}</span>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-[#1E2836]">
                {physicalCollected.map((ev) => {
                  const isActive = activeItem?.id === ev.id;
                  const analyzed = session.analyzedEvidenceIds.includes(ev.id);
                  const cmpCount = comparisons.filter((r) => r.evidenceId === ev.id).length;
                  const hasMatch = comparisons.some((r) => r.evidenceId === ev.id && r.isMatch);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        if (selectedEvId !== ev.id) {
                          clearScan();
                          soundManager.playSfx('paper');
                        }
                        setSelectedEvId(ev.id);
                        setSelectedSampleId('');
                        setSelectedPersonId('');
                      }}
                      className={`w-full text-left px-3.5 py-3 transition-colors space-y-1.5 border-l-2 ${
                        isActive
                          ? 'bg-[#1D2835] border-l-[#C9A063] text-[#F4EFE6]'
                          : 'bg-transparent border-l-transparent text-[#C5D0DF] hover:bg-[#17202C]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-[11.5px] font-semibold text-[#C9A063]">
                          {ev.code}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 h-5 text-[10px] font-mono-tabular whitespace-nowrap ${
                            analyzed
                              ? hasMatch
                                ? 'bg-[#2A1719] border-[#B93838] text-[#F5B4B0]'
                                : 'bg-[#16231C] border-[#3E644D] text-[#9AD1AE]'
                              : 'bg-[#1B222E] border-[#344256] text-[#9AA8BA]'
                          }`}
                        >
                          {analyzed
                            ? hasMatch
                              ? '有吻合'
                              : ev.canMatchSample
                                ? `已初檢 · 比對${cmpCount}`
                                : '已初檢'
                            : '待初檢'}
                        </span>
                      </div>
                      <p className="font-serif-tc text-[13.5px] font-bold leading-snug line-clamp-2">
                        {ev.title}
                      </p>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Right Workbench: Selected Evidence Card + Initial Screen / Inline Matching */}
            {activeItem && (
              <section className="space-y-4 min-w-0 max-w-full overflow-x-auto">
                <div className="relative overflow-hidden">
                  <EvidenceCard
                    item={activeItem}
                    isAnalyzed={activeAnalyzed}
                    comparisons={activeComparisons}
                    justStamped={session.recentStampId === activeItem.id}
                  />
                  {scanningId === activeItem.id && (
                    <div
                      aria-hidden="true"
                      className="animate-lab-scan pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[#C9A063]/22 to-transparent"
                    />
                  )}
                </div>

                {!activeAnalyzed ? (
                  <div className="bg-[#131922] border border-[#2B3646] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[13.5px] font-medium text-[#F4EFE6]">
                        尚未進行初檢分析
                      </p>
                      <p className="text-[12px] text-[#9AA8BA]">
                        {canAffordScreen
                          ? '送驗後將讀取晶片／裝置紀錄，或提取潛伏指紋與血跡樣本以供比對。'
                          : '行動力不足（需 2 AP），無法提交初檢分析。'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!canAffordScreen}
                      onClick={() => {
                        onSubmitToLab(activeItem.id);
                        if (scanTimerRef.current !== null) {
                          window.clearTimeout(scanTimerRef.current);
                        }
                        setScanningId(activeItem.id);
                        scanTimerRef.current = window.setTimeout(() => {
                          scanTimerRef.current = null;
                          setScanningId(null);
                          soundManager.playSfx('stamp');
                        }, 680);
                      }}
                      className={`h-10 px-4 text-[13px] font-medium flex items-center gap-2.5 border transition-colors whitespace-nowrap ${
                        !canAffordScreen
                          ? 'bg-[#1D2430] text-[#6B7A8F] border-[#2B3646] cursor-not-allowed'
                          : 'bg-[#213344] hover:bg-[#2B4358] text-[#F4EFE6] border-[#44627E]'
                      }`}
                    >
                      <FlaskConical className="w-4 h-4 text-[#C9A063] shrink-0" />
                      <span>提交初檢：{activeItem.code}</span>
                      <ApBadge cost={2} disabled={!canAffordScreen} />
                    </button>
                  </div>
                ) : activeItem.canMatchSample ? (
                  <div className="bg-[#131922] border border-[#2B3646] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#253040]">
                      <div className="flex items-center gap-2">
                        <Dna className="w-4 h-4 text-[#C9A063]" />
                        <h2 className="font-serif-tc text-[15px] font-bold text-[#F4EFE6]">
                          樣本交叉比對
                        </h2>
                      </div>
                      {activeItem.sampleLabels && (
                        <span className="font-mono-tabular text-[11px] text-[#9AA8BA]">
                          {activeItem.sampleLabels.join(' · ')}
                        </span>
                      )}
                    </div>

                    {activeSamples.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11.5px] font-mono-tabular text-[#9AA8BA]">
                          步驟一：選擇待比對樣本（同一物證可能含多處及不同層位之跡痕）
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {activeSamples.map((sample) => {
                            const isSel = activeSample?.id === sample.id;
                            const sampleMatches = activeComparisons.filter(
                              (r) => r.sampleId === sample.id && r.isMatch
                            );
                            const layerLabel =
                              sample.kind === 'fingerprint'
                                ? sample.isForceLayer
                                  ? '表層殘紋（拖痕上方）'
                                  : '底層紋路（乾燥）'
                                : sample.isBlood === false
                                  ? sample.confirmedMaterial
                                    ? sample.confirmedMaterial
                                    : '非血液跡痕'
                                  : '生物跡痕';
                            return (
                              <button
                                key={sample.id}
                                type="button"
                                onClick={() => setSelectedSampleId(sample.id)}
                                className={`p-2.5 border text-left transition-colors space-y-1 ${
                                  isSel
                                    ? 'bg-[#232018] border-[#C9A063] text-[#F8EFE0]'
                                    : 'bg-[#0F151D] border-[#2B3646] text-[#C5D0DF] hover:border-[#4B5E78]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                                  <span className="font-semibold text-[#E5B869]">{sample.id}</span>
                                  <span className="text-[10.5px] text-[#9AA8BA]">{layerLabel}</span>
                                </div>
                                <p className="text-[12px] leading-snug">{sample.locationDesc}</p>
                                {sampleMatches.length > 0 && (
                                  <p className="text-[10.5px] font-mono-tabular text-[#F28B82]">
                                    已吻合：{sampleMatches.map((m) => m.personName).join('、')}
                                  </p>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      {activeSamples.length > 0 && (
                        <p className="text-[11.5px] font-mono-tabular text-[#9AA8BA]">
                          步驟二：選擇核對對象
                        </p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                        {peopleOptions.map((p) => {
                          const active = selectedPersonId === p.id;
                          const tested = activeComparisons.find(
                            (r) =>
                              r.personId === p.id &&
                              (activeSample ? r.sampleId === activeSample.id : true)
                          );
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedPersonId(p.id)}
                              className={`p-3 border text-left transition-colors flex items-center justify-between gap-2 ${
                                active
                                  ? 'bg-[#1D2D3D] border-[#C9A063] text-[#F4EFE6]'
                                  : 'bg-[#0F151D] border-[#2B3646] text-[#C5D0DF] hover:border-[#4B5E78]'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="font-serif-tc text-[13.5px] font-bold truncate">
                                  {p.name}
                                </p>
                                <p className="text-[11px] text-[#9AA8BA] truncate">{p.subtitle}</p>
                              </div>
                              {tested && (
                                <span
                                  className={`shrink-0 inline-flex items-center border px-2 h-5 text-[10px] font-mono-tabular ${
                                    tested.isMatch
                                      ? 'bg-[#2A1719] border-[#B93838] text-[#F5B4B0]'
                                      : 'bg-[#18212C] border-[#344256] text-[#9AA8BA]'
                                  }`}
                                >
                                  {tested.isMatch ? '吻合' : '不符'}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#253040] flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[12.5px] text-[#9AA8BA]">
                        {alreadyCompared
                          ? '此樣本與對象已完成比對，結果已寫回證物卡與比對紀錄。'
                          : !canAffordCompare
                            ? '行動力不足（需 1 AP），無法執行樣本比對。'
                            : selectedPersonId
                              ? `${activeSample ? `${activeSample.id} × ` : ''}${peopleOptions.find((p) => p.id === selectedPersonId)?.name}`
                              : '請選擇一位死者或嫌疑人進行樣本比對。'}
                      </span>
                      <button
                        type="button"
                        disabled={!selectedPersonId || alreadyCompared || !canAffordCompare}
                        onClick={handleRunCompare}
                        className="h-10 px-4 bg-[#B93838] hover:bg-[#C94444] disabled:bg-[#2C3542] disabled:text-[#7A8798] text-[#F9F4EC] text-[13px] font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap"
                      >
                        <Dna className="w-4 h-4 shrink-0" />
                        <span>執行樣本比對</span>
                        <ApBadge
                          cost={1}
                          disabled={!selectedPersonId || alreadyCompared || !canAffordCompare}
                        />
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
            )}
          </div>
        )
      ) : comparisons.length === 0 ? (
        <div className="p-10 text-center bg-[#131922]/90 border border-[#2B3646] text-[13.5px] text-[#9AA8BA]">
          尚未進行任何樣本比對。
        </div>
      ) : (
        <div className="space-y-2.5">
          {comparisons.map((rec) => {
            const ev = caseData.evidence.find((e) => e.id === rec.evidenceId);
            return (
              <div
                key={rec.id}
                className={`p-4 border flex items-start gap-3 ${
                  rec.isMatch
                    ? 'bg-[#261719] border-[#B93838] text-[#FCEAEA]'
                    : 'bg-[#141B24] border-[#2B3646] text-[#C5D0DF]'
                }`}
              >
                {rec.isMatch ? (
                  <CheckCircle2 className="w-4 h-4 text-[#F28B82] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-4 h-4 text-[#8C9BB0] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[13px] font-medium">
                    <span className="font-mono-tabular text-[#C9A063] mr-1.5">
                      {ev?.code ?? rec.evidenceId}
                    </span>
                    <span>
                      {ev?.title ?? rec.evidenceId} × {rec.personName}
                    </span>
                  </p>
                  <p className="text-[12.5px] opacity-90">{rec.note}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
