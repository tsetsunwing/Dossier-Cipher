import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Check, Copy, RotateCcw } from 'lucide-react';
import { CaseData, VerdictResult } from '../types/game';
import { soundManager } from '../utils/soundManager';

interface VerdictViewProps {
  caseData: CaseData;
  verdict: VerdictResult;
  collectedEvidenceIds?: string[];
  onReplaySame: () => void;
  onNewCase: () => void;
  onBackTitle: () => void;
}

export const VerdictView: React.FC<VerdictViewProps> = ({
  caseData,
  verdict,
  collectedEvidenceIds = [],
  onReplaySame,
  onNewCase,
  onBackTitle,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      soundManager.playSfx(verdict.outcome === 'solved' ? 'stamp' : 'penalty_thud');
    }, 140);
    return () => window.clearTimeout(timer);
  }, [verdict.outcome]);

  const handleCopySeed = async () => {
    try {
      await navigator.clipboard.writeText(caseData.seed);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const panelTone =
    verdict.outcome === 'solved'
      ? 'border-[#3E644D] bg-[#142019]'
      : 'border-[#7D3636] bg-[#211517]';

  const suspectName = (id: string) =>
    caseData.suspects.find((s) => s.id === id)?.name ?? '系統';

  const collected = new Set(collectedEvidenceIds);
  const witness = caseData.suspects.find((s) => s.revealEvidenceIdOnConfront);
  const revealId = witness?.revealEvidenceIdOnConfront;
  const revealCollected = Boolean(revealId && collected.has(revealId));
  const sortedTruth = [...caseData.truth]
    .map((row) => {
      if (row.id !== 'T-WITNESS-ACT' || revealCollected) return row;
      const speaker = caseData.suspects.find((s) => s.id === row.actorId);
      return {
        ...row,
        action: `${speaker?.name ?? '證人'}其後在問話中表示，當晚曾於 ${row.time} 途經${row.location}；該關鍵紀錄當時未收入卷宗。`,
      };
    })
    .sort((a, b) => a.minutes - b.minutes);
  const stations: {
    key: string;
    time: string;
    minutes: number;
    events: typeof sortedTruth;
  }[] = [];
  for (const ev of sortedTruth) {
    const key = `${ev.minutes}|${ev.time}`;
    const last = stations[stations.length - 1];
    if (last && last.key === key) {
      last.events.push(ev);
    } else {
      stations.push({ key, time: ev.time, minutes: ev.minutes, events: [ev] });
    }
  }

  let singleToggle = 0;

  return (
    <div className="min-h-screen bg-[#0D1219] text-[#EDE6D9] px-4 py-8 sm:py-12">
      <div className="max-w-[1040px] mx-auto space-y-6 animate-fade-up">
        <section className={`border p-6 sm:p-7 ${panelTone}`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2 max-w-[62ch]">
              <p className="font-mono-tabular text-[11.5px] text-[#9AA8BA]">
                {caseData.caseCode} · {caseData.backgroundName} · {caseData.trickLabel}
              </p>
              <h1 className="font-serif-tc text-3xl font-bold text-[#F4EFE6]">
                {verdict.endingTitle}
              </h1>
              <p className="text-[14px] leading-relaxed text-[#D0D9E6]">
                {verdict.feedbackLine}
              </p>
            </div>

            <div className="border-2 border-[#EFE6D5] px-5 py-2.5 text-center animate-stamp-in-delayed shrink-0">
              <span className="block font-mono-tabular text-[10px] text-[#9AA8BA]">評級</span>
              <span className="font-serif-tc text-4xl font-bold text-[#F4EFE6] leading-none">
                {verdict.grade}
              </span>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular text-[12px]">
            <div>
              <span className="block text-[10.5px] text-[#8C9BB0]">發現矛盾</span>
              <span className="text-[#F4EFE6] text-[15px]">
                {verdict.contradictionsFound}/{verdict.contradictionsTotal}
              </span>
            </div>
            <div>
              <span className="block text-[10.5px] text-[#8C9BB0]">餘下 AP</span>
              <span className="text-[#F4EFE6] text-[15px]">
                {verdict.credibilityLeft}{verdict.maxAp ? `/${verdict.maxAp}` : ''}
              </span>
            </div>
            <div>
              <span className="block text-[10.5px] text-[#8C9BB0]">錯誤結案</span>
              <span className="text-[#F4EFE6] text-[15px]">{verdict.wrongAccusations}</span>
            </div>
            <div>
              <span className="block text-[10.5px] text-[#8C9BB0]">化驗次數</span>
              <span className="text-[#F4EFE6] text-[15px]">{verdict.labUsesUsed}</span>
            </div>
          </div>
        </section>

        <section className="bg-[#EFE6D5] text-[#1F1B18] border border-[#C9BEA8] p-5 sm:p-6 space-y-3">
          <h2 className="font-serif-tc text-lg font-bold border-b border-[#CFC4AE] pb-2">
            案件真相總結
          </h2>
          <p className="text-[14.5px] font-semibold">{caseData.solution.summary}</p>
          {caseData.solution.narrative ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="p-3 bg-[#E5DAC4] border border-[#C9BEA8] space-y-1">
                <span className="block font-mono-tabular text-[11px] font-bold text-[#7A3528]">
                  【起因】
                </span>
                <p className="text-[13px] leading-relaxed text-[#2C251F]">
                  {caseData.solution.narrative.cause}
                </p>
              </div>
              <div className="p-3 bg-[#E5DAC4] border border-[#C9BEA8] space-y-1">
                <span className="block font-mono-tabular text-[11px] font-bold text-[#7A3528]">
                  【過程】
                </span>
                <p className="text-[13px] leading-relaxed text-[#2C251F]">
                  {caseData.solution.narrative.execution}
                </p>
              </div>
              <div className="p-3 bg-[#E5DAC4] border border-[#C9BEA8] space-y-1">
                <span className="block font-mono-tabular text-[11px] font-bold text-[#7A3528]">
                  【收拾】
                </span>
                <p className="text-[13px] leading-relaxed text-[#2C251F]">
                  {caseData.solution.narrative.coverUp}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-[13.5px] leading-relaxed text-[#3F3830]">
              {caseData.solution.trickExplanation}
            </p>
          )}
        </section>

        {/* Horizontal Train-Map Truth Timeline */}
        <section className="bg-[#131922] border border-[#2B3646] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif-tc text-lg font-bold text-[#F4EFE6]">真相事件表</h2>
            <div className="flex items-center gap-4 text-[11.5px] font-mono-tabular">
              <span className="flex items-center gap-1.5 text-[#8CC6A0]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#5E9A74] inline-block" />
                真實事件
              </span>
              <span className="flex items-center gap-1.5 text-[#E07A7A]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#B93838] inline-block" />
                偽造紀錄
              </span>
            </div>
          </div>

          <div className="overflow-x-auto pb-3">
            <div
              className="inline-flex items-stretch gap-0 px-2 py-2"
              style={{ minWidth: `${stations.length * 240}px` }}
            >
              {stations.map((station, idx) => {
                let topEvents: typeof sortedTruth = [];
                let bottomEvents: typeof sortedTruth = [];
                if (station.events.length === 1) {
                  const placeTop = singleToggle % 2 === 0;
                  singleToggle++;
                  if (placeTop) topEvents = [station.events[0]];
                  else bottomEvents = [station.events[0]];
                } else {
                  topEvents = [station.events[0]];
                  bottomEvents = station.events.slice(1);
                }

                const allFake = station.events.every((e) => e.isFake);
                const anyFake = station.events.some((e) => e.isFake);
                const nodeClasses = allFake
                  ? 'bg-[#B93838] border-[#F28B82] text-[#FFF4F2]'
                  : anyFake
                    ? 'bg-[#2E2216] border-[#E5B869] text-[#F9E8C8]'
                    : 'bg-[#1F3A2C] border-[#86C99E] text-[#E7F6EC]';

                const renderBubble = (row: (typeof sortedTruth)[number]) => {
                  const cardClasses = row.isFake
                    ? 'bg-[#2A191B] border-[#B93838] text-[#FCEAEA]'
                    : 'bg-[#17222E] border-[#34465E] text-[#E6ECF3]';
                  return (
                    <div
                      key={row.id}
                      className={`p-2.5 border text-[12px] leading-snug space-y-1 ${cardClasses}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-tabular">
                        <span className="font-semibold truncate">{suspectName(row.actorId)}</span>
                        <span className={row.isFake ? 'text-[#F28B82]' : 'text-[#86C99E]'}>
                          {row.isFake ? '偽造' : '真實'}
                        </span>
                      </div>
                      <p className="text-[11px] opacity-80 truncate">{row.location}</p>
                      <p>{row.action}</p>
                    </div>
                  );
                };

                return (
                  <div
                    key={station.key}
                    className="w-[240px] shrink-0 grid grid-rows-[minmax(136px,1fr)_68px_minmax(136px,1fr)] items-stretch relative"
                  >
                    {/* Top Event Bubble(s) */}
                    <div
                      className={`px-2 flex flex-col justify-end gap-1.5 ${
                        topEvents.length > 0 ? '' : 'invisible'
                      }`}
                    >
                      {topEvents.map(renderBubble)}
                      <div className="flex justify-center text-[#C9A063] py-0.5 shrink-0">
                        <ArrowUp className="w-3.5 h-3.5" />
                      </div>
                    </div>

                    {/* Horizontal Track Line + Circle Timestamp Station */}
                    <div className="relative h-full flex items-center justify-center">
                      {/* Left rail */}
                      <div
                        className={`h-[3px] flex-1 ${
                          idx === 0 ? 'bg-transparent' : 'bg-[#4B5E78]'
                        }`}
                      />
                      {/* Circle Station Node */}
                      <div
                        className={`w-[58px] h-[58px] rounded-full border-2 flex items-center justify-center font-mono-tabular text-[11.5px] font-bold shrink-0 z-10 shadow-md ${nodeClasses}`}
                      >
                        {station.time}
                      </div>
                      {/* Right rail */}
                      <div
                        className={`h-[3px] flex-1 ${
                          idx === stations.length - 1 ? 'bg-transparent' : 'bg-[#4B5E78]'
                        }`}
                      />
                      {idx < stations.length - 1 && (
                        <ArrowRight className="w-3.5 h-3.5 text-[#8FA4BE] absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 z-20" />
                      )}
                    </div>

                    {/* Bottom Event Bubble(s) */}
                    <div
                      className={`px-2 flex flex-col justify-start gap-1.5 ${
                        bottomEvents.length > 0 ? '' : 'invisible'
                      }`}
                    >
                      <div className="flex justify-center text-[#C9A063] py-0.5 shrink-0">
                        <ArrowDown className="w-3.5 h-3.5" />
                      </div>
                      {bottomEvents.map(renderBubble)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopySeed}
              className="h-9 px-3.5 bg-[#151C25] border border-[#2B3646] text-[#DCE4EE] hover:border-[#4B5E78] text-[12.5px] font-mono-tabular flex items-center gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? '已複製編號' : `複製編號 ${caseData.seed}`}
            </button>
            <button
              type="button"
              onClick={onBackTitle}
              className="h-9 px-3.5 text-[12.5px] text-[#9AA8BA] hover:text-[#F4EFE6]"
            >
              返回首頁
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReplaySame}
              className="h-10 px-4 bg-[#1E2733] hover:bg-[#283445] border border-[#3B4C62] text-[#F4EFE6] text-[13px] font-medium flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重玩本案
            </button>
            <button
              type="button"
              onClick={onNewCase}
              className="h-10 px-5 bg-[#B93838] hover:bg-[#C94444] text-[#F9F4EC] text-[13.5px] font-medium flex items-center gap-1.5"
            >
              展開新案
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
