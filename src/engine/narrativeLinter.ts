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

function parseCnDateToIso(raw: string): string | null {
  const cnM = String(raw).trim().match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/);
  if (cnM) {
    return `${cnM[1]}-${cnM[2].padStart(2, '0')}-${cnM[3].padStart(2, '0')}`;
  }
  const isoM = String(raw).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return isoM ? isoM[1] : null;
}

function isExternalVisitor(relation: string): boolean {
  return /前伴侶|合作|朋友|客戶|供應商|投資|家屬|親友|鄰居|記者|顧問|律師/.test(relation);
}

function findSharedCjkToken(a: string, b: string): string | null {
  if (!a || !b) return null;
  for (let len = Math.min(4, b.length); len >= 2; len--) {
    for (let i = 0; i <= b.length - len; i++) {
      const sub = b.slice(i, i + len);
      if (!/^[\u4e00-\u9fff]+$/.test(sub)) continue;
      if (a.includes(sub)) return sub;
    }
  }
  return null;
}

/**
 * Narrative Linter (generalized offline/dev audit layer).
 * Enforces structural & semantic invariants without hardcoded bug-specific text loops.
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

  // 1. LOC_NO_DUPLICATE_VENUE (error) — generalized overlap check between venue and ALL scene zones
  const evIntro = evidenceMap.get('EV-INTRO');
  if (evIntro) {
    const venueMatch = evIntro.description.match(/陳屍於(.+?)(?=，|\s|$)/);
    const fullLoc = venueMatch?.[1] ?? '';
    const venueName =
      fullLoc.endsWith(caseData.crimeZone) && fullLoc.length > caseData.crimeZone.length
        ? fullLoc.slice(0, fullLoc.length - caseData.crimeZone.length)
        : '';
    if (venueName) {
      for (const zone of [caseData.crimeZone, caseData.alibiZone, caseData.secondaryZoneName]) {
        if (!zone) continue;
        const shared = findSharedCjkToken(venueName, zone);
        if (shared) {
          push(
            'LOC_NO_DUPLICATE_VENUE',
            'error',
            `場館「${venueName}」與區域「${zone}」出現重複詞「${shared}」`,
            'EV-INTRO'
          );
        }
      }
    }
    const dupMatch = evIntro.description.match(/([\u4e00-\u9fff]{2,4})\1/)?.[0];
    if (dupMatch && dupMatch !== '一一' && dupMatch !== '常常') {
      push('LOC_NO_DUPLICATE_VENUE', 'error', `F-01 含重複詞「${dupMatch}」`, 'EV-INTRO');
    }
  }

  // 2. LOC_INNOCENT_IN_SCENE (error, generated cases only)
  const surfaceInnocentRows = caseData.truth.filter((t) => /^T-INN-\d+$/.test(t.id));
  if (!caseData.isTutorial) {
    const allowedTruthLocs = new Set<string>([
      caseData.secondaryZoneName,
      caseData.crimeZone,
      caseData.alibiZone,
      '消防通道門邊',
      '鄰街夜間咖啡小館',
    ]);
    for (const row of caseData.truth) {
      if (/^(T-KILL|T-FAKE-ALIBI|T-MECHANISM)$/.test(row.id)) {
        const grounded =
          row.location &&
          Array.from(allowedTruthLocs).some(
            (loc) => loc && (row.location.includes(loc) || loc.includes(row.location))
          );
        if (!grounded) {
          push(
            'LOC_INNOCENT_IN_SCENE',
            'error',
            `真相紀錄 ${row.id} 地點「${row.location}」不屬於任何案發現場或已知場所`,
            row.id
          );
        }
      }
    }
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

  // 3. LOC_CHIP_MATCHES_HOTSPOT (error) — covers ALL 10 tricks (取出|拆出|收集|提取 + receipt + 採集來源)
  const chipEv = evidenceMap.get('EV-CHIP');
  if (chipEv?.hotspotId) {
    const hs = caseData.hotspots.find((h) => h.id === chipEv.hotspotId);
    if (hs) {
      if (chipEv.cardStyle === 'receipt') {
        if (!chipEv.description.includes(hs.label)) {
          push(
            'LOC_CHIP_MATCHES_HOTSPOT',
            'error',
            `收據型 EV-CHIP 說明未標明實際熱點「${hs.label}」`,
            'EV-CHIP'
          );
        }
      } else if (chipEv.cardStyle === 'device_log') {
        if (!chipEv.description.includes(hs.label)) {
          push(
            'LOC_CHIP_MATCHES_HOTSPOT',
            'error',
            `裝置紀錄型 EV-CHIP 說明未標明實際熱點「${hs.label}」`,
            'EV-CHIP'
          );
        }
      } else {
        const claimedMatch = chipEv.description.match(
          /(?:自|由)「?([^」取拆收提。，；]{2,42})」?(?:取出|拆出|收集|提取)/
        );
        if (claimedMatch) {
          const claimed = claimedMatch[1].trim();
          if (claimed !== hs.label && !claimed.includes(hs.label) && !hs.label.includes(claimed)) {
            push(
              'LOC_CHIP_MATCHES_HOTSPOT',
              'error',
              `EV-CHIP 說明寫自「${claimed}」取得，但實際熱點為「${hs.label}」`,
              'EV-CHIP'
            );
          }
        }
        const sourceMeta = chipEv.data.metaFields?.find((m) => m.label === '採集來源')?.value;
        if (sourceMeta && !sourceMeta.includes(hs.label)) {
          push(
            'LOC_CHIP_MATCHES_HOTSPOT',
            'error',
            `EV-CHIP 採集來源欄位「${sourceMeta}」與實際熱點「${hs.label}」不符`,
            'EV-CHIP'
          );
        }
      }
    }
  }

  // 4. HS_EXCLUSION_NO_CLUE_PROMISE (error) — generalized scan of affirmative clauses on non-evidence hotspots
  for (const hs of caseData.hotspots) {
    if (hs.evidenceId) continue;
    const obs = hs.observation ?? '';
    const obsWithoutLabel = obs.startsWith(hs.label) ? obs.slice(hs.label.length) : obs;
    const affirmativeObs = obsWithoutLabel
      .replace(/(?:未見|並無|並未|無)[^，。；]*/g, '')
      .replace(/隱藏物件/g, '');
    const clueMatch = affirmativeObs.match(
      /備忘|便條|字條|紙條|單據|小票|收據|發票|名單|草稿|信封|文件|手機|電腦|筆電|終端|裝置|平板|相機|名片|日記|紀錄|記錄|合約|帳單|密碼紙|記帳|殘頁|筆記|便箋|膠片|便簽|日誌|報表|手寫|錄音筆|錄音帶|錄音檔|錄音機|文件籃|重物|物件|纖維|污漬/
    );
    if (clueMatch) {
      push(
        'HS_EXCLUSION_NO_CLUE_PROMISE',
        'error',
        `排除熱點「${hs.label}」含可能誤導玩家之物件詞彙「${clueMatch[0]}」：「${obs}」`,
        hs.id
      );
    }
  }

  // 5. TIME_DISCOVERY_LABEL (error) — post-midnight & cross-day consistency between briefingSummary and F-01
  if (/當晚\s*0\d:\d{2}/.test(caseData.briefingSummary)) {
    push(
      'TIME_DISCOVERY_LABEL',
      'error',
      `簡報出現跨日矛盾措辭（當晚配凌晨時間）：${caseData.briefingSummary.slice(0, 60)}`,
      'briefingSummary'
    );
  }
  if (evIntro) {
    const discBody = (evIntro.data.reportBody ?? []).join(' ');
    const discDateIso = parseCnDateToIso(
      discBody.match(/發現經過：於\s*(\d{4}年\d{1,2}月\d{1,2}日)/)?.[1] ?? ''
    );
    if (discDateIso && caseData.caseDate === discDateIso && /翌日/.test(caseData.briefingSummary)) {
      push(
        'TIME_DISCOVERY_LABEL',
        'error',
        `簡報寫「翌日」，但 F-01 發現日期與案發日期同為 ${discDateIso}`,
        'briefingSummary'
      );
    }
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

  // 7. TEXT_INNOCENT_TIMELINE_ORDER (error) — no innocent testimony mentions a time later than claimedLeaveMin or duplicates another's quote
  if (!caseData.isTutorial) {
    const seenQuotes = new Set<string>();
    for (const ev of caseData.evidence) {
      if (!/^EV-T-INN-\d+$/.test(ev.id)) continue;
      const tEvt = truthById.get(ev.sourceTruthId);
      const quote = ev.data.quote ?? '';
      if (quote) {
        if (seenQuotes.has(quote)) {
          push(
            'TEXT_INNOCENT_TIMELINE_ORDER',
            'error',
            `不同無辜嫌疑人出現完全重複之行蹤口供：「${quote.slice(0, 32)}」`,
            ev.id
          );
        }
        seenQuotes.add(quote);
      }
      if (tEvt && ev.id !== 'EV-T-INN-0') {
        const times = `${quote} ${ev.description}`.match(/\d{2}:\d{2}/g) ?? [];
        for (const tm of times) {
          const parsed = parseOvernightMin(tm);
          if (parsed !== null && parsed > tEvt.minutes) {
            push(
              'TEXT_INNOCENT_TIMELINE_ORDER',
              'error',
              `無辜口供 ${ev.id} 內提及時間 ${tm} 晚於其最終離開時間 ${tEvt.time}`,
              ev.id
            );
          }
        }
      }
    }
  }

  // 8. TIME_RH_NOT_AFTER_LEAVE (error) — compare against owner's surface T-INN-* row only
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

  // 9. TIME_PAPER_DATE_AND_SHIFT (error) — paperView dateStamp must match meta date, and 18:00–24:00 shifts cannot contain 00:00–05:59 rows
  for (const ev of caseData.evidence) {
    const metaFields = ev.data.metaFields ?? [];
    const regDateRaw = metaFields.find((m) => /^(登記日期|帳單日期|草稿日期)$/.test(m.label))?.value;
    const regIso = regDateRaw ? parseCnDateToIso(regDateRaw) : null;
    if (regIso && ev.paperView?.dateStamp && ev.paperView.dateStamp !== regIso) {
      push(
        'TIME_PAPER_DATE_AND_SHIFT',
        'error',
        `${ev.id} paperView.dateStamp (${ev.paperView.dateStamp}) 與登記／帳單日期 (${regIso}) 不符`,
        ev.id
      );
    }
    const shiftLabel = metaFields.find((m) => m.label === '當班時段')?.value ?? '';
    if (shiftLabel.includes('18:00–24:00')) {
      const tableRows = ev.paperView?.logTable?.rows.map((r) => r.cells) ?? ev.data.rows ?? [];
      for (const row of tableRows) {
        const cell0 = String(row[0] ?? '');
        const tm = cell0.match(/(?:^|\s)(0[0-5]:\d{2})/)?.[1];
        if (tm) {
          push(
            'TIME_PAPER_DATE_AND_SHIFT',
            'error',
            `${ev.id} 標示「${shiftLabel}」，但表內出現凌晨時間 ${tm}`,
            ev.id
          );
        }
      }
    }
  }

  // 10. TIME_WITNESS_TWO_STEP & LOC_WITNESS_MATCHES_REVEAL (error) & LOC_PROXY_NO_EARLY_LEAK (error)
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
    } else {
      const evReveal = evidenceMap.get('EV-W-REVEAL');
      const revEvt =
        evReveal?.timelineEvents?.find((e) => e.actor === witness.name) ??
        evReveal?.timelineEvents?.[0];
      if (revEvt) {
        if (
          hiddenRow.time !== revEvt.time ||
          hiddenRow.minutes !== revEvt.sortMinutes ||
          hiddenRow.location !== revEvt.location
        ) {
          push(
            'LOC_WITNESS_MATCHES_REVEAL',
            'error',
            `證人真相行蹤（${hiddenRow.time} @ ${hiddenRow.location}）與 M-01（${revEvt.time} @ ${revEvt.location}）不一致`,
            witness.id
          );
        }
      }
      const groundedTokens = [
        caseData.alibiZone,
        caseData.crimeZone,
        caseData.secondaryZoneName,
        '消防通道',
        '咖啡小館',
        '商戶',
      ].filter(Boolean);
      const isGrounded = groundedTokens.some((tok) => hiddenRow.location.includes(tok));
      if (!isGrounded) {
        push(
          'LOC_WITNESS_MATCHES_REVEAL',
          'error',
          `證人隱藏行蹤地點「${hiddenRow.location}」不屬於任何案發現場或已知場所`,
          witness.id
        );
      }

      if (caseData.trickSubtype === 'proxy_checkin') {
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
  }

  // 11. TIME_DELAYED_DEVICE_CP_REASON (error)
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

  // 12. TEXT_ALIBI_SUMMARY_SYNC (error)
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

  // 13. TEXT_ROLE_VOCAB (error)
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

  // 14. TEXT_NO_VICTIM_SELF_REF (error) — catch both 受害者 AND incoherent victim-authored 對方
  for (const s of caseData.suspects) {
    if (/受害者|對方/.test(s.motiveDetail)) {
      push(
        'TEXT_NO_VICTIM_SELF_REF',
        'error',
        `嫌疑人 ${s.name} 動機內文不應出現第三人稱自指詞（「受害者／對方」）：「${s.motiveDetail}」`,
        s.id
      );
    }
  }
  const motiveDoc = evidenceMap.get('EV-MOTIVE-DOC');
  if (motiveDoc && /受害者|對方/.test((motiveDoc.data.reportBody ?? []).join(' '))) {
    push(
      'TEXT_NO_VICTIM_SELF_REF',
      'error',
      `死者署名之動機備忘 EV-MOTIVE-DOC 不應出現第三人稱「受害者／對方」`,
      'EV-MOTIVE-DOC'
    );
  }

  // 15. TEXT_MOTIVE_CATEGORY_MATCH (warn — intentionally non-blocking)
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

  // 16. CONFRONT_DISTINCT_CX / CONFRONT_NO_FOURTH_WALL / CONFRONT_KILLER_UPDATED_LINE / CONFRONT_WITNESS_CARD_RESOLVABLE (error)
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
      } else {
        if ((cx1Line && cx2Line === cx1Line) || (revLine && cx2Line === revLine)) {
          push(
            'CONFRONT_DISTINCT_CX',
            'error',
            `兇手 ${killer.name} 之 CX-2 對質反應與 CX-1 或 EV-W-REVEAL 完全相同`,
            killer.id
          );
        }
        if (
          caseData.trickSubtype === 'staged_discovery' &&
          caseData.alibiZone &&
          cx2Line.includes(`唔喺${caseData.alibiZone}`)
        ) {
          push(
            'CONFRONT_DISTINCT_CX',
            'error',
            `staged_discovery 兇手未曾主張身處 ${caseData.alibiZone}，CX-2 不應回「唔喺${caseData.alibiZone}」`,
            killer.id
          );
        }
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

  // 17. WEAPON_NO_PRELAB_SPOILER (error)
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
