import { ConflictReason, TrickSubtype } from '../types/game';

/**
 * Shared spoken responses used during suspect confrontation when presenting
 * evidence that mentions the suspect's name or an unrelated contradiction card.
 * Keeping these inside src/engine/ lets narrativeLinter inspect them directly
 * so internal evidence codes can never slip back into suspect dialogue.
 */
export const KILLER_MENTIONED_REPLY =
  '「呢份嘢提過我個名又點？唔好單靠片面提及就亂扣帽子。」';

export const INNOCENT_MENTIONED_REPLY =
  '「呢份嘢確實有提到我，但佢同當晚命案無關，我手頭亦冇其他物證可以交俾你。」';

export const UNRELATED_CONTRADICTION_REPLY =
  '「呢份矛盾發現針對嘅唔係我嘅陳述，我都係第一次睇到，幫唔到你交代其他細節。」';

export const WITNESS_UNANALYZED_CHIP_REPLY =
  '「你拎住呢件嘢問我，我都唔知入面記低咗啲咩，不如你先攞去化驗所查清楚啲底層紀錄再問我。」';

export const WITNESS_RED_HERRING_HINT_SUFFIX =
  '不過……嗰晚其實我仲有啲事未講得出口，暫時唔方便再講。';

export const TUTORIAL_WITNESS_RED_HERRING_HINT_SUFFIX =
  '不過……嗰晚我喺走廊仲有少少事未講得出口。';

export function buildMentionedSuspectReply(isKiller: boolean): string {
  return isKiller ? KILLER_MENTIONED_REPLY : INNOCENT_MENTIONED_REPLY;
}

export function appendRedHerringHint(admitLine: string): string {
  const trimmed = admitLine.trim();
  if (!trimmed) return `「${WITNESS_RED_HERRING_HINT_SUFFIX}」`;
  if (trimmed.endsWith('」')) {
    const inner = trimmed.slice(0, -1).trim();
    const joiner = /[。！？]$/.test(inner) ? '' : '。';
    return `${inner}${joiner}${WITNESS_RED_HERRING_HINT_SUFFIX}」`;
  }
  const joiner = /[。！？]$/.test(trimmed) ? '' : '。';
  return `${trimmed}${joiner}${WITNESS_RED_HERRING_HINT_SUFFIX}`;
}

export function stripRedHerringHint(line: string): string {
  let out = line;
  for (const suffix of [
    WITNESS_RED_HERRING_HINT_SUFFIX,
    TUTORIAL_WITNESS_RED_HERRING_HINT_SUFFIX,
  ]) {
    if (out.includes(suffix)) {
      out = out.replace(suffix, '');
    }
  }
  return out;
}

/**
 * Exposed solely so the Narrative Linter scans every runtime suspect reply line
 * alongside per-case suspect testimony and confrontation maps.
 */
export const ALL_SHARED_SUSPECT_DIALOGUE_LINES: string[] = [
  KILLER_MENTIONED_REPLY,
  INNOCENT_MENTIONED_REPLY,
  UNRELATED_CONTRADICTION_REPLY,
  WITNESS_UNANALYZED_CHIP_REPLY,
  WITNESS_RED_HERRING_HINT_SUFFIX,
  TUTORIAL_WITNESS_RED_HERRING_HINT_SUFFIX,
];

export interface TrickPairReasonSpec {
  correctReason: ConflictReason;
  acceptedReasons: ConflictReason[];
}

/**
 * Centralized reviewed acceptance table for all 11 procedural tricks.
 * First element of acceptedReasons always matches correctReason.
 */
export const TRICK_CONTRADICTION_REASONS: Record<
  TrickSubtype,
  { cp1: TrickPairReasonSpec; cp2: TrickPairReasonSpec }
> = {
  clock_tamper: {
    cp1: { correctReason: 'spacetime', acceptedReasons: ['spacetime'] },
    cp2: { correctReason: 'spacetime', acceptedReasons: ['spacetime'] },
  },
  proxy_checkin: {
    cp1: { correctReason: 'physical', acceptedReasons: ['physical'] },
    cp2: { correctReason: 'cognition', acceptedReasons: ['cognition'] },
  },
  forged_access: {
    cp1: { correctReason: 'physical', acceptedReasons: ['physical', 'spacetime'] },
    cp2: { correctReason: 'spacetime', acceptedReasons: ['spacetime'] },
  },
  stolen_card: {
    cp1: { correctReason: 'spacetime', acceptedReasons: ['spacetime', 'physical'] },
    cp2: { correctReason: 'spacetime', acceptedReasons: ['spacetime'] },
  },
  delayed_device: {
    cp1: { correctReason: 'spacetime', acceptedReasons: ['spacetime'] },
    cp2: { correctReason: 'spacetime', acceptedReasons: ['spacetime'] },
  },
  loop_recording: {
    cp1: { correctReason: 'physical', acceptedReasons: ['physical', 'spacetime'] },
    cp2: { correctReason: 'spacetime', acceptedReasons: ['spacetime'] },
  },
  death_time_shift: {
    cp1: { correctReason: 'physical', acceptedReasons: ['physical', 'spacetime'] },
    cp2: { correctReason: 'spacetime', acceptedReasons: ['spacetime', 'physical'] },
  },
  secret_route: {
    cp1: { correctReason: 'spacetime', acceptedReasons: ['spacetime'] },
    cp2: { correctReason: 'physical', acceptedReasons: ['physical', 'spacetime'] },
  },
  double_decoy: {
    cp1: { correctReason: 'physical', acceptedReasons: ['physical'] },
    cp2: { correctReason: 'cognition', acceptedReasons: ['cognition'] },
  },
  staged_discovery: {
    cp1: { correctReason: 'cognition', acceptedReasons: ['cognition', 'spacetime'] },
    cp2: { correctReason: 'spacetime', acceptedReasons: ['spacetime'] },
  },
  recycled_receipt: {
    cp1: { correctReason: 'physical', acceptedReasons: ['physical', 'spacetime'] },
    cp2: { correctReason: 'cognition', acceptedReasons: ['cognition', 'spacetime'] },
  },
};
