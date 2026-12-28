import { ActiveSession, CaseData } from '../types/game';
import { buildCategorizedTopics } from '../utils/interrogationBuilder';

export type LintSeverity = 'error' | 'warn';

export interface NarrativeLintIssue {
  ruleId: string;
  severity: LintSeverity;
  caseSeed: string;
  trickSubtype: string;
  entityId?: string;
  message: string;
}

export interface NarrativeLintReport {
  pass: boolean;
  errorCount: number;
  warnCount: number;
  issues: NarrativeLintIssue[];
}

function parseOvernightMin(hhmm: string): number | null {
  const m = String(hhmm).match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const mn = Number(m[2]);
  if (Number.isNaN(h) || Number.isNaN(mn)) return null;
  return (h < 12 ? h + 24 : h) * 60 + mn;
}

function isExternalVisitor(relation: string): boolean {
  return /前伴侶|合作|朋友|客戶|供應商|投資|家屬|親友|鄰居|記者|顧問|律師/.test(relation);
}

function hasSharedVenueZoneToken(evIntroDesc: string, crimeZone: string): string | null {
  if (!crimeZone || crimeZone.length < 2) return null;
  const idx = evIntroDesc.indexOf(crimeZone);
  if (idx <= 1) return null;
  const prefix = evIntroDesc.slice(Math.max(0, idx - 6), idx);
  for (let len = Math.min(4, crimeZone.length); len >= 2; len--) {
    const startToken = crimeZone.slice(0, len);
    if (prefix.endsWith(startToken) || prefix.includes(startToken)) {
      return `${startToken}${crimeZone}`;
    }
  }
  return null;
}

/**
 * Narrative Linter (generalized offline/dev audit layer).
 * Intentionally allows a witness's hidden post-confession row (`T-WITNESS-ACT` / `T-MECHANISM`)
 * to occur AFTER their surface departure (`T-INN-*`).
 */
