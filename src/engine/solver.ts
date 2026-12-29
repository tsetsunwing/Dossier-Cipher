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
    antiSpoilerAndIntegrity: boolean;
  };
  errors: string[];
  warnings: string[];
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

  // 2: Motive evidence directly selected from collected Evidence Library (Option B: explain wrong target!)
  const validMotiveIds = new Set(caseData.solution.motiveEvidenceIds);
  const motiveItem = evidenceMap.get(payload.motiveEvidenceId);
  const accusedName =
    caseData.suspects.find((s) => s.id === payload.suspectId)?.name ?? '被指認者';
  if (
    !motiveItem ||
    !validMotiveIds.has(motiveItem.id) ||
    (collectedSet && !collectedSet.has(motiveItem.id))
  ) {
    if (motiveItem?.supportsMotiveOf && motiveItem.supportsMotiveOf.length > 0) {
      const targetNames = motiveItem.supportsMotiveOf
        .map((id) => caseData.suspects.find((s) => s.id === id)?.name ?? id)
        .join('、');
      wrongParts.push(
        `作案動機證據（${motiveItem.code} 指向「${targetNames}」的動機，而非被指認者${accusedName}）`
      );
    } else if (motiveItem) {
      wrongParts.push(`作案動機證據（${motiveItem.code} 並未支持任何嫌疑人的作案動機）`);
    } else {
      wrongParts.push('作案動機證據');
    }
  }

  // 3A: Evidence proving the alibi forgery trick (analyzed chip, witness reveal evidence, or a DIFFERENT discovered contradiction card)
  // stolen_card: the chip only proves a genuine card opened the door. Clearing the frame-up needs the cardholder's away proof.
  const stolenCardHolderProofIds = new Set<string>(
    caseData.trickSubtype === 'stolen_card'
      ? caseData.contradictionPairs
          .filter((p) => p.evidenceBId === 'EV-W-REVEAL')
          .flatMap((p) => ['EV-W-REVEAL', p.derivedCardId])
      : []
  );
  const validTrickIds = new Set<string>(
    caseData.trickSubtype === 'stolen_card'
      ? [...stolenCardHolderProofIds]
      : ['EV-CHIP', ...caseData.contradictionPairs.flatMap((p) => [p.evidenceBId, p.derivedCardId])]
  );
  const derivedToPairId = new Map<string, string>(
    caseData.contradictionPairs.map((p) => [p.derivedCardId, p.id])
  );
  const trickPairId = derivedToPairId.get(payload.trickEvidenceId);
  const trickItem = evidenceMap.get(payload.trickEvidenceId);
  const isTrickContradictionCard = Boolean(trickPairId);

  if (isTrickContradictionCard) {
    if (!discoveredContradictionIds.includes(trickPairId!)) {
      wrongParts.push('偽造／嫁禍手法證據');
    } else if (trickPairId === payload.contradictionId) {
      wrongParts.push('偽造／嫁禍手法證據（不可與第 4 項重複提交同一張矛盾卡）');
    } else if (caseData.trickSubtype === 'stolen_card' && !validTrickIds.has(payload.trickEvidenceId)) {
      wrongParts.push('偽造／嫁禍手法證據');
    }
  } else if (
    !trickItem ||
    !validTrickIds.has(trickItem.id) ||
    (collectedSet && !collectedSet.has(trickItem.id))
  ) {
    wrongParts.push('偽造／嫁禍手法證據');
  } else if (trickItem.needsLabForClue && analyzedSet && !analyzedSet.has(trickItem.id)) {
    wrongParts.push('偽造／嫁禍手法證據（該物證尚未完成化驗分析）');
  }

  // 3B: Physical murder weapon — STRICT 3-layer verification:
  // (1) Wound shape match (lab analyzed + woundMatchNote), (2) Victim bio stain/DNA match, (3) Accused suspect force/blood-layer fingerprint match!
  const weaponItem = evidenceMap.get(payload.weaponEvidenceId);
  if (
    !weaponItem ||
    weaponItem.id !== 'EV-WEAPON' ||
    (collectedSet && !collectedSet.has(weaponItem.id))
  ) {
    wrongParts.push('關鍵兇器物證');
  } else if (weaponItem.needsLabForClue && analyzedSet && !analyzedSet.has(weaponItem.id)) {
    wrongParts.push('關鍵兇器物證（兇器尚未送交政府化驗所進行初檢與傷勢形狀核對）');
  } else if (labComparisons) {
    const hasVictimBioMatch = labComparisons.some(
      (r) => r.evidenceId === weaponItem.id && r.personId === 'victim' && r.isMatch
    );
    const hasAccusedForceFpMatch = labComparisons.some(
      (r) =>
        r.evidenceId === weaponItem.id &&
        r.personId === payload.suspectId &&
        r.isMatch &&
        r.isForceLayer !== false
    );
    const hasAccusedDailyOnly =
      !hasAccusedForceFpMatch &&
      labComparisons.some(
        (r) =>
          r.evidenceId === weaponItem.id &&
          r.personId === payload.suspectId &&
          r.isMatch &&
          r.isForceLayer === false
      );
    const hasWoundCorrelation =
      Boolean(weaponItem.woundMatchNote) && weaponItem.woundMatchesVictimInjury !== false;

    const missingWeaponLayers: string[] = [];
    if (!hasWoundCorrelation) missingWeaponLayers.push('缺乏法醫傷勢形狀相符紀錄');
    if (!hasVictimBioMatch) missingWeaponLayers.push('尚未比對出死者生物跡痕（血跡／DNA）吻合');
    if (!hasAccusedForceFpMatch) {
      missingWeaponLayers.push(
        hasAccusedDailyOnly
          ? `僅吻合${accusedName}乾燥底層截斷紋，尚未吻合拖痕上方表層殘紋`
          : `尚未比對出被指認者${accusedName}之拖痕上方表層殘紋吻合`
      );
    }
    if (missingWeaponLayers.length > 0) {
      wrongParts.push(`關鍵兇器物證（${missingWeaponLayers.join('；')}）`);
    }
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
  const warnings: string[] = [];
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
  const witnessWithReveal = caseData.suspects.find((s) => s.revealEvidenceIdOnConfront);
  if (witnessWithReveal) {
    const revealId = witnessWithReveal.revealEvidenceIdOnConfront!;
    if (!evidenceMap.has(revealId)) {
      errors.push(`Witness ${witnessWithReveal.id} revealEvidenceIdOnConfront ${revealId} missing from evidence`);
    }
    const chipEvForWitness = evidenceMap.get('EV-CHIP');
    if (!chipEvForWitness) {
      errors.push(`Witness ${witnessWithReveal.id} requires EV-CHIP to unlock ${revealId}, but EV-CHIP is missing`);
    } else if (!caseData.hotspots.some((h) => h.evidenceId === 'EV-CHIP')) {
      errors.push(`EV-CHIP is not assigned to any hotspot, blocking witness reveal ${revealId}`);
    }
    if (!witnessWithReveal.confrontEvidenceIds.includes('EV-CHIP')) {
      errors.push(`Witness ${witnessWithReveal.id} confrontEvidenceIds missing EV-CHIP required to unlock ${revealId}`);
    }
  }
  const validReasons = new Set(['spacetime', 'physical', 'cognition']);
  for (const cp of caseData.contradictionPairs) {
    if (!validReasons.has(cp.correctReason)) {
      errors.push(`Contradiction ${cp.id} has invalid reason ${cp.correctReason}`);
    }
    if (cp.acceptedReasons) {
      if (!cp.acceptedReasons.includes(cp.correctReason)) {
        errors.push(`Contradiction ${cp.id} acceptedReasons missing primary correctReason ${cp.correctReason}`);
      }
      for (const r of cp.acceptedReasons) {
        if (!validReasons.has(r)) {
          errors.push(`Contradiction ${cp.id} has invalid acceptedReason ${r}`);
        }
      }
    }
  }

  // 10. Audit invariants: zero deathWindowSceneRecord, unique continuous sample IDs, zero unquoted 係由 in system texts
  const seenSampleIds = new Set<string>();
  for (const ev of caseData.evidence) {
    const serialized = JSON.stringify({
      summary: ev.labResult?.summary,
      chipRows: ev.chipView?.forensicRows,
      chipConclusion: ev.chipView?.forensicConclusion,
      statusLines: ev.chipView?.forensicStatusLines,
    });
    if (serialized.includes('死亡窗口現場在場紀錄')) {
      errors.push(`Evidence ${ev.id} still contains removed 死亡窗口現場在場紀錄`);
    }
    if (ev.labResult?.summary?.includes('係由')) {
      errors.push(`Evidence ${ev.id} labResult.summary contains Cantonese 係由`);
    }
    if (ev.samples) {
      for (const s of ev.samples) {
        if (seenSampleIds.has(s.id)) {
          errors.push(`Duplicate sample ID across case: ${s.id}`);
        }
        seenSampleIds.add(s.id);
        if (s.sourceEvidenceId !== ev.id) {
          errors.push(`Sample ${s.id} sourceEvidenceId mismatch (${s.sourceEvidenceId} !== ${ev.id})`);
        }
      }
    }
  }
  for (const cp of caseData.contradictionPairs) {
    if (`${cp.title}${cp.clashLine}${cp.detailLine}`.includes('係由')) {
      errors.push(`Contradiction ${cp.id} system prose contains Cantonese 係由`);
    }
  }
  if (caseData.solution.trickExplanation.includes('係由')) {
    errors.push(`solution.trickExplanation contains Cantonese 係由`);
  }
  const chipEvCheck = evidenceMap.get('EV-CHIP');
  if (chipEvCheck?.cardStyle === 'receipt' && chipEvCheck.chipView) {
    errors.push(`EV-CHIP receipt card must not attach metallic chipView`);
  }
  if (weaponEv?.samples) {
    const hasBio = weaponEv.samples.some((s) => s.matchesVictim && s.isBlood !== false);
    const hasForce = weaponEv.samples.some(
      (s) => s.kind === 'fingerprint' && s.isForceLayer && s.matchesSuspectId === caseData.solution.killerId
    );
    if (!hasBio || !hasForce) {
      errors.push(`EV-WEAPON missing required bio (${hasBio}) or killer force fingerprint (${hasForce})`);
    }
  }

  const weaponPreLabBody = (weaponEv?.data.reportBody ?? []).join(' ');
  if (/傷勢形狀初核|高度吻合/.test(weaponPreLabBody)) {
    errors.push(`EV-WEAPON pre-lab reportBody leaks wound match conclusion`);
  }
  if (!caseData.isTutorial && killer && !killer.confrontReactionsByEvidenceId?.['CX-2']) {
    warnings.push(`Killer missing dedicated CX-2 reaction`);
  }

  const antiSpoilerAndIntegrity = errors.length === 0;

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
    antiSpoilerAndIntegrity,
  };

  return {
    pass: Object.values(checks).every(Boolean),
    checks,
    errors,
    warnings,
  };
}
