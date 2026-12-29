import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  AccusationPayload,
  ActiveSession,
  CaseData,
  ConflictReason,
  ContradictionPair,
  Difficulty,
  EvidenceItem,
  ForensicComparisonResult,
  GamePhase,
  HistoryRecord,
  Hotspot,
  InterrogationTopic,
  LocationId,
  NameTheme,
  SceneAction,
  SceneZone,
  VerdictResult,
} from './types/game';
import { ASSETS } from './engine/backgrounds';
import { generateVerifiedCaseV3 } from './engine/caseGenerator';
import {
  buildMentionedSuspectReply,
  stripRedHerringHint,
  UNRELATED_CONTRADICTION_REPLY,
  WITNESS_UNANALYZED_CHIP_REPLY,
} from './engine/dialogueTemplates';
import { buildTutorialCase } from './engine/tutorialCase';
import { generateRandomSeed } from './engine/prng';
import { verifyFourSlotAccusation } from './engine/solver';
import {
  appendHistory,
  AudioMotionPrefs,
  clearHistory,
  loadAudioPrefs,
  loadHistory,
  loadSession,
  saveAudioPrefs,
  saveSession,
} from './utils/storage';
import { AudioScene, soundManager } from './utils/soundManager';
import { TitleScreen } from './components/TitleScreen';
import { HeaderBar } from './components/HeaderBar';
import { OfficeView } from './components/OfficeView';
import { SceneView } from './components/SceneView';
import { PoliceStationView } from './components/PoliceStationView';
import { ForensicLabView } from './components/ForensicLabView';
import { AccuseModal } from './components/AccuseModal';
import { HandbookDrawer } from './components/HandbookDrawer';
import { HistoryView } from './components/HistoryView';
import { VerdictView } from './components/VerdictView';
import { EvidenceCard } from './components/EvidenceCard';

function makeFreshSession(caseData: CaseData): ActiveSession {
  const exprMap: Record<string, 'guarded'> = {};
  const trustMap: Record<string, number> = {};
  for (const s of caseData.suspects) {
    exprMap[s.id] = 'guarded';
    trustMap[s.id] = 55;
  }
  const introIds = caseData.evidence
    .filter((e) => e.sourceKind === 'scene_intro')
    .map((e) => e.id);

  return {
    seed: caseData.seed,
    difficulty: caseData.difficulty,
    nameTheme: caseData.nameTheme ?? 'hk',
    isTutorial: Boolean(caseData.isTutorial),
    location: 'office',
    activeSceneZone: 'primary',
    callAccepted: false,
    callAskedTopicIds: [],
    policeHintText: null,
    sceneIntroSeen: false,
    activeSuspectId: caseData.suspects[0]?.id ?? null,
    activeTopicId: null,
    ap: caseData.maxAp,
    maxAp: caseData.maxAp,
    credibility: caseData.maxAp,
    labUsesUsed: 0,
    labComparisons: [],
    collectedEvidenceIds: introIds, // only preliminary report available after accepting call
    readEvidenceIds: [],
    analyzedEvidenceIds: [],
    inspectedHotspotIds: [],
    hotspotActionsByHotspot: {},
    discoveredContradictionIds: [],
    askedTopicsBySuspect: {},
    chatHistoryBySuspect: {},
    updatedSuspectIds: [],
    rewardedEvidencePerSuspect: {},
    suspectExpressions: exprMap,
    suspectTrust: trustMap,
    selectedEvidenceId: null,
    pendingCombineIds: null,
    confrontLog: [],
    recentStampId: null,
    wrongAccusations: 0,
    apExtensionsUsed: 0,
    followUpEvidence: [],
  };
}

function mergeFollowUpEvidence(generated: CaseData, followUps: EvidenceItem[] | undefined): CaseData {
  if (!followUps || followUps.length === 0) return generated;
  const existing = new Set(generated.evidence.map((e) => e.id));
  const extras = followUps.filter((e) => !existing.has(e.id));
  if (extras.length === 0) return generated;
  return { ...generated, evidence: [...generated.evidence, ...extras] };
}

export function canOpenAccusation(caseData: CaseData, session: ActiveSession): boolean {
  if (!session.callAccepted) return false;
  const sceneCollected = session.collectedEvidenceIds.filter((id) => {
    const ev = caseData.evidence.find((e) => e.id === id);
    return Boolean(ev && ev.sourceKind === 'hotspot');
  }).length;
  return (
    sceneCollected >= 3 &&
    session.analyzedEvidenceIds.length >= 1 &&
    session.discoveredContradictionIds.length >= 1
  );
}

function buildContradictionCards(caseData: CaseData, foundIds: string[]): EvidenceItem[] {
  return foundIds
    .map((cpId) => caseData.contradictionPairs.find((p) => p.id === cpId))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((pair, idx) => ({
      id: pair.derivedCardId,
      code: `CX-${idx + 1}`,
      type: 'report',
      role: 'contradiction',
      title: pair.title,
      subtitle: '由兩項衝突證據組合簽發',
      description: pair.clashLine,
      sourceTruthId: pair.sourceFakeTruthId,
      sourceKind: 'derived',
      data: {
        sourceIds: [pair.evidenceAId, pair.evidenceBId],
        clashLine: `${pair.clashLine} ${pair.detailLine}`,
        targetSuspectId: pair.targetSuspectId,
        reason: pair.correctReason,
      },
    }));
}

function buildLocationBackdrop(location: LocationId): string {
  if (location === 'police') return ASSETS.policeStation;
  if (location === 'lab') return ASSETS.forensicLab;
  return ASSETS.officeDesk;
}

