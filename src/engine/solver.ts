import { AccusationPayload, CaseData, ForensicComparisonResult } from '../types/game';

export interface SolverReport {
  pass: boolean;
  checks: {
    allTruthLinked: boolean;
    zeroInnocentContradictions: boolean;
    uniqueKiller: boolean;
    reachableChain: boolean;
    labBudgetOk: boolean;
    apBudgetOk: boolean;
    fourSlotRejectsGuess: boolean;
    hasMixedTypes: boolean;
    semanticHotspotMatch: boolean;
  };
  errors: string[];
}

export function verifyFourSlotAccusation(
  caseData: CaseData,
  payload: AccusationPayload,
  discoveredContradictionIds: string[],
  collectedEvidenceIds?: string[],
  analyzedEvidenceIds?: string[],
  labComparisons?: ForensicComparisonResult[]
): {
  ok: boolean;
  reason?: string;
} {
  if (
    !payload.suspectId ||
    !payload.motiveEvidenceId ||
    !payload.trickEvidenceId ||
    !payload.weaponEvidenceId ||
    !payload.contradictionId
  ) {
    return { ok: false, reason: '請填妥全部四項結案要素後再提交。' };
  }

  const evidenceMap = new Map(caseData.evidence.map((e) => [e.id, e]));
  const collectedSet = collectedEvidenceIds ? new Set(collectedEvidenceIds) : null;
  const analyzedSet = analyzedEvidenceIds ? new Set(analyzedEvidenceIds) : null;

  const wrongParts: string[] = [];
  if (payload.suspectId !== caseData.solution.killerId) wrongParts.push('真兇人選');

  // 2: Motive evidence directly selected from collected Evidence Library
  const validMotiveIds = new Set(caseData.solution.motiveEvidenceIds);
  const motiveItem = evidenceMap.get(payload.motiveEvidenceId);
  if (
    !motiveItem ||
    !validMotiveIds.has(motiveItem.id) ||
    (collectedSet && !collectedSet.has(motiveItem.id))
  ) {
    wrongParts.push('作案動機證據');
  }

  // 3A: Evidence proving the alibi forgery trick (analyzed chip, witness reveal evidence, or a DIFFERENT discovered contradiction card)
  const validTrickIds = new Set<string>([
    'EV-CHIP',
    ...caseData.contradictionPairs.flatMap((p) => [p.evidenceBId, p.derivedCardId]),
  ]);
  const derivedToPairId = new Map<string, string>(
    caseData.contradictionPairs.map((p) => [p.derivedCardId, p.id])
  );
  const trickPairId = derivedToPairId.get(payload.trickEvidenceId);
  const trickItem = evidenceMap.get(payload.trickEvidenceId);
  const isTrickContradictionCard = Boolean(trickPairId);

  if (isTrickContradictionCard) {
    if (!discoveredContradictionIds.includes(trickPairId!)) {
      wrongParts.push('不在場證明偽造手法證據');
    } else if (trickPairId === payload.contradictionId) {
      wrongParts.push('不在場證明偽造手法證據（不可與第 4 項重複提交同一張矛盾卡）');
    }
  } else if (
    !trickItem ||
    !validTrickIds.has(trickItem.id) ||
    (collectedSet && !collectedSet.has(trickItem.id))
  ) {
    wrongParts.push('不在場證明偽造手法證據');
  } else if (trickItem.needsLabForClue && analyzedSet && !analyzedSet.has(trickItem.id)) {
    wrongParts.push('不在場證明偽造手法證據（該物證尚未完成化驗分析）');
  }

  // 3B: Physical murder weapon evidence card (must be analyzed and match sample in Lab)
  const weaponItem = evidenceMap.get(payload.weaponEvidenceId);
  if (
    !weaponItem ||
    weaponItem.id !== 'EV-WEAPON' ||
    (collectedSet && !collectedSet.has(weaponItem.id))
  ) {
    wrongParts.push('關鍵兇器物證');
  } else if (weaponItem.needsLabForClue && analyzedSet && !analyzedSet.has(weaponItem.id)) {
    wrongParts.push('關鍵兇器物證（兇器尚未送交政府化驗所進行初檢）');
  } else if (
    labComparisons &&
    !labComparisons.some((r) => r.evidenceId === weaponItem.id && r.isMatch)
  ) {
    wrongParts.push('關鍵兇器物證（尚未於化驗所完成吻合之血跡或指紋樣本比對）');
  }

  const validCx =
    discoveredContradictionIds.includes(payload.contradictionId) &&
    caseData.solution.requiredContradictionIds.includes(payload.contradictionId);
  if (!validCx) wrongParts.push('致命破綻（矛盾卡）');

  if (wrongParts.length > 0) {
    return {
      ok: false,
      reason: `結案陳述未獲採信：以下項目與客觀證據不符（${wrongParts.join('、')}）。行動力 AP 已扣除 3 點。`,
    };
  }

  return { ok: true };
}