export function lintCaseNarrative(caseData: CaseData): NarrativeLintReport {
  const issues: NarrativeLintIssue[] = [];
  const push = (
    ruleId: string,
    severity: LintSeverity,
    message: string,
    entityId?: string
  ) => {
    issues.push({
      ruleId,
      severity,
      caseSeed: caseData.seed,
      trickSubtype: caseData.trickSubtype,
      entityId,
      message,
    });
  };

  const evidenceMap = new Map(caseData.evidence.map((e) => [e.id, e]));
  const suspectMap = new Map(caseData.suspects.map((s) => [s.id, s]));
  const truthById = new Map(caseData.truth.map((t) => [t.id, t]));

  // 1. LOC_NO_DUPLICATE_VENUE (error) — generalized overlap check between venue prefix and crimeZone
  const evIntro = evidenceMap.get('EV-INTRO');
  if (evIntro) {
    const overlap = hasSharedVenueZoneToken(evIntro.description, caseData.crimeZone);
    if (overlap) {
      push(
        'LOC_NO_DUPLICATE_VENUE',
        'error',
        `F-01 地點名稱出現疊字／重疊詞「${overlap}」`,
        'EV-INTRO'
      );
    }
    const dupMatch = evIntro.description.match(/([\u4e00-\u9fff]{2,4})\1/)?.[0];
    if (dupMatch && dupMatch !== '一一' && dupMatch !== '常常') {
      push('LOC_NO_DUPLICATE_VENUE', 'error', `F-01 含重複詞「${dupMatch}」`, 'EV-INTRO');
    }
  }

  // 2. LOC_INNOCENT_IN_SCENE (error, generated cases only)
  const surfaceInnocentRows = caseData.truth.filter((t) => /^T-INN-\d+$/.test(t.id));
  if (!caseData.isTutorial) {
    const allowedInnocentLocs = new Set<string>([
      caseData.secondaryZoneName,
      caseData.crimeZone,
    ]);
    for (const ev of caseData.evidence) {
      if (/^EV-T-INN-\d+$/.test(ev.id) && ev.data.quote) {
        const tEvt = truthById.get(ev.sourceTruthId);
        if (tEvt && ev.data.quote.includes(tEvt.location)) {
          allowedInnocentLocs.add(tEvt.location);
        }
      }
    }
    for (const row of surfaceInnocentRows) {
      if (!row.location || !allowedInnocentLocs.has(row.location)) {
        push(
          'LOC_INNOCENT_IN_SCENE',
          'error',
          `無辜者表面行蹤地點「${row.location}」未見於現場／口供區域`,
          row.id
        );
      }
    }
  }

  // 3. LOC_CHIP_MATCHES_HOTSPOT (error) — generalized for ALL non-receipt EV-CHIPs
  const chipEv = evidenceMap.get('EV-CHIP');
  if (chipEv?.hotspotId && chipEv.cardStyle !== 'receipt') {
    const hs = caseData.hotspots.find((h) => h.id === chipEv.hotspotId);
    const claimedMatch = chipEv.description.match(/(?:自|由)「?([^」取拆。，；]{2,42})」?(?:取出|拆出)/);
    if (hs && claimedMatch) {
      const claimed = claimedMatch[1].trim();
      if (claimed !== hs.label && !claimed.includes(hs.label) && !hs.label.includes(claimed)) {
        push(
          'LOC_CHIP_MATCHES_HOTSPOT',
          'error',
          `EV-CHIP 說明寫自「${claimed}」取出，但實際熱點為「${hs.label}」`,
          'EV-CHIP'
        );
      }
    }
  }

  // 4. LOC_HOTSPOT_NEUTRAL (warn)
  for (const hs of caseData.hotspots) {
    if (hs.evidenceId) continue;
    const obs = hs.observation ?? '';
    if (/草稿紙|登船小票|揉皺的.*小票/.test(obs)) {
      push(
        'LOC_HOTSPOT_NEUTRAL',
        'warn',
        `排除熱點「${hs.label}」描述提及可讀紙本，但無證物可收存`,
        hs.id
      );
    }
  }

  // 5. TIME_DISCOVERY_LABEL (error) — cross-midnight discovery must not say 當晚 0X:XX
  if (/當晚\s*0\d:\d{2}/.test(caseData.briefingSummary)) {
    push(
      'TIME_DISCOVERY_LABEL',
      'error',
      `簡報出現跨日矛盾措辭（當晚配凌晨時間）：${caseData.briefingSummary.slice(0, 60)}`,
      'briefingSummary'
    );
  }

  // 6. TIME_INNOCENT_BEFORE_WINDOW (error) — ONLY surface T-INN-* rows, NEVER T-WITNESS-ACT / T-MECHANISM
  const deathStartRaw = caseData.deathWindow.split('–')[0]?.trim() || caseData.killTime;
  const deathStartMin = parseOvernightMin(deathStartRaw);
  if (!caseData.isTutorial && deathStartMin !== null) {
    for (const row of surfaceInnocentRows) {
      if (row.minutes >= deathStartMin) {
        push(
          'TIME_INNOCENT_BEFORE_WINDOW',
          'error',
          `無辜者表面離開時間 ${row.time} 不早於死亡窗口起點 ${deathStartRaw}`,
          row.id
        );
      }
    }
  }

  // 7. TIME_RH_NOT_AFTER_LEAVE (error) — compare against owner's surface T-INN-* row only
  for (const ev of caseData.evidence) {
    if (!/^EV-RH-\d+$/.test(ev.id)) continue;
    const tEvt = truthById.get(ev.sourceTruthId);
    const owner = tEvt ? suspectMap.get(tEvt.actorId) : undefined;
    if (!tEvt || !owner) continue;
    const ownerRow = (ev.data.rows ?? []).find((r) =>
      r.some((cell) => String(cell).includes(owner.name))
    );
    const note = (ev.data.reportBody ?? []).join(' ');
    const timeStr = (ownerRow && ownerRow[0]) || (note.match(/\d{2}:\d{2}/) ?? [])[0];
    const rhMin = timeStr ? parseOvernightMin(timeStr) : null;
    if (rhMin !== null && rhMin > tEvt.minutes) {
      push(
        'TIME_RH_NOT_AFTER_LEAVE',
        'error',
        `干擾文件 ${ev.id} 時間 (${timeStr}) 晚於 ${owner.name} 表面離開時間 (${tEvt.time})`,
        ev.id
      );
    }
  }

  // 8. TIME_WITNESS_TWO_STEP (warn, generated cases only) & early leak guard for proxy_checkin
  const witness = caseData.suspects.find((s) => s.revealEvidenceIdOnConfront);
  if (!caseData.isTutorial && witness) {
    const hiddenRow = caseData.truth.find(
      (t) =>
        !t.isFake &&
        t.actorId === witness.id &&
        (t.id === 'T-WITNESS-ACT' || t.id === 'T-MECHANISM')
    );
    if (!hiddenRow) {
      push(
        'TIME_WITNESS_TWO_STEP',
        'warn',
        `證人 ${witness.name} 缺少對質後隱藏行蹤列（T-WITNESS-ACT / T-MECHANISM）`,
        witness.id
      );
    } else if (caseData.trickSubtype === 'proxy_checkin') {
      const dummySession = {
        askedTopicsBySuspect: {},
        analyzedEvidenceIds: [],
        collectedEvidenceIds: [],
        updatedSuspectIds: [],
      } as unknown as ActiveSession;
      const stLeave = buildCategorizedTopics(caseData, witness, dummySession).find(
        (tp) => tp.id === 'st_leave'
      );
      if (stLeave?.replyLine.includes(hiddenRow.location)) {
        push(
          'LOC_PROXY_NO_EARLY_LEAK',
          'error',
          `proxy_checkin 證人未對質前 st_leave 已提前洩漏代刷區「${hiddenRow.location}」`,
          witness.id
        );
      }
    }
  }

  // 9. TIME_DELAYED_DEVICE_CP_REASON (error)
  if (caseData.trickSubtype === 'delayed_device') {
    const cp1 = caseData.contradictionPairs.find((p) => p.id === 'CP-1');
    if (cp1 && cp1.correctReason !== 'spacetime') {
      push(
        'TIME_DELAYED_DEVICE_CP_REASON',
        'error',
        `delayed_device CP-1 衝突類型應為 spacetime，目前為 ${cp1.correctReason}`,
        'CP-1'
      );
    }
  }

  // 10. TEXT_ALIBI_SUMMARY_SYNC (error)
  for (const ev of caseData.evidence) {
    if (!/^EV-T-INN-\d+$/.test(ev.id) || ev.id === 'EV-T-INN-0') continue;
    const tEvt = truthById.get(ev.sourceTruthId);
    const quote = ev.data.quote ?? '';
    if (/返過嚟|折返/.test(quote) && tEvt) {
      if (!quote.includes(tEvt.location) || !ev.description.includes('折返')) {
        push(
          'TEXT_ALIBI_SUMMARY_SYNC',
          'error',
          `口供卡 ${ev.id} 原話提及折返，但原話或摘要未同步地點「${tEvt.location}」`,
          ev.id
        );
      }
    }
  }

  // 11. TEXT_ROLE_VOCAB (error)
  for (const s of caseData.suspects) {
    if (!isExternalVisitor(s.relation)) continue;
    const texts: string[] = [];
    for (const ev of caseData.evidence) {
      if (ev.type === 'testimony' && ev.data.speakerId === s.id && ev.data.quote) {
        texts.push(ev.data.quote);
      }
    }
    const onMotive = s.confrontReactionsByEvidenceId?.['EV-MOTIVE-DOC']?.line;
    if (onMotive) texts.push(onMotive);
    for (const txt of texts) {
      if (/老細|返工|整理報表/.test(txt)) {
        push(
          'TEXT_ROLE_VOCAB',
          'error',
          `外部／訪客角色 ${s.name}（${s.relation}）出現內部職員詞彙：${txt.slice(0, 35)}`,
          s.id
        );
      }
    }
  }

  // 12. TEXT_NO_VICTIM_SELF_REF (error)
  for (const s of caseData.suspects) {
    if (/受害者/.test(s.motiveDetail)) {
      push(
        'TEXT_NO_VICTIM_SELF_REF',
        'error',
        `嫌疑人 ${s.name} 動機內文不應出現第三人稱「受害者」：「${s.motiveDetail}」`,
        s.id
      );
    }
  }
  const motiveDoc = evidenceMap.get('EV-MOTIVE-DOC');
  if (motiveDoc && /受害者/.test((motiveDoc.data.reportBody ?? []).join(' '))) {
    push(
      'TEXT_NO_VICTIM_SELF_REF',
      'error',
      `動機文件 EV-MOTIVE-DOC 內文出現第三人稱「受害者」`,
      'EV-MOTIVE-DOC'
    );
  }

  // 13. TEXT_MOTIVE_CATEGORY_MATCH (warn — intentionally non-blocking)
  for (const s of caseData.suspects) {
    if (
      s.motiveCategory === '情感' &&
      /創作理念|覆核|報銷|預算|合約條款|帳目/.test(s.motiveDetail)
    ) {
      push(
        'TEXT_MOTIVE_CATEGORY_MATCH',
        'warn',
        `嫌疑人 ${s.name} 動機標示為「情感」，但內文含商務／工作詞彙：「${s.motiveDetail}」`,
        s.id
      );
    }
  }

  // 14. CONFRONT_DISTINCT_CX / CONFRONT_NO_FOURTH_WALL / CONFRONT_KILLER_UPDATED_LINE / CONFRONT_WITNESS_CARD_RESOLVABLE (error)
  const killer = suspectMap.get(caseData.solution.killerId);
  if (killer) {
    if (!killer.updatedAlibiLine?.trim()) {
      push('CONFRONT_KILLER_UPDATED_LINE', 'error', `兇手 ${killer.name} 缺少 updatedAlibiLine`, killer.id);
    }
    if (!caseData.isTutorial) {
      const cx1Line =
        killer.confrontReactionsByEvidenceId?.['CX-1']?.line ??
        killer.confrontReactions.onContradiction?.line;
      const cx2Line = killer.confrontReactionsByEvidenceId?.['CX-2']?.line;
      const revLine = killer.confrontReactionsByEvidenceId?.['EV-W-REVEAL']?.line;
      if (!cx2Line) {
        push('CONFRONT_DISTINCT_CX', 'error', `兇手 ${killer.name} 缺少獨立 CX-2 對質反應`, killer.id);
      } else if ((cx1Line && cx2Line === cx1Line) || (revLine && cx2Line === revLine)) {
        push(
          'CONFRONT_DISTINCT_CX',
          'error',
          `兇手 ${killer.name} 之 CX-2 對質反應與 CX-1 或 EV-W-REVEAL 完全相同`,
          killer.id
        );
      }
    }
  }
  for (const s of caseData.suspects) {
    const lines: string[] = [
      s.confrontReactions.onContradiction?.line ?? '',
      s.confrontReactions.onKeyEvidence?.line ?? '',
      s.confrontReactions.onRedHerring?.line ?? '',
      ...Object.values(s.confrontReactionsByEvidenceId ?? {}).map((r) => r.line),
    ];
    for (const line of lines) {
      if (/矛盾卡/.test(line)) {
        push(
          'CONFRONT_NO_FOURTH_WALL',
          'error',
          `角色 ${s.name} 對白出現遊戲系統詞「矛盾卡」：${line.slice(0, 35)}`,
          s.id
        );
      }
    }
  }
  if (witness) {
    const witnessCard = caseData.evidence.find(
      (item) =>
        item.type === 'testimony' &&
        item.data.speakerId === witness.id &&
        (item.code.endsWith('a') || item.title.includes('（行蹤）'))
    );
    if (!witnessCard) {
      push(
        'CONFRONT_WITNESS_CARD_RESOLVABLE',
        'error',
        `無法依 speakerId 對應證人 ${witness.name} 的行蹤筆錄卡`,
        witness.id
      );
    }
  }

  // 15. WEAPON_NO_PRELAB_SPOILER (error)
  const weaponEv = evidenceMap.get('EV-WEAPON');
  const preLabBody = (weaponEv?.data.reportBody ?? []).join(' ');
  if (/傷勢形狀初核|高度吻合|即興行兇|急於撤離/.test(preLabBody)) {
    push(
      'WEAPON_NO_PRELAB_SPOILER',
      'error',
      `EV-WEAPON 未化驗前 reportBody 含劇透或定性推論字樣`,
      'EV-WEAPON'
    );
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warn').length;
  return {
    pass: errorCount === 0,
    errorCount,
    warnCount,
    issues,
  };
}