export function App() {
  const [savedBoot] = useState<ActiveSession | null>(() => loadSession());
  const [audioPrefs, setAudioPrefs] = useState<AudioMotionPrefs>(() => loadAudioPrefs());
  const [phase, setPhase] = useState<GamePhase>('title');
  const [caseData, setCaseData] = useState<CaseData | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(savedBoot);
  const [history, setHistory] = useState<HistoryRecord[]>(() => loadHistory());
  const [verdict, setVerdict] = useState<VerdictResult | null>(null);

  const [accuseOpen, setAccuseOpen] = useState(false);
  const [accuseRebuttal, setAccuseRebuttal] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [handbookOpen, setHandbookOpen] = useState(false);
  const [inspectedItem, setInspectedItem] = useState<EvidenceItem | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    id: number;
    tone: 'hit' | 'miss' | 'info';
    text: string;
  } | null>(null);
  const [recentCardReveal, setRecentCardReveal] = useState<{
    id: number;
    suspectId: string;
    cardCode: string;
    title: string;
    isNew: boolean;
  } | null>(null);

  const showToast = (tone: 'hit' | 'miss' | 'info', text: string) => {
    setFeedbackBanner({ id: Date.now() + Math.random(), tone, text });
  };

  useEffect(() => {
    if (!feedbackBanner) return;
    const timer = window.setTimeout(() => {
      setFeedbackBanner((cur) => (cur?.id === feedbackBanner.id ? null : cur));
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [feedbackBanner?.id]);

  const handleChangeAudioPrefs = (next: AudioMotionPrefs) => {
    setAudioPrefs(next);
    saveAudioPrefs(next);
  };

  useEffect(() => {
    return soundManager.initLifecycle();
  }, []);

  useEffect(() => {
    soundManager.configure(audioPrefs);
    document.documentElement.dataset.reduceMotion = audioPrefs.reduceMotion ? 'true' : 'false';
  }, [audioPrefs]);

  useEffect(() => {
    const nextScene: AudioScene =
      phase === 'title'
        ? 'title'
        : phase === 'verdict'
          ? verdict?.outcome === 'solved'
            ? 'verdict_solved'
            : 'verdict_failed'
          : session?.location ?? 'office';
    soundManager.setScene(nextScene);

    if (phase === 'playing' && session?.location === 'office' && !session.callAccepted) {
      soundManager.startPhoneRing();
    } else {
      soundManager.stopPhoneRing();
    }
  }, [phase, session?.location, session?.callAccepted, verdict?.outcome]);

  const commitSession = (next: ActiveSession) => {
    setSession(next);
    saveSession(next);
  };

  const applyWitnessStatementUpdates = (
    generated: CaseData,
    updatedIds: string[],
    opts?: {
      collectedIds?: string[];
      confrontReactionsBySuspectId?: Record<string, { code: string; line: string }[]>;
    }
  ): CaseData => {
    const witness = generated.suspects.find((s) => s.revealEvidenceIdOnConfront);
    const killer = generated.suspects.find((s) => s.isKiller);
    const reveal = witness
      ? generated.evidence.find((item) => item.id === witness.revealEvidenceIdOnConfront)
      : undefined;
    const revealCollected = Boolean(
      reveal && (!opts?.collectedIds || opts.collectedIds.includes(reveal.id))
    );
    const updateWitness = Boolean(
      witness && updatedIds.includes(witness.id) && (!opts?.collectedIds || revealCollected)
    );
    const killerReactions = killer ? (opts?.confrontReactionsBySuspectId?.[killer.id] ?? []) : [];
    const updateKiller = Boolean(
      killer &&
        updatedIds.includes(killer.id) &&
        (killerReactions.length > 0 || killer.updatedAlibiLine)
    );
    if (!updateWitness && !updateKiller) return generated;
    const witnessHiddenTruth = witness
      ? generated.truth.find(
          (t) =>
            !t.isFake &&
            t.actorId === witness.id &&
            (t.id === 'T-WITNESS-ACT' || t.id === 'T-MECHANISM')
        )
      : undefined;
    const killParts = (generated.killTime || '22:00').split(':');
    const killHour = Number(killParts[0]);
    const baseDayOffset = !Number.isNaN(killHour) && killHour < 12 ? 1 : 0;
    const witnessRevisedDateLabel =
      witness && witnessHiddenTruth
        ? (() => {
            const raw = generated.caseDate;
            if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '';
            const [y, m, day] = raw.split('-').map(Number);
            const d = new Date(y, m - 1, day);
            const eventDayOffset =
              witnessHiddenTruth.minutes >= 1440
                ? 1
                : witnessHiddenTruth.minutes < 0
                  ? -1
                  : 0;
            d.setDate(d.getDate() + (eventDayOffset - baseDayOffset));
            return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
          })()
        : '';

    return {
      ...generated,
      evidence: generated.evidence.map((item) => {
        const isWitnessAlibiCard =
          witness &&
          item.type === 'testimony' &&
          item.data.speakerId === witness.id &&
          (item.code.endsWith('a') || item.title.includes('（行蹤）'));
        if (updateWitness && witness && isWitnessAlibiCard) {
          const origQuote = item.data.quote ?? '';
          const nextEvents = item.timelineEvents ? [...item.timelineEvents] : [];
          if (witnessHiddenTruth) {
            const revEvtId = `TL-WITNESS-REVISED-${witness.id}`;
            if (!nextEvents.some((evt) => evt.id === revEvtId)) {
              nextEvents.push({
                id: revEvtId,
                dateLabel: witnessRevisedDateLabel,
                time: witnessHiddenTruth.time,
                sortMinutes: witnessHiddenTruth.minutes,
                actor: witness.name,
                location: witnessHiddenTruth.location,
                summary: `承認後更正：${witnessHiddenTruth.action}`,
                sourceCode: item.code,
                kind: 'testimony',
                layer: 'revised',
              });
            }
          }
          const revealSuffix =
            revealCollected && reveal
              ? `並交出「${reveal.title}」。`
              : '相關細節已記錄於更正筆錄。';
          const baseDesc = item.description.includes('承認先前隱瞞')
            ? revealCollected && reveal && !item.description.includes(reveal.title)
              ? item.description.replace('相關細節已記錄於更正筆錄。', revealSuffix)
              : item.description
            : `${item.description} 承認先前隱瞞，${revealSuffix}`;
          return {
            ...item,
            subtitle: '警署筆錄 · 承認後更正',
            description: baseDesc,
            timelineEvents: nextEvents,
            data: {
              ...item.data,
              quote: origQuote.includes('承認後更正：')
                ? origQuote
                : `${origQuote}\n承認後更正：${witness.updatedAlibiLine ?? ''}`,
            },
          };
        }
        if (updateKiller && killer && item.id === 'EV-T-KILLER') {
          const origBaseQuote = (item.data.quote ?? '').split(/\n對質(?:後改口|回應)/)[0];
          const entries =
            killerReactions.length > 0
              ? killerReactions
              : killer.updatedAlibiLine
                ? [{ code: '對質', line: killer.updatedAlibiLine }]
                : [];
          const reactionBlock = entries
            .map((entry) => `對質回應（${entry.code}）：${entry.line}`)
            .join('\n');
          const cleanDesc = item.description.replace(/\s*對質後改口承認破綻。/g, '').trim();
          return {
            ...item,
            subtitle: '警署筆錄 · 對質後更正',
            description: cleanDesc.includes('已記錄對質時之補充回應')
              ? cleanDesc
              : `${cleanDesc} 已記錄對質時之補充回應。`,
            data: {
              ...item.data,
              quote: reactionBlock ? `${origBaseQuote}\n${reactionBlock}` : origBaseQuote,
            },
          };
        }
        return item;
      }),
    };
  };

  const launchCase = (generated: CaseData) => {
    soundManager.stopAllTransient();
    const fresh = makeFreshSession(generated);
    setCaseData(generated);
    commitSession(fresh);
    setVerdict(null);
    setFeedbackBanner(null);
    setRecentCardReveal(null);
    setAccuseOpen(false);
    setAccuseRebuttal(null);
    setHistoryOpen(false);
    setInspectedItem(null);
    setPhase('playing');
  };

  const startTutorial = () => {
    launchCase(buildTutorialCase());
  };

  const startNewRandomCase = (
    difficulty: Exclude<Difficulty, 'tutorial'>,
    customSeed?: string,
    nameTheme: NameTheme = 'hk'
  ) => {
    const seed = (customSeed || generateRandomSeed()).toUpperCase();
    launchCase(generateVerifiedCaseV3(seed, difficulty, nameTheme));
  };

  const replayBySeed = (seed: string, difficulty: Difficulty) => {
    if (difficulty === 'tutorial') {
      launchCase(buildTutorialCase());
    } else {
      launchCase(generateVerifiedCaseV3(seed, difficulty, session?.nameTheme ?? 'hk'));
    }
  };

  const resumeSaved = () => {
    if (!session) return;
    const rebuilt =
      session.isTutorial || session.difficulty === 'tutorial'
        ? buildTutorialCase()
        : generateVerifiedCaseV3(session.seed, session.difficulty, session.nameTheme ?? 'hk');
    const confrontReactionsBySuspectId: Record<string, { code: string; line: string }[]> = {};
    for (const log of [...(session.confrontLog ?? [])].reverse()) {
      if (log.result === 'contradiction') {
        const arr = (confrontReactionsBySuspectId[log.suspectId] ??= []);
        if (!arr.some((item) => item.code === log.evidenceCode)) {
          arr.push({ code: log.evidenceCode, line: log.reaction });
        }
      }
    }
    setCaseData(
      applyWitnessStatementUpdates(
        mergeFollowUpEvidence(rebuilt, session.followUpEvidence),
        session.updatedSuspectIds ?? [],
        {
          collectedIds: session.collectedEvidenceIds,
          confrontReactionsBySuspectId,
        }
      )
    );
    setPhase('playing');
    setFeedbackBanner(null);
  };

  const visibleEvidence = useMemo<EvidenceItem[]>(() => {
    if (!caseData || !session) return [];
    const base = caseData.evidence.filter((e) =>
      session.collectedEvidenceIds.includes(e.id)
    );
    const derived = buildContradictionCards(caseData, session.discoveredContradictionIds);
    return [...derived, ...base];
  }, [caseData, session]);

  const contradictionCards = useMemo(
    () => visibleEvidence.filter((e) => e.role === 'contradiction'),
    [visibleEvidence]
  );

  const unreadEvidenceIds = useMemo<string[]>(() => {
    if (!session) return [];
    const readSet = new Set(session.readEvidenceIds ?? []);
    return visibleEvidence.filter((e) => !readSet.has(e.id)).map((e) => e.id);
  }, [visibleEvidence, session]);

  const markEvidenceRead = (evidenceId: string) => {
    setSession((prev) => {
      if (!prev) return prev;
      const existing = prev.readEvidenceIds ?? [];
      if (existing.includes(evidenceId)) return prev;
      const next: ActiveSession = {
        ...prev,
        readEvidenceIds: [...existing, evidenceId],
      };
      saveSession(next);
      return next;
    });
  };

  const handleInspectEvidenceModal = (item: EvidenceItem) => {
    markEvidenceRead(item.id);
    setInspectedItem(item);
  };

  const finishCase = (nextSession: ActiveSession, result: VerdictResult) => {
    if (!caseData) return;
    saveSession(null);
    setSession(nextSession);
    setVerdict(result);
    setAccuseOpen(false);
    setPhase('verdict');
    setHistory(
      appendHistory({
        id: `${caseData.seed}-${Date.now()}`,
        seed: caseData.seed,
        caseCode: caseData.caseCode,
        backgroundName: caseData.backgroundName,
        trickLabel: caseData.trickLabel,
        difficulty: caseData.difficulty,
        outcome: result.outcome,
        grade: result.grade,
        closedAt: new Date().toLocaleString('zh-HK', { hour12: false }),
      })
    );
  };

  const failByApExhausted = (nextSession: ActiveSession, reason: string) => {
    if (!caseData) return;
    finishCase(nextSession, {
      outcome: 'ap_exhausted',
      endingTitle: '調查中止：行動力耗盡',
      grade: 'F',
      contradictionsFound: nextSession.discoveredContradictionIds.length,
      contradictionsTotal: caseData.contradictionPairs.length,
      wrongAccusations: nextSession.wrongAccusations,
      credibilityLeft: 0,
      maxAp: nextSession.maxAp,
      labUsesUsed: nextSession.labUsesUsed,
      apExtensionsUsed: nextSession.apExtensionsUsed,
      feedbackLine: reason,
    });
  };

  // Non-spoiler procedural guidance ONLY (never reveals uncollected hotspot locations or codes)
  const handleRequestHint = () => {
    if (!caseData || !session) return;
    const collectedHotspots = caseData.evidence.filter(
      (e) => e.sourceKind === 'hotspot' && session.collectedEvidenceIds.includes(e.id)
    ).length;
    const hasUnanalyzedPhysical = caseData.evidence.some(
      (e) =>
        e.isPhysical &&
        session.collectedEvidenceIds.includes(e.id) &&
        !session.analyzedEvidenceIds.includes(e.id)
    );
    const hasAnyComparison = (session.labComparisons ?? []).length > 0;
    const totalAsked = Object.values(session.askedTopicsBySuspect).reduce(
      (sum, arr) => sum + arr.length,
      0
    );

    let hint = '';
    if (collectedHotspots < 2) {
      hint = '建議先於「案發現場」切換主現場與次要地點，仔細勘察並收存可疑證物。';
    } else if (hasUnanalyzedPhysical) {
      hint = '已收存的實體證物仍可送往「政府化驗所」進行初檢，以提取潛在紀錄或生物痕跡。';
    } else if (!hasAnyComparison && session.analyzedEvidenceIds.length > 0) {
      hint = '完成初檢後，如證物附有潛伏樣本，可於化驗所使用「樣本比對」核對相關人士。';
    } else if (totalAsked < caseData.suspects.length) {
      hint = '物理線索之外，亦需前往「警署」逐一詢問關係人的行蹤、關係與目擊詳情。';
    } else if (session.discoveredContradictionIds.length === 0) {
      hint = '可返回「偵探事務所」開啟 A / B 對比視窗，將口供紀錄與客觀物證交叉核對，找出邏輯衝突。';
    } else {
      hint = '已取得矛盾卡，可前往「警署」出示對質，或於確認兇手、動機、手法、兇器與矛盾證據後開啟「結案指認」。';
    }
    commitSession({ ...session, policeHintText: hint });
  };

  // Scene hotspot open is FREE (0 AP); only interactive actions spend AP
  const handleInspectHotspot = (hs: Hotspot): { allowed: boolean; isNew: boolean } => {
    if (!session) return { allowed: false, isNew: false };
    const already = session.inspectedHotspotIds.includes(hs.id);
    return { allowed: true, isNew: !already };
  };

  const handleCollectAction = (
    hs: Hotspot,
    action: SceneAction
  ): { ok: boolean; message: string; evidence: EvidenceItem | null } => {
    if (!caseData || !session) {
      return { ok: false, message: '目前無法執行操作。', evidence: null };
    }
    const actionsMap = session.hotspotActionsByHotspot ?? {};
    const prevActions = actionsMap[hs.id] ?? [];
    const hasInspected = prevActions.includes('observe') || prevActions.includes('check');

    // Blind Step 1: allow spending 1 AP to inspect ANY hotspot (including exclusionary!)
    if (action === 'observe' || action === 'check') {
      if (hasInspected) {
        return {
          ok: true,
          message: hs.evidenceId
            ? '已完成細緻檢視，詳情已記錄於上方卡片，現可決定是否收存。'
            : '已完成細緻檢視，此處已排除，無需收存。',
          evidence: null,
        };
      }
      if (session.ap <= 0) {
        return { ok: false, message: '行動力（AP）不足，無法執行細緻檢視。', evidence: null };
      }
      const nextAp = session.ap - 1;
      const nextActionsMap = { ...actionsMap, [hs.id]: [...prevActions, action] };
      const nextSession = {
        ...session,
        ap: nextAp,
        hotspotActionsByHotspot: nextActionsMap,
        inspectedHotspotIds: session.inspectedHotspotIds.includes(hs.id)
          ? session.inspectedHotspotIds
          : [...session.inspectedHotspotIds, hs.id],
      };
      if (nextAp === 0 && session.apExtensionsUsed >= 1) {
        failByApExhausted(
          nextSession,
          '行動力（AP）已完全耗盡且無法再申請增援，案件已移交其他組別處理。以下公開本案完整真相。'
        );
      } else {
        commitSession(nextSession);
      }
      if (!hs.evidenceId) {
        soundManager.playSfx('shutter');
        return {
          ok: true,
          message: `細緻檢視完成（-1 AP）：${hs.observeDetail ?? hs.observation}`,
          evidence: null,
        };
      }
      soundManager.playSfx('shutter');
      return {
        ok: true,
        message: `細緻檢視完成（-1 AP）：${hs.observeDetail ?? '已發現可查核物件，可選擇是否收存。'}`,
        evidence: null,
      };
    }

    // Step 2: Collect (only for evidence hotspots, unlocked immediately after inspect)
    if (!hs.evidenceId) {
      return { ok: false, message: '此處無可收存證物。', evidence: null };
    }
    const ev = caseData.evidence.find((e) => e.id === hs.evidenceId) ?? null;
    if (!ev) return { ok: false, message: '未找到對應證物。', evidence: null };

    if (session.collectedEvidenceIds.includes(ev.id)) {
      return {
        ok: true,
        message: `此證物已收入卷宗：${ev.code}「${ev.title}」。`,
        evidence: ev,
      };
    }
    if (!hasInspected) {
      return {
        ok: false,
        message: '請先執行「細緻檢視」確認是否有異常，再決定是否收存。',
        evidence: null,
      };
    }
    if (session.ap <= 0) {
      return { ok: false, message: '行動力（AP）不足，無法執行收存。', evidence: null };
    }

    const nextCollected = [...session.collectedEvidenceIds, ev.id];
    const nextActionsMap: Record<string, SceneAction[]> = {
      ...actionsMap,
      [hs.id]: prevActions.includes('collect') ? prevActions : [...prevActions, 'collect'],
    };
    const nextAp = session.ap - 1;
    const nextSession = {
      ...session,
      ap: nextAp,
      hotspotActionsByHotspot: nextActionsMap,
      collectedEvidenceIds: nextCollected,
      recentStampId: ev.id,
    };
    if (nextAp === 0 && session.apExtensionsUsed >= 1) {
      failByApExhausted(
        nextSession,
        '行動力（AP）已完全耗盡且無法再申請增援，案件已移交其他組別處理。以下公開本案完整真相。'
      );
    } else {
      commitSession(nextSession);
    }
    soundManager.playSfx('bag');
    return {
      ok: true,
      message: `已收存：${ev.code}「${ev.title}」已收入卷宗${ev.isPhysical ? '，可於政府化驗所進一步檢驗' : ''}。`,
      evidence: ev,
    };
  };

  // Lab submission (unified AP -2)
  const handleSubmitToLab = (evidenceId: string) => {
    if (!caseData || !session) return;
    if (session.analyzedEvidenceIds.includes(evidenceId)) return;
    if (session.ap < 2) {
      showToast('miss', '行動力（AP）不足，證物初檢需消耗 2 點 AP。');
      return;
    }

    soundManager.playSfx('scan');
    commitSession({
      ...session,
      ap: session.ap - 2,
      labUsesUsed: session.labUsesUsed + 1,
      analyzedEvidenceIds: [...session.analyzedEvidenceIds, evidenceId],
      recentStampId: evidenceId,
    });
    showToast('info', '化驗初檢已完成（AP -2）。');
  };

  // Interactive Forensic Lab sample matching (unified AP -1, supports continuous per-sample IDs & dual-layer fingerprints)
  const handleCompareSample = (evidenceId: string, personId: string, sampleId?: string) => {
    if (!caseData || !session) return;
    if (!session.analyzedEvidenceIds.includes(evidenceId)) {
      showToast('info', '請先於「證物初檢」完成該證物的樣本提取。');
      return;
    }
    const ev = caseData.evidence.find((e) => e.id === evidenceId);
    if (!ev || !ev.canMatchSample) return;

    const sample =
      ev.samples && ev.samples.length > 0
        ? ev.samples.find((s) => s.id === sampleId) ?? ev.samples[0]
        : null;

    const existing = session.labComparisons ?? [];
    if (
      existing.some(
        (r) =>
          r.evidenceId === evidenceId &&
          r.personId === personId &&
          (sample ? r.sampleId === sample.id : true)
      )
    ) {
      showToast('info', '此組樣本比對紀錄已存在於化驗檔案。');
      return;
    }
    if (session.ap < 1) {
      showToast('miss', '行動力（AP）不足，樣本比對需消耗 1 點 AP。');
      return;
    }

    let personName = '';
    let isMatch = false;
    let matchKind: ForensicComparisonResult['matchKind'] = 'none';
    let note = '';
    const isForceLayer = sample?.kind === 'fingerprint' ? Boolean(sample.isForceLayer) : undefined;

    if (personId === 'victim') {
      personName = caseData.victimName;
      if (sample) {
        if (sample.kind === 'fingerprint') {
          isMatch = false;
          matchKind = 'fingerprint';
          const layerText = sample.isForceLayer ? '表層拖痕上方殘紋' : '乾燥底層紋路';
          note = `${sample.id}（${layerText}）與死者${caseData.victimName}之紋線特徵不吻合。`;
        } else if (sample.isBlood === false) {
          isMatch = false;
          matchKind = 'stain';
          note = `${sample.id}（${sample.locationDesc}）經確認為${sample.confirmedMaterial ?? '非生物殘留'}，非血液，與死者${caseData.victimName}無生物吻合。`;
        } else {
          isMatch = Boolean(sample.matchesVictim);
          matchKind = sample.kind === 'dna' ? 'dna' : sample.kind === 'stain' ? 'stain' : 'blood';
          note = isMatch
            ? `${sample.id}（${sample.locationDesc}）與死者${caseData.victimName}之 DNA 基因圖譜高度吻合。`
            : `${sample.id}（${sample.locationDesc}）與死者${caseData.victimName}之 DNA 基因圖譜不吻合。`;
        }
      } else {
        isMatch = Boolean(ev.matchesVictim);
        matchKind = 'blood';
        note = isMatch
          ? `${ev.code} 生物跡痕樣本與死者${caseData.victimName}之 DNA 基因圖譜高度吻合。`
          : `${ev.code} 生物跡痕樣本與死者${caseData.victimName}之 DNA 基因圖譜不吻合。`;
      }
    } else {
      const suspect = caseData.suspects.find((s) => s.id === personId);
      if (!suspect) return;
      personName = suspect.name;
      if (sample) {
        if (sample.kind === 'fingerprint') {
          matchKind = 'fingerprint';
          isMatch = sample.matchesSuspectId === suspect.id;
          const layerText = sample.isForceLayer ? '表層拖痕上方殘紋' : '乾燥底層紋路';
          note = isMatch
            ? `${sample.id}（${layerText}）與${suspect.name}之紋線特徵高度吻合。`
            : `${sample.id}（${layerText}）與${suspect.name}之紋線特徵不吻合。`;
        } else if (sample.isBlood === false) {
          isMatch = false;
          matchKind = 'stain';
          note = `${sample.id} 經確認為${sample.confirmedMaterial ?? '非生物殘留'}，與${suspect.name}無生物吻合。`;
        } else {
          isMatch = sample.matchesSuspectId === suspect.id;
          matchKind = sample.kind === 'dna' ? 'dna' : sample.kind === 'fiber' ? 'fiber' : 'stain';
          note = isMatch
            ? `${sample.id}（${sample.locationDesc}）與${suspect.name}之樣本特徵吻合。`
            : `${sample.id}（${sample.locationDesc}）與${suspect.name}之樣本特徵不吻合。`;
        }
      } else {
        isMatch = ev.matchesSuspectId === suspect.id;
        matchKind = 'fingerprint';
        note = isMatch
          ? `${ev.code} 握持面潛伏指紋與${suspect.name}之紋線特徵高度吻合。`
          : `${ev.code} 握持面潛伏指紋與${suspect.name}之紋線特徵不吻合。`;
      }
    }

    const record: ForensicComparisonResult = {
      id: `cmp-${evidenceId}-${sample?.id ?? 'legacy'}-${personId}-${Date.now()}`,
      evidenceId,
      sampleId: sample?.id,
      sampleKind: sample?.kind,
      isForceLayer,
      personId,
      personName,
      isMatch,
      matchKind,
      note,
    };

    soundManager.playSfx(isMatch ? 'match_chime' : 'click');
    commitSession({
      ...session,
      ap: session.ap - 1,
      labComparisons: [...existing, record],
      recentStampId: evidenceId,
    });
    showToast('info', `${note}（AP -1）`);
  };

  // Police Station topic questioning (unified AP -1, ask once only -> appended permanently)
  const handleAskTopic = (
    suspectId: string,
    topic: InterrogationTopic
  ) => {
    if (!caseData || !session) return;
    const suspect = caseData.suspects.find((s) => s.id === suspectId);
    if (!suspect || !topic) return;

    const prevAsked = session.askedTopicsBySuspect[suspectId] ?? [];
    if (prevAsked.includes(topic.id)) return; // Already asked and recorded in transcript
    if (session.ap < 1) {
      showToast('miss', '行動力（AP）不足，問話需消耗 1 點 AP。');
      return;
    }

    const nextAsked = [...prevAsked, topic.id];
    const followUpId = `EV-T-FU-${suspectId}-${topic.id}`;
    const isBaseTopic = topic.id === 'alibi' || topic.id === 'relation' || topic.id === 'witness';
    const shouldIssueFollowUpCard = !isBaseTopic && !caseData.evidence.some((e) => e.id === followUpId);
    const followUpCard: EvidenceItem | null = shouldIssueFollowUpCard
      ? {
          id: followUpId,
          code: `T-${String(caseData.suspects.findIndex((s) => s.id === suspectId) + 1).padStart(2, '0')}-${topic.id}`,
          type: 'testimony',
          role: 'auxiliary',
          title: `${suspect.name}口供（${topic.label}）`,
          subtitle: '警署筆錄 · 追問補記',
          description: `${suspect.name}就「${topic.label}」作出補充陳述。`,
          sourceTruthId:
            caseData.evidence.find((e) => e.data.speakerId === suspect.id && e.type === 'testimony')
              ?.sourceTruthId ?? (suspect.isKiller ? 'T-FAKE-ALIBI' : 'T-INN-0'),
          sourceKind: 'interrogation',
          data: {
            speakerId: suspect.id,
            speakerName: `${suspect.name}（${suspect.role}）`,
            quote: topic.replyLine,
          },
        }
      : null;
    if (followUpCard) {
      setCaseData({
        ...caseData,
        evidence: [...caseData.evidence, followUpCard],
      });
    }
    const unlockedId = topic.unlocksEvidenceId ?? followUpCard?.id;
    const nextCollected =
      unlockedId && !session.collectedEvidenceIds.includes(unlockedId)
        ? [...session.collectedEvidenceIds, unlockedId]
        : session.collectedEvidenceIds;

    const unlockedEv = unlockedId
      ? (followUpCard ?? caseData.evidence.find((e) => e.id === unlockedId) ?? null)
      : null;

    const prevHistory = session.chatHistoryBySuspect?.[suspectId] ?? [];
    const nextEntry = {
      id: `${Date.now()}-${topic.id}`,
      kind: 'question' as const,
      label: topic.label,
      questionLine: topic.questionLine,
      replyLine: topic.replyLine,
      unlocksNote: unlockedEv
        ? `已自動生成口供證據卡 ${unlockedEv.code}「${unlockedEv.title}」並送回偵探事務所。`
        : undefined,
    };

    const prevTrust = session.suspectTrust?.[suspectId] ?? 55;
    const exposesConcealment =
      topic.category === 'targeted' ||
      topic.id.startsWith('tgt_') ||
      /隱瞞|真係冇掂過|點解釋/.test(topic.questionLine ?? '');
    const trustDelta = exposesConcealment ? -3 : 4;
    const nextTrust = Math.max(0, Math.min(100, prevTrust + trustDelta));
    const storedExpr = session.suspectExpressions[suspectId];
    const nextExpr =
      storedExpr === 'broken' || storedExpr === 'nervous'
        ? storedExpr
        : nextTrust >= 70
          ? 'calm'
          : nextTrust < 35
            ? 'angry'
            : 'guarded';
    commitSession({
      ...session,
      ap: session.ap - 1,
      activeSuspectId: suspectId,
      activeTopicId: topic.id,
      askedTopicsBySuspect: {
        ...session.askedTopicsBySuspect,
        [suspectId]: nextAsked,
      },
      chatHistoryBySuspect: {
        ...(session.chatHistoryBySuspect ?? {}),
        [suspectId]: [...prevHistory, nextEntry],
      },
      suspectTrust: {
        ...(session.suspectTrust ?? {}),
        [suspectId]: nextTrust,
      },
      suspectExpressions: {
        ...session.suspectExpressions,
        [suspectId]: nextExpr,
      },
      collectedEvidenceIds: nextCollected,
      followUpEvidence: followUpCard
        ? [...(session.followUpEvidence ?? []), followUpCard]
        : session.followUpEvidence,
      recentStampId: unlockedId ?? session.recentStampId,
    });

    soundManager.playSfx('paper');
    if (unlockedEv) {
      showToast('info', `已提取口供卡：${unlockedEv.code}「${unlockedEv.title}」（AP -1）。`);
    }
  };

  // Police Station single-evidence confrontation (unlocked after asking at least 1 question)
  const handlePresentEvidence = (suspectId: string, evidenceId: string) => {
    if (!caseData || !session) return;
    const suspect = caseData.suspects.find((s) => s.id === suspectId);
    const ev = visibleEvidence.find((e) => e.id === evidenceId);
    if (!suspect || !ev) return;

    const askedCount = (session.askedTopicsBySuspect[suspectId] ?? []).length;
    if (askedCount < 1) {
      showToast('info', '請先至少詢問 1 條問題建立基本筆錄，再出示證據對質。');
      return;
    }

    // Prevent confronting an innocent witness with an UNANALYZED chip/device (fixes premature confession bug!)
    if (
      !suspect.isKiller &&
      ev.id === 'EV-CHIP' &&
      ev.needsLabForClue &&
      !session.analyzedEvidenceIds.includes(ev.id)
    ) {
      showToast('info', '此晶片／模組尚未送交「政府化驗所」讀取內容，對方無從回應（本次不扣 AP）。');
      return;
    }

    const alreadyRewarded = (session.rewardedEvidencePerSuspect[suspectId] ?? []).includes(
      evidenceId
    );

    const customReaction = suspect.confrontReactionsByEvidenceId?.[ev.id];
    const matchedInLab =
      Boolean(ev.canMatchSample) &&
      (session.labComparisons ?? []).some(
        (r) => r.evidenceId === ev.id && r.personId === suspect.id && r.isMatch
      );
    const evMentionsSuspect =
      Boolean(ev.mentionedSuspectIds?.includes(suspect.id)) ||
      `${ev.title} ${ev.description} ${ev.data.quote ?? ''}`.includes(suspect.name);
    const isWitnessSuspect = !suspect.isKiller && Boolean(suspect.revealEvidenceIdOnConfront);
    const revealId = suspect.revealEvidenceIdOnConfront;
    const isRedHerringTrigger =
      isWitnessSuspect && (ev.id === 'EV-RH-1' || ev.id === 'EV-RH');
    const isChipTrigger = isWitnessSuspect && ev.id === 'EV-CHIP';
    const chipIsAnalyzed = session.analyzedEvidenceIds.includes('EV-CHIP');
    const presentableIds = new Set(suspect.confrontEvidenceIds);
    if (isWitnessSuspect && revealId) {
      presentableIds.add('EV-CHIP');
      presentableIds.add(revealId);
      presentableIds.add(caseData.isTutorial ? 'EV-RH' : 'EV-RH-1');
    }

    let result: 'contradiction' | 'key_evidence' | 'red_herring' | 'miss' = 'miss';
    let reaction = customReaction?.line ?? suspect.confrontReactions.onIrrelevant.line;
    let expression = customReaction?.expression ?? suspect.confrontReactions.onIrrelevant.expression;
    let delta = -2;
    let markUpdated = false;
    let revealedEvidenceId: string | null = null;

    if (suspect.isKiller) {
      if (ev.role === 'contradiction' && ev.data.targetSuspectId === suspect.id) {
        result = 'contradiction';
        reaction = customReaction?.line ?? suspect.confrontReactions.onContradiction.line;
        expression = customReaction?.expression ?? suspect.confrontReactions.onContradiction.expression;
        delta = alreadyRewarded ? 0 : 1;
        markUpdated = true;
      } else if (suspect.confrontEvidenceIds.includes(ev.id)) {
        result = 'key_evidence';
        reaction =
          (matchedInLab && customReaction?.matchedLine) ||
          customReaction?.line ||
          suspect.confrontReactions.onKeyEvidence.line;
        expression =
          customReaction?.expression ?? suspect.confrontReactions.onKeyEvidence.expression;
        delta = 0;
      } else if (evMentionsSuspect) {
        result = 'key_evidence';
        reaction = buildMentionedSuspectReply(true);
        expression = 'guarded';
        delta = 0;
      }
    } else if (isChipTrigger) {
      result = 'key_evidence';
      delta = 0;
      if (!chipIsAnalyzed) {
        reaction = WITNESS_UNANALYZED_CHIP_REPLY;
        expression = 'guarded';
        markUpdated = false;
        revealedEvidenceId = null;
      } else {
        reaction =
          (matchedInLab && customReaction?.matchedLine) ||
          customReaction?.line ||
          suspect.confrontReactions.onKeyEvidence.line;
        expression =
          customReaction?.expression ?? suspect.confrontReactions.onKeyEvidence.expression;
        markUpdated = true;
        if (revealId) {
          revealedEvidenceId = revealId;
        }
      }
    } else if (presentableIds.has(ev.id) || suspect.confrontEvidenceIds.includes(ev.id)) {
      result = 'red_herring';
      reaction =
        (matchedInLab && customReaction?.matchedLine) ||
        customReaction?.line ||
        suspect.confrontReactions.onRedHerring.line;
      if (
        isWitnessSuspect &&
        isRedHerringTrigger &&
        revealId &&
        session.collectedEvidenceIds.includes(revealId)
      ) {
        reaction = stripRedHerringHint(reaction);
      }
      expression =
        customReaction?.expression ?? suspect.confrontReactions.onRedHerring.expression;
      delta = 0;
      // Red herrings, unanalyzed chips, and unrelated contradictions NEVER unlock M-01
      // or mark the witness statement updated; only analyzed EV-CHIP unlocks M-01 above.
      markUpdated =
        !isWitnessSuspect &&
        !isRedHerringTrigger &&
        suspect.confrontEvidenceIds.includes(ev.id);
    } else if (evMentionsSuspect || ev.id === 'CX-1' || ev.id === 'CX-2') {
      // Allow asking suspects about cards that explicitly name them (or contradictions) with zero AP penalty,
      // WITHOUT auto-revealing M-01!
      result = 'red_herring';
      reaction =
        ev.id === 'CX-1' || ev.id === 'CX-2'
          ? UNRELATED_CONTRADICTION_REPLY
          : buildMentionedSuspectReply(false);
      expression = 'calm';
      delta = 0;
    }

    const nextAp = Math.max(0, Math.min(session.maxAp, session.ap + delta));
    const isNewReveal =
      Boolean(revealedEvidenceId) && !session.collectedEvidenceIds.includes(revealedEvidenceId!);
    const nextCollected =
      revealedEvidenceId && isNewReveal
        ? [...session.collectedEvidenceIds, revealedEvidenceId]
        : session.collectedEvidenceIds;

    const nextRewarded =
      delta > 0
        ? {
            ...session.rewardedEvidencePerSuspect,
            [suspectId]: [...(session.rewardedEvidencePerSuspect[suspectId] ?? []), evidenceId],
          }
        : session.rewardedEvidencePerSuspect;

    const nextUpdated =
      markUpdated && !session.updatedSuspectIds.includes(suspectId)
        ? [...session.updatedSuspectIds, suspectId]
        : session.updatedSuspectIds;

    const prevHistory = session.chatHistoryBySuspect?.[suspectId] ?? [];
    const revealedEvObj = revealedEvidenceId
      ? caseData.evidence.find((e) => e.id === revealedEvidenceId)
      : null;
    const confrontChatEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'confront' as const,
      label: '出示證據',
      questionLine: `出示 ${ev.code}「${ev.title}」進行對質。`,
      replyLine: reaction,
      result,
      deltaCredibility: delta,
      unlocksNote:
        isNewReveal && revealedEvObj
          ? `獲得新證據：${revealedEvObj.code}「${revealedEvObj.title}」，已送回偵探事務所。`
          : undefined,
    };

    const prevTrust = session.suspectTrust?.[suspectId] ?? 55;
    const trustDelta =
      result === 'contradiction'
        ? -25
        : result === 'key_evidence'
          ? -15
          : result === 'red_herring'
            ? 10
            : -12;
    const nextTrust = Math.max(0, Math.min(100, prevTrust + trustDelta));

    const nextSession: ActiveSession = {
      ...session,
      ap: nextAp,
      collectedEvidenceIds: nextCollected,
      updatedSuspectIds: nextUpdated,
      rewardedEvidencePerSuspect: nextRewarded,
      suspectExpressions: {
        ...session.suspectExpressions,
        [suspectId]: expression,
      },
      suspectTrust: {
        ...(session.suspectTrust ?? {}),
        [suspectId]: nextTrust,
      },
      chatHistoryBySuspect: {
        ...(session.chatHistoryBySuspect ?? {}),
        [suspectId]: [...prevHistory, confrontChatEntry],
      },
      confrontLog: [
        {
          id: confrontChatEntry.id,
          suspectId,
          suspectName: suspect.name,
          evidenceCode: ev.code,
          evidenceTitle: ev.title,
          result,
          reaction,
          expression,
          deltaCredibility: delta,
        },
        ...session.confrontLog,
      ],
      recentStampId: revealedEvidenceId ?? session.recentStampId,
    };

    if (nextAp === 0 && result === 'miss' && session.apExtensionsUsed >= 1) {
      failByApExhausted(
        nextSession,
        '多次出示無關證據導致行動力（AP）耗盡且無法再申請增援，調查權已遭收回。以下公開本案完整真相。'
      );
      return;
    }

    commitSession(nextSession);

    if (markUpdated && (suspect.isKiller || suspect.revealEvidenceIdOnConfront)) {
      const killerConfrontList = suspect.isKiller
        ? [...nextSession.confrontLog]
            .reverse()
            .filter((l) => l.suspectId === suspect.id && l.result === 'contradiction')
            .reduce<{ code: string; line: string }[]>((acc, l) => {
              if (!acc.some((x) => x.code === l.evidenceCode)) {
                acc.push({ code: l.evidenceCode, line: l.reaction });
              }
              return acc;
            }, [])
        : [];
      setCaseData((prev) =>
        prev
          ? applyWitnessStatementUpdates(prev, [suspect.id], {
              collectedIds: nextSession.collectedEvidenceIds,
              confrontReactionsBySuspectId: suspect.isKiller
                ? { [suspect.id]: killerConfrontList }
                : undefined,
            })
          : prev
      );
    }

    if (isNewReveal && revealedEvObj) {
      soundManager.playSfx('match_chime');
      showToast('hit', `獲得新線索：${revealedEvObj.code}「${revealedEvObj.title}」已送回偵探事務所。`);
    } else if (result === 'miss') {
      soundManager.playSfx('penalty_thud');
      showToast('miss', '出示證據無關，AP -2。');
    } else if (result === 'contradiction') {
      soundManager.playSfx('stamp');
      showToast('hit', `矛盾成立！${suspect.name}防線已被擊破${delta > 0 ? `，AP +${delta}` : ''}。`);
    } else {
      soundManager.playSfx('paper');
    }
  };

  // Office card pairing -> opens Conflict Reason modal (Q18a)
  const handleStartCombine = (idA: string, idB: string) => {
    if (!session || idA === idB) return;
    commitSession({
      ...session,
      selectedEvidenceId: null,
      pendingCombineIds: [idA, idB],
    });
  };

  const handleCardClick = (evidenceId: string) => {
    if (!session) return;
    const item = visibleEvidence.find((e) => e.id === evidenceId);
    if (!item) return;
    if (item.role === 'contradiction') {
      setInspectedItem(item);
      return;
    }
    if (!session.selectedEvidenceId) {
      commitSession({ ...session, selectedEvidenceId: evidenceId });
      return;
    }
    if (session.selectedEvidenceId === evidenceId) {
      commitSession({ ...session, selectedEvidenceId: null });
      return;
    }
    handleStartCombine(session.selectedEvidenceId, evidenceId);
  };

  const evaluateCombineAttempt = (
    idA: string,
    idB: string,
    reason: ConflictReason,
    targetSuspectId?: string
  ): { ok: boolean; error?: string; pair?: ContradictionPair } => {
    if (!caseData || !session) return { ok: false, error: '目前無法進行比對。' };
    if (idA === idB) {
      return { ok: false, error: '請選取兩項不同的證據進行比對。' };
    }

    const pair = caseData.contradictionPairs.find(
      (p) =>
        (p.evidenceAId === idA && p.evidenceBId === idB) ||
        (p.evidenceAId === idB && p.evidenceBId === idA)
    );

    if (!pair) {
      const evA = caseData.evidence.find((e) => e.id === idA);
      const evB = caseData.evidence.find((e) => e.id === idB);
      if (evA && evB) {
        const unanalyzed = [evA, evB].find(
          (ev) => ev.needsLabForClue && !session.analyzedEvidenceIds.includes(ev.id)
        );
        if (unanalyzed) {
          return {
            ok: false,
            error: `${unanalyzed.code} 尚未完成化驗，底層紀錄未讀取前不能用來比對。`,
          };
        }
        const bothTestimony = evA.type === 'testimony' && evB.type === 'testimony';
        const neitherTestimony = evA.type !== 'testimony' && evB.type !== 'testimony';
        const shareTruth =
          Boolean(evA.sourceTruthId) && evA.sourceTruthId === evB.sourceTruthId;
        const timesA = new Set((evA.timelineEvents ?? []).map((t) => t.time));
        const shareTime = (evB.timelineEvents ?? []).some((t) => timesA.has(t.time));
        const hasTimeline = (evA.timelineEvents ?? []).length > 0 || (evB.timelineEvents ?? []).length > 0;
        const motiveLike =
          Boolean(evA.supportsMotiveOf?.length || evB.supportsMotiveOf?.length) ||
          /關係|動機|備忘/.test(`${evA.title}${evB.title}${evA.description}${evB.description}`);

        if (bothTestimony) {
          return {
            ok: false,
            error: '單憑兩份口供之間未必構成客觀死結，請試著配合裝置紀錄、物證或鑑識報告交叉核實。',
          };
        }
        if (!shareTruth && !shareTime && (!hasTimeline || motiveLike)) {
          return {
            ok: false,
            error: motiveLike
              ? '這兩份紀錄沒有可對照的時間軸。若一方否認爭執、另一方記載催討或拒絕讓步，請改以「認知矛盾」核對是否已構成互斥；目前此組合尚未形成可簽發的矛盾。'
              : '這兩份紀錄沒有可對照的時間軸，暫時無法以時間是否重疊判斷。請改核對內容是否互相否定。',
          };
        }
        if (neitherTestimony && !shareTruth && !shareTime) {
          return {
            ok: false,
            error: '這兩份紀錄的時間沒有重疊，暫時無法形成直接矛盾。',
          };
        }
        if (!shareTruth && !shareTime) {
          return {
            ok: false,
            error: '這兩份證據的時間沒有重疊，暫時無法互相推翻。',
          };
        }
        if (shareTime) {
          return {
            ok: false,
            error: '這兩份紀錄時間有重疊，但內容沒有互相否定，暫時未能簽成矛盾。',
          };
        }
      }
      return { ok: false, error: '此兩項證據雖可並讀，但目前並無直接互斥之事實衝突。' };
    }

    // Require lab extraction first if the contradiction hinges on hidden lab data!
    if (
      (pair.requiresLabOnA && !session.analyzedEvidenceIds.includes(pair.evidenceAId)) ||
      (pair.requiresLabOnB && !session.analyzedEvidenceIds.includes(pair.evidenceBId))
    ) {
      return {
        ok: false,
        error: '其中一項實體證物仍未完成化驗分析，請先送交「政府化驗所」提取數據後再進行比對。',
      };
    }

    const acceptedReasons =
      pair.acceptedReasons && pair.acceptedReasons.length > 0
        ? pair.acceptedReasons
        : [pair.correctReason];
    if (!acceptedReasons.includes(reason)) {
      return {
        ok: false,
        error: '方向正確，這兩份證據確實存在衝突，但所選「矛盾類型」與衝突性質不符，請重新判斷是時空、物理還是認知矛盾。',
      };
    }

    if (targetSuspectId && pair.targetSuspectId !== targetSuspectId) {
      return {
        ok: false,
        error: '這組矛盾的關鍵說辭並非針對目前問話對象，請確認目前對質的關係人。',
      };
    }

    return { ok: true, pair };
  };

  const handleConfirmCombine = (
    idA: string,
    idB: string,
    reason: ConflictReason
  ): { ok: boolean; error?: string } => {
    if (!caseData || !session) return { ok: false, error: '目前無法進行比對。' };
    const result = evaluateCombineAttempt(idA, idB, reason);
    if (!result.ok || !result.pair) {
      // Zero-AP combine retry uses a soft neutral tap, never a punitive thud
      soundManager.playSfx('neutral_retry');
      showToast('miss', result.error ?? '此兩項證據之間並無直接事實衝突。');
      return { ok: false, error: result.error };
    }

    const pair = result.pair;
    if (session.discoveredContradictionIds.includes(pair.id)) {
      soundManager.playSfx('paper');
      commitSession({ ...session, pendingCombineIds: null });
      showToast('info', `此矛盾卡已簽發過：「${pair.title}」。`);
      return { ok: true };
    }

    soundManager.playSfx('stamp');
    commitSession({
      ...session,
      pendingCombineIds: null,
      discoveredContradictionIds: [...session.discoveredContradictionIds, pair.id],
      recentStampId: pair.derivedCardId,
    });
    showToast('hit', `簽發成功！已生成「${pair.title}」，可攜往警署對質或於結案指認中提交。`);
    return { ok: true };
  };

  // On-the-spot Police Station A+B pairing -> suspect reaction immediately + contradiction card auto-issued
  const handleConfirmCombineInStation = (
    suspectId: string,
    idA: string,
    idB: string,
    reason: ConflictReason
  ): { ok: boolean; error?: string } => {
    if (!caseData || !session) return { ok: false, error: '目前無法進行對質。' };
    const suspect = caseData.suspects.find((s) => s.id === suspectId);
    if (!suspect) return { ok: false, error: '找不到指定問話對象。' };

    const check = evaluateCombineAttempt(idA, idB, reason, suspectId);
    if (!check.ok || !check.pair) {
      // Zero-AP retry in station also uses neutral tap, never a punitive thud
      soundManager.playSfx('neutral_retry');
      showToast('miss', check.error ?? '此兩項證據之間並無直接事實衝突。');
      return { ok: false, error: check.error };
    }

    const pair = check.pair;
    const isNewCard = !session.discoveredContradictionIds.includes(pair.id);
    const nextDiscovered = isNewCard
      ? [...session.discoveredContradictionIds, pair.id]
      : session.discoveredContradictionIds;

    const alreadyRewarded = (session.rewardedEvidencePerSuspect[suspectId] ?? []).includes(
      pair.derivedCardId
    );
    const delta = alreadyRewarded ? 0 : 1;
    const nextAp = Math.max(0, Math.min(session.maxAp, session.ap + delta));
    const nextRewarded =
      delta > 0
        ? {
            ...session.rewardedEvidencePerSuspect,
            [suspectId]: [...(session.rewardedEvidencePerSuspect[suspectId] ?? []), pair.derivedCardId],
          }
        : session.rewardedEvidencePerSuspect;

    const nextUpdated = !session.updatedSuspectIds.includes(suspectId)
      ? [...session.updatedSuspectIds, suspectId]
      : session.updatedSuspectIds;

    const evA = caseData.evidence.find((e) => e.id === idA);
    const evB = caseData.evidence.find((e) => e.id === idB);
    const reaction = suspect.confrontReactions.onContradiction.line;
    const expression = suspect.confrontReactions.onContradiction.expression;
    const cardCode = `C-${String(nextDiscovered.indexOf(pair.id) + 1).padStart(2, '0')}`;

    const prevHistory = session.chatHistoryBySuspect?.[suspectId] ?? [];
    const confrontChatEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'confront' as const,
      label: '雙證對質',
      questionLine: `同時出示 ${evA?.code ?? idA}「${evA?.title ?? idA}」與 ${evB?.code ?? idB}「${evB?.title ?? idB}」當場對質。`,
      replyLine: reaction,
      result: 'contradiction' as const,
      deltaCredibility: delta,
    };

    const prevTrust = session.suspectTrust?.[suspectId] ?? 55;
    const nextTrust = Math.max(0, Math.min(100, prevTrust - 25));

    commitSession({
      ...session,
      ap: nextAp,
      pendingCombineIds: null,
      discoveredContradictionIds: nextDiscovered,
      updatedSuspectIds: nextUpdated,
      rewardedEvidencePerSuspect: nextRewarded,
      suspectExpressions: {
        ...session.suspectExpressions,
        [suspectId]: expression,
      },
      suspectTrust: {
        ...(session.suspectTrust ?? {}),
        [suspectId]: nextTrust,
      },
      chatHistoryBySuspect: {
        ...(session.chatHistoryBySuspect ?? {}),
        [suspectId]: [...prevHistory, confrontChatEntry],
      },
      confrontLog: [
        {
          id: confrontChatEntry.id,
          suspectId,
          suspectName: suspect.name,
          evidenceCode: `${evA?.code ?? ''}×${evB?.code ?? ''}`,
          evidenceTitle: pair.title,
          result: 'contradiction',
          reaction,
          expression,
          deltaCredibility: delta,
        },
        ...session.confrontLog,
      ],
      recentStampId: pair.derivedCardId,
    });

    soundManager.playSfx('stamp');
    setRecentCardReveal({
      id: Date.now() + Math.random(),
      suspectId,
      cardCode,
      title: pair.title,
      isNew: isNewCard,
    });

    showToast(
      'hit',
      isNewCard
        ? `當場戳破！矛盾卡「${pair.title}」已自動加入結案可用證據${delta > 0 ? `，AP +${delta}` : ''}。`
        : `矛盾成立！${suspect.name}防線已被擊破${delta > 0 ? `，AP +${delta}` : ''}。`
    );
    return { ok: true };
  };

  // Strict 4-slot accusation with -3 AP penalty on wrong submission
  const handleSubmitAccusation = (payload: AccusationPayload) => {
    if (!caseData || !session) return;
    const check = verifyFourSlotAccusation(
      caseData,
      payload,
      session.discoveredContradictionIds,
      session.collectedEvidenceIds,
      session.analyzedEvidenceIds,
      session.labComparisons ?? []
    );

    if (!check.ok) {
      const nextAp = Math.max(0, session.ap - 3);
      const nextWrong = session.wrongAccusations + 1;
      const nextSession: ActiveSession = {
        ...session,
        ap: nextAp,
        wrongAccusations: nextWrong,
      };
      if (nextAp === 0 && session.apExtensionsUsed >= 1) {
        failByApExhausted(
          nextSession,
          '結案陳述遭駁回且行動力（AP）耗盡，案件已移交其他組別處理。以下公開本案完整真相。'
        );
        return;
      }
      soundManager.playSfx('penalty_thud');
      setAccuseRebuttal(check.reason ?? '結案陳述未獲採信，行動力 AP 已扣除 3 點。');
      commitSession(nextSession);
      return;
    }

    const foundCx = session.discoveredContradictionIds.length;
    const apRatio = session.maxAp > 0 ? session.ap / session.maxAp : 0;
    const grade: VerdictResult['grade'] =
      session.wrongAccusations === 0 && apRatio >= 0.25
        ? 'S'
        : session.wrongAccusations === 0 && apRatio >= 0.1
          ? 'A'
          : apRatio >= 0.05
            ? 'B'
            : 'C';

    finishCase(session, {
      outcome: 'solved',
      endingTitle: '結案成功：四要素全部核實',
      grade,
      contradictionsFound: foundCx,
      contradictionsTotal: caseData.contradictionPairs.length,
      wrongAccusations: session.wrongAccusations,
      credibilityLeft: session.ap,
      maxAp: session.maxAp,
      labUsesUsed: session.labUsesUsed,
      apExtensionsUsed: session.apExtensionsUsed,
      feedbackLine:
        '你已成功完成現場勘察、化驗分析、警署盤問、組合矛盾卡及四要素結案陳述，案件正式偵破。',
    });
  };

  if (phase === 'title') {
    return (
      <>
        <TitleScreen
          hasSavedSession={Boolean(session)}
          savedSeed={session?.seed}
          historyCount={history.length}
          audioPrefs={audioPrefs}
          onChangeAudioPrefs={handleChangeAudioPrefs}
          onStartTutorial={startTutorial}
          onStartNew={startNewRandomCase}
          onResume={resumeSaved}
          onOpenHistory={() => setHistoryOpen(true)}
        />
        {historyOpen && (
          <HistoryView
            records={history}
            onReplay={replayBySeed}
            onClear={() => {
              clearHistory();
              setHistory([]);
            }}
            onClose={() => setHistoryOpen(false)}
          />
        )}
      </>
    );
  }

  if (phase === 'verdict' && caseData && verdict) {
    return (
      <VerdictView
        caseData={caseData}
        verdict={verdict}
        collectedEvidenceIds={session?.collectedEvidenceIds ?? []}
        onReplaySame={() => replayBySeed(caseData.seed, caseData.difficulty)}
        onNewCase={() =>
          caseData.isTutorial
            ? startNewRandomCase('easy', undefined, session?.nameTheme ?? 'hk')
            : startNewRandomCase(
                caseData.difficulty === 'tutorial' ? 'normal' : caseData.difficulty,
                undefined,
                session?.nameTheme ?? 'hk'
              )
        }
        onBackTitle={() => setPhase('title')}
      />
    );
  }

  if (!caseData || !session) return null;

  return (
    <div className="relative min-h-screen bg-[#0D1219] text-[#EDE6D9]">
      {/* Subtle location-matched atmospheric backdrop */}
      <img
        src={buildLocationBackdrop(session.location)}
        alt=""
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover opacity-[0.16] pointer-events-none select-none transition-opacity duration-300"
      />
      <div className="fixed inset-0 bg-[#0D1219]/78 pointer-events-none" />

      <div className="relative z-10 min-h-screen flex flex-col">
        <HeaderBar
          location={session.location}
          callAccepted={session.callAccepted}
          ap={session.ap}
          maxAp={session.maxAp}
          hasUnreadEvidence={unreadEvidenceIds.length > 0}
          canAccuse={canOpenAccusation(caseData, session)}
          audioPrefs={audioPrefs}
          onChangeAudioPrefs={handleChangeAudioPrefs}
          onChangeLocation={(loc) => {
            if (!session.callAccepted && loc !== 'office') return;
            soundManager.stopAllTransient();
            setFeedbackBanner(null);
            commitSession({ ...session, location: loc, selectedEvidenceId: null });
          }}
          onOpenAccuse={() => {
            if (!canOpenAccusation(caseData, session)) {
              showToast(
                'info',
                '結案指認尚未解鎖：須先收存至少 3 項現場證物、完成至少 1 項化驗，並簽發至少 1 張矛盾卡。'
              );
              return;
            }
            soundManager.stopAllTransient();
            setAccuseRebuttal(null);
            setAccuseOpen(true);
          }}
          onGoTitle={() => {
            soundManager.stopAllTransient();
            setPhase('title');
          }}
        />

        <main className="flex-1">
          {session.ap === 0 && (
            <div className="bg-[#2B181A] border-b border-[#B93838] px-4 py-3">
              <div className="max-w-[1340px] mx-auto flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#FCEAEA]">
                <span>
                  {session.apExtensionsUsed < 1
                    ? '行動力（AP）已耗盡！你尚有 1 次緊急申請增援機會（+6 AP，不影響結案資格但會紀錄）。'
                    : '行動力（AP）已耗盡且已用畢增援次數，請立即嘗試結案指認。'}
                </span>
                {session.apExtensionsUsed < 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      commitSession({
                        ...session,
                        ap: Math.min(session.maxAp, session.ap + 6),
                        apExtensionsUsed: session.apExtensionsUsed + 1,
                      });
                      showToast('info', '已獲重案組緊急增援 +6 AP（本案僅限 1 次）。');
                    }}
                    className="h-8 px-3.5 bg-[#B93838] hover:bg-[#C94444] text-[#FFF4EE] text-[12.5px] font-medium whitespace-nowrap"
                  >
                    申請緊急增援（+6 AP）
                  </button>
                )}
              </div>
            </div>
          )}
          {session.location === 'office' && (
            <OfficeView
              caseData={caseData}
              session={session}
              visibleEvidence={visibleEvidence}
              unreadEvidenceIds={unreadEvidenceIds}
              onAskCallTopic={(tid) => {
                if (session.callAskedTopicIds.includes(tid)) return;
                commitSession({
                  ...session,
                  callAskedTopicIds: [...session.callAskedTopicIds, tid],
                });
              }}
              onAcceptCall={(target) => {
                soundManager.stopPhoneRing();
                soundManager.playSfx('phone_pickup');
                commitSession({ ...session, callAccepted: true, location: target });
              }}
              onMarkRead={markEvidenceRead}
              onRequestHint={handleRequestHint}
              onDismissHint={() => commitSession({ ...session, policeHintText: null })}
              onCardClick={handleCardClick}
              onStartCombine={handleStartCombine}
              onConfirmCombine={handleConfirmCombine}
              onCancelCombine={() => commitSession({ ...session, pendingCombineIds: null })}
              onCancelSelect={() => commitSession({ ...session, selectedEvidenceId: null })}
              onInspectEvidence={handleInspectEvidenceModal}
              onOpenLocation={(loc) => {
                setFeedbackBanner(null);
                commitSession({ ...session, location: loc, selectedEvidenceId: null });
              }}
              onOpenHandbook={() => setHandbookOpen(true)}
              onOpenHistory={() => setHistoryOpen(true)}
            />
          )}

          {session.location === 'scene' && (
            <SceneView
              caseData={caseData}
              session={session}
              unreadEvidenceIds={unreadEvidenceIds}
              onChangeZone={(zone: SceneZone) =>
                commitSession({ ...session, activeSceneZone: zone })
              }
              onDismissIntro={() => commitSession({ ...session, sceneIntroSeen: true })}
              onInspectHotspot={handleInspectHotspot}
              onCollectAction={handleCollectAction}
              onInspectEvidence={handleInspectEvidenceModal}
              onGoLocation={(loc) => {
                setFeedbackBanner(null);
                commitSession({ ...session, location: loc, selectedEvidenceId: null });
              }}
            />
          )}

          {session.location === 'police' && (
            <PoliceStationView
              caseData={caseData}
              session={session}
              visibleEvidence={visibleEvidence}
              recentCardReveal={recentCardReveal}
              onSelectSuspect={(id) => {
                setRecentCardReveal(null);
                commitSession({ ...session, activeSuspectId: id, activeTopicId: null });
              }}
              onAskTopic={handleAskTopic}
              onPresentEvidence={handlePresentEvidence}
              onConfirmCombineInStation={handleConfirmCombineInStation}
            />
          )}

          {session.location === 'lab' && (
            <ForensicLabView
              caseData={caseData}
              session={session}
              onSubmitToLab={handleSubmitToLab}
              onCompareSample={handleCompareSample}
              onInspectEvidence={handleInspectEvidenceModal}
            />
          )}
        </main>
      </div>

      <HandbookDrawer
        open={handbookOpen}
        onOpenChange={setHandbookOpen}
        hideFloatingButton
      />

      {/* Fixed Floating Toast Notification via Portal so it always floats above CompareModal/AccuseModal (z-[100]) */}
      {feedbackBanner &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] w-[calc(100%-2rem)] max-w-[540px] px-4 py-3.5 border shadow-2xl flex items-start gap-3 text-[13.5px] leading-snug animate-fade-up ${
              feedbackBanner.tone === 'hit'
                ? 'bg-[#2A1718]/95 border-[#D64B4B] text-[#FCEEE8]'
                : feedbackBanner.tone === 'miss'
                  ? 'bg-[#1B222E]/95 border-[#C98A2E] text-[#FBF0D9]'
                  : 'bg-[#16231C]/95 border-[#4B8A66] text-[#DFF2E6]'
            }`}
          >
            {feedbackBanner.tone === 'hit' ? (
              <CheckCircle2 className="w-4 h-4 text-[#F28B82] shrink-0 mt-0.5" />
            ) : feedbackBanner.tone === 'miss' ? (
              <AlertCircle className="w-4 h-4 text-[#E5B45B] shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-[#86C99E] shrink-0 mt-0.5" />
            )}
            <span className="flex-1">{feedbackBanner.text}</span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-current/75 hover:text-current shrink-0 mt-0.5"
              aria-label="關閉提示"
            >
              <X className="w-4 h-4" />
            </button>
          </div>,
          document.body
        )}

      {inspectedItem && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 animate-fade-up"
          role="dialog"
          aria-modal="true"
          onClick={() => setInspectedItem(null)}
        >
          <div
            className={`w-full max-h-[92vh] overflow-y-auto space-y-3 ${
              inspectedItem.chipView
                ? 'max-w-[960px]'
                : inspectedItem.paperView
                  ? 'max-w-[860px]'
                  : 'max-w-[540px]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInspectedItem(null)}
                className="h-9 px-3 bg-[#151C25] border border-[#344256] text-[#F4EFE6] text-[12.5px] flex items-center gap-1"
              >
                <X className="w-4 h-4" />
                關閉
              </button>
            </div>
            <EvidenceCard
              item={inspectedItem}
              isAnalyzed={session.analyzedEvidenceIds.includes(inspectedItem.id)}
              expanded
              comparisons={(session.labComparisons ?? []).filter(
                (r) => r.evidenceId === inspectedItem.id
              )}
            />
          </div>
        </div>
      )}

      {accuseOpen && (
        <AccuseModal
          caseData={caseData}
          evidenceLibrary={visibleEvidence}
          analyzedEvidenceIds={session.analyzedEvidenceIds}
          labComparisons={session.labComparisons ?? []}
          contradictionCards={contradictionCards}
          credibility={session.ap}
          maxAp={session.maxAp}
          rebuttalMessage={accuseRebuttal}
          onClose={() => setAccuseOpen(false)}
          onSubmit={handleSubmitAccusation}
        />
      )}

      {historyOpen && (
        <HistoryView
          records={history}
          onReplay={replayBySeed}
          onClear={() => {
            clearHistory();
            setHistory([]);
          }}
          onClose={() => setHistoryOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
