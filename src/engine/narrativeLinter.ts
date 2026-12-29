import { ActiveSession, CaseData } from '../types/game';
import { buildCategorizedTopics } from '../utils/interrogationBuilder';
import { BACKGROUND_PACKS } from './backgrounds';
import { hasMotiveTopic } from './motiveLetters';
import {
  ALL_SHARED_SUSPECT_DIALOGUE_LINES,
  TRICK_CONTRADICTION_REASONS,
} from './dialogueTemplates';
import type { EvidenceItem } from '../types/game';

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

function addDaysToIso(isoDate: string, deltaDays: number): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isoToShortSlash(isoDate: string): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[2]}/${m[3]}` : isoDate;
}

function isExternalVisitor(relation: string, roleCategory?: string): boolean {
  if (roleCategory) {
    return roleCategory === 'personal' || roleCategory === 'visitor' || roleCategory === 'partner';
  }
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

function normalizeUnitToken(raw: string): string {
  return raw
    .replace(/\s+/g, '')
    .replace(/℃|°C/g, '度')
    .replace(/公分/g, 'cm')
    .replace(/分貝/g, 'dB')
    .replace(/毫升/g, 'mL')
    .replace(/毫米/g, 'mm')
    .replace(/％/g, '%')
    .toLowerCase();
}

function collectEvidenceTextChunks(ev?: EvidenceItem): string[] {
  if (!ev) return [];
  const chunks: string[] = [];
  if (ev.description) chunks.push(ev.description);
  if (ev.data.quote) chunks.push(ev.data.quote);
  if (ev.data.reportBody) chunks.push(...ev.data.reportBody);
  if (ev.data.rows) {
    for (const r of ev.data.rows) chunks.push(r.join(' '));
  }
  if (ev.data.metaFields) {
    for (const m of ev.data.metaFields) chunks.push(`${m.label} ${m.value}`);
  }
  if (ev.data.exif) {
    for (const x of ev.data.exif) chunks.push(`${x.label} ${x.value}`);
  }
  if (ev.data.chat) {
    for (const c of ev.data.chat) chunks.push(`${c.time} ${c.text}`);
  }
  if (ev.timelineEvents) {
    for (const t of ev.timelineEvents) {
      if (t.time) chunks.push(t.time);
    }
  }
  if (ev.unlockedRows) {
    for (const r of ev.unlockedRows) chunks.push(r.join(' '));
  }
  if (ev.unlockedExif) {
    for (const x of ev.unlockedExif) chunks.push(`${x.label} ${x.value}`);
  }
  if (ev.unlockedChat) {
    for (const c of ev.unlockedChat) chunks.push(`${c.time} ${c.text}`);
  }
  if (ev.labResult) {
    if (ev.labResult.summary) chunks.push(ev.labResult.summary);
    if (ev.labResult.measuredValue) chunks.push(ev.labResult.measuredValue);
    if (ev.labResult.extraRows) {
      for (const r of ev.labResult.extraRows) {
        chunks.push(`${r.colA} ${r.colB} ${r.colC} ${r.colD ?? ''}`);
      }
    }
  }
  if (ev.chipView) {
    if (ev.chipView.forensicConclusion) chunks.push(ev.chipView.forensicConclusion);
    for (const s of ev.chipView.forensicStatusLines ?? []) chunks.push(s.text);
    for (const r of ev.chipView.forensicRows ?? []) chunks.push(`${r.label} ${r.value}`);
    for (const e of ev.chipView.forensicEventRows ?? []) {
      chunks.push(`${e.localTime} ${e.serverTime} ${e.offsetLabel} ${e.location} ${e.action}`);
    }
  }
  return chunks;
}

/**
 * Extract ONLY distinctive, high-signal tokens from M-01 / EV-CHIP so ordinary
 * bare numbers ("1", "2", "10") never trigger false-positive spoiler errors.
 */
function extractDistinctiveEvidenceTokens(ev?: EvidenceItem): { raw: string; normalized: string }[] {
  const joined = collectEvidenceTextChunks(ev).join(' | ');
  if (!joined) return [];
  const seen = new Set<string>();
  const out: { raw: string; normalized: string }[] = [];
  const add = (raw: string, normalized: string) => {
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    out.push({ raw, normalized });
  };

  // 1. Exact HH:MM timestamps
  for (const m of joined.matchAll(/\b\d{1,2}:\d{2}\b/g)) {
    add(m[0], m[0]);
  }
  // 2. Unit-bearing readings (temperatures, lengths, seconds, dB, volume, %, minutes)
  for (const m of joined.matchAll(
    /\d+(?:\.\d+)?\s*(?:°C|℃|度|cm|公分|秒|dB|分貝|mL|毫升|mm|毫米|分鐘|%|％)/g
  )) {
    add(m[0], normalizeUnitToken(m[0]));
  }
  // 3. Multi-segment serials / hex UIDs (at least 3 dash-separated segments, ignoring E-01 codes)
  for (const m of joined.matchAll(/\b[A-Za-z0-9]{2,}(?:-[A-Za-z0-9]{2,}){2,}\b/g)) {
    // Skip ISO calendar dates like 2026-12-29
    if (/^\d{4}-\d{2}-\d{2}$/.test(m[0])) continue;
    add(m[0], m[0].toLowerCase());
  }
  // 4. Batch codes like #D-4 or #B-12
  for (const m of joined.matchAll(/#[A-Z]-\d+\b/gi)) {
    add(m[0], m[0].toLowerCase());
  }
  return out;
}

const EVIDENCE_CODE_IN_DIALOGUE_RE = /\b(?:E|F|P|M|N|T|CX)-\d{1,2}[a-c]?\b/;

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

  // 1. LOC_NO_DUPLICATE_VENUE (error) — generalized overlap & room-suffix collision check
  const evIntro = evidenceMap.get('EV-INTRO');
  if (evIntro) {
    const venueMatch = evIntro.description.match(/陳屍於(.+?)(?=，|$)/);
    const fullLoc = (venueMatch?.[1] ?? '').trim();
    const venueName =
      fullLoc.endsWith(caseData.crimeZone) && fullLoc.length > caseData.crimeZone.length
        ? fullLoc.slice(0, fullLoc.length - caseData.crimeZone.length).trim()
        : '';
    if (venueName) {
      if (/[室廳房間]$/.test(venueName) && /[室廳房間艙]$/.test(caseData.crimeZone)) {
        push(
          'LOC_NO_DUPLICATE_VENUE',
          'error',
          `場館「${venueName}」以房室名詞結尾，與「${caseData.crimeZone}」連寫會造成地點層級重疊`,
          'EV-INTRO'
        );
      }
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
    const collapsedLoc = (fullLoc || evIntro.description).replace(/\s+/g, '');
    const dupMatch = collapsedLoc.match(/([\u4e00-\u9fff]{2,4})\1/)?.[0];
    if (dupMatch && dupMatch !== '一一' && dupMatch !== '常常') {
      push('LOC_NO_DUPLICATE_VENUE', 'error', `F-01 含重複詞「${dupMatch}」`, 'EV-INTRO');
    }
  }

  // 2. LOC_INNOCENT_IN_SCENE (error, generated cases only)
  const surfaceInnocentRows = caseData.truth.filter((t) => /^T-INN-\d+$/.test(t.id));
  if (!caseData.isTutorial) {
    const bgPack = BACKGROUND_PACKS[caseData.background];
    const allowedTruthLocs = new Set<string>([
      caseData.secondaryZoneName,
      caseData.crimeZone,
      caseData.alibiZone,
      ...(bgPack?.alibiZones ?? []),
      '消防通道門邊',
      '後勤服務通道消防門',
      '未標示位置',
      '鄰街夜間咖啡小館',
      '即時通訊',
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
      ...(bgPack?.alibiZones ?? []),
    ]);
    for (const row of surfaceInnocentRows) {
      if (!row.location || !allowedInnocentLocs.has(row.location)) {
        push(
          'LOC_INNOCENT_IN_SCENE',
          'error',
          `無辜者表面行蹤地點「${row.location}」不屬於本案場所設定`,
          row.id
        );
      }
    }
  }

  // 3. LOC_CHIP_MATCHES_HOTSPOT (error) — verb-independent structural verification
  const chipEv = evidenceMap.get('EV-CHIP');
  if (chipEv?.hotspotId) {
    const hs = caseData.hotspots.find((h) => h.id === chipEv.hotspotId);
    if (hs) {
      if (!chipEv.description.includes(hs.label)) {
        push(
          'LOC_CHIP_MATCHES_HOTSPOT',
          'error',
          `EV-CHIP (${chipEv.cardStyle ?? 'default'}) 說明未明確標示實際採集熱點「${hs.label}」`,
          'EV-CHIP'
        );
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
      if (
        chipEv.chipView?.capturedPlace &&
        caseData.trickSubtype !== 'clock_tamper' &&
        !chipEv.chipView.capturedPlace.includes(hs.label)
      ) {
        push(
          'LOC_CHIP_MATCHES_HOTSPOT',
          'error',
          `EV-CHIP 檢視卡採集地點「${chipEv.chipView.capturedPlace}」與實際熱點「${hs.label}」不符`,
          'EV-CHIP'
        );
      }
      if (chipEv.cardStyle === 'door_mag') {
        const doorText = `${hs.label} ${hs.observation}`.replace(/(?:未設|無|不具)[^，。；]*/g, '');
        if (!chipEv.title.includes(hs.label) || /讀卡|門禁|電子|密碼|感應門|感應器面板|晶片/.test(doorText)) {
          push(
            'LOC_CHIP_MATCHES_HOTSPOT',
            'error',
            `無讀卡之消防門紀錄放置於不相符的熱點「${hs.label}」：「${hs.observation}」`,
            'EV-CHIP'
          );
        }
      }
      for (const otherHs of caseData.hotspots) {
        if (otherHs.id === hs.id) continue;
        if (hs.label.includes(otherHs.label) || otherHs.label.includes(hs.label)) continue;
        if (
          chipEv.description.includes(otherHs.label) ||
          (sourceMeta && sourceMeta.includes(otherHs.label))
        ) {
          push(
            'LOC_CHIP_MATCHES_HOTSPOT',
            'error',
            `EV-CHIP 描述／來源誤指其他熱點「${otherHs.label}」，與實際熱點「${hs.label}」矛盾`,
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
      /備忘|便條|字條|紙條|紙張|紙頁|紙片|紙團|紙屑|碎紙|廢紙|單據|小票|收據|發票|運單|清單|名單|草稿|信封|文件|列印|手機|電腦|筆電|終端|裝置|平板|相機|名片|日記|紀錄|記錄|合約|帳單|密碼紙|記帳|殘頁|筆記|便箋|膠片|便簽|日誌|報表|手寫|錄音筆|錄音帶|錄音檔|錄音機|文件籃|重物|物件|纖維|污漬|可再細查|細查|露出|夾著|滑落|散落|遺留/
    );
    if (clueMatch) {
      push(
        'HS_EXCLUSION_NO_CLUE_PROMISE',
        'error',
        `排除熱點「${hs.label}」含可能誤導玩家之物件或線索承諾詞彙「${clueMatch[0]}」：「${obs}」`,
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

  // 9b. TIME_CHIP_INNOCENT_AFTER_LEAVE (error) — no innocent appears in EV-CHIP or noise logs after surface departure
  if (!caseData.isTutorial) {
    const surfaceLeaveByInnName = new Map<string, { min: number; time: string }>();
    for (const row of surfaceInnocentRows) {
      const actor = suspectMap.get(row.actorId);
      if (actor && !actor.isKiller) {
        surfaceLeaveByInnName.set(actor.name, { min: row.minutes, time: row.time });
      }
    }
    const framedOwnerName =
      caseData.trickSubtype === 'stolen_card'
        ? caseData.suspects.find((s) => s.revealEvidenceIdOnConfront)?.name
        : undefined;
    const framedSwipeTime = truthById.get('T-FAKE-ALIBI')?.time;
    const checkChipTextTime = (ctx: string, text: string, timeRaw?: string) => {
      for (const [innName, leave] of surfaceLeaveByInnName.entries()) {
        if (!text.includes(innName)) continue;
        const tmMatch = (timeRaw ?? text).match(/(\d{1,2}:\d{2})/);
        if (
          framedOwnerName &&
          innName === framedOwnerName &&
          tmMatch &&
          tmMatch[1] === framedSwipeTime &&
          text.includes(caseData.crimeZone)
        ) {
          continue;
        }
        const parsed = tmMatch ? parseOvernightMin(tmMatch[1]) : null;
        if (parsed !== null && parsed > leave.min) {
          push(
            'TIME_CHIP_INNOCENT_AFTER_LEAVE',
            'error',
            `${ctx} 出現無辜者 ${innName} 於 ${tmMatch![1]} 之紀錄，晚於其離開時間 ${leave.time}`,
            'EV-CHIP'
          );
        }
      }
    };
    if (chipEv) {
      for (const tl of chipEv.timelineEvents ?? []) {
        if (!tl.requiresLab && tl.actor) {
          checkChipTextTime(`EV-CHIP 時間軸(${tl.id})`, `${tl.actor} ${tl.summary}`, tl.time);
        }
      }
      for (const row of chipEv.data.rows ?? []) {
        const joined = row.join(' ');
        checkChipTextTime('EV-CHIP data.rows', joined);
      }
      for (const er of chipEv.labResult?.extraRows ?? []) {
        const joined = [er.colA, er.colB, er.colC, er.colD].filter(Boolean).join(' ');
        checkChipTextTime('EV-CHIP labResult.extraRows', joined);
      }
      for (const sr of chipEv.chipView?.surfaceRows ?? []) {
        checkChipTextTime(
          'EV-CHIP chipView.surfaceRows',
          `${sr.zone} ${sr.subject} ${sr.note ?? ''}`,
          sr.time
        );
      }
      for (const fe of chipEv.chipView?.forensicEventRows ?? []) {
        checkChipTextTime(
          'EV-CHIP chipView.forensicEventRows',
          fe.action,
          fe.serverTime || fe.localTime
        );
      }
      for (const fr of chipEv.chipView?.forensicRows ?? []) {
        checkChipTextTime(
          'EV-CHIP chipView.forensicRows',
          `${fr.label} ${fr.value}`
        );
      }
    }
    for (const ev of caseData.evidence) {
      if (!/^EV-NOISE-\d+$/.test(ev.id)) continue;
      const holder = ev.data.metaFields?.find((m) => m.label === '持有人')?.value ?? '';
      const leave = surfaceLeaveByInnName.get(holder);
      const timeStr = ev.data.rows?.[0]?.[0];
      const parsed = timeStr ? parseOvernightMin(timeStr) : null;
      if (leave && parsed !== null && parsed > leave.min) {
        push(
          'TIME_CHIP_INNOCENT_AFTER_LEAVE',
          'error',
          `雜項收據 ${ev.id} 持有人 ${holder} 紀錄時間 (${timeStr}) 晚於其離開時間 (${leave.time})`,
          ev.id
        );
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
    if (!isExternalVisitor(s.relation, s.roleCategory)) continue;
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

  // 14. TEXT_NO_VICTIM_SELF_REF (error) — catch third-person narrator voice & crime-night leaks in motive docs
  const badMotiveVoiceRe =
    /受害者|對方|積怨甚深|懷恨在心|心存不滿|擔心.*揭穿|擔心.*曝光|反目成仇|昨晚|當晚|已遭正式提出質問/;
  for (const s of caseData.suspects) {
    if (!caseData.isTutorial && badMotiveVoiceRe.test(s.motiveDetail)) {
      push(
        'TEXT_NO_VICTIM_SELF_REF',
        'error',
        `嫌疑人 ${s.name} 動機內文含第三人稱旁白或時序錯置詞語：「${s.motiveDetail}」`,
        s.id
      );
    }
  }
  const motiveDoc = evidenceMap.get('EV-MOTIVE-DOC');
  if (motiveDoc && badMotiveVoiceRe.test((motiveDoc.data.reportBody ?? []).join(' '))) {
    push(
      'TEXT_NO_VICTIM_SELF_REF',
      'error',
      `死者署名之動機備忘 EV-MOTIVE-DOC 含不協調之第三人稱或當晚詞語`,
      'EV-MOTIVE-DOC'
    );
  }
  const decoyMotiveDoc = evidenceMap.get('EV-DECOY-MOTIVE');
  if (decoyMotiveDoc && badMotiveVoiceRe.test((decoyMotiveDoc.data.reportBody ?? []).join(' '))) {
    push(
      'TEXT_NO_VICTIM_SELF_REF',
      'error',
      `嫌疑人署名之投訴函 EV-DECOY-MOTIVE 含不協調之第三人稱或當晚詞語`,
      'EV-DECOY-MOTIVE'
    );
  }

  if (!caseData.isTutorial) {
    for (const doc of [motiveDoc, decoyMotiveDoc]) {
      const owner = doc?.supportsMotiveOf?.[0] ? suspectMap.get(doc.supportsMotiveOf[0]) : undefined;
      if (!doc || !owner) continue;
      const body = (doc.data.reportBody ?? []).join(' ');
      if (!hasMotiveTopic(owner.motiveDetail) || body.includes(owner.motiveDetail)) {
        push(
          'TEXT_NO_VICTIM_SELF_REF',
          'error',
          `${doc.id} 未以書信口吻轉述動機：「${owner.motiveDetail}」`,
          doc.id
        );
      }
    }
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

  // 18. TIME_TIMELINE_DATE_MATCHES_START (error) — every timeline node's dateLabel & sortMinutes match its displayed start time
  const killStartMin = parseOvernightMin(caseData.killTime ?? '');
  const baseCaseDate = caseData.caseDate ?? '';
  const day0Iso =
    baseCaseDate && killStartMin !== null && killStartMin >= 1440
      ? addDaysToIso(baseCaseDate, -1)
      : baseCaseDate;
  const expectedSlashForOvernight = (min: number) =>
    day0Iso ? isoToShortSlash(min >= 1440 ? addDaysToIso(day0Iso, 1) : day0Iso) : '';

  for (const ev of caseData.evidence) {
    for (const evt of ev.timelineEvents ?? []) {
      if (!evt.dateLabel || !/^\d{2}\/\d{2}$/.test(evt.dateLabel)) {
        push(
          'TIME_TIMELINE_DATE_MATCHES_START',
          'error',
          `時間軸節點 ${evt.id} (${ev.id}) 缺少標準 MM/DD 日期標籤：${evt.dateLabel ?? '空'}`,
          evt.id
        );
        continue;
      }
      if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(evt.time)) {
        push(
          'TIME_TIMELINE_DATE_MATCHES_START',
          'error',
          `時間軸節點 ${evt.id} (${ev.id}) time 欄位夾帶完整日期「${evt.time}」，應拆至 dateLabel`,
          evt.id
        );
        continue;
      }
      const tmMatch = evt.time.match(/^(\d{2}:\d{2})(?:–(\d{2}:\d{2}))?$/);
      if (tmMatch) {
        const startMin = parseOvernightMin(tmMatch[1]);
        if (startMin !== null) {
          const summaryDateMatch = evt.summary.match(/(\d{4}-\d{2}-\d{2})/);
          const isExplicitHistoricalDate =
            summaryDateMatch && isoToShortSlash(summaryDateMatch[1]) === evt.dateLabel;
          if (!isExplicitHistoricalDate) {
            const expectedSlash = expectedSlashForOvernight(startMin);
            if (expectedSlash && evt.dateLabel !== expectedSlash) {
              push(
                'TIME_TIMELINE_DATE_MATCHES_START',
                'error',
                `時間軸節點 ${evt.id} (${ev.id}) 顯示開始時間 ${tmMatch[1]} 應屬 ${expectedSlash}，但 dateLabel 標示為 ${evt.dateLabel}`,
                evt.id
              );
            }
            if (Math.abs(evt.sortMinutes - startMin) > 2) {
              push(
                'TIME_TIMELINE_DATE_MATCHES_START',
                'error',
                `時間軸節點 ${evt.id} (${ev.id}) sortMinutes (${evt.sortMinutes}) 與開始時間 ${tmMatch[1]} (${startMin}) 不一致`,
                evt.id
              );
            }
          }
        }
      }
    }
  }

  // 19. LOC_TIMELINE_MATCHES_EVIDENCE (error) — timeline node actor/location must match evidence scope & rows
  if (!caseData.isTutorial) {
    const bgPack = BACKGROUND_PACKS[caseData.background];
    const knownZones = Array.from(
      new Set(
        [
          caseData.crimeZone,
          caseData.alibiZone,
          caseData.secondaryZoneName,
          ...(bgPack?.alibiZones ?? []),
        ].filter(Boolean)
      )
    );
    const matchZone = (txt: string) =>
      knownZones.find((z) => txt === z || txt.startsWith(z)) ??
      knownZones.find((z) => txt.includes(z));

    for (const ev of caseData.evidence) {
      const chipScopeMeta =
        ev.data.metaFields?.find((m) => /^(設備範圍|設備位置)$/.test(m.label))?.value ?? '';
      const rowsText = (ev.data.rows ?? []).map((r) => r.join(' ')).join(' ');
      const zonesInRows = knownZones.filter((z) => rowsText.includes(z));

      for (const evt of ev.timelineEvents ?? []) {
        const locZone = matchZone(evt.location);
        const actorZone = matchZone(evt.actor);
        if (locZone && actorZone && locZone !== actorZone) {
          push(
            'LOC_TIMELINE_MATCHES_EVIDENCE',
            'error',
            `時間軸節點 ${evt.id} (${ev.id}) 主體「${evt.actor}」與地點「${evt.location}」跨區衝突`,
            evt.id
          );
        }
        if (
          ev.id === 'EV-CHIP' &&
          evt.layer !== 'revised' &&
          !evt.requiresLab &&
          locZone &&
          zonesInRows.length > 0 &&
          !zonesInRows.includes(locZone) &&
          (!chipScopeMeta || !chipScopeMeta.includes(locZone))
        ) {
          push(
            'LOC_TIMELINE_MATCHES_EVIDENCE',
            'error',
            `EV-CHIP 表面時間軸節點 ${evt.id} 地點「${evt.location}」與證物表／設備範圍（${zonesInRows.join('、')}）不符`,
            evt.id
          );
        }
      }
    }
  }

  // 20. TEXT_WITNESS_NO_PRECONFRONT_SPOILER (error) — dynamically verify -WIT does not leak distinctive M-01 / EV-CHIP tokens or contradict updatedAlibiLine
  if (witness) {
    const witCardId = caseData.isTutorial ? 'EV-T-WITNESS-WIT' : 'EV-T-INN-0-WIT';
    const witCard = evidenceMap.get(witCardId);
    const witQuote = witCard?.data.quote ?? '';
    const witQuoteNormalized = normalizeUnitToken(witQuote);
    const revealEv = witness.revealEvidenceIdOnConfront
      ? evidenceMap.get(witness.revealEvidenceIdOnConfront)
      : undefined;
    const chipEv = evidenceMap.get('EV-CHIP');
    const spoilerTokens = [
      ...extractDistinctiveEvidenceTokens(revealEv),
      ...extractDistinctiveEvidenceTokens(chipEv),
    ];
    const leaked = new Set<string>();
    for (const tok of spoilerTokens) {
      if (witQuoteNormalized.includes(tok.normalized)) {
        leaked.add(tok.raw);
      }
    }
    if (leaked.size > 0) {
      push(
        'TEXT_WITNESS_NO_PRECONFRONT_SPOILER',
        'error',
        `證人未對質口供 ${witCardId} 提前洩漏 M-01／EV-CHIP 關鍵時間、讀數或序號：${Array.from(leaked).join('、')}`,
        witCardId
      );
    }
    if (caseData.trickSubtype === 'clock_tamper' && /快過|慢過|有啲出入|偏快|偏慢|校快|校慢/.test(witQuote)) {
      push(
        'TEXT_WITNESS_NO_PRECONFRONT_SPOILER',
        'error',
        `改時鐘手法證人未對質口供 ${witCardId} 提示過於直接：「${witQuote.slice(0, 40)}」`,
        witCardId
      );
    }
    if (caseData.trickSubtype === 'recycled_receipt' && /同平時.*唔同|唔似平時/.test(witQuote)) {
      push(
        'TEXT_WITNESS_NO_PRECONFRONT_SPOILER',
        'error',
        `舊收據手法證人未對質口供 ${witCardId} 與對質後常規菜單說法前後矛盾：「${witQuote.slice(0, 40)}」`,
        witCardId
      );
    }
    if (/之前怕多事冇主動講|頭先唔敢講|之前冇講/.test(witness.updatedAlibiLine)) {
      const shared = findSharedCjkToken(witQuote, witness.updatedAlibiLine);
      if (shared && shared.length >= 4) {
        push(
          'TEXT_WITNESS_NO_PRECONFRONT_SPOILER',
          'error',
          `證人對質後台詞聲稱「之前沒講」，卻重複未對質口供已說過之「${shared}」`,
          witness.id
        );
      }
    }
  }

  // 21. CONTRADICTION_REASON_LOGICAL (error) — verify acceptedReasons against centralized TRICK_CONTRADICTION_REASONS table
  const validReasons = new Set(['spacetime', 'physical', 'cognition']);
  const trickSpec = !caseData.isTutorial
    ? TRICK_CONTRADICTION_REASONS[caseData.trickSubtype]
    : undefined;
  for (const cp of caseData.contradictionPairs) {
    const accepted =
      cp.acceptedReasons && cp.acceptedReasons.length > 0
        ? cp.acceptedReasons
        : [cp.correctReason];
    if (!accepted.includes(cp.correctReason) || accepted.some((r) => !validReasons.has(r))) {
      push(
        'CONTRADICTION_REASON_LOGICAL',
        'error',
        `矛盾組合 ${cp.id} 之 acceptedReasons 設定無效或遺漏主類型 ${cp.correctReason}`,
        cp.id
      );
    }
    if (trickSpec && (cp.id === 'CP-1' || cp.id === 'CP-2')) {
      const expected = cp.id === 'CP-1' ? trickSpec.cp1 : trickSpec.cp2;
      const actualSet = [...new Set(accepted)].sort().join(',');
      const expectedSet = [...new Set(expected.acceptedReasons)].sort().join(',');
      if (cp.correctReason !== expected.correctReason || actualSet !== expectedSet) {
        push(
          'CONTRADICTION_REASON_LOGICAL',
          'error',
          `矛盾組合 ${cp.id}（${caseData.trickSubtype}）類型設定 ${cp.correctReason}/[${actualSet}] 與集中審核表 ${expected.correctReason}/[${expectedSet}] 不一致`,
          cp.id
        );
      }
    }
    const text = `${cp.title} ${cp.clashLine} ${cp.detailLine}`;
    if (
      /死亡窗口.*前移|窗口前移|時間偏移|早於宣稱|跨區.*不可能|步行耗時|僅需.*分鐘/.test(text) &&
      !accepted.includes('spacetime')
    ) {
      push(
        'CONTRADICTION_REASON_LOGICAL',
        'error',
        `矛盾組合 ${cp.id} 內容明確涉及時序／窗口偏移，但未容許選取 spacetime（時空矛盾）`,
        cp.id
      );
    }
  }

  // 22. TEXT_NO_EVIDENCE_CODES_IN_DIALOGUE (error) — suspects must never utter internal detective evidence codes
  const checkDialogueForCode = (text: string | undefined, entityId: string, label: string) => {
    if (!text) return;
    const match = text.match(EVIDENCE_CODE_IN_DIALOGUE_RE);
    if (match) {
      push(
        'TEXT_NO_EVIDENCE_CODES_IN_DIALOGUE',
        'error',
        `${label} 含偵探內部證物編號「${match[0]}」：「${text.slice(0, 48)}」`,
        entityId
      );
    }
  };
  for (const ev of caseData.evidence) {
    if (ev.type === 'testimony') {
      checkDialogueForCode(ev.data.quote, ev.id, `口供證物 ${ev.id}`);
    }
  }
  for (const s of caseData.suspects) {
    checkDialogueForCode(s.updatedAlibiLine, s.id, `${s.name} updatedAlibiLine`);
    checkDialogueForCode(s.motiveSpokenHint, s.id, `${s.name} motiveSpokenHint`);
    checkDialogueForCode(s.motiveGossipLine, s.id, `${s.name} motiveGossipLine`);
    for (const t of s.topics) {
      checkDialogueForCode(t.replyLine, t.id, `${s.name} 問話 ${t.id}`);
    }
    checkDialogueForCode(s.confrontReactions.onContradiction.line, s.id, `${s.name} onContradiction`);
    checkDialogueForCode(s.confrontReactions.onKeyEvidence.line, s.id, `${s.name} onKeyEvidence`);
    checkDialogueForCode(s.confrontReactions.onRedHerring.line, s.id, `${s.name} onRedHerring`);
    checkDialogueForCode(s.confrontReactions.onIrrelevant.line, s.id, `${s.name} onIrrelevant`);
    for (const [evId, reaction] of Object.entries(s.confrontReactionsByEvidenceId ?? {})) {
      checkDialogueForCode(reaction.line, s.id, `${s.name} 對質反應 ${evId}`);
      checkDialogueForCode(reaction.matchedLine, s.id, `${s.name} 對質反應(已比對) ${evId}`);
    }
  }
  for (let i = 0; i < ALL_SHARED_SUSPECT_DIALOGUE_LINES.length; i++) {
    checkDialogueForCode(
      ALL_SHARED_SUSPECT_DIALOGUE_LINES[i],
      `SHARED_DIALOGUE_${i}`,
      `共用疑犯對白[${i}]`
    );
  }

  // 23. RH_ROLE_CATEGORY_MATCH (error) — every suspect has explicit roleCategory & every red herring matches its owner's roleCategory
  for (const s of caseData.suspects) {
    if (!s.roleCategory) {
      push(
        'RH_ROLE_CATEGORY_MATCH',
        'error',
        `角色 ${s.name}（${s.role}）缺少明確的 roleCategory 欄位`,
        s.id
      );
    }
  }
  for (const ev of caseData.evidence) {
    if (ev.role !== 'red_herring' || ev.isDecoyWeapon) continue;
    const ownerId = ev.mentionedSuspectIds?.[0];
    if (!ownerId) continue;
    const owner = caseData.suspects.find((s) => s.id === ownerId);
    if (!owner || !owner.roleCategory) continue;
    if (
      ev.allowedRoleCategories &&
      ev.allowedRoleCategories.length > 0 &&
      !ev.allowedRoleCategories.includes(owner.roleCategory)
    ) {
      push(
        'RH_ROLE_CATEGORY_MATCH',
        'error',
        `私事證物「${ev.title}」(${ev.id}) 分配予 ${owner.name}（${owner.role}，${owner.roleCategory}），但模板僅適用於 [${ev.allowedRoleCategories.join(', ')}]`,
        ev.id
      );
    }
  }

  // 24. FACTSHEET_TIMELINE_SYNC (error) — timeline killer alibi & mechanism rows must stay locked to CaseFactSheet
  if (caseData.factSheet) {
    const fs = caseData.factSheet;
    const killerAlibiTl = caseData.evidence
      .flatMap((e) => e.timelineEvents ?? [])
      .find((t) => t.id === 'TL-KILLER-ALIBI' || t.id === 'TL-TR-K-ALIBI');
    if (killerAlibiTl) {
      if (killerAlibiTl.location !== fs.trick.killerAlibiTimelineLocation) {
        push(
          'FACTSHEET_TIMELINE_SYNC',
          'error',
          `時間軸 ${killerAlibiTl.id} 地點「${killerAlibiTl.location}」與事實表「${fs.trick.killerAlibiTimelineLocation}」不一致`,
          killerAlibiTl.id
        );
      }
      if (killerAlibiTl.supersededByEvidenceId) {
        push(
          'FACTSHEET_TIMELINE_SYNC',
          'error',
          `口供時間軸 ${killerAlibiTl.id} 不應只因化驗 ${killerAlibiTl.supersededByEvidenceId} 就標為已修正，須透過矛盾卡推翻`,
          killerAlibiTl.id
        );
      }
      const actualCx = [...(killerAlibiTl.supersededByContradictionIds ?? [])].sort().join(',');
      const expectedCx = [...fs.trick.timelineSupersededByContradictionIds].sort().join(',');
      if (actualCx !== expectedCx) {
        push(
          'FACTSHEET_TIMELINE_SYNC',
          'error',
          `口供時間軸 ${killerAlibiTl.id} supersededByContradictionIds [${actualCx}] 與事實表 [${expectedCx}] 不符`,
          killerAlibiTl.id
        );
      }
    }
    const mechRow = truthById.get(fs.trick.mechanismTruthId);
    if (mechRow && mechRow.location !== fs.trick.mechanismLocation) {
      push(
        'FACTSHEET_TIMELINE_SYNC',
        'error',
        `手法真相列 ${mechRow.id} 地點「${mechRow.location}」與事實表「${fs.trick.mechanismLocation}」不一致`,
        mechRow.id
      );
    }
  }

  // 25. FACTSHEET_LEDGER_KIND_EXPLICIT (error) — paper red-herring memos must carry explicit ledgerKind matching their presentation
  if (caseData.factSheet) {
    const fsEvidence = caseData.factSheet.evidence;
    for (const ev of caseData.evidence) {
      if (!ev.id.startsWith('EV-RH-') || ev.placementCategory !== 'paper_doc') continue;
      const fsKind = fsEvidence[ev.id]?.ledgerKind;
      if (!ev.ledgerKind || ev.ledgerKind !== fsKind) {
        push(
          'FACTSHEET_LEDGER_KIND_EXPLICIT',
          'error',
          `紙本私事證物 ${ev.id}「${ev.title}」缺少或不同步於事實表之 ledgerKind（ev=${ev.ledgerKind ?? '空'} / fs=${fsKind ?? '空'}）`,
          ev.id
        );
        continue;
      }
      const logCaption =
        ev.paperView?.logTable?.caption ??
        ev.data.metaFields?.find((m) => m.label === '簿冊類別')?.value ??
        '';
      if (ev.ledgerKind === 'personal_note' && (ev.data.rows?.length || ev.paperView?.logTable)) {
        push(
          'FACTSHEET_LEDGER_KIND_EXPLICIT',
          'error',
          `個人便條 ${ev.id}「${ev.title}」標記為 personal_note，不應顯示為登記簿表格`,
          ev.id
        );
      }
      if (ev.ledgerKind === 'wine_stock' && logCaption !== '酒水庫存盤點登記簿') {
        push(
          'FACTSHEET_LEDGER_KIND_EXPLICIT',
          'error',
          `酒水盤點證物 ${ev.id} 標題欄位「${logCaption}」應為「酒水庫存盤點登記簿」`,
          ev.id
        );
      }
      if (ev.ledgerKind === 'wine_stock' && ev.title !== '酒水庫存盤點登記簿') {
        push(
          'FACTSHEET_LEDGER_KIND_EXPLICIT',
          'error',
          `酒水盤點證物 ${ev.id} 卡片標題「${ev.title}」應為「酒水庫存盤點登記簿」`,
          ev.id
        );
      }
      if (ev.ledgerKind === 'equipment_stock' && logCaption === '酒水庫存盤點登記簿') {
        push(
          'FACTSHEET_LEDGER_KIND_EXPLICIT',
          'error',
          `一般器材／物品備忘 ${ev.id}「${ev.title}」誤用「酒水庫存盤點登記簿」`,
          ev.id
        );
      }
    }
  }

  // 26. FACTSHEET_SCENE_LEAK_GUARD (error) — non-floor scenes must not leak hardcoded floor wording
  if (caseData.factSheet && caseData.factSheet.scene.areaLabel !== '成層樓') {
    const floorLeakRe = /成層樓|樓層打卡機|本樓層|樓層/;
    const checkFloorLeak = (ctx: string, text: string | undefined, entityId: string) => {
      if (!text) return;
      const m = text.match(floorLeakRe);
      if (m) {
        push(
          'FACTSHEET_SCENE_LEAK_GUARD',
          'error',
          `非樓層場景（${caseData.factSheet!.scene.backgroundId}）${ctx} 殘留寫死詞彙「${m[0]}」：「${text.slice(0, 48)}」`,
          entityId
        );
      }
    };
    const chip = evidenceMap.get('EV-CHIP');
    if (chip) {
      checkFloorLeak('EV-CHIP 標題', chip.title, 'EV-CHIP');
      checkFloorLeak('EV-CHIP 副標', chip.subtitle, 'EV-CHIP');
      checkFloorLeak('EV-CHIP 描述', chip.description, 'EV-CHIP');
      for (const mf of chip.data.metaFields ?? []) {
        checkFloorLeak(`EV-CHIP meta(${mf.label})`, mf.value, 'EV-CHIP');
      }
    }
    const motiveDocEv = evidenceMap.get('EV-MOTIVE-DOC');
    if (motiveDocEv?.paperView) {
      for (const note of motiveDocEv.paperView.forensicNotes ?? []) {
        checkFloorLeak('EV-MOTIVE-DOC 鑑識註記', note, 'EV-MOTIVE-DOC');
      }
    }
    for (const topic of caseData.policeCallTopics) {
      checkFloorLeak(`警方來電 ${topic.id}`, topic.answerLine, topic.id);
    }
    const dummySession = {
      askedTopicsBySuspect: {},
      analyzedEvidenceIds: [],
      collectedEvidenceIds: [],
      updatedSuspectIds: [],
    } as unknown as ActiveSession;
    for (const s of caseData.suspects) {
      checkFloorLeak(`${s.name} updatedAlibiLine`, s.updatedAlibiLine, s.id);
      checkFloorLeak(`${s.name} onKeyEvidence`, s.confrontReactions.onKeyEvidence?.line, s.id);
      for (const tp of buildCategorizedTopics(caseData, s, dummySession)) {
        checkFloorLeak(`${s.name} 問話 ${tp.id}`, tp.replyLine, tp.id);
      }
    }
  }

  // 27. FACTSHEET_WEAPON_NEUTRAL_PRELAB (error) — weapon pre-lab text must be strictly neutral and sample labels synced
  const expectedPreLabLine = '物件表面留有深色痕跡與潛伏指紋，須送交化驗所確認成分與接觸者樣本是否吻合。';
  for (const ev of caseData.evidence) {
    const isWeaponEv =
      ev.placementCategory === 'weapon' || ev.id === 'EV-WEAPON' || ev.id.startsWith('EV-DECOY-WEAPON');
    if (!isWeaponEv) continue;
    const body = ev.data.reportBody ?? [];
    if (body.length !== 1 || body[0] !== expectedPreLabLine) {
      push(
        'FACTSHEET_WEAPON_NEUTRAL_PRELAB',
        'error',
        `兇器類證物 ${ev.id} 化驗前 reportBody 未維持統一中性單句格式`,
        ev.id
      );
    }
    if (ev.hotspotStyle === 'weapon_sharp' && /重量/.test(ev.description)) {
      push(
        'FACTSHEET_WEAPON_NEUTRAL_PRELAB',
        'error',
        `銳器類證物 ${ev.id} 化驗前描述不應包含「重量」字樣`,
        ev.id
      );
    }
    const samples = ev.samples ?? [];
    const labels = ev.sampleLabels ?? [];
    for (let i = 0; i < samples.length; i++) {
      const smp = samples[i];
      if (/施力/.test(smp.locationDesc)) {
        push(
          'FACTSHEET_WEAPON_NEUTRAL_PRELAB',
          'error',
          `樣本 ${smp.id} (${ev.id}) locationDesc 含劇透詞「施力」：「${smp.locationDesc}」`,
          smp.id
        );
      }
      if (labels[i] && !labels[i].includes(smp.locationDesc)) {
        push(
          'FACTSHEET_WEAPON_NEUTRAL_PRELAB',
          'error',
          `樣本 ${smp.id} (${ev.id}) sampleLabels「${labels[i]}」與 samples.locationDesc「${smp.locationDesc}」不一致`,
          smp.id
        );
      }
    }
    for (const lbl of labels) {
      if (/施力/.test(lbl)) {
        push(
          'FACTSHEET_WEAPON_NEUTRAL_PRELAB',
          'error',
          `兇器 ${ev.id} sampleLabels 含劇透詞「施力」：「${lbl}」`,
          ev.id
        );
      }
    }
    if (!caseData.isTutorial) {
      if (samples.length !== 3 || labels.length !== 3) {
        push(
          'FACTSHEET_WEAPON_NEUTRAL_PRELAB',
          'error',
          `兇器類證物 ${ev.id} 樣本數應為 3 組，目前 samples=${samples.length} labels=${labels.length}`,
          ev.id
        );
      }
      if (ev.labResult?.normalLabel === '樣本數量' && ev.labResult.normalValue !== '3 組待比對') {
        push(
          'FACTSHEET_WEAPON_NEUTRAL_PRELAB',
          'error',
          `兇器類證物 ${ev.id} 化驗樣本數量應為「3 組待比對」，目前為「${ev.labResult.normalValue}」`,
          ev.id
        );
      }
    }
  }

  // 29. EVIDENCE_EMAIL_AND_WINE_COPY (error) — email headers, addressed bodies, and wine ledger wording
  for (const ev of caseData.evidence) {
    const fields = ev.data.metaFields ?? [];
    const isEmail =
      ev.placementCategory === 'digital_item' &&
      fields.some((m) => m.label === '寄件人' || m.label === '發件帳號' || m.label === '收件人');
    if (isEmail) {
      const labels = fields.map((m) => m.label);
      if (labels[0] !== '收件人' || labels[1] !== '寄件人' || labels[2] !== '主旨' || labels[3] !== '日期') {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `電郵證物 ${ev.id} 欄位次序應為收件人、寄件人、主旨、日期，目前為 [${labels.join('、')}]`,
          ev.id
        );
      }
      const recipient = fields.find((m) => m.label === '收件人')?.value ?? '';
      const sender = fields.find((m) => m.label === '寄件人')?.value ?? '';
      const body = ev.data.reportBody ?? [];
      const opening = body[0] ?? '';
      if (!recipient || recipient === '收件人') {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `電郵證物 ${ev.id} 缺少有效收件人`,
          ev.id
        );
      }
      if (!sender) {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `電郵證物 ${ev.id} 缺少寄件人姓名`,
          ev.id
        );
      }
      if (!opening || /^您好：?$/.test(opening.trim()) || opening.trim() === '您好：') {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `電郵證物 ${ev.id} 正文開頭必須稱呼收件人，不可只寫「您好：」`,
          ev.id
        );
      }
      if (opening && recipient) {
        const addressed =
          opening.includes(recipient) ||
          (recipient === '地產代理' && opening.includes('地產代理'));
        if (!addressed) {
          push(
            'EVIDENCE_EMAIL_AND_WINE_COPY',
            'error',
            `電郵證物 ${ev.id} 開頭「${opening}」未稱呼收件人「${recipient}」`,
            ev.id
          );
        }
      }
      const joined = body.join('\n');
      const outsiderRecipient = !/人事部|直屬主管|同事/.test(recipient);
      if (outsiderRecipient && /工作分工及安排上屢有意見分歧/.test(joined)) {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `電郵證物 ${ev.id} 收件人「${recipient}」並非同事，正文不應寫入工作摩擦`,
          ev.id
        );
      }
      if (/租鋪|租約|地產代理/.test(`${ev.title}${recipient}${joined}`) && /工作分工|意見分歧|難以繼續配合/.test(joined)) {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `租鋪電郵 ${ev.id} 不應提及與其他嫌疑人的職場衝突`,
          ev.id
        );
      }
    }

    if (ev.ledgerKind === 'wine_stock') {
      const headers = ev.data.headers ?? ev.paperView?.logTable?.headers ?? [];
      const expected = ['時間', '品項', '應存', '實存', '開瓶／簽單', '盤點備註'];
      if (headers.join('|') !== expected.join('|')) {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `酒水盤點 ${ev.id} 欄位應為 ${expected.join('、')}，目前為 ${headers.join('、')}`,
          ev.id
        );
      }
      const rows = ev.data.rows ?? [];
      const shortage = rows.find((r) => r[2] === '4' && r[3] === '3') ?? rows[rows.length - 1];
      if (!shortage || shortage[5] !== '數量不符，待覆核') {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `酒水盤點 ${ev.id} 缺口列備註應只寫「數量不符，待覆核」`,
          ev.id
        );
      }
      const noteText = `${(ev.data.reportBody ?? []).join('\n')}\n${ev.paperView?.logTable?.footnote ?? ''}\n${rows.map((r) => r.join(' ')).join('\n')}`;
      if (/鑰匙領用|手寫欄|備用匙|當班經手/.test(noteText)) {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `酒水盤點 ${ev.id} 仍出現鑰匙領用或手寫欄點名`,
          ev.id
        );
      }
      if (!/當班盤點發現數量不符/.test(noteText)) {
        push(
          'EVIDENCE_EMAIL_AND_WINE_COPY',
          'error',
          `酒水盤點 ${ev.id} 交更備註應寫當班盤點發現數量不符`,
          ev.id
        );
      }
    }
  }

  // 28. PROXY_CCTV_REALISM (error) — no exact/narrow cm heights or sci-fi headcount readings in proxy_checkin CCTV copy
  if (caseData.trickSubtype === 'proxy_checkin' && !caseData.isTutorial) {
    const killerH = killer?.heightCm ?? 0;
    const witH = witness?.heightCm ?? 0;
    if (killer && witness && Math.abs(killerH - witH) < 8) {
      push(
        'PROXY_CCTV_REALISM',
        'error',
        `proxy_checkin 兇手（${killerH}cm）與代刷者（${witH}cm）身高差距不足 8 cm，相對身形參照缺乏辨識度`,
        witness.id
      );
    }
    if (killer && witness) {
      const matching = caseData.suspects.filter(
        (s) =>
          !s.isKiller &&
          killerH - (s.heightCm ?? 0) >= 8 &&
          s.handedness === witness.handedness
      );
      if (matching.length < 2) {
        push(
          'PROXY_CCTV_REALISM',
          'error',
          `proxy_checkin 符合「偏矮且與代刷者同一慣用手」的嫌疑人只有 ${matching.length} 名，監控特徵會直接指向一人`,
          witness.id
        );
      }
    }
    const exactCmRe = /\d{3}\s*(?:[-–~]\s*\d{3}\s*)?cm|實測人數|實測\s*1\s*人/i;
    const checkProxyText = (ctx: string, text: string | undefined, entityId: string) => {
      if (!text) return;
      const m = text.match(exactCmRe);
      if (m) {
        push(
          'PROXY_CCTV_REALISM',
          'error',
          `proxy_checkin ${ctx} 不應出現不寫實精確身高／人數讀數「${m[0]}」：「${text.slice(0, 60)}」`,
          entityId
        );
      }
    };
    const chip = evidenceMap.get('EV-CHIP');
    if (chip) {
      checkProxyText('EV-CHIP 描述', chip.description, 'EV-CHIP');
      for (const tl of chip.timelineEvents ?? []) {
        checkProxyText(`EV-CHIP 時間軸(${tl.id})`, tl.summary, 'EV-CHIP');
      }
      checkProxyText('EV-CHIP labResult.summary', chip.labResult?.summary, 'EV-CHIP');
      for (const h of chip.labResult?.headers ?? []) {
        checkProxyText('EV-CHIP labResult.header', h, 'EV-CHIP');
      }
      for (const r of chip.labResult?.extraRows ?? []) {
        checkProxyText('EV-CHIP labResult.extraRow', `${r.colA} ${r.colB} ${r.colC ?? ''} ${r.colD ?? ''}`, 'EV-CHIP');
      }
      checkProxyText('EV-CHIP chipView.surfaceHint', chip.chipView?.surfaceHint, 'EV-CHIP');
      checkProxyText('EV-CHIP chipView.forensicConclusion', chip.chipView?.forensicConclusion, 'EV-CHIP');
      for (const fr of chip.chipView?.forensicRows ?? []) {
        checkProxyText(`EV-CHIP chipView(${fr.label})`, `${fr.label} ${fr.value}`, 'EV-CHIP');
      }
    }
    const cp1 = caseData.contradictionPairs.find((p) => p.id === 'CP-1');
    if (cp1) {
      checkProxyText('CP-1', `${cp1.title} ${cp1.clashLine} ${cp1.detailLine}`, 'CP-1');
    }
    if (witness) {
      const dummySession = {
        askedTopicsBySuspect: {},
        analyzedEvidenceIds: ['EV-CHIP'],
        collectedEvidenceIds: ['EV-CHIP'],
        updatedSuspectIds: [],
      } as unknown as ActiveSession;
      for (const tp of buildCategorizedTopics(caseData, witness, dummySession)) {
        if (tp.id === 'tgt_spacetime_chip') {
          checkProxyText(`${witness.name} targeted 問話`, `${tp.questionLine} ${tp.replyLine}`, witness.id);
        }
      }
      checkProxyText(
        `${witness.name} chip 對質回覆`,
        witness.confrontReactionsByEvidenceId?.['EV-CHIP']?.line,
        witness.id
      );
    }
  }

  // 29. STOLEN_CARD_INVARIANTS (error) — Option A constraints, genuine UID, multi-suspect pre-crime log, no POV collision
  if (caseData.trickSubtype === 'stolen_card') {
    const fakeRow = truthById.get('T-FAKE-ALIBI');
    if (fakeRow && fakeRow.location !== caseData.crimeZone) {
      push(
        'STOLEN_CARD_INVARIANTS',
        'error',
        `stolen_card 的 T-FAKE-ALIBI 地點應為案發區「${caseData.crimeZone}」，目前為「${fakeRow.location}」`,
        'T-FAKE-ALIBI'
      );
    }
    if (
      caseData.factSheet &&
      caseData.factSheet.trick.killerAlibiTimelineLocation === caseData.alibiZone &&
      caseData.alibiZone !== caseData.crimeZone
    ) {
      push(
        'STOLEN_CARD_INVARIANTS',
        'error',
        `stolen_card 不應寫死兇手主張身處 alibiZone「${caseData.alibiZone}」`,
        'factSheet.trick'
      );
    }
    const chip = evidenceMap.get('EV-CHIP');
    const labText = `${chip?.labResult?.summary ?? ''} ${(chip?.labResult?.extraRows ?? []).map((r) => `${r.colA} ${r.colD ?? ''}`).join(' ')}`;
    if (!/正本/.test(labText) || !/未經複製|正本吻合/.test(labText)) {
      push(
        'STOLEN_CARD_INVARIANTS',
        'error',
        'stolen_card 的 EV-CHIP 化驗結果必須明確確認卡片為未經複製之正本卡（區別複製卡手法）',
        'EV-CHIP'
      );
    }
    const preCrimeRows = (chip?.labResult?.extraRows ?? []).filter(
      (r) => r.colA.includes(caseData.secondaryZoneName) && /案發前/.test(r.colA)
    );
    const preCrimeNames = new Set(preCrimeRows.map((r) => r.colC));
    if (preCrimeNames.size < 3 || (killer && !preCrimeNames.has(killer.name)) || (witness && !preCrimeNames.has(witness.name))) {
      push(
        'STOLEN_CARD_INVARIANTS',
        'error',
        `stolen_card 的 ${caseData.secondaryZoneName} 案發前出入紀錄須含至少 3 名關係人（包括兇手、卡主及另一無辜者），目前僅有 ${preCrimeNames.size} 人`,
        'EV-CHIP'
      );
    }
    // (f) Pre-crime secondary-zone timeline entries must require lab analysis before appearing on timeline
    for (const tl of chip?.timelineEvents ?? []) {
      if ((tl.id.startsWith('TL-CHIP-PRE-') || (tl.location === caseData.secondaryZoneName && tl.kind === 'record')) && !tl.requiresLab) {
        push(
          'STOLEN_CARD_INVARIANTS',
          'error',
          `stolen_card 的副區案發前時間軸紀錄「${tl.id}」未標記 requiresLab: true，會於未化驗前提前洩漏進出名單`,
          tl.id
        );
      }
    }
    // (g) chipView.forensicRows must explicitly list all pre-crime names and timestamps (not just a count summary)
    const chipForensicText = (chip?.chipView?.forensicRows ?? [])
      .map((r) => `${r.label} ${r.value}`)
      .join(' ');
    for (const pr of preCrimeRows) {
      if (!pr.colC || !chipForensicText.includes(pr.colC) || !chipForensicText.includes(pr.colB)) {
        push(
          'STOLEN_CARD_INVARIANTS',
          'error',
          `stolen_card 的 chipView.forensicRows 遺漏案發前進出者「${pr.colC}（${pr.colB}）」姓名或時間`,
          'EV-CHIP'
        );
      }
    }
    const preTls = (chip?.timelineEvents ?? []).filter((tl) => tl.id.startsWith('TL-CHIP-PRE-'));
    const witPre = witness ? preTls.find((tl) => tl.actor === witness.name) : undefined;
    const killerPre = killer ? preTls.find((tl) => tl.actor === killer.name) : undefined;
    if (witPre && killerPre && killerPre.sortMinutes <= witPre.sortMinutes) {
      push(
        'STOLEN_CARD_INVARIANTS',
        'error',
        `stolen_card 兇手進出副區時間必須晚於卡主，目前兇手 ${killerPre.time}、卡主 ${witPre.time}`,
        'EV-CHIP'
      );
    }
    const killerAlibiQuote = evidenceMap.get('EV-T-KILLER')?.data.quote ?? '';
    if (killer && (!killerAlibiQuote.includes('冇去過') || !killerAlibiQuote.includes(caseData.secondaryZoneName))) {
      push(
        'STOLEN_CARD_INVARIANTS',
        'error',
        `stolen_card 兇手行蹤口供必須明確否認案發前到過副區「${caseData.secondaryZoneName}」`,
        'EV-T-KILLER'
      );
    }
    const cp1 = caseData.contradictionPairs.find((p) => p.id === 'CP-1');
    if (killer && cp1 && (!cp1.clashLine.includes(killer.name) || !cp1.clashLine.includes(caseData.secondaryZoneName))) {
      push(
        'STOLEN_CARD_INVARIANTS',
        'error',
        'stolen_card 的 CP-1 必須用兇手自己的副區進出紀錄，對上其否認到過該區的口供',
        'CP-1'
      );
    }
    if (witness) {
      // (h) Pre-confrontation alibi must not prematurely hint that the card is missing
      const witAlibiCard = evidenceMap.get('EV-T-INN-0');
      const witAlibiQuote = witAlibiCard?.data.quote ?? '';
      if (/唔記得.*(?:放低|張卡)|放低喺邊|唔見咗|唔見.*卡/.test(witAlibiQuote)) {
        push(
          'STOLEN_CARD_INVARIANTS',
          'error',
          `stolen_card 卡主未對質前行蹤口供過早提示門禁卡失蹤：「${witAlibiQuote.slice(0, 60)}」`,
          'EV-T-INN-0'
        );
      }
      const witCard = evidenceMap.get('EV-T-INN-0-WIT');
      const witQuote = witCard?.data.quote ?? '';
      if (witQuote.includes(caseData.crimeZone) || witQuote.includes(caseData.killTime)) {
        push(
          'STOLEN_CARD_INVARIANTS',
          'error',
          `stolen_card 卡主證人未對質前證詞不得目擊案發區「${caseData.crimeZone}」或案發時間「${caseData.killTime}」（POV 衝突）`,
          'EV-T-INN-0-WIT'
        );
      }
      const m01 = evidenceMap.get('EV-W-REVEAL');
      const m01Loc = m01?.timelineEvents?.[0]?.location ?? '';
      if (!m01Loc || m01Loc.includes(caseData.crimeZone)) {
        push(
          'STOLEN_CARD_INVARIANTS',
          'error',
          `stolen_card 的 M-01 必須證明卡主當時身處案發區外，目前地點為「${m01Loc}」`,
          'EV-W-REVEAL'
        );
      }
    }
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