export function solveCase(caseData: CaseData): SolverReport {
  const errors: string[] = [];
  const truthIds = new Set(caseData.truth.map((t) => t.id));
  const fakeTruthIds = new Set(caseData.truth.filter((t) => t.isFake).map((t) => t.id));
  const evidenceMap = new Map(caseData.evidence.map((e) => [e.id, e]));
  const suspectMap = new Map(caseData.suspects.map((s) => [s.id, s]));

  // 1. All evidence & contradiction pairs link to valid truth rows
  let allTruthLinked = true;
  for (const ev of caseData.evidence) {
    if (!truthIds.has(ev.sourceTruthId)) {
      allTruthLinked = false;
      errors.push(`Evidence ${ev.id} invalid sourceTruthId ${ev.sourceTruthId}`);
    }
  }
  for (const cp of caseData.contradictionPairs) {
    if (!fakeTruthIds.has(cp.sourceFakeTruthId)) {
      allTruthLinked = false;
      errors.push(`Contradiction ${cp.id} does not reference fake truth row`);
    }
    if (!evidenceMap.has(cp.evidenceAId) || !evidenceMap.has(cp.evidenceBId)) {
      allTruthLinked = false;
      errors.push(`Contradiction ${cp.id} references missing evidence`);
    }
  }

  // 2. Zero innocent contradictions
  let zeroInnocentContradictions = true;
  const targetKillers = new Set<string>();
  for (const cp of caseData.contradictionPairs) {
    const s = suspectMap.get(cp.targetSuspectId);
    if (!s || !s.isKiller) {
      zeroInnocentContradictions = false;
      errors.push(`Contradiction ${cp.id} targets innocent ${cp.targetSuspectId}`);
    } else {
      targetKillers.add(s.id);
    }
  }

  // 3. Unique killer
  const killers = caseData.suspects.filter((s) => s.isKiller);
  const uniqueKiller =
    killers.length === 1 &&
    killers[0].id === caseData.solution.killerId &&
    targetKillers.size === 1 &&
    targetKillers.has(caseData.solution.killerId);
  if (!uniqueKiller) {
    errors.push(`Unique killer check failed`);
  }

  // 4. Reachable chain + Lab budget ok
  let minLabNeeded = Infinity;
  let reachablePairCount = 0;
  for (const cp of caseData.contradictionPairs) {
    const evA = evidenceMap.get(cp.evidenceAId);
    const evB = evidenceMap.get(cp.evidenceBId);
    if (!evA || !evB) continue;
    reachablePairCount++;
    const labs = new Set<string>();
    if (cp.requiresLabOnA || evA.needsLabForClue) labs.add(evA.id);
    if (cp.requiresLabOnB || evB.needsLabForClue) labs.add(evB.id);
    if (labs.size < minLabNeeded) minLabNeeded = labs.size;
  }

  const reachableChain = reachablePairCount >= 1 && caseData.contradictionPairs.length >= 2;
  const labBudgetOk =
    caseData.labLimit === null || minLabNeeded <= caseData.labLimit;
  if (!reachableChain) errors.push(`Reachable chain failed`);
  if (!labBudgetOk) errors.push(`Lab budget too tight: needed=${minLabNeeded}, limit=${caseData.labLimit}`);

  // 5. Unified AP budget ok: maxAp comfortably covers minimum optimal winning path (~15 AP)
  const coreSet = new Set(caseData.solution.coreEvidenceIds);
  const coreHotspotCount = caseData.hotspots.filter(
    (h) => h.evidenceId && coreSet.has(h.evidenceId)
  ).length;
  const minApNeeded = coreHotspotCount * 2 + minLabNeeded * 2 + 5;
  const apBudgetOk = caseData.maxAp >= minApNeeded;
  if (!apBudgetOk) errors.push(`AP budget too tight: minNeeded=${minApNeeded}, maxAp=${caseData.maxAp}`);

  // 6. Four-slot accusation strictly rejects turn-1 guesses without contradiction card
  const fakeAttempt = verifyFourSlotAccusation(
    caseData,
    {
      suspectId: caseData.solution.killerId,
      motiveEvidenceId: caseData.solution.motiveEvidenceIds[0] ?? 'NONE',
      trickEvidenceId: 'EV-CHIP',
      weaponEvidenceId: 'EV-WEAPON',
      contradictionId: caseData.contradictionPairs[0]?.id ?? 'NONE',
    },
    [] // empty discovered contradictions!
  );
  const fourSlotRejectsGuess = !fakeAttempt.ok;
  if (!fourSlotRejectsGuess) errors.push(`Solver allowed turn-1 win without discovered contradiction!`);

  // 7. Mixed evidence types (at least 3)
  const types = new Set(caseData.evidence.map((e) => e.type));
  const hasMixedTypes = types.size >= 3;
  if (!hasMixedTypes) errors.push(`Insufficient evidence type diversity: ${types.size}`);

  // 8. Semantic hotspot <-> evidence matching (no emails inside wall clocks!)
  let semanticHotspotMatch = true;
  for (const hs of caseData.hotspots) {
    if (!hs.evidenceId) continue;
    const ev = evidenceMap.get(hs.evidenceId);
    if (!ev) {
      semanticHotspotMatch = false;
      errors.push(`Hotspot ${hs.id} references missing evidence ${hs.evidenceId}`);
      continue;
    }
    if (!ev.placementCategory || !hs.allowedCategories || !hs.allowedCategories.includes(ev.placementCategory)) {
      semanticHotspotMatch = false;
      errors.push(
        `Semantic mismatch: hotspot ${hs.id} (${hs.label}) cannot hold ${ev.id} (${ev.title}, cat=${ev.placementCategory ?? 'none'})`
      );
    }
  }
  const sceneItems = caseData.evidence.filter((e) => e.sourceKind === 'hotspot');
  for (const ev of sceneItems) {
    if (!ev.hotspotId || !caseData.hotspots.some((h) => h.id === ev.hotspotId && h.evidenceId === ev.id)) {
      semanticHotspotMatch = false;
      errors.push(`Scene evidence ${ev.id} (${ev.title}) was not assigned to a valid hotspot`);
    }
  }

  // 9. Anti-spoiler & logic invariants (weapon lab doesn't name killer, F-03 removed, F-02 hides exact weapon, M-01 accepted by killer)
  const killer = suspectMap.get(caseData.solution.killerId);
  const weaponEv = evidenceMap.get('EV-WEAPON');
  if (weaponEv?.labResult && killer && weaponEv.labResult.summary.includes(killer.name)) {
    errors.push(`Weapon labResult leaks killer name (${killer.name})`);
  }
  if (evidenceMap.has('EV-MOTIVE-MEMO')) {
    errors.push(`EV-MOTIVE-MEMO (F-03) should be removed under Option 3`);
  }
  const autopsyEv = evidenceMap.get('EV-AUTOPSY');
  if (autopsyEv && (autopsyEv.data.reportBody ?? []).join(' ').includes(caseData.solution.weapon)) {
    errors.push(`EV-AUTOPSY leaks exact weapon name (${caseData.solution.weapon})`);
  }
  const hasPrimary = caseData.hotspots.some((h) => h.zone === 'primary');
  const hasSecondary = caseData.hotspots.some((h) => h.zone === 'secondary');
  if (!hasPrimary || !hasSecondary) {
    errors.push(`Missing dual-scene zones (primary=${hasPrimary}, secondary=${hasSecondary})`);
  }
  if (!caseData.solution.motiveEvidenceIds.length || caseData.solution.motiveEvidenceIds.some((id) => !evidenceMap.has(id))) {
    errors.push(`Invalid motiveEvidenceIds`);
  }
  const witnessReveal = evidenceMap.get('EV-W-REVEAL') ?? evidenceMap.get('EV-WITNESS-PHOTO');
  if (killer && witnessReveal && !killer.confrontEvidenceIds.includes(witnessReveal.id)) {
    errors.push(`Killer confrontEvidenceIds missing witness reveal evidence ${witnessReveal.id}`);
  }
  const validReasons = new Set(['spacetime', 'physical', 'cognition']);
  for (const cp of caseData.contradictionPairs) {
    if (!validReasons.has(cp.correctReason)) {
      errors.push(`Contradiction ${cp.id} has invalid reason ${cp.correctReason}`);
    }
  }

  const checks = {
    allTruthLinked,
    zeroInnocentContradictions,
    uniqueKiller,
    reachableChain,
    labBudgetOk,
    apBudgetOk,
    fourSlotRejectsGuess,
    hasMixedTypes,
    semanticHotspotMatch,
  };

  return {
    pass: Object.values(checks).every(Boolean),
    checks,
    errors,
  };
}
