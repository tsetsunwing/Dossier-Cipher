import {
  BackgroundId,
  CaseData,
  ContradictionPair,
  Difficulty,
  EvidenceCardStyle,
  EvidenceItem,
  EvidencePlacementCategory,
  EvidenceSample,
  Expression,
  Hotspot,
  MotiveCategory,
  NameTheme,
  PortraitSpec,
  RelationshipEdge,
  RoleCategory,
  SuspectPersonality,
  SuspectProfile,
  TimelineEventEntry,
  TrickSubtype,
  TruthEvent,
  WeaponDisposition,
} from '../types/game';
import {
  CaseFactSheet,
  CharacterFact,
  EvidenceFact,
  HotspotStyle,
  KILLER_REBUTTAL_3A_BY_TRICK,
  LedgerKind,
} from '../types/factSheet';
import {
  BACKGROUND_PACKS,
  FEMALE_GIVEN_NAMES,
  FEMALE_HAIR_STYLES,
  HAIR_COLORS,
  LIAISON_OFFICER,
  MALE_GIVEN_NAMES,
  MALE_HAIR_STYLES,
  NEUTRAL_RED_HERRINGS,
  RedHerringTemplate,
  SKIN_TONES,
  SURNAMES,
} from './backgrounds';
import { complaintLine, victimMemoLine } from './motiveLetters';
import {
  appendRedHerringHint,
  TRICK_CONTRADICTION_REASONS,
} from './dialogueTemplates';
import { isDigitalLockDevice } from './accessDevice';
import { lintCaseNarrative } from './narrativeLinter';
import { SeededRng } from './prng';
import { solveCase } from './solver';
import {
  SHORT_DRAMA_FEMALE_GIVEN_NAMES,
  SHORT_DRAMA_FEMALE_SURNAMES,
  SHORT_DRAMA_MALE_GIVEN_NAMES,
  SHORT_DRAMA_MALE_SURNAMES,
  SHORT_DRAMA_UNISEX_SURNAMES,
} from './nameLibraries';

interface DifficultyConfig {
  suspectCount: number;
  hotspotCount: number;
  maxAp: number;
  labLimit: number | null;
  redHerringCount: number;
  noiseCount: number;
}

const DIFF_CONFIG: Record<Exclude<Difficulty, 'tutorial'>, DifficultyConfig> = {
  easy: {
    suspectCount: 4,
    hotspotCount: 10,
    maxAp: 64,
    labLimit: null,
    redHerringCount: 1,
    noiseCount: 1,
  },
  normal: {
    suspectCount: 5,
    hotspotCount: 11,
    maxAp: 68,
    labLimit: null,
    redHerringCount: 2,
    noiseCount: 0,
  },
  hard: {
    suspectCount: 6,
    hotspotCount: 11,
    maxAp: 74,
    labLimit: null,
    redHerringCount: 2,
    noiseCount: 0,
  },
};

const WEEKDAY_TC = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

function formatCaseDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatCaseWeekday(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return WEEKDAY_TC[d.getDay()];
}

const TRICK_LABELS: Record<TrickSubtype, string> = {
  clock_tamper: '不在場證明偽造 · 改時鐘',
  proxy_checkin: '不在場證明偽造 · 找人代刷',
  forged_access: '不在場證明偽造 · 偽造門禁',
  stolen_card: '門禁嫁禍 · 偷卡盜用',
  delayed_device: '不在場證明偽造 · 定時裝置延遲',
  loop_recording: '不在場證明偽造 · 錄音／畫面重播',
  death_time_shift: '不在場證明偽造 · 操縱死亡時間',
  secret_route: '不在場證明偽造 · 隱藏動線折返',
  double_decoy: '不在場證明偽造 · 衣著替身誤導',
  staged_discovery: '不在場證明偽造 · 偽造最後存活訊息',
  recycled_receipt: '不在場證明偽造 · 挪用舊紀錄',
};

const PERSONALITY_POOL: SuspectPersonality[] = ['composed', 'defensive', 'anxious', 'gossipy'];

function spokenMotiveSelfHint(
  cat: MotiveCategory,
  roleCategory: RoleCategory,
  motiveDetail?: string
): string {
  const detail = motiveDetail ?? '';
  switch (cat) {
    case '金錢':
      if (roleCategory === 'personal') {
        return '「……啲私人借貸係有啲阻滯，但我自己會傾掂，唔好將佢同命案扯埋一齊。」';
      }
      if (roleCategory === 'visitor') {
        return '「……係有啲錢銀退還嘅問題未解決，但講規矩追討好正常，邊至於搞出人命。」';
      }
      if (roleCategory === 'partner') {
        if (/租金/.test(detail) && /拖欠|積欠/.test(detail)) {
          return '「……影樓欠住我啲器材租金，我追數好正常，唔好將佢同命案扯埋一齊。」';
        }
        return '「……條數同墊支係未清，但合作做嘢周轉有壓好平常，唔好將佢同命案扯埋一齊。」';
      }
      if (/酒|藥|鑰匙|器材/.test(detail)) {
        return '「……係有啲帳目同交接問題未交代清楚，但我自己會處理，唔好屈我殺人。」';
      }
      return '「……啲帳目係有啲周轉壓力，但我自己會處理，唔好將佢同命案扯埋一齊。」';
    case '利益':
      if (roleCategory === 'personal') {
        return '「……啲家族安排同權益本來就要傾清楚，有分歧好正常啫。」';
      }
      if (roleCategory === 'visitor') {
        return '「……大家就單交易同退款條款各有堅持，我只係爭取返應得嘅嘢。」';
      }
      if (roleCategory === 'management') {
        return '「……權責同管理方向大家各有諗法，有爭議好平常，邊至於動手。」';
      }
      if (roleCategory === 'partner') {
        return '「合約同分成嘅嘢大家各有諗法，商業社會講數好平常啫。」';
      }
      return '「晉升同分工嘅嘢大家各有諗法，返工有意見唔合好平常啫。」';
    case '報復':
      if (roleCategory === 'service') {
        return '「之前排班同扣薪係有啲氣唔順，但打工仔邊個唔受氣，邊會去到殺人咁誇張。」';
      }
      if (roleCategory === 'partner') {
        return '「之前合作條件係令我幾唔忿氣，但過去咗嘅嘢就算數啦，邊會去到殺人咁誇張。」';
      }
      return '「之前係有啲氣唔順，但過去咗嘅嘢就算數啦，邊會去到殺人咁誇張。」';
    case '秘密':
      if (roleCategory === 'visitor') {
        return '「每個人都有啲唔想公開嘅私隱，我只係唔想外人亂傳，並冇傷害過佢。」';
      }
      if (roleCategory === 'personal') {
        return '「私底下嘅嘢好難向人逐一解釋，總之我冇做過見唔得光嘅事。」';
      }
      return '「每個人都有少少唔想公開嘅私事，唔代表我做咗咩見唔得光嘅事。」';
    default:
      if (roleCategory === 'personal') {
        return '「大家之間啲私人恩怨好難同外人解釋，總之我冇諗過要傷害佢。」';
      }
      return '「感情嘅嘢好難同外人解釋，總之我冇諗過要傷害佢。」';
  }
}

function spokenMotiveGossip(
  name: string,
  cat: MotiveCategory,
  roleCategory?: RoleCategory,
  motiveDetail?: string
): string {
  switch (cat) {
    case '金錢':
      if (roleCategory === 'personal' || roleCategory === 'visitor') {
        return `「前排聽講${name}因為一筆私數未解決，同死者黑晒面。」`;
      }
      if (/租金/.test(motiveDetail ?? '') && /拖欠|積欠/.test(motiveDetail ?? '')) {
        return `「前排聽講${name}追討積欠租金追得好緊，同死者試過黑晒面。」`;
      }
      return `「前排聽講${name}因為條數周轉唔掂，俾死者追得好緊，兩個人試過黑晒面。」`;
    case '利益':
      if (roleCategory === 'personal') {
        return `「我聽講${name}同死者為咗遺產同協議安排拗到好僵，一直好唔滿意。」`;
      }
      if (roleCategory === 'visitor') {
        return `「我見過${name}同死者為咗退費同合約條款嘈到拍檯，火藥味好重。」`;
      }
      return `「我見過${name}同死者傾權益分配傾到拍檯，聽講佢呢幾個月對件事好唔滿意。」`;
    case '報復':
      if (roleCategory === 'service') {
        return `「早排${name}因為投訴同扣薪件事俾死者當眾責難，之後一直好似懷恨在心。」`;
      }
      return `「早排${name}嘅申請俾死者否決咗，之後一直好似懷恨在心，喺走廊撞見都唔打招呼。」`;
    case '秘密':
      return `「我試過撞見${name}同死者閉門傾私事，氣氛緊張到連門外都感覺到。」`;
    default:
      return `「佢哋兩個私底下好似一直有心結，前兩日仲見${name}情緒好激動咁搵死者。」`;
  }
}

type RoleBucket = 'staff' | 'partner' | 'visitor';

function getRoleBucket(s: { roleCategory?: RoleCategory }): RoleBucket {
  const cat = s.roleCategory ?? 'staff';
  if (cat === 'personal' || cat === 'visitor') return 'visitor';
  if (cat === 'partner') return 'partner';
  return 'staff';
}

function frictionPhraseCantonese(
  a: { roleCategory?: RoleCategory },
  b: { roleCategory?: RoleCategory }
): string {
  const cA = a.roleCategory ?? 'staff';
  const cB = b.roleCategory ?? 'staff';
  const pair = new Set<RoleCategory>([cA, cB]);

  if (cA === 'personal' && cB === 'personal') {
    return '之前因為私人安排同舊帳各有堅持，見面講兩句已經唔太投契';
  }
  if (cA === 'visitor' && cB === 'visitor') {
    return '之前喺現場碰面時各有訴求，傾兩句已經互睇唔順眼';
  }
  if (pair.has('personal') || pair.has('visitor')) {
    if (pair.has('service') || pair.has('staff')) {
      return '之前喺現場接待同溝通態度上頂撞過幾次，互有怨氣';
    }
    if (pair.has('management')) {
      return '最近就安排同投訴處理各執一詞，對話幾唔愉快';
    }
    return '之前傾到立場同私事時頂撞過幾次，關係一向僵硬';
  }
  if (cA === 'partner' && cB === 'partner') {
    return '最近喺合作分成同合約條款上各執一詞、鬧得唔太愉快';
  }
  if (pair.has('partner')) {
    if (pair.has('management')) {
      return '最近喺合作條件同執行方針上意見不合、鬧得唔太愉快';
    }
    if (pair.has('service')) {
      return '對接現場安排同要求成日溝通唔夾，互有微言';
    }
    return '喺項目要求同交接進度上各執一詞、鬧得唔太愉快';
  }
  if (cA === 'management' && cB === 'management') {
    return '近排喺管理權責同資源分配上一直互不相讓';
  }
  if (pair.has('management') && pair.has('service')) {
    return '為咗排班、紀律同執行要求頂撞過唔少次';
  }
  if (pair.has('management') && pair.has('staff')) {
    return '喺評核、分工同工作要求上成日意見不合';
  }
  if (cA === 'service' && cB === 'service') {
    return '喺當班交更同分工細節上成日互相推諉';
  }
  return '喺工作交接同分工安排上成日頂撞';
}

function fmtTime(totalMinutes: number): string {
  const m = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function dayOffsetForMin(totalMinutes: number, baseOffset = 0): number {
  return baseOffset + Math.floor(totalMinutes / 1440);
}

function dateIsoForMin(totalMinutes: number, baseOffset = 0): string {
  return formatCaseDate(dayOffsetForMin(totalMinutes, baseOffset));
}

function weekdayForMin(totalMinutes: number, baseOffset = 0): string {
  return formatCaseWeekday(dayOffsetForMin(totalMinutes, baseOffset));
}

function dateSlashForMin(totalMinutes: number, baseOffset = 0): string {
  return dateIsoForMin(totalMinutes, baseOffset).replace(/-/g, '/');
}

function dateColonForMin(totalMinutes: number, baseOffset = 0): string {
  return dateIsoForMin(totalMinutes, baseOffset).replace(/-/g, ':');
}

function dateCnForMin(totalMinutes: number, baseOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffsetForMin(totalMinutes, baseOffset));
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function dateMdCnForMin(totalMinutes: number, baseOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffsetForMin(totalMinutes, baseOffset));
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function shortSlashDateForMin(totalMinutes: number, baseOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffsetForMin(totalMinutes, baseOffset));
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

function fmtIsoDateTime(totalMinutes: number, baseOffset = 0): string {
  return `${dateIsoForMin(totalMinutes, baseOffset)} ${fmtTime(totalMinutes)}`;
}

function fmtReceiptDateTime(totalMinutes: number, baseOffset = 0): string {
  return `${dateSlashForMin(totalMinutes, baseOffset)} ${fmtTime(totalMinutes)}`;
}

function fmtExifDateTime(totalMinutes: number, baseOffset = 0): string {
  return `${dateColonForMin(totalMinutes, baseOffset)} ${fmtTime(totalMinutes)}`;
}

function fmtChatDateTime(totalMinutes: number, baseOffset = 0): string {
  return `${dateMdCnForMin(totalMinutes, baseOffset)} ${fmtTime(totalMinutes)}`;
}

function fmtFormalDateTime(totalMinutes: number, baseOffset = 0): string {
  return `${dateCnForMin(totalMinutes, baseOffset)} ${fmtTime(totalMinutes)}`;
}

function fmtFormalWindow(startMinutes: number, endMinutes: number, baseOffset = 0): string {
  return `${dateCnForMin(startMinutes, baseOffset)} ${fmtTime(startMinutes)}–${fmtTime(endMinutes)}`;
}

function makePointTimeline(spec: {
  id: string;
  minutes: number;
  dateOffsetDays?: number;
  actor: string;
  location: string;
  summary: string;
  sourceCode: string;
  kind: TimelineEventEntry['kind'];
  requiresLab?: boolean;
  layer?: TimelineEventEntry['layer'];
  supersededByEvidenceId?: string;
}): TimelineEventEntry {
  const { minutes, dateOffsetDays = 0, ...rest } = spec;
  return {
    ...rest,
    dateLabel: shortSlashDateForMin(minutes, dateOffsetDays),
    time: fmtTime(minutes),
    sortMinutes: minutes,
  };
}

function makeWindowTimeline(spec: {
  id: string;
  startMin: number;
  endMin: number;
  actor: string;
  location: string;
  summary: string;
  sourceCode: string;
  kind: TimelineEventEntry['kind'];
  requiresLab?: boolean;
  layer?: TimelineEventEntry['layer'];
  supersededByEvidenceId?: string;
}): TimelineEventEntry {
  const { startMin, endMin, ...rest } = spec;
  return {
    ...rest,
    dateLabel: shortSlashDateForMin(startMin),
    time: `${fmtTime(startMin)}–${fmtTime(endMin)}`,
    sortMinutes: startMin,
  };
}

function makePortrait(
  rng: SeededRng,
  gender: 'male' | 'female',
  attire: PortraitSpec['attire'],
  attireColor: string,
  accentColor: string,
  glassesChance: number
): PortraitSpec {
  const hairPool = gender === 'female' ? FEMALE_HAIR_STYLES : MALE_HAIR_STYLES;
  const jawPool: PortraitSpec['jawWidth'][] =
    gender === 'female' ? ['narrow', 'medium'] : ['medium', 'broad'];
  return {
    gender,
    skin: rng.pick(SKIN_TONES),
    hair: rng.pick(HAIR_COLORS),
    hairStyle: rng.pick(hairPool),
    attire,
    attireColor,
    accentColor,
    glasses: rng.chance(glassesChance),
    earring: gender === 'female' ? rng.chance(0.55) : false,
    jawWidth: rng.pick(jawPool),
  };
}

function makeUniquePeople(
  rng: SeededRng,
  count: number,
  nameTheme: NameTheme = 'hk'
): { name: string; gender: 'male' | 'female' }[] {
  const usedSurnames = new Set<string>(['許']); // Reserve liaison officer surname
  const usedGivenChars = new Set<string>(['承', '澤']); // Reserve liaison officer given-name characters
  const out: { name: string; gender: 'male' | 'female' }[] = [];
  let guard = 0;

  const shortMaleSurnames = [...SHORT_DRAMA_MALE_SURNAMES, ...SHORT_DRAMA_UNISEX_SURNAMES];
  const shortFemaleSurnames = [...SHORT_DRAMA_FEMALE_SURNAMES, ...SHORT_DRAMA_UNISEX_SURNAMES];

  while (out.length < count && guard < 400) {
    guard++;
    const gender: 'male' | 'female' = rng.chance(0.5) ? 'male' : 'female';
    const rawSurnames =
      nameTheme === 'short_drama'
        ? gender === 'female'
          ? shortFemaleSurnames
          : shortMaleSurnames
        : SURNAMES;
    const surnameCandidates = rawSurnames.filter((s) => !usedSurnames.has(s));
    const givenPool =
      nameTheme === 'short_drama'
        ? gender === 'female'
          ? SHORT_DRAMA_FEMALE_GIVEN_NAMES
          : SHORT_DRAMA_MALE_GIVEN_NAMES
        : gender === 'female'
          ? FEMALE_GIVEN_NAMES
          : MALE_GIVEN_NAMES;
    const givenCandidates = givenPool.filter(
      (g) => !g.split('').some((ch) => usedGivenChars.has(ch))
    );
    if (surnameCandidates.length === 0 || givenCandidates.length === 0) break;

    const surname = rng.pick(surnameCandidates);
    const given = rng.pick(givenCandidates);
    usedSurnames.add(surname);
    given.split('').forEach((ch) => usedGivenChars.add(ch));
    out.push({ name: `${surname}${given}`, gender });
  }
  return out;
}

function randomHexSerial(rng: SeededRng): string {
  const h = () => rng.int(16, 255).toString(16).toUpperCase().padStart(2, '0');
  return `${h()}-${h()}-${h()}-${h()}`;
}

function mutateLastByte(serial: string, rng: SeededRng): string {
  const parts = serial.split('-');
  const last = parseInt(parts[3], 16);
  const delta = rng.int(1, 7);
  parts[3] = ((last + delta) % 256).toString(16).toUpperCase().padStart(2, '0');
  return parts.join('-');
}

type WeaponKind = 'blunt' | 'sharp' | 'ligature';

function classifyWeaponKind(weaponName: string): WeaponKind {
  if (/刀|剪|鑿|鉗|劍|瓶頸|裁紙器/.test(weaponName)) return 'sharp';
  if (/繩|帶|線|索|纜|領帶/.test(weaponName)) return 'ligature';
  return 'blunt';
}

const ACCESS_CARD_TRICK_POOL: TrickSubtype[] = [
  'proxy_checkin',
  'forged_access',
  'stolen_card',
];

const NON_ACCESS_TRICK_POOL: TrickSubtype[] = [
  'clock_tamper',
  'delayed_device',
  'loop_recording',
  'death_time_shift',
  'secret_route',
  'double_decoy',
  'staged_discovery',
  'recycled_receipt',
];

// Keep combined access-card probability around 24% (8% each) so players don't hit swipe puzzles too often.
const ACCESS_CARD_POOL_WEIGHT = 0.24;

function rollTrickFromPool(rng: SeededRng): TrickSubtype {
  return rng.next() < ACCESS_CARD_POOL_WEIGHT
    ? rng.pick(ACCESS_CARD_TRICK_POOL)
    : rng.pick(NON_ACCESS_TRICK_POOL);
}

function pickPinnedTrick(
  seed: string,
  difficulty: Exclude<Difficulty, 'tutorial'>,
  nameTheme: NameTheme
): TrickSubtype {
  const rng = new SeededRng(`${seed}#V3#${difficulty}#${nameTheme}#0`);
  const ALL_BG_IDS = Object.keys(BACKGROUND_PACKS) as BackgroundId[];
  rng.pick(ALL_BG_IDS);
  return rollTrickFromPool(rng);
}

function buildCaseAttempt(
  seed: string,
  difficulty: Exclude<Difficulty, 'tutorial'>,
  attempt: number,
  nameTheme: NameTheme = 'hk',
  forcedTrick?: TrickSubtype
): CaseData {
  const rng = new SeededRng(`${seed}#V3#${difficulty}#${nameTheme}#${attempt}`);
  const cfg = DIFF_CONFIG[difficulty];

  const ALL_BG_IDS = Object.keys(BACKGROUND_PACKS) as BackgroundId[];
  const background: BackgroundId = rng.pick(ALL_BG_IDS);
  const pack = BACKGROUND_PACKS[background];
  const rolledTrick: TrickSubtype = rollTrickFromPool(rng);
  const trickSubtype: TrickSubtype = forcedTrick ?? rolledTrick;

  const venueName = rng.pick(pack.venues);
  const victimRole = rng.pick(pack.victimRoles);
  const alibiZone = rng.pick(pack.alibiZones);
  const otherZone = pack.alibiZones.find((z) => z !== alibiZone) ?? '大堂正門';
  const recordUnit = rng.pick(pack.recordUnitNames);
  const sceneAccessHotspot = pack.hotspots.find(
    (hotspot) => hotspot.zone === 'primary' && hotspot.allowedCategories.includes('device_chip')
  );
  const weapon = rng.pick(pack.weapons);
  const weaponKind = classifyWeaponKind(weapon);
  const otherWeapons = rng.shuffle(pack.weapons.filter((w) => w !== weapon));
  const decoyWeaponName =
    otherWeapons.find((w) => classifyWeaponKind(w) === weaponKind) ?? otherWeapons[0] ?? '金屬菸灰缸';
  const decoyWeapon2Name =
    otherWeapons.find(
      (w) => w !== decoyWeaponName && classifyWeaponKind(w) !== weaponKind
    ) ??
    otherWeapons.find((w) => w !== decoyWeaponName) ??
    '重型金屬剪刀';
  const extraOptions = otherWeapons
    .filter((w) => w !== decoyWeaponName && w !== decoyWeapon2Name)
    .slice(0, 3);
  const weaponOptions = rng.shuffle([weapon, decoyWeaponName, decoyWeapon2Name, ...extraOptions]);

  const people = makeUniquePeople(rng, cfg.suspectCount + 1, nameTheme);
  const victimName = people[0].name;
  const victimAge = rng.int(39, 58);

  const roles = rng.shuffle(pack.roles).slice(0, cfg.suspectCount);
  const killerIdx = rng.int(0, cfg.suspectCount - 1);
  const innocentIndices = roles.map((_, i) => i).filter((i) => i !== killerIdx);
  const witnessIdx = rng.pick(innocentIndices);

  // Timeline base: wide evening through late-night / early-morning range (19:30 – 02:30)
  const killMin = 19 * 60 + 30 + rng.int(0, 84) * 5;
  const killTime = fmtTime(killMin);
  const deathWindow = `${fmtTime(killMin - 5)}–${fmtTime(killMin + 5)}`;
  const isTempShift = trickSubtype === 'death_time_shift';
  const isStagedMsg = trickSubtype === 'staged_discovery';
  const tempRiseC = (rng.int(55, 70) / 10).toFixed(1);
  const reportedDeathStartMin = isTempShift ? killMin + 20 : killMin - 5;
  const reportedDeathEndMin = isTempShift ? killMin + 30 : killMin + 5;
  const reportedDeathWindow = `${fmtTime(reportedDeathStartMin)}–${fmtTime(reportedDeathEndMin)}`;
  const alibiFakeMin = isTempShift
    ? killMin + 25
    : isStagedMsg
      ? killMin + 16
      : killMin - rng.int(2, 5);
  const alibiFakeTime = fmtTime(alibiFakeMin);
  const clockShift = rng.pick([25, 30, 35]);
  const clockSurfaceEnterMin =
    trickSubtype === 'clock_tamper' ? Math.min(alibiFakeMin - 4, killMin - 5) : alibiFakeMin - 4;
  const clockSurfaceLeaveMin =
    trickSubtype === 'clock_tamper' ? Math.max(alibiFakeMin, killMin + 5) : alibiFakeMin;
  const clockCalibrateLocalMin = clockSurfaceEnterMin - 2;
  const clockEnterTime = fmtTime(clockSurfaceEnterMin);
  const clockLeaveTime = fmtTime(clockSurfaceLeaveMin);
  const isDigitalLock = isDigitalLockDevice(
    sceneAccessHotspot?.label ?? recordUnit,
    sceneAccessHotspot?.observation ?? ''
  );
  const accessNoun = isDigitalLock ? '開鎖' : '刷卡';
  const accessHolderLabel = isDigitalLock ? '開鎖使用者' : '登記卡主';
  const patrolActorLabel = isDigitalLock ? '當值巡樓員（管理員碼）' : '當值巡樓員（總卡）';
  const independentClockNoun = isDigitalLock ? '門鎖' : '終端';
  const patrolOpenSummary = isDigitalLock
    ? `巡樓員以管理員碼開啟${pack.crimeZone}進入`
    : `巡樓員總卡開啟${pack.crimeZone}進入`;
  const realEventTime = fmtTime(
    isTempShift || isStagedMsg
      ? killMin
      : trickSubtype === 'clock_tamper'
        ? clockSurfaceLeaveMin - clockShift
        : alibiFakeMin - clockShift
  );
  const cloneSwipeTime = fmtTime(alibiFakeMin + 2);
  const heatStartTime = fmtTime(killMin + 4);
  let routeOpenSec = 0;
  const msgTime = fmtTime(isTempShift ? killMin + 10 : isStagedMsg ? killMin + 16 : alibiFakeMin - rng.int(3, 6));
  const discoveryMin = killMin + (isTempShift ? 45 : rng.int(28, 36));
  const discoveryTime = fmtTime(discoveryMin);
  const discoveryDayDiff = dayOffsetForMin(discoveryMin) - dayOffsetForMin(killMin);
  const discoveryPeriodLabel =
    discoveryDayDiff > 0
      ? `翌日凌晨 ${discoveryTime}`
      : killMin >= 1440 || discoveryMin >= 1440
        ? `凌晨 ${discoveryTime}`
        : `當晚 ${discoveryTime}`;
  const nightWeather = '夜間潮濕濃霧，伴隨零星微雨';
  const todayDate = formatCaseDate(0);
  const tomorrowDate = formatCaseDate(1);
  const yesterdayDate = formatCaseDate(-1);
  const twoDaysAgoDate = formatCaseDate(-2);
  const threeDaysAgoDate = formatCaseDate(-3);
  const reviewDueDate = formatCaseDate(2);
  const todayWeekday = formatCaseWeekday(0);
  const yesterdayWeekday = formatCaseWeekday(-1);
  const eventDateIso = dateIsoForMin(alibiFakeMin);
  const eventWeekday = weekdayForMin(alibiFakeMin);
  const prevEventDateIso = dateIsoForMin(alibiFakeMin, -1);
  const prevEventWeekday = weekdayForMin(alibiFakeMin, -1);
  const crimeDateIso = dateIsoForMin(killMin);
  const crimeWeekday = weekdayForMin(killMin);
  // Keep unused vars referenced cleanly if any legacy line remains
  void todayDate;
  void yesterdayDate;
  void todayWeekday;
  void yesterdayWeekday;

  const BG_PREFIX: Record<BackgroundId, string> = {
    office: 'OF',
    hotel: 'HT',
    gallery: 'GL',
    library: 'LB',
    clinic: 'CL',
    dining: 'DN',
    studio: 'ST',
    yacht: 'YC',
    watchmaker: 'WM',
    theater: 'TH',
    startup: 'SU',
    photo: 'PH',
    spa: 'SP',
  };
  const caseCode = `${BG_PREFIX[background] ?? 'CS'}-${seed.replace(/[^A-Z0-9]/gi, '').slice(0, 5).toUpperCase() || '301'}`;

  const irrelevantPool = rng.shuffle([
    '「呢樣嘢同我講嘅事冇關係，請唔好亂咁估。」',
    '「你攞呢件嘢問我做咩？我完全唔明關我咩事。」',
    '「呢啲紀錄證明唔到任何嘢，麻煩你搵真係有關嘅線索啦。」',
    '「對唔住，呢樣嘢我真係答唔到你。」',
    '「唔好將唔關事嘅嘢扯到我身上得唔得？」',
    '「我同呢樣證物冇任何交集，你問錯人喇。」',
  ]);

  // Build suspects with neutral physical attributes (heightCm + handedness)
  // Ensure at least 2 suspects share similar handedness/height range so profile never spoils killer.
  const baseKillerHeight = people[killerIdx + 1].gender === 'female' ? rng.int(160, 166) : rng.int(174, 180);
  const killerHanded: 'left' | 'right' = rng.next() < 0.35 ? 'left' : 'right';
  const oppositeHand = (h: 'left' | 'right'): 'left' | 'right' => (h === 'left' ? 'right' : 'left');
  const suspects: SuspectProfile[] = roles.map((roleTpl, idx) => {
    const isKiller = idx === killerIdx;
    const isWitness = idx === witnessIdx;
    const isAccomplice = trickSubtype === 'proxy_checkin' && isWitness;
    const person = people[idx + 1];
    let heightCm: number;
    let handedness: 'left' | 'right';
    if (isKiller) {
      heightCm = baseKillerHeight;
      handedness = killerHanded;
    } else if (isWitness && trickSubtype === 'proxy_checkin') {
      heightCm = baseKillerHeight - 12;
      handedness = oppositeHand(killerHanded);
    } else if (isWitness && trickSubtype === 'double_decoy') {
      heightCm = baseKillerHeight - 8;
      handedness = oppositeHand(killerHanded);
    } else if (idx === innocentIndices.find((i) => i !== witnessIdx)) {
      // Ensure at least one innocent matches killer's height range & handedness (Decision 3A)
      heightCm = baseKillerHeight + rng.pick([-1, 0, 1]);
      handedness = killerHanded;
    } else {
      heightCm = person.gender === 'female' ? rng.int(156, 170) : rng.int(166, 184);
      handedness = rng.next() < 0.3 ? 'left' : 'right';
    }
    const pickedMotiveDetail = rng.pick(roleTpl.motivePool);
    return {
      id: `s${idx + 1}`,
      name: person.name,
      age: rng.int(26, 52),
      heightCm,
      handedness,
      role: roleTpl.role,
      relation: roleTpl.relation,
      roleCategory: roleTpl.roleCategory,
      motiveCategory: roleTpl.motiveCategory as MotiveCategory,
      motiveDetail: pickedMotiveDetail,
      motiveSpokenHint: spokenMotiveSelfHint(
        roleTpl.motiveCategory as MotiveCategory,
        roleTpl.roleCategory,
        pickedMotiveDetail
      ),
      motiveGossipLine: spokenMotiveGossip(
        person.name,
        roleTpl.motiveCategory as MotiveCategory,
        roleTpl.roleCategory,
        pickedMotiveDetail
      ),
      personality: rng.pick(PERSONALITY_POOL),
      isKiller,
      isAccomplice,
      portrait: makePortrait(
        rng,
        person.gender,
        roleTpl.attire,
        roleTpl.attireColor,
        roleTpl.accentColor,
        roleTpl.glassesChance
      ),
      topics: [],
      updatedAlibiLine: '',
      confrontEvidenceIds: [],
      confrontReactions: {
        onContradiction: { expression: 'broken', line: '' },
        onKeyEvidence: { expression: 'nervous', line: '' },
        onRedHerring: { expression: 'guarded', line: '' },
        onIrrelevant: {
          expression: 'calm',
          line: irrelevantPool[idx % irrelevantPool.length],
        },
      },
    };
  });

  const killer = suspects[killerIdx];
  const witness = suspects[witnessIdx];
  const innocents = suspects.filter((s) => !s.isKiller);

  // proxy_checkin CCTV shows the witness as short and using one hand; at least one other
  // non-killer must share that same relative profile so the frame alone cannot name the proxy.
  if (trickSubtype === 'proxy_checkin') {
    const killerH = killer.heightCm ?? 174;
    const witnessHand = witness.handedness;
    const matching = suspects.filter(
      (s) => !s.isKiller && killerH - (s.heightCm ?? 0) >= 8 && s.handedness === witnessHand
    );
    if (matching.length < 2) {
      const decoy = innocents.find(
        (s) =>
          s.id !== witness.id &&
          Math.abs((s.heightCm ?? 0) - killerH) <= 1 &&
          s.handedness === killer.handedness
      );
      const candidate = innocents.find((s) => s.id !== witness.id && s.id !== decoy?.id);
      if (candidate) {
        candidate.heightCm = killerH - 10;
        candidate.handedness = witnessHand;
      }
    }
  }

  // Precompute card serials for all suspects (mixed neutral table — zero red flags!)
  const serialMap: Record<string, string> = {};
  suspects.forEach((s) => {
    serialMap[s.id] = randomHexSerial(rng);
  });
  const killerFakeSerial = mutateLastByte(serialMap[killer.id], rng);

  // Pre-crime secondary-zone timestamps for stolen_card.
  // All three visits stay at or before killMin-43 so they precede every innocent's claimed departure.
  // The killer must visit after the cardholder, but the third person may fall before, between, or after,
  // so the latest visitor is not always the killer.
  const stolenWindowStart = killMin - 58;
  let stolenWitnessDropMin = killMin - 48;
  let stolenInnVisitMin = killMin - 41;
  let stolenTakeMin = killMin - 34;
  if (trickSubtype === 'stolen_card') {
    // Equal chance that the third person arrives before the cardholder, between the two, or after the killer.
    const stolenOrder = rng.int(0, 2);
    const gapA = 4 + rng.int(0, 2);
    const gapB = 4 + rng.int(0, 2);
    if (stolenOrder === 0) {
      stolenInnVisitMin = stolenWindowStart;
      stolenWitnessDropMin = stolenInnVisitMin + gapA;
      stolenTakeMin = stolenWitnessDropMin + gapB;
    } else if (stolenOrder === 1) {
      stolenWitnessDropMin = stolenWindowStart;
      stolenInnVisitMin = stolenWitnessDropMin + gapA;
      stolenTakeMin = stolenInnVisitMin + gapB;
    } else {
      stolenWitnessDropMin = stolenWindowStart;
      stolenTakeMin = stolenWitnessDropMin + gapA;
      stolenInnVisitMin = stolenTakeMin + gapB;
    }
  }

  const fakeActionMap: Record<TrickSubtype, string> = {
    clock_tamper: `（表面）經調快的${recordUnit}顯示${killer.name}於 ${clockEnterTime}–${clockLeaveTime} 進出${alibiZone}`,
    proxy_checkin: `（表面）${pack.cardLabel}紀錄顯示${killer.name}於 ${alibiFakeTime} 進入${alibiZone}`,
    delayed_device: `（表面）定時排程腳本於 ${alibiFakeTime} 自動發送紀錄，顯示${killer.name}似身處${alibiZone}`,
    forged_access: `（表面）${alibiZone}門禁出現${killer.name}之異常複製卡紀錄`,
    stolen_card: `（表面）${pack.crimeZone}門禁於 ${alibiFakeTime} 記錄${witness.name}之正本${pack.cardLabel}刷入，兇手藉此將嫌疑轉嫁予${witness.name}`,
    loop_recording: `（表面）影音緩衝畫面顯示${killer.name}於 ${fmtTime(alibiFakeMin - 12)}–${alibiFakeTime} 持續身處${alibiZone}`,
    death_time_shift: `（表面）初檢以基準室溫 22°C 推算死亡時間窗為 ${reportedDeathWindow}`,
    secret_route: `（表面）${killer.name}宣稱由${alibiZone}經主走廊往返${pack.crimeZone}需 14–16 分鐘`,
    double_decoy: `（表面）目擊紀錄誤將穿同款外套之他人背影辨識為${killer.name}身處${alibiZone}`,
    staged_discovery: `（表面）死者裝置於 ${alibiFakeTime} 顯示發出短訊，製造尚在房內假象`,
    recycled_receipt: `（表面）${killer.name}提交消費單據聲稱 ${alibiFakeTime} 身處館外商戶`,
  };
  const mechActionMap: Record<TrickSubtype, string> = {
    clock_tamper: `${killer.name}將${alibiZone}${recordUnit}手動調快 ${clockShift} 分鐘，實際${accessNoun}時間為 ${realEventTime}`,
    proxy_checkin: `${witness.name}（身形明顯較${killer.name}矮、伸${witness.handedness === 'left' ? '左手' : '右手'}拍卡）受託於 ${alibiFakeTime} 在${alibiZone}代刷${killer.name}之${pack.cardLabel}`,
    delayed_device: `${killer.name}提早於 ${realEventTime} 在${alibiZone}終端預設定時排程，令系統於 ${alibiFakeTime} 自動發出紀錄`,
    forged_access: `${killer.name}以複製卡（序號 ${killerFakeSerial}）於${alibiZone}製造假紀錄，並於 2 分鐘後在${pack.crimeZone}刷正本卡（${serialMap[killer.id]}）`,
    stolen_card: `${killer.name}案發前於${pack.secondaryZone}（${fmtTime(stolenTakeMin)}）趁隙取走${witness.name}之正本${pack.cardLabel}（序號 ${serialMap[witness.id]}），並於 ${alibiFakeTime} 用以開啟${pack.crimeZone}嫁禍`,
    loop_recording: `${killer.name}截取${alibiZone}早前片段進行循環重播，令 ${alibiFakeTime} 畫面重複顯示舊活動影格`,
    death_time_shift: `${killer.name}行兇後調高${pack.crimeZone}溫控 +${tempRiseC}°C 減慢屍體冷卻，使初檢誤判死亡窗口晚移至 ${reportedDeathWindow}`,
    secret_route: `${killer.name}透過未設讀卡之消防服務通道於 ${killTime} 折返行兇（實測單程僅需約 50 秒，來回 1 分 40 秒）`,
    double_decoy: `${killer.name}藉同款深色外套令目擊者於逆光走廊將${witness.name}之背影誤認為本人`,
    staged_discovery: `${killer.name}於行兇後利用死者裝置之雲端排程草稿，於 ${alibiFakeTime} 自動送出最後訊息；裝置自 ${fmtTime(killMin - 3)} 起已無實體觸控解鎖`,
    recycled_receipt: `${killer.name}挪用 ${prevEventDateIso}（${prevEventWeekday}）同商戶之舊消費收據（附${prevEventWeekday}限定餐與舊批次碼 #D-1）充當當晚（${eventDateIso}，${eventWeekday}）不在場證明`,
  };
  const truth: TruthEvent[] = [
    {
      id: 'T-KILL',
      time: killTime,
      minutes: killMin,
      actorId: killer.id,
      location: pack.crimeZone,
      action: `${killer.name}因${killer.motiveCategory}問題，於${pack.crimeZone}以「${weapon}」行兇`,
      isFake: false,
    },
    {
      id: 'T-FAKE-ALIBI',
      time: trickSubtype === 'clock_tamper' ? clockLeaveTime : alibiFakeTime,
      minutes: trickSubtype === 'clock_tamper' ? clockSurfaceLeaveMin : alibiFakeMin,
      actorId: killer.id,
      location: trickSubtype === 'stolen_card' ? pack.crimeZone : alibiZone,
      action: fakeActionMap[trickSubtype],
      isFake: true,
    },
    {
      id: 'T-MECHANISM',
      time:
        trickSubtype === 'clock_tamper' || trickSubtype === 'delayed_device'
          ? realEventTime
          : trickSubtype === 'proxy_checkin'
            ? alibiFakeTime
            : trickSubtype === 'forged_access'
              ? cloneSwipeTime
              : trickSubtype === 'stolen_card'
                ? fmtTime(stolenTakeMin)
                : trickSubtype === 'death_time_shift'
                  ? fmtTime(killMin + 4)
                  : trickSubtype === 'staged_discovery'
                    ? fmtTime(killMin + 2)
                    : killTime,
      minutes:
        trickSubtype === 'clock_tamper'
          ? clockSurfaceLeaveMin - clockShift
          : trickSubtype === 'delayed_device'
          ? alibiFakeMin - clockShift
          : trickSubtype === 'proxy_checkin'
            ? alibiFakeMin
            : trickSubtype === 'forged_access'
              ? alibiFakeMin + 2
              : trickSubtype === 'stolen_card'
                ? stolenTakeMin
                : trickSubtype === 'death_time_shift'
                  ? killMin + 4
                  : trickSubtype === 'staged_discovery'
                    ? killMin + 2
                    : killMin,
      actorId: trickSubtype === 'proxy_checkin' ? witness.id : killer.id,
      location:
        trickSubtype === 'forged_access' || trickSubtype === 'death_time_shift'
          ? pack.crimeZone
          : trickSubtype === 'stolen_card'
            ? pack.secondaryZone
            : trickSubtype === 'secret_route'
              ? '後勤服務通道消防門'
              : trickSubtype === 'staged_discovery'
                ? '未標示位置'
                : trickSubtype === 'double_decoy'
                  ? `${alibiZone}走廊`
                  : alibiZone,
      action: mechActionMap[trickSubtype],
      isFake: false,
    },
  ];

  const witnessActRawByTrick: Record<TrickSubtype, { minutes: number; location: string }> = {
    clock_tamper: { minutes: clockSurfaceLeaveMin - clockShift, location: `${alibiZone}門口` },
    proxy_checkin: { minutes: alibiFakeMin, location: alibiZone },
    delayed_device: { minutes: alibiFakeMin, location: `${alibiZone}門口` },
    forged_access: { minutes: alibiFakeMin + 2, location: `${pack.crimeZone}門外` },
    stolen_card: { minutes: alibiFakeMin, location: alibiZone },
    loop_recording: { minutes: alibiFakeMin, location: `${alibiZone}外走廊` },
    death_time_shift: { minutes: killMin + 4, location: `${pack.crimeZone}外走廊` },
    secret_route: { minutes: killMin + 2, location: '消防通道門邊' },
    double_decoy: { minutes: alibiFakeMin, location: `${alibiZone}走廊` },
    staged_discovery: { minutes: alibiFakeMin, location: `${pack.crimeZone}門外` },
    recycled_receipt: { minutes: alibiFakeMin, location: '鄰街夜間咖啡小館' },
  };
  const witnessActSpec = {
    minutes: witnessActRawByTrick[trickSubtype].minutes,
    time: fmtTime(witnessActRawByTrick[trickSubtype].minutes),
    dateLabel: shortSlashDateForMin(witnessActRawByTrick[trickSubtype].minutes),
    location: witnessActRawByTrick[trickSubtype].location,
  };

  const innocentPlans = innocents.map((inn, i) => {
    // Strictly prior to death window (killMin - 12 or earlier) so innocent last-leave never falls inside death window
    const claimedLeaveMin = Math.min(
      killMin - 12 - (innocents.length - 1 - i) * 2,
      killMin - 42 + i * 5
    );
    const isWitness = inn.id === witness.id;
    const isProxyWitness = isWitness && trickSubtype === 'proxy_checkin';
    const hiddenMin = isWitness && !isProxyWitness ? witnessActSpec.minutes : null;
    const hiddenZone = isWitness && !isProxyWitness ? witnessActSpec.location : null;
    const hiddenAction =
      isWitness && !isProxyWitness
        ? `${inn.name}於承認先前隱瞞後，交代當晚曾於 ${witnessActSpec.time} 途經${hiddenZone}，並拍下或保留關鍵紀錄（未涉入行兇）`
        : null;
    return {
      inn,
      truthId: `T-INN-${i}`,
      claimedZone: isWitness && trickSubtype === 'stolen_card' ? alibiZone : otherZone,
      claimedLeaveMin,
      rhTimeMin: claimedLeaveMin - 4,
      isWitness,
      isProxyWitness,
      hiddenMin,
      hiddenZone,
      hiddenAction,
    };
  });

  innocentPlans.forEach((plan) => {
    truth.push({
      id: plan.truthId,
      time: fmtTime(plan.claimedLeaveMin),
      minutes: plan.claimedLeaveMin,
      actorId: plan.inn.id,
      location: plan.claimedZone,
      action: `${plan.inn.name}於${plan.claimedZone}一帶活動後離開現場附近，並未涉入行兇事件`,
      isFake: false,
    });
    if (plan.hiddenMin !== null && plan.hiddenZone && plan.hiddenAction) {
      truth.push({
        id: 'T-WITNESS-ACT',
        time: fmtTime(plan.hiddenMin),
        minutes: plan.hiddenMin,
        actorId: plan.inn.id,
        location: plan.hiddenZone,
        action: plan.hiddenAction,
        isFake: false,
      });
    }
  });

  // Ground ALL innocent surface device/access baseline logs strictly at or before claimedLeaveMin
  const refPlan0 = innocentPlans.find((p) => p.inn.id === innocents[0].id) ?? innocentPlans[0];
  const inn0ChipLeaveMin = Math.min(alibiFakeMin - 18, refPlan0.claimedLeaveMin);
  const inn0ChipEnterMin = Math.min(alibiFakeMin - 28, inn0ChipLeaveMin - 10);
  const inn0SingleSwipeMin = Math.min(alibiFakeMin - 18, refPlan0.claimedLeaveMin - 16);
  const proxyRefInnocent =
    innocents.filter((s) => s.id !== witness.id).slice(-1)[0] ??
    innocents[innocents.length - 1];
  const refProxyPlan =
    innocentPlans.find((p) => p.inn.id === proxyRefInnocent.id) ??
    innocentPlans[innocentPlans.length - 1];
  const proxyRefSwipeMin = Math.min(alibiFakeMin - 15, refProxyPlan.claimedLeaveMin - 4);

  // Step 2: Evidence items (ZERO delegate list — scene physical items + lab analysis + interrogation testimonies)
  const evidence: EvidenceItem[] = [];

  const evIntro: EvidenceItem = {
    id: 'EV-INTRO',
    code: 'F-01',
    type: 'report',
    role: 'auxiliary',
    title: '警方初步勘察單',
    subtitle: `重案組 · ${fmtFormalDateTime(discoveryMin)} 建檔`,
    description: `死者${victimName}（${victimAge} 歲，${victimRole}），於 ${dateCnForMin(killMin)}（${crimeWeekday}）陳屍於${venueName}${pack.crimeZone}，${fmtFormalDateTime(discoveryMin)} 由當值人員發現。`,
    sourceTruthId: 'T-KILL',
    sourceKind: 'scene_intro',
    timelineEvents: [
      {
        id: 'TL-DISCOVERY',
        dateLabel: shortSlashDateForMin(discoveryMin),
        time: discoveryTime,
        sortMinutes: discoveryMin,
        actor: '當值巡樓員',
        location: pack.crimeZone,
        summary: `例行巡查發現死者${victimName}遇害並通報重案組`,
        sourceCode: 'F-01',
        kind: 'record',
      },
    ],
    data: {
      reportCode: `PRE-${rng.int(100, 999)}`,
      reportBody: [
        `案發日期：${dateCnForMin(killMin)}（${crimeWeekday}）`,
        `發現經過：於 ${fmtFormalDateTime(discoveryMin)}（${weekdayForMin(discoveryMin)}）由當值人員例行巡查時發現，隨即封鎖現場並通報重案組。`,
        `案發夜天候：${nightWeather}（天文台及現場外圍巡查紀錄均一致）。`,
        '環境狀態：門窗未發現由外部強行撬開痕跡。',
      ],
    },
  };

  // Structured forensic autopsy report WITHOUT naming the specific weapon
  const evAutopsy: EvidenceItem = {
    id: 'EV-AUTOPSY',
    code: 'F-02',
    type: 'report',
    role: 'auxiliary',
    title: '法醫驗屍初步報告',
    subtitle: `法醫科 · ${dateCnForMin(reportedDeathStartMin)} 結構化初檢紀錄`,
    description:
      weaponKind === 'sharp'
        ? `死者${victimName}軀幹遭銳利器具刺割致急性大出血身亡；依標準室溫 22.0°C 屍溫下降模型推估死亡時間窗為 ${fmtFormalWindow(reportedDeathStartMin, reportedDeathEndMin)}。`
        : weaponKind === 'ligature'
          ? `死者${victimName}頸部遭細長帶狀物緊勒致機械性窒息身亡；依標準室溫 22.0°C 屍溫下降模型推估死亡時間窗為 ${fmtFormalWindow(reportedDeathStartMin, reportedDeathEndMin)}。`
          : `死者${victimName}後枕部遭重型鈍器擊中致急性顱內出血身亡；依標準室溫 22.0°C 屍溫下降模型推估死亡時間窗為 ${fmtFormalWindow(reportedDeathStartMin, reportedDeathEndMin)}。`,
    sourceTruthId: 'T-KILL',
    sourceKind: 'scene_intro',
    timelineEvents: [
      makeWindowTimeline({
        id: 'TL-DEATH',
        startMin: reportedDeathStartMin,
        endMin: reportedDeathEndMin,
        actor: `死者 ${victimName}`,
        location: pack.crimeZone,
        summary: isTempShift
          ? '法醫初報推估死亡時間窗（採標準室溫 22.0°C 假設，未計實際溫控變化）'
          : weaponKind === 'sharp'
            ? '法醫推估死亡時間窗（軀幹利器創傷）'
            : weaponKind === 'ligature'
              ? '法醫推估死亡時間窗（頸部勒創引致窒息）'
              : '法醫推估死亡時間窗（後枕部鈍器重創）',
        sourceCode: 'F-02',
        kind: 'forensic',
        layer: isTempShift ? 'surface' : undefined,
        supersededByEvidenceId: isTempShift ? 'EV-CHIP' : undefined,
      }),
    ],
    data: {
      reportCode: `MED-${rng.int(200, 899)}`,
      metaFields:
        weaponKind === 'sharp'
          ? [
              { label: '【頭部】', value: '未見嚴重凹陷性骨折或鈍器重創' },
              { label: '【面部】', value: '膚色蒼白，口腔未見明顯窒息出血點' },
              { label: '【頸部】', value: '未見繩索勒痕或指壓瘀傷' },
              { label: '【胸腹】', value: '上胸及側腹見銳器割刺創口，創緣齊整且伴大量出血' },
              { label: '【背部】', value: '衣物平整完整，未見遠距離拖行磨擦痕' },
              { label: '【四肢／防衛傷】', value: '前臂及虎口見輕微割劃跡，疑有瞬間格擋動作' },
              { label: '【初步死因】', value: '軀幹受銳利器具刺割引致急性大出血' },
              { label: '【環境基準假設】', value: '標準室溫 22.0°C（若有異常溫差需重新校算）' },
              { label: '【初步死亡時間窗】', value: `${fmtFormalWindow(reportedDeathStartMin, reportedDeathEndMin)}（依屍溫及屍僵程度推估）` },
            ]
          : weaponKind === 'ligature'
            ? [
                { label: '【頭部】', value: '未見開放性傷口或凹陷性鈍創' },
                { label: '【面部】', value: '眼瞼結膜及口周見明顯點狀淤血' },
                { label: '【頸部】', value: '頸前及兩側見水平帶狀壓勒痕，皮下出血清晰' },
                { label: '【胸腹】', value: '軀幹無銳器穿刺傷或嚴重挫壓傷' },
                { label: '【背部】', value: '衣物平整完整，未見遠距離拖行磨擦痕' },
                { label: '【四肢／防衛傷】', value: '頸側見輕微爪痕，疑曾嘗試掙脫勒壓物' },
                { label: '【初步死因】', value: '頸部遭細長柔軟帶狀物緊勒引致機械性窒息' },
                { label: '【環境基準假設】', value: '標準室溫 22.0°C（若有異常溫差需重新校算）' },
                { label: '【初步死亡時間窗】', value: `${fmtFormalWindow(reportedDeathStartMin, reportedDeathEndMin)}（依屍溫及屍僵程度推估）` },
              ]
            : [
                { label: '【頭部】', value: '後枕部見單一凹陷性鈍創，創緣不規則且皮下出血集中' },
                { label: '【面部】', value: '眼瞼及口腔黏膜未見明顯窒息出血點' },
                { label: '【頸部】', value: '未見繩索勒痕或指壓瘀傷' },
                { label: '【胸腹】', value: '軀幹無銳器穿刺傷或嚴重挫壓傷' },
                { label: '【背部】', value: '衣物平整完整，未見遠距離拖行磨擦痕' },
                { label: '【四肢／防衛傷】', value: '雙手掌側與前臂未見格擋傷痕，疑為遭突襲所致' },
                { label: '【初步死因】', value: '後腦受具相當重量之鈍器重擊引致顱內出血' },
                { label: '【環境基準假設】', value: '標準室溫 22.0°C（若有異常溫差需重新校算）' },
                { label: '【初步死亡時間窗】', value: `${fmtFormalWindow(reportedDeathStartMin, reportedDeathEndMin)}（依屍溫及屍僵程度推估）` },
              ],
      reportBody: [
        weaponKind === 'sharp'
          ? '血跡呈飛濺與流淌分佈，創口寬度與刃邊特徵顯示致死物屬單刃或雙刃利器。'
          : weaponKind === 'ligature'
            ? '現場地面無大量血跡，勒痕寬度均勻，顯示致死物為具韌性之線帶類物件。'
            : '血跡呈集中噴濺分佈，創口顯示致死物具一定重量與鈍角邊緣，可排除意外跌撞。',
        '詳細兇器比對仍須待現場檢獲之可疑物證完成化驗與跡痕比對後確認。',
      ],
    },
  };

  // Option 3 (Item #12): NO F-03 police-curated motive memo!
  // Instead, scatter realistic dispute fragments across the scene (killer + decoy innocent!)
  const decoySuspect = innocents.find((s) => s.id !== witness.id) ?? witness;
  const decoySuspect2 =
    innocents.find((s) => s.id !== decoySuspect.id && s.id !== witness.id) ??
    innocents.find((s) => s.id !== decoySuspect.id) ??
    decoySuspect;

  const killerBucket = getRoleBucket(killer);
  const decoyBucket = getRoleBucket(decoySuspect);
  const decoyCounterpart = decoySuspect.id !== witness.id ? witness : killer;
  const threeDaysAgoCn = formatCaseDate(-3).replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1年$2月$3日');
  const twoDaysAgoCn = formatCaseDate(-2).replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1年$2月$3日');
  const reviewDueCn = formatCaseDate(2).replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1年$2月$3日');

  const evMotiveDoc: EvidenceItem = {
    id: 'EV-MOTIVE-DOC',
    code: 'E-00',
    type: 'physical',
    role: 'auxiliary',
    title: killerBucket === 'visitor' ? '異常往來跟進備忘' : '內部覆核備忘',
    subtitle: `${pack.secondaryZone} · ${threeDaysAgoCn} 內部覆核文件`,
    description:
      killerBucket === 'visitor'
        ? `於${pack.secondaryZone}尋獲之皺褶紙本跟進備忘，內文指名${killer.name}（${killer.role}）與${victimName}（${victimRole}）之爭議事項，並蓋有發件人簽署。`
        : killerBucket === 'partner'
          ? `於${pack.secondaryZone}尋獲之完整紙本備忘，指名${killer.name}（${killer.role}）處理合作覆核問題，紙尾附有${victimName}簽署。`
          : `於${pack.secondaryZone}尋獲之完整紙本備忘，指名${killer.name}（${killer.role}）限期提交說明，紙尾附有${victimName}（${victimRole}）簽署。`,
    sourceTruthId: 'T-KILL',
    sourceKind: 'hotspot',
    sceneZone: 'secondary',
    placementCategory: 'paper_doc',
    isPhysical: true,
    needsLabForClue: false,
    supportsMotiveOf: [killer.id],
    mentionedSuspectIds: [killer.id, witness.id],
    labResult: {
      summary: '紙張為一般辦公列印紙，未檢出血液或異常化學殘留。',
      isAbnormal: false,
      tone: 'normal',
      chartKind: 'trace',
      metricLabel: '紙張鑑識篩檢',
      normalLabel: '基準狀態',
      normalValue: '一般列印紙',
      measuredLabel: '檢測結果',
      measuredValue: '未見塗改或生物殘留',
      ratio: 14,
      stampText: '初檢完成 · 已建檔紀錄',
    },
    data: {
      reportCode: `DC-${rng.int(100, 999)}`,
      metaFields: [
        { label: '發件人', value: victimName },
        { label: '收件人', value: killer.name },
        { label: '文件日期', value: threeDaysAgoCn },
        {
          label: '主旨',
          value:
            killerBucket === 'visitor'
              ? '【內部跟進】涉外爭議與待覆核事項備忘'
              : '【機密】內部事項限期覆核通知',
        },
      ],
      reportBody:
        killerBucket === 'visitor'
          ? [
              `${killer.name}台鑒：`,
              `${victimMemoLine(killer.motiveDetail)}另外，${witness.name}向本人反映，閣下早前與人協調時多次推卸責任，令跟進一再停滯。`,
              `請閣下於 ${reviewDueCn} 前以書面回覆本人。逾期未覆，本人將自行採取後續行動。`,
              `—— ${victimName}`,
            ]
          : killerBucket === 'partner'
            ? [
                `${killer.name}台鑒：`,
                `${victimMemoLine(killer.motiveDetail)}此外，${witness.name}向本人呈交的對接清單亦顯示，閣下近期的進度與單據多有延誤。`,
                `請閣下務必於 ${reviewDueCn} 前向本人提交書面回覆及相關文件。逾期未覆，本人將按合作條款處理。`,
                `—— ${victimName}`,
              ]
            : [
                `${killer.name}台鑒：`,
                `${victimMemoLine(killer.motiveDetail)}另據${witness.name}向本人反映，近期多項工作交接亦因閣下拖延而引發爭議。`,
                `本人已將此事列入正式覆核議程，請閣下務必於 ${reviewDueCn} 前向本人提交書面回覆及相關文件。逾期未覆，本人將交由管理層處理。`,
                `—— ${victimName}`,
              ],
    },
  };

  const evDecoyMotiveDoc: EvidenceItem = {
    id: 'EV-DECOY-MOTIVE',
    code: 'E-00',
    type: 'physical',
    role: 'auxiliary',
    title: '未寄出之投訴信影本',
    subtitle: `${pack.secondaryZone} · ${twoDaysAgoCn} 投訴函影本`,
    description: `於${pack.secondaryZone}夾層檢獲之影印信件，紙尾附有${decoySuspect.name}簽署。`,
    sourceTruthId: 'T-INN-0',
    sourceKind: 'hotspot',
    sceneZone: 'secondary',
    placementCategory: 'paper_doc',
    isPhysical: true,
    needsLabForClue: false,
    supportsMotiveOf: [decoySuspect.id],
    mentionedSuspectIds: [decoySuspect.id, decoyCounterpart.id],
    labResult: {
      summary: '影印紙面未檢出血液或異常物質殘留。',
      isAbnormal: false,
      tone: 'normal',
      chartKind: 'trace',
      metricLabel: '紙張鑑識篩檢',
      normalLabel: '基準狀態',
      normalValue: '一般影印紙',
      measuredLabel: '檢測結果',
      measuredValue: '未見塗改或生物殘留',
      ratio: 16,
      stampText: '初檢完成 · 已建檔紀錄',
    },
    data: {
      reportCode: `DC-${rng.int(100, 999)}`,
      metaFields: [
        { label: '收件人', value: victimName },
        { label: '發函人', value: decoySuspect.name },
        { label: '文件日期', value: twoDaysAgoCn },
        { label: '主旨', value: '有關權益及安排爭議之書面申訴' },
      ],
      reportBody: [
        `${victimName}台鑒：`,
        `${complaintLine(decoySuspect.motiveDetail)}此外，${decoyCounterpart.name}近期多次與本人發生爭執，並將責任推到本人身上，令情況更加惡劣。`,
        decoyBucket === 'visitor'
          ? `請閣下收到本函後儘速與本人面談。如情況再無改善，本人將保留追究的權利。`
          : `請閣下收到本函後儘速召開會議跟進。如情況再無改善，本人將保留一切申訴及追究權利。`,
        `${decoySuspect.name}\n敬上`,
      ],
    },
  };

  // Continuous case-wide sample ID counters (NO per-item resets, NO post-lab renaming!)
  const sampleSeq = { stain: 0, fingerprint: 0, fiber: 0, dna: 0 };
  const nextSampleId = (kind: EvidenceSample['kind']): string => {
    sampleSeq[kind] += 1;
    const prefix =
      kind === 'stain' ? 'STN' : kind === 'fingerprint' ? 'FP' : kind === 'fiber' ? 'FIB' : 'DNA';
    return `${prefix}-${String(sampleSeq[kind]).padStart(2, '0')}`;
  };

  const buildDecoyWoundNote = (dName: string, dKind: ReturnType<typeof classifyWeaponKind>) => {
    const injuryDesc =
      weaponKind === 'sharp'
        ? '上胸及側腹銳器創口'
        : weaponKind === 'ligature'
          ? '頸部水平帶狀壓勒痕'
          : '後枕部單一凹陷性鈍傷';
    if (dKind === weaponKind) {
      return {
        note: `${injuryDesc}之寬度與受力面形態，與本「${dName}」近似，單憑形狀未能完全排除，須併同生物跡痕及施力指紋核對。`,
        matches: true,
      };
    }
    const shapeLabel =
      dKind === 'sharp' ? '細窄銳利刃緣' : dKind === 'ligature' ? '柔軟條帶結構' : '鈍厚寬面棱緣';
    return {
      note: `${injuryDesc}特徵與本「${dName}」之${shapeLabel}形態明顯不符。`,
      matches: false,
    };
  };

  const buildNeutralWeaponPreLab = (
    name: string,
    kind: 'sharp' | 'blunt' | 'ligature',
    zone: string
  ) => ({
    title: `沾有深色痕跡的${name}`,
    subtitle: `${zone} · 實體證物`,
    description:
      kind === 'sharp'
        ? `於${zone}內發現的「${name}」，表面與縫隙留有暗沉痕跡與潛伏指紋。`
        : kind === 'ligature'
          ? `於${zone}內發現的「${name}」，材質柔軟，表面留有暗沉微跡與潛伏指紋。`
          : `於${zone}內發現的「${name}」，表面留有暗沉污漬與潛伏指紋，形狀具一定重量。`,
    reportBody: [
      '物件表面留有深色痕跡與潛伏指紋，須送交化驗所確認成分與接觸者樣本是否吻合。',
    ],
  });

  const decoyWeapon1Kind = classifyWeaponKind(decoyWeaponName);
  const decoyWeapon1Wound = buildDecoyWoundNote(decoyWeaponName, decoyWeapon1Kind);
  const decoyWeapon1PreLab = buildNeutralWeaponPreLab(
    decoyWeaponName,
    decoyWeapon1Kind,
    pack.crimeZone
  );
  const decoy1StainMat = rng.pick(['深色茶漬與油痕', '乾涸紅酒斑跡', '深啡色咖啡與鏽跡', '暗色顏料漬']);
  const d1StainId = nextSampleId(decoyWeapon1Kind === 'ligature' ? 'fiber' : 'stain');
  const d1FpId = nextSampleId('fingerprint');
  const d1ExtraMat = '清水漬';
  const d1ExtraId = nextSampleId('stain');
  const evDecoyWeapon: EvidenceItem = {
    id: 'EV-DECOY-WEAPON',
    code: 'E-00',
    type: 'physical',
    role: 'red_herring',
    title: decoyWeapon1PreLab.title,
    subtitle: decoyWeapon1PreLab.subtitle,
    description: decoyWeapon1PreLab.description,
    sourceTruthId: 'T-INN-0',
    sourceKind: 'hotspot',
    sceneZone: 'primary',
    placementCategory: 'weapon',
    isPhysical: true,
    needsLabForClue: true,
    isDecoyWeapon: true,
    canMatchSample: true,
    matchesSuspectId: decoySuspect.id,
    matchesVictim: false,
    woundMatchNote: decoyWeapon1Wound.note,
    woundMatchesVictimInjury: decoyWeapon1Wound.matches,
    mentionedSuspectIds: [decoySuspect.id],
    sampleLabels: [
      `${d1StainId}（表面暗沉污漬，確認為${decoy1StainMat}）`,
      `${d1FpId}（側面平滑處 · 乾燥層紋路）`,
      `${d1ExtraId}（內側邊緣水漬，確認為${d1ExtraMat}）`,
    ],
    samples: [
      {
        id: d1StainId,
        kind: decoyWeapon1Kind === 'ligature' ? 'fiber' : 'stain',
        sourceEvidenceId: 'EV-DECOY-WEAPON',
        locationDesc: '表面暗沉污漬',
        isBlood: false,
        confirmedMaterial: decoy1StainMat,
        matchesVictim: false,
      },
      {
        id: d1FpId,
        kind: 'fingerprint',
        sourceEvidenceId: 'EV-DECOY-WEAPON',
        locationDesc: '側面平滑處',
        layerNote: '乾燥底層（未見擦拭拖痕或血液覆蓋）',
        isForceLayer: false,
        matchesSuspectId: decoySuspect.id,
      },
      {
        id: d1ExtraId,
        kind: 'stain',
        sourceEvidenceId: 'EV-DECOY-WEAPON',
        locationDesc: '內側邊緣水漬',
        isBlood: false,
        confirmedMaterial: d1ExtraMat,
        matchesVictim: false,
      },
    ],
    labResult: {
      summary: `已提取表面跡痕 ${d1StainId}（成分確認為${decoy1StainMat}，非血液）、乾燥層指紋 ${d1FpId}（表面未見刻意擦拭拖痕），以及內側邊緣水漬 ${d1ExtraId}（成分確認為${d1ExtraMat}，非血液）。傷勢比對：${decoyWeapon1Wound.note}請於「樣本比對」核對相關人士樣本。`,
      isAbnormal: false,
      tone: 'info',
      chartKind: 'trace',
      metricLabel: '跡痕與指紋提取狀態',
      normalLabel: '樣本數量',
      normalValue: '3 組待比對',
      measuredLabel: `${decoyWeaponName}樣本`,
      measuredValue: `${d1StainId}（非血跡）· ${d1FpId} · ${d1ExtraId}（非血跡）`,
      ratio: 52,
      stampText: '初檢完成 · 已提取樣本',
    },
    data: {
      reportCode: `OB-${rng.int(200, 899)}`,
      reportBody: decoyWeapon1PreLab.reportBody,
    },
  };

  const decoyWeapon2Kind = classifyWeaponKind(decoyWeapon2Name);
  const decoyWeapon2Wound = buildDecoyWoundNote(decoyWeapon2Name, decoyWeapon2Kind);
  const decoyWeapon2PreLab = buildNeutralWeaponPreLab(
    decoyWeapon2Name,
    decoyWeapon2Kind,
    pack.secondaryZone
  );
  const decoy2Stain = rng.pick(['深色茶漬與油痕', '乾涸紅酒斑跡', '深啡色咖啡與鏽跡', '暗色顏料／墨漬']);
  const d2StainId = nextSampleId(decoyWeapon2Kind === 'ligature' ? 'fiber' : 'stain');
  const d2FpId = nextSampleId('fingerprint');
  const d2ExtraId = nextSampleId('fingerprint');
  const evDecoyWeapon2: EvidenceItem = {
    id: 'EV-DECOY-WEAPON-2',
    code: 'E-00',
    type: 'physical',
    role: 'red_herring',
    title: decoyWeapon2PreLab.title,
    subtitle: decoyWeapon2PreLab.subtitle,
    description: decoyWeapon2PreLab.description,
    sourceTruthId: 'T-INN-0',
    sourceKind: 'hotspot',
    sceneZone: 'secondary',
    placementCategory: 'weapon',
    isPhysical: true,
    needsLabForClue: true,
    isDecoyWeapon: true,
    canMatchSample: true,
    matchesSuspectId: decoySuspect2.id,
    matchesVictim: false,
    woundMatchNote: decoyWeapon2Wound.note,
    woundMatchesVictimInjury: decoyWeapon2Wound.matches,
    mentionedSuspectIds: [decoySuspect2.id],
    sampleLabels: [
      `${d2StainId}（表面暗沉污漬，確認為${decoy2Stain}）`,
      `${d2FpId}（兩端接觸位 · 乾燥層紋路）`,
      `${d2ExtraId}（外側舊磨痕附近 · 殘缺紋路）`,
    ],
    samples: [
      {
        id: d2StainId,
        kind: decoyWeapon2Kind === 'ligature' ? 'fiber' : 'stain',
        sourceEvidenceId: 'EV-DECOY-WEAPON-2',
        locationDesc: '表面暗沉污漬',
        isBlood: false,
        confirmedMaterial: decoy2Stain,
        matchesVictim: false,
      },
      {
        id: d2FpId,
        kind: 'fingerprint',
        sourceEvidenceId: 'EV-DECOY-WEAPON-2',
        locationDesc: '兩端接觸位',
        layerNote: '乾燥底層（未見擦拭拖痕或血液覆蓋）',
        isForceLayer: false,
        matchesSuspectId: decoySuspect2.id,
      },
      {
        id: d2ExtraId,
        kind: 'fingerprint',
        sourceEvidenceId: 'EV-DECOY-WEAPON-2',
        locationDesc: '外側舊磨痕附近',
        layerNote: '殘缺紋路（未能對上在場人士）',
        isForceLayer: false,
      },
    ],
    labResult: {
      summary: `已提取表面跡痕 ${d2StainId}（成分確認為${decoy2Stain}，非血液）、乾燥層指紋 ${d2FpId}（未見選擇性擦拭跡象），以及外側舊磨痕附近殘缺紋 ${d2ExtraId}。傷勢比對：${decoyWeapon2Wound.note}請於「樣本比對」確認與各相關人士之關係。`,
      isAbnormal: false,
      tone: 'info',
      chartKind: 'trace',
      metricLabel: '跡痕與指紋提取狀態',
      normalLabel: '樣本數量',
      normalValue: '3 組待比對',
      measuredLabel: `${decoyWeapon2Name}樣本`,
      measuredValue: `${d2StainId}（非血跡）· ${d2FpId} · ${d2ExtraId}`,
      ratio: 44,
      stampText: '初檢完成 · 已提取樣本',
    },
    data: {
      reportCode: `OB-${rng.int(200, 899)}`,
      reportBody: decoyWeapon2PreLab.reportBody,
    },
  };

  // Physical Weapon — realistic disposition, wound shape match, victim stain/DNA, AND dual-layer fingerprints!
  const weaponDisposition: WeaponDisposition = rng.pick([
    'wiped_return',
    'hidden_corner',
    'improvised_rush',
  ]);
  const dispositionMeta: Record<
    WeaponDisposition,
    { prefix: string; subtitleNote: string; bodyNote: string; coverUpBeat: string }
  > = {
    wiped_return: {
      prefix: '有擦拭痕跡的',
      subtitleNote: '擦拭未淨企圖歸位',
      bodyNote: '外觀顯示物件被放回原位，表面留有紙巾纖維與草率擦拭痕，但接縫與底緣仍殘留生物跡痕及分層指紋。',
      coverUpBeat: `行兇後${killer.name}戴手套或以布料倉促擦拭「${weapon}」中段並放回原位，卻忽略接縫仍殘留死者跡痕，且擦拭拖痕邊緣留下了微弱織紋壓痕與疊於暗紅微痕上方的殘紋。`,
    },
    hidden_corner: {
      prefix: '倉促掩藏的',
      subtitleNote: '倉促掩藏於暗角',
      bodyNote: '物件並非置於日常陳設位置，而是被塞入桌面下緣／櫃縫陰影中，表面帶有滑動摩擦痕與殘留跡痕。',
      coverUpBeat: `行兇後${killer.name}匆忙將「${weapon}」塞入陰影暗角企圖爭取時間，留下明顯血跡滑痕與施力指紋。`,
    },
    improvised_rush: {
      prefix: '急於離場遺留的',
      subtitleNote: '即興取物未及處理',
      bodyNote: '物件擺放角度略顯倉促，一側見疑似局部擦拭痕跡，具體成因及接觸時序須待化驗確認。',
      coverUpBeat: `${killer.name}即興取用現場「${weapon}」行兇，疑因擔心被巡樓人員撞見而未及徹底清理便急於離場製造不在場證明。`,
    },
  };
  const dispInfo = dispositionMeta[weaponDisposition];
  const woundMatchNote =
    weaponKind === 'sharp'
      ? `上胸及側腹銳器創口寬度與刃邊特徵，與本「${weapon}」之刃緣形態高度吻合。`
      : weaponKind === 'ligature'
        ? `頸部水平帶狀壓勒痕寬度與紋理，與本「${weapon}」之帶身規格高度吻合。`
        : `後枕部單一凹陷性創口寬度及鈍角棱緣，與本「${weapon}」撞擊面形態高度吻合。`;
  const dailyPrintOwner = decoySuspect.id !== killer.id ? decoySuspect : witness;
  const wBioId = nextSampleId(weaponKind === 'ligature' ? 'dna' : 'stain');
  const wDailyFpId = nextSampleId('fingerprint');
  const wForceFpId = nextSampleId('fingerprint');

  const wBioLoc =
    weaponKind === 'sharp'
      ? '刃緣與握柄縫隙'
      : weaponKind === 'ligature'
        ? '中段編織縫隙'
        : '底緣接縫凹處';
  const wDailyFpLoc =
    weaponKind === 'sharp'
      ? '刃面平滑處'
      : weaponKind === 'ligature'
        ? '中段帶面平滑處'
        : '側面平滑處';
  const wForceFpLoc =
    weaponKind === 'sharp'
      ? '柄端與握持尾緣'
      : weaponKind === 'ligature'
        ? '兩端折緣與握持位'
        : '尾端折緣與凹槽';
  const wSamples: EvidenceItem['samples'] = [
    {
      id: wBioId,
      kind: weaponKind === 'ligature' ? 'dna' : 'stain',
      sourceEvidenceId: 'EV-WEAPON',
      locationDesc: wBioLoc,
      isBlood: true,
      confirmedMaterial: weaponKind === 'ligature' ? '生物皮屑與微量血液' : '血液',
      matchesVictim: true,
    },
    {
      id: wDailyFpId,
      kind: 'fingerprint',
      sourceEvidenceId: 'EV-WEAPON',
      locationDesc: wDailyFpLoc,
      layerNote: '乾燥底層 · 完整紋路，邊緣被橫向擦拭拖痕截斷',
      isForceLayer: false,
      matchesSuspectId: dailyPrintOwner.id,
    },
    {
      id: wForceFpId,
      kind: 'fingerprint',
      sourceEvidenceId: 'EV-WEAPON',
      locationDesc: wForceFpLoc,
      layerNote: '中段異常擦淨，拖痕邊緣見深色手套織紋壓痕及疊壓於暗紅微痕上方之殘紋',
      isForceLayer: true,
      matchesSuspectId: killer.id,
    },
  ];
  const weaponPreLab = buildNeutralWeaponPreLab(weapon, weaponKind, pack.crimeZone);
  const evWeapon: EvidenceItem = {
    id: 'EV-WEAPON',
    code: 'P-01',
    type: 'physical',
    role: 'core',
    title: weaponPreLab.title,
    subtitle: weaponPreLab.subtitle,
    description: weaponPreLab.description,
    sourceTruthId: 'T-KILL',
    sourceKind: 'hotspot',
    sceneZone: 'primary',
    placementCategory: 'weapon',
    isPhysical: true,
    needsLabForClue: true,
    canMatchSample: true,
    matchesSuspectId: killer.id,
    matchesVictim: true,
    weaponDisposition,
    woundMatchNote,
    woundMatchesVictimInjury: true,
    sampleLabels: [
      `${wBioId}（${wBioLoc} · 待比對跡痕）`,
      `${wDailyFpId}（${wDailyFpLoc} · 乾燥層紋路）`,
      `${wForceFpId}（${wForceFpLoc} · 潛伏殘紋）`,
    ],
    samples: wSamples,
    labResult: {
      summary: `物證中段異常潔淨，可見單方向平行擦拭拖痕截斷底層乾紋並覆於暗紅微痕之上，疑似以布料或手套倉促清理但遺漏縫隙。已提取 ${wBioId}（${wBioLoc}，確認為${weaponKind === 'ligature' ? '皮屑及微量血液' : '血液'}）、乾燥底層截斷紋 ${wDailyFpId}（${wDailyFpLoc}），以及拖痕終端／織紋邊緣殘痕 ${wForceFpId}（${wForceFpLoc}）。傷勢比對：${woundMatchNote}請自行判讀層疊順序並於「樣本比對」核對相關人士。`,
      isAbnormal: true,
      tone: 'info',
      chartKind: 'trace',
      metricLabel: '擦拭拖痕與分層樣本狀態',
      normalLabel: '樣本數量',
      normalValue: '3 組待比對',
      measuredLabel: `${weapon}樣本`,
      measuredValue: `${wBioId} · ${wDailyFpId} · ${wForceFpId}`,
      ratio: 88,
      stampText: '初檢完成 · 見選擇性擦拭痕',
    },
    data: {
      reportCode: `OB-${rng.int(200, 899)}`,
      reportBody: weaponPreLab.reportBody,
    },
  };

  // Physical Chip / Card Log (with MIXED neutral tables — NO red flags!)
  let evChip: EvidenceItem;
  let evWitnessReveal: EvidenceItem;
  const contradictionPairs: ContradictionPair[] = [];

  const killerOrderNum = String(killerIdx + 1).padStart(2, '0');
  const killerAlibiDescMap: Record<TrickSubtype, string> = {
    clock_tamper: `${killer.name}於警署筆錄中宣稱 ${clockEnterTime} 至 ${clockLeaveTime} 身處${alibiZone}，並要求核對${recordUnit}進出紀錄。`,
    proxy_checkin: `${killer.name}於警署筆錄中宣稱 ${alibiFakeTime} 親自於${alibiZone}刷卡進入。`,
    delayed_device: `${killer.name}於警署筆錄中宣稱 ${alibiFakeTime} 親自於${alibiZone}終端操作回報。`,
    forged_access: `${killer.name}於警署筆錄中宣稱 ${alibiFakeTime} 本人持${pack.cardLabel}身處${alibiZone}。`,
    stolen_card: `${killer.name}於警署筆錄中否認案發前曾到${pack.secondaryZone}，並強調${pack.crimeZone}門禁記錄的是${witness.name}的正本${pack.cardLabel}。`,
    loop_recording: `${killer.name}於警署筆錄中宣稱 ${fmtTime(alibiFakeMin - 12)}–${alibiFakeTime} 均在${alibiZone}活動，可查看影音畫面核實。`,
    death_time_shift: `${killer.name}於警署筆錄中宣稱 ${alibiFakeTime} 身處${alibiZone}，並指法醫初報死亡時間窗（${reportedDeathWindow}）與其位置不符。`,
    secret_route: `${killer.name}於警署筆錄中宣稱案發前後身處${alibiZone}，指兩區經主走廊往返需時 14–16 分鐘不可能折返。`,
    double_decoy: `${killer.name}於警署筆錄中宣稱當晚全程留於${alibiZone}，稱證人所見之同款外套背影足以證明自己未曾離開。`,
    staged_discovery: `${killer.name}於警署筆錄中強調死者於 ${alibiFakeTime} 仍曾發送短訊，主張自己離開後死者仍然在生。`,
    recycled_receipt: `${killer.name}於警署筆錄中聲稱 ${alibiFakeTime} 身處館外商戶購買「${prevEventWeekday}限定餐」及熱飲。`,
  };
  const killerAlibiQuoteMap: Record<TrickSubtype, string> = {
    clock_tamper: `「${clockEnterTime} 到 ${clockLeaveTime} 我一直喺${alibiZone}做緊嘢，${recordUnit}有晒進出紀錄，你可以自己去核對。」`,
    proxy_checkin: `「${alibiFakeTime} 我真係喺${alibiZone}，張${pack.cardLabel}都係我本人拍嘅，絕對冇行開過。」`,
    delayed_device: `「${alibiFakeTime} 我喺${alibiZone}部終端仲有系統發送紀錄，點可能同時出現喺${pack.crimeZone}？」`,
    forged_access: `「${alibiFakeTime} 我張${pack.cardLabel}喺${alibiZone}刷過卡，點會係我。」`,
    stolen_card: `「案發前我冇去過${pack.secondaryZone}。門禁機白紙黑字寫係${witness.name}張正本卡喺 ${alibiFakeTime} 拍入${pack.crimeZone}，你問返卡主好過問我。」`,
    loop_recording: `「${fmtTime(alibiFakeMin - 12)} 到 ${alibiFakeTime} 我一直喺${alibiZone}，條錄影帶／錄音有晒紀錄，自己睇啦。」`,
    death_time_shift: `「驗屍初報都寫咗 ${reportedDeathWindow} 先出事啦，${alibiFakeTime} 我喺${alibiZone}做緊嘢，點關我事？」`,
    secret_route: `「由${alibiZone}行大路過${pack.crimeZone}來回最少十五分鐘，${alibiFakeTime} 我啱啱仲喺${alibiZone}，點可能折返？」`,
    double_decoy: `「嗰晚有同事喺${alibiZone}走廊見過著同款外套嘅人，我一直都喺嗰區，你唔好亂咁拉我落水。」`,
    staged_discovery: `「${victimName}喺 ${alibiFakeTime} 仲有發短訊出嚟報平安喎，嗰陣我已經行開咗，點會係我？」`,
    recycled_receipt: `「${alibiFakeTime} 我喺出面鄰街間咖啡小館買緊熱飲同「${prevEventWeekday}限定餐」，單據應該仲喺袋入面呀。」`,
  };
  const killerAlibiTimelineLocation =
    trickSubtype === 'staged_discovery' || trickSubtype === 'stolen_card'
      ? '未交代位置'
      : trickSubtype === 'recycled_receipt'
        ? '鄰街夜間咖啡小館'
        : alibiZone;
  const killerTimelineSupersededByContradictionIds = ['CP-1', 'CP-2'];
  const evKillerAlibiTestimony: EvidenceItem = {
    id: 'EV-T-KILLER',
    code: `T-${killerOrderNum}a`,
    type: 'testimony',
    role: 'alibi_fake',
    title: `${killer.name}口供（行蹤）`,
    subtitle: `警署筆錄 · ${dateCnForMin(alibiFakeMin)} 行蹤陳述`,
    description: `${dateCnForMin(alibiFakeMin)}：${killerAlibiDescMap[trickSubtype]}`,
    sourceTruthId: 'T-FAKE-ALIBI',
    sourceKind: 'interrogation',
    timelineEvents: [
      {
        id: 'TL-KILLER-ALIBI',
        dateLabel: shortSlashDateForMin(trickSubtype === 'clock_tamper' ? clockSurfaceLeaveMin : alibiFakeMin),
        time: trickSubtype === 'clock_tamper' ? clockLeaveTime : alibiFakeTime,
        sortMinutes: trickSubtype === 'clock_tamper' ? clockSurfaceLeaveMin : alibiFakeMin,
        actor: killer.name,
        location: killerAlibiTimelineLocation,
        summary: `口供宣稱：${killerAlibiDescMap[trickSubtype].replace(`${killer.name}於警署筆錄中`, '')}`,
        sourceCode: `T-${killerOrderNum}a`,
        kind: 'testimony',
        layer: 'surface',
        supersededByContradictionIds: killerTimelineSupersededByContradictionIds,
      },
    ],
    data: {
      speakerId: killer.id,
      speakerName: `${killer.name}（${killer.role}）`,
      quote: killerAlibiQuoteMap[trickSubtype],
    },
  };

  if (trickSubtype === 'clock_tamper') {
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: `${recordUnit}儲存晶片`,
      subtitle: '門禁系統 · 實體儲存元件',
      description: `自走廊${recordUnit}拆出之儲存晶片。下表為系統顯示的當晚${accessNoun}進出紀錄；晶片內嵌的「終端校時紀錄」須送交政府化驗所讀取。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'primary',
      placementCategory: 'device_chip',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        {
          id: 'TL-CHIP-S1',
          dateLabel: shortSlashDateForMin(inn0ChipEnterMin),
          time: fmtTime(inn0ChipEnterMin),
          sortMinutes: inn0ChipEnterMin,
          actor: innocents[0].name,
          location: otherZone,
          summary: `門禁終端顯示${innocents[0].name}進入${otherZone}`,
          sourceCode: 'P-02',
          kind: 'record',
        },
        {
          id: 'TL-CHIP-S2',
          dateLabel: shortSlashDateForMin(inn0ChipLeaveMin),
          time: fmtTime(inn0ChipLeaveMin),
          sortMinutes: inn0ChipLeaveMin,
          actor: innocents[0].name,
          location: otherZone,
          summary: `門禁終端顯示${innocents[0].name}離開${otherZone}`,
          sourceCode: 'P-02',
          kind: 'record',
        },
        {
          id: 'TL-CHIP-S3',
          dateLabel: shortSlashDateForMin(clockSurfaceEnterMin),
          time: clockEnterTime,
          sortMinutes: clockSurfaceEnterMin,
          actor: killer.name,
          location: alibiZone,
          summary: `${recordUnit}顯示${killer.name}進入${alibiZone}`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        },
        {
          id: 'TL-CHIP-RAW',
          dateLabel: shortSlashDateForMin(clockSurfaceLeaveMin),
          time: clockLeaveTime,
          sortMinutes: clockSurfaceLeaveMin,
          actor: killer.name,
          location: alibiZone,
          summary: `${recordUnit}顯示${killer.name}於 ${clockEnterTime} 進入、${clockLeaveTime} 離開${alibiZone}`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        },
        {
          id: 'TL-CHIP-S5',
          dateLabel: shortSlashDateForMin(discoveryMin),
          time: discoveryTime,
          sortMinutes: discoveryMin,
          actor: '當值巡樓員',
          location: pack.crimeZone,
          summary: patrolOpenSummary,
          sourceCode: 'P-02',
          kind: 'record',
        },
        {
          id: 'TL-CHIP-LAB',
          dateLabel: shortSlashDateForMin(clockCalibrateLocalMin - clockShift),
          time: fmtTime(clockCalibrateLocalMin - clockShift),
          sortMinutes: clockCalibrateLocalMin - clockShift,
          actor: `${alibiZone}${recordUnit}`,
          location: alibiZone,
          summary: `校時紀錄：標準時間 ${fmtIsoDateTime(clockCalibrateLocalMin - clockShift)} 時機器顯示 ${fmtTime(clockCalibrateLocalMin)}`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        },
        {
          id: 'TL-CHIP-LAB-1',
          dateLabel: shortSlashDateForMin(clockSurfaceEnterMin - clockShift),
          time: fmtTime(clockSurfaceEnterMin - clockShift),
          sortMinutes: clockSurfaceEnterMin - clockShift,
          actor: killer.name,
          location: alibiZone,
          summary: `換算標準時間後${killer.name}實際於 ${fmtTime(clockSurfaceEnterMin - clockShift)} 進入${alibiZone}`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        },
        {
          id: 'TL-CHIP-LAB-2',
          dateLabel: shortSlashDateForMin(clockSurfaceLeaveMin - clockShift),
          time: realEventTime,
          sortMinutes: clockSurfaceLeaveMin - clockShift,
          actor: killer.name,
          location: alibiZone,
          summary: `換算標準時間後${killer.name}實際於 ${realEventTime} 離開${alibiZone}`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        },
      ],
      labResult: {
        summary: `讀法：下表記錄表層各次${accessNoun}動作在當晚的「當時機器時間」與「真實標準時間」（依真實時間先後排序）。各${independentClockNoun}時鐘獨立，只有被調校的終端會出現時差。`,
        isAbnormal: true,
        tone: 'info',
        chartKind: 'clock',
        metricLabel: '各終端時間對照紀錄',
        headers: ['終端位置', '當時機器時間', '真實標準時間'],
        extraRows: [
          {
            sortMin: inn0ChipEnterMin,
            colA: `${otherZone}${recordUnit}（進入）`,
            colB: fmtIsoDateTime(inn0ChipEnterMin),
            colC: fmtIsoDateTime(inn0ChipEnterMin),
          },
          {
            sortMin: inn0ChipLeaveMin,
            colA: `${otherZone}${recordUnit}（離開）`,
            colB: fmtIsoDateTime(inn0ChipLeaveMin),
            colC: fmtIsoDateTime(inn0ChipLeaveMin),
          },
          {
            sortMin: clockSurfaceEnterMin - clockShift,
            colA: `${alibiZone}${recordUnit}（進入）`,
            colB: fmtIsoDateTime(clockSurfaceEnterMin),
            colC: fmtIsoDateTime(clockSurfaceEnterMin - clockShift),
          },
          {
            sortMin: clockSurfaceLeaveMin - clockShift,
            colA: `${alibiZone}${recordUnit}（離開）`,
            colB: fmtIsoDateTime(clockSurfaceLeaveMin),
            colC: fmtIsoDateTime(clockSurfaceLeaveMin - clockShift),
          },
          {
            sortMin: discoveryMin,
            colA: `${pack.crimeZone}${recordUnit}（進入）`,
            colB: fmtIsoDateTime(discoveryMin),
            colC: fmtIsoDateTime(discoveryMin),
          },
        ]
          .sort((a, b) => a.sortMin - b.sortMin)
          .map(({ colA, colB, colC }) => ({ colA, colB, colC })),
        stampText: '檢驗完成 · 校時紀錄已提取',
      },
      data: {
        metaFields: [
          { label: '設備範圍', value: '各區門禁終端' },
          { label: '原始狀態', value: `下表僅為表面${accessNoun}清單；校時日誌需化驗讀取` },
        ],
        headers: [`${accessNoun}時間`, accessHolderLabel, '區域', '動作'],
        rows: [
          [fmtIsoDateTime(inn0ChipEnterMin), innocents[0].name, otherZone, '進入'],
          [fmtIsoDateTime(inn0ChipLeaveMin), innocents[0].name, otherZone, '離開'],
          [fmtIsoDateTime(clockSurfaceEnterMin), killer.name, alibiZone, '進入'],
          [fmtIsoDateTime(clockSurfaceLeaveMin), killer.name, alibiZone, '離開'],
          [fmtIsoDateTime(discoveryMin), patrolActorLabel, pack.crimeZone, '進入'],
        ],
      },
    };

    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}手機照片與 EXIF`,
      subtitle: `證人提供 · ${fmtExifDateTime(clockSurfaceLeaveMin - clockShift)} 網路自動校時`,
      description: `${witness.name}交出當晚於走廊處理私事時拍攝的原始照片，EXIF 內嵌標準網路時間戳。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-PHOTO',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `${witness.name}手機照片 EXIF 記錄 ${realEventTime} 拍攝${killer.name}離開${alibiZone}門口（背景螢幕顯示 ${clockLeaveTime}）`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: '自動對時照片（UTC+8）',
        exif: [
          { label: '拍攝對象', value: `${killer.name}離開${alibiZone}門口` },
          { label: '手機記錄時間', value: `${fmtExifDateTime(clockSurfaceLeaveMin - clockShift)}（自動校時）` },
          { label: '相片背景螢幕', value: fmtIsoDateTime(clockSurfaceLeaveMin) },
        ],
      },
    };

    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：${alibiZone}時鐘遭調快 ${clockShift} 分鐘`,
        clashLine: `${killer.name}聲稱 ${clockLeaveTime} 身處${alibiZone}，但化驗所提取之校時日誌顯示該機被手動調快 ${clockShift} 分鐘。`,
        detailLine: `真實${accessNoun}時間為 ${realEventTime}，案發時段（${deathWindow}）並無有效不在場證明。`,
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：EXIF 標準時間相差 ${clockShift} 分鐘`,
        clashLine: `${witness.name}手機照片證實 ${killer.name} 於標準時間 ${realEventTime} 已離開${alibiZone}，與宣稱之 ${clockLeaveTime} 矛盾。`,
        detailLine: '背景顯示時間與網路標準時間存在明顯人為偏移。',
        derivedCardId: 'CX-2',
      }
    );
  } else if (trickSubtype === 'proxy_checkin') {
    const earliestSwipeTime = fmtTime(proxyRefSwipeMin);
    const describeCctvBuildRelative = (personHeightCm: number, refKillerHeightCm: number): string => {
      const diff = refKillerHeightCm - personHeightCm;
      if (diff >= 8) return '偏矮（頭頂低於讀卡機基準線）';
      if (personHeightCm >= 177) return '偏高（頭頂明顯高於讀卡機基準線）';
      return '中等偏高（頭頂接近或略高於讀卡機基準線）';
    };
    const witnessBuildObs = describeCctvBuildRelative(witness.heightCm ?? 162, killer.heightCm ?? 174);
    const refBuildObs = describeCctvBuildRelative(proxyRefInnocent.heightCm ?? 174, killer.heightCm ?? 174);
    const witnessReachHand = witness.handedness === 'left' ? '左' : '右';
    const refReachHand = proxyRefInnocent.handedness === 'left' ? '左' : '右';
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: '門禁與監控儲存卡',
      subtitle: '安保系統 · 實體記憶卡',
      description: `自走廊安保主機取出之記憶卡。一般終端僅能讀取表層「拍卡日誌」（無畫面）；與拍卡時段同步之監控關鍵幀畫面存放於加密分區，須送交化驗所還原。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'primary',
      placementCategory: 'device_chip',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        {
          id: 'TL-CHIP-S1',
          dateLabel: shortSlashDateForMin(proxyRefSwipeMin),
          time: earliestSwipeTime,
          sortMinutes: proxyRefSwipeMin,
          actor: proxyRefInnocent.name,
          location: otherZone,
          summary: `門禁系統顯示${proxyRefInnocent.name}於${otherZone}拍卡進入`,
          sourceCode: 'P-02',
          kind: 'record',
        },
        {
          id: 'TL-CHIP-RAW',
          dateLabel: shortSlashDateForMin(alibiFakeMin),
          time: alibiFakeTime,
          sortMinutes: alibiFakeMin,
          actor: killer.name,
          location: alibiZone,
          summary: `門禁系統顯示${killer.name}拍卡進入${alibiZone}`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        },
        {
          id: 'TL-CHIP-S3',
          dateLabel: shortSlashDateForMin(discoveryMin),
          time: discoveryTime,
          sortMinutes: discoveryMin,
          actor: '當值巡樓員',
          location: pack.crimeZone,
          summary: `巡樓員總卡開啟${pack.crimeZone}巡查`,
          sourceCode: 'P-02',
          kind: 'record',
        },
        {
          id: 'TL-CHIP-LAB',
          dateLabel: shortSlashDateForMin(alibiFakeMin),
          time: alibiFakeTime,
          sortMinutes: alibiFakeMin,
          actor: `${alibiZone}監控`,
          location: alibiZone,
          summary: `關鍵幀觀察：拍卡者身形${witnessBuildObs}，伸${witnessReachHand}手拍卡（輔助參考）；畫面解像度有限，未能確認身份`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        },
      ],
      labResult: {
        summary: '已從加密分區還原對應時段之監控關鍵幀。受斜角鏡頭與解像度限制，僅作身形相對參照與動作觀察（伸手左右僅屬輔助線索，單憑畫面未能確認身份）。',
        isAbnormal: true,
        tone: 'info',
        chartKind: 'count',
        metricLabel: '同步監控關鍵幀觀察紀錄',
        headers: ['時間與區域', '身形相對參照', '伸手拍卡側（輔助）', '衣著／隨身物'],
        extraRows: [
          {
            colA: `${fmtIsoDateTime(proxyRefSwipeMin)} ${otherZone}`,
            colB: refBuildObs,
            colC: `伸${refReachHand}手`,
            colD: '深色外套，攜隨身文件夾',
          },
          {
            colA: `${fmtIsoDateTime(alibiFakeMin)} ${alibiZone}`,
            colB: witnessBuildObs,
            colC: `伸${witnessReachHand}手`,
            colD: '深色上衣，單手拎一般隨身袋',
          },
          {
            colA: `${fmtIsoDateTime(discoveryMin)} ${pack.crimeZone}`,
            colB: '制服當值人員',
            colC: '雙手執巡查用具',
            colD: '當值巡查開門（非關係人）',
          },
        ],
        stampText: '檢驗完成 · 關鍵幀觀察已提取',
      },
      data: {
        metaFields: [
          { label: '紀錄日期', value: dateIsoForMin(alibiFakeMin) },
          { label: '設備範圍', value: `${otherZone}、${alibiZone}及${pack.crimeZone}` },
          { label: '讀取限制', value: '表層僅含拍卡文字日誌；加密關鍵幀畫面待化驗提取' },
        ],
        headers: ['時間', '區域', '登記卡主', '動作'],
        rows: [
          [fmtIsoDateTime(proxyRefSwipeMin), otherZone, proxyRefInnocent.name, '拍卡進入'],
          [fmtIsoDateTime(alibiFakeMin), alibiZone, killer.name, '拍卡進入'],
          [fmtIsoDateTime(discoveryMin), pack.crimeZone, '當值巡樓員（總卡）', '開啟巡查'],
        ],
      },
    };

    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}手機代刷對話紀錄`,
      subtitle: `證人交出 · ${fmtChatDateTime(alibiFakeMin)} 即時通訊備份`,
      description: `${witness.name}因擔心擅自代刷受處分而隱瞞，遭追問後承認替${killer.name}代刷${pack.cardLabel}並交出對話備份。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-CHAT-REQ',
          dateLabel: shortSlashDateForMin(alibiFakeMin - 8),
          time: fmtTime(alibiFakeMin - 8),
          sortMinutes: alibiFakeMin - 8,
          actor: killer.name,
          location: '即時通訊',
          summary: `${killer.name}傳訊請求${witness.name}於 ${alibiFakeTime} 代刷卡`,
          sourceCode: 'M-01',
          kind: 'device',
        },
        {
          id: 'TL-WIT-CHAT',
          dateLabel: shortSlashDateForMin(alibiFakeMin),
          time: alibiFakeTime,
          sortMinutes: alibiFakeMin,
          actor: witness.name,
          location: alibiZone,
          summary: `${witness.name}於 ${alibiFakeTime} 回報已替${killer.name}完成代刷`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: `與「${killer.name}」的對話`,
        chat: [
          {
            sender: killer.name,
            time: fmtChatDateTime(alibiFakeMin - 8),
            text: `唔該陣間 ${alibiFakeTime} 幫我喺${alibiZone}拍一下張卡，我趕住處理急事。`,
          },
          {
            sender: witness.name,
            time: fmtChatDateTime(alibiFakeMin),
            text: `好啦，${alibiFakeTime} 張卡我幫你刷咗啦，你快啲返嚟。`,
            mine: true,
          },
        ],
      },
    };

    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'physical',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：${alibiFakeTime} 拍卡者身形與卡主不符`,
        clashLine: `${killer.name}聲稱 ${alibiFakeTime} 本人在${alibiZone}拍卡，但關鍵幀顯示拍卡者身形${witnessBuildObs}且伸${witnessReachHand}手拍卡（輔助觀察），與卡主${killer.name}的體型檔案有明顯落差。`,
        detailLine: '畫面解像度有限未能單憑影像確認身份，但已足夠懷疑拍卡者並非卡主本人；需併合其他紀錄鎖定代刷者。',
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'cognition',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：${pack.cardLabel}由他人代刷`,
        clashLine: `通訊紀錄證實 ${alibiFakeTime} 之打卡操作由${witness.name}代勞，${killer.name}本人並不在場。`,
        detailLine: '假不在場證明已被證人及對話紀錄推翻。',
        derivedCardId: 'CX-2',
      }
    );
  } else if (trickSubtype === 'delayed_device') {
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: '終端排程與快取儲存模組',
      subtitle: '系統紀錄 · 實體快取晶片',
      description: `由${alibiZone}終端機取出之快取模組。表面只列出訊息與作業觸發時間，真正的「排程建立時間」與手動／自動標記須由化驗所讀取。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'primary',
      placementCategory: 'device_chip',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        {
          id: 'TL-CHIP-S1',
          dateLabel: shortSlashDateForMin(inn0SingleSwipeMin),
          time: fmtTime(inn0SingleSwipeMin),
          sortMinutes: inn0SingleSwipeMin,
          actor: innocents[0].name,
          location: alibiZone,
          summary: `終端顯示${innocents[0].name}提交常規紀錄`,
          sourceCode: 'P-02',
          kind: 'record',
        },
        {
          id: 'TL-CHIP-RAW',
          dateLabel: shortSlashDateForMin(alibiFakeMin),
          time: alibiFakeTime,
          sortMinutes: alibiFakeMin,
          actor: killer.name,
          location: alibiZone,
          summary: `系統紀錄顯示${killer.name}名下帳號於${alibiZone}送出作業`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        },
        {
          id: 'TL-CHIP-S3',
          dateLabel: shortSlashDateForMin(discoveryMin),
          time: discoveryTime,
          sortMinutes: discoveryMin,
          actor: '當值巡樓員',
          location: alibiZone,
          summary: '終端發送異常通報紀錄',
          sourceCode: 'P-02',
          kind: 'record',
        },
        {
          id: 'TL-CHIP-LAB',
          dateLabel: shortSlashDateForMin(alibiFakeMin - clockShift),
          time: realEventTime,
          sortMinutes: alibiFakeMin - clockShift,
          actor: `${alibiZone}終端`,
          location: alibiZone,
          summary: `排程日誌：作業早於 ${fmtIsoDateTime(alibiFakeMin - clockShift)} 預設，${alibiFakeTime} 為自動觸發`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        },
      ],
      labResult: {
        summary: '已還原作業觸發日誌：下表列出「表面觸發時間」、「指令建立時間」及執行模式，請自行核對是否屬於本人即時操作。',
        isAbnormal: true,
        tone: 'info',
        chartKind: 'clock',
        metricLabel: '排程任務建立與觸發對照',
        headers: ['帳戶', '建立時間', '表面觸發', '執行模式'],
        extraRows: rng.shuffle([
          { colA: innocents[0].name, colB: fmtIsoDateTime(inn0SingleSwipeMin), colC: fmtIsoDateTime(inn0SingleSwipeMin), colD: '即時手動' },
          { colA: killer.name, colB: fmtIsoDateTime(alibiFakeMin - clockShift), colC: fmtIsoDateTime(alibiFakeMin), colD: '定時排程' },
          { colA: '系統自動備份', colB: fmtIsoDateTime(killMin - 90), colC: fmtIsoDateTime(killMin + 30), colD: '定時排程' },
        ]),
        stampText: '檢驗完成 · 排程日誌已提取',
      },
      data: {
        metaFields: [
          { label: '設備範圍', value: `${alibiZone}工作終端` },
          { label: '原始狀態', value: '下表僅顯示表面觸發時間；排程來源須化驗讀取' },
        ],
        headers: ['表面時間', '帳戶持有人', '作業內容'],
        rows: [
          [fmtIsoDateTime(inn0SingleSwipeMin), innocents[0].name, '提交常規紀錄'],
          [fmtIsoDateTime(alibiFakeMin), killer.name, '發送狀態回報'],
          [fmtIsoDateTime(discoveryMin), '當值巡樓員', '通報異常'],
        ],
      },
    };

    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}走廊目擊照片與 EXIF`,
      subtitle: `證人交出 · ${fmtExifDateTime(alibiFakeMin)} 自動校時照片`,
      description: `${witness.name}交出當晚行經走廊時拍下之照片，證實 ${alibiFakeTime} 當刻${alibiZone}燈光全黑、根本無人操作終端。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-EMPTY',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `${witness.name}自動校時照片顯示 ${alibiFakeTime} 時${alibiZone}內完全空無一人`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: '自動對時照片（UTC+8）',
        exif: [
          { label: '拍攝時間', value: `${fmtExifDateTime(alibiFakeMin)}（網路自動校時）` },
          { label: '畫面地點', value: `${alibiZone}入口與內部` },
          { label: '畫面異常', value: '燈光全暗且終端前無人，僅見螢幕亮起自動傳送' },
        ],
      },
    };

    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：${alibiFakeTime} 紀錄實為 ${realEventTime} 預設定時排程`,
        clashLine: `${killer.name}聲稱 ${alibiFakeTime} 親自於${alibiZone}操作終端，但快取日誌證實該作業早在 ${realEventTime} 設定，屬於自動定時觸發。`,
        detailLine: `案發時段（${deathWindow}）並無任何證據證明本人身處${alibiZone}。`,
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：照片證實 ${alibiFakeTime} ${alibiZone}空無一人`,
        clashLine: `${witness.name}提供之自動校時照片證實 ${alibiFakeTime} 時${alibiZone}無人操作，直接推翻${killer.name}之口供。`,
        detailLine: '所謂在場紀錄只是無人看守的終端自動發出。',
        derivedCardId: 'CX-2',
      }
    );
  } else if (trickSubtype === 'loop_recording') {
    const loopStart = fmtTime(alibiFakeMin - 12);
    const loopMid = fmtTime(alibiFakeMin - 6);
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: '監控影音緩衝記憶卡',
      subtitle: '安保系統 · 實體影音儲存元件',
      description: `自${alibiZone}監控主機拆出之緩衝記憶卡。下表為表面連續播放時段；影格雜湊值、背景空調頻譜與報時訊號對照須送交化驗所讀取。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'primary',
      placementCategory: 'device_chip',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        {
          id: 'TL-CHIP-S1',
          dateLabel: shortSlashDateForMin(alibiFakeMin - 24),
          time: fmtTime(alibiFakeMin - 24),
          sortMinutes: alibiFakeMin - 24,
          actor: `${alibiZone}監控畫面`,
          location: alibiZone,
          summary: `早段監控存檔：${fmtTime(alibiFakeMin - 24)}–${loopStart} 走廊無人經過`,
          sourceCode: 'P-02',
          kind: 'record',
        },
        makeWindowTimeline({
          id: 'TL-CHIP-RAW',
          startMin: alibiFakeMin - 12,
          endMin: alibiFakeMin,
          actor: `${alibiZone}監控畫面`,
          location: alibiZone,
          summary: `表面連續片段顯示${alibiZone}內維持活動影像`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        }),
        {
          id: 'TL-CHIP-S3',
          dateLabel: shortSlashDateForMin(discoveryMin),
          time: discoveryTime,
          sortMinutes: discoveryMin,
          actor: '巡樓員',
          location: alibiZone,
          summary: '監控存檔記錄巡樓員通報現場',
          sourceCode: 'P-02',
          kind: 'record',
        },
        {
          id: 'TL-CHIP-LAB',
          dateLabel: shortSlashDateForMin(alibiFakeMin - 6),
          time: loopMid,
          sortMinutes: alibiFakeMin - 6,
          actor: '影音緩衝檢驗',
          location: alibiZone,
          summary: `影格雜湊對照：${loopMid}–${alibiFakeTime} 區段與 ${loopStart}–${loopMid} 數據完全相同，且空調底噪中斷`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        },
      ],
      labResult: {
        summary: '已提取各時段影格雜湊碼（Hash）、背景空調底噪頻譜及報時訊號紀錄，請自行對照連續性。',
        isAbnormal: true,
        tone: 'info',
        chartKind: 'audio',
        metricLabel: '影格與環境音頻對照表',
        headers: ['播放時段', '影格雜湊碼', '空調底噪', '報時訊號'],
        extraRows: [
          { colA: `${fmtIsoDateTime(alibiFakeMin - 12)}–${loopMid}`, colB: 'H-7A2F', colC: '連續 52dB', colD: `吻合 ${loopStart}` },
          { colA: `${fmtIsoDateTime(alibiFakeMin - 6)}–${alibiFakeTime}`, colB: 'H-7A2F', colC: '第 1 分中斷後循環', colD: `偏移 6 分（${loopStart}）` },
          { colA: `${fmtIsoDateTime(alibiFakeMin)} 後`, colB: 'H-9C1E', colC: '恢復連續', colD: `吻合 ${alibiFakeTime}` },
        ],
        stampText: '檢驗完成 · 影音緩衝數據已提取',
      },
      data: {
        metaFields: [
          { label: '設備位置', value: `${alibiZone}監控緩衝主機` },
          { label: '原始狀態', value: '表面時間軸連續，底層影格與音頻須化驗讀取' },
        ],
        headers: ['時間區段', '畫面顯示內容', '檔案狀態'],
        rows: [
          [`${fmtIsoDateTime(alibiFakeMin - 24)}–${loopStart}`, '走廊無人經過', '已存檔'],
          [`${fmtIsoDateTime(alibiFakeMin - 12)}–${alibiFakeTime}`, `${killer.name}區內活動影格`, '連續播放'],
          [fmtIsoDateTime(discoveryMin), '巡樓員通報現場', '已存檔'],
        ],
      },
    };
    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}廣播報時訊息紀錄`,
      subtitle: `證人提供 · ${fmtChatDateTime(alibiFakeMin)} 即時通訊時間戳`,
      description: `${witness.name}交出當晚行經${alibiZone}附近時發送的即時訊息，記錄當刻大廈整點報時與空調突然停擺的實際時間。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-LOOP',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `即時訊息記錄 ${alibiFakeTime} ${pack.orgLabel}冷氣曾短暫重啟且廣播播放正常報時`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: '即時環境記錄訊息（UTC+8）',
        chat: [
          { sender: witness.name, time: fmtChatDateTime(alibiFakeMin), text: `啱啱 ${alibiFakeTime} 廣播報完時，冷氣突然停咗兩分鐘，走廊仲聽唔見入面有聲。`, mine: true },
          { sender: '值班群組', time: fmtChatDateTime(alibiFakeMin + 1), text: '收到，應該例行自動除霜重啟。' },
        ],
      },
    };
    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'physical',
        acceptedReasons: ['physical', 'spacetime'],
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：${loopMid}–${alibiFakeTime} 影像雜湊值完全重複`,
        clashLine: `${killer.name}援引監控片段證明 ${alibiFakeTime} 身處${alibiZone}，但化驗顯示該段影格雜湊值與 ${loopStart}–${loopMid} 完全重複且底噪斷裂。`,
        detailLine: '兩組獨立來源對照顯示該段畫面並非即時紀錄。',
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：現場報時與即時環境訊息不符`,
        clashLine: `${witness.name}於 ${alibiFakeTime} 的即時訊息證實當時空調重啟且區內無動靜，與${killer.name}宣稱之連續活動說法矛盾。`,
        detailLine: '環境時間座標推翻原宣稱之在場時段。',
        derivedCardId: 'CX-2',
      }
    );
  } else if (trickSubtype === 'death_time_shift') {
    const heatStart = fmtTime(killMin + 4);
    const heatPeak = fmtTime(killMin + 22);
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: '中央溫控與環境日誌模組',
      subtitle: '環控系統 · 實體儲存晶片',
      description: `自${pack.crimeZone}溫控面板後方取出之日誌模組。面板表面只顯示目前設定；案發前後室內溫度變化曲線須送交化驗所讀取並重新核對冷卻模型。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'primary',
      placementCategory: 'device_chip',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        makePointTimeline({
          id: 'TL-CHIP-S1',
          minutes: killMin - 10,
          actor: `${pack.crimeZone}溫控`,
          location: pack.crimeZone,
          summary: `溫控模組記錄${pack.crimeZone}基準室溫維持 22.0°C`,
          sourceCode: 'P-02',
          kind: 'record',
        }),
        makePointTimeline({
          id: 'TL-CHIP-S2',
          minutes: discoveryMin,
          actor: `${pack.crimeZone}溫控`,
          location: pack.crimeZone,
          summary: '發現現場時表面顯示回復 22.5°C',
          sourceCode: 'P-02',
          kind: 'record',
        }),
        makeWindowTimeline({
          id: 'TL-CHIP-LAB',
          startMin: killMin - 5,
          endMin: killMin + 5,
          actor: '環境溫控修正',
          location: pack.crimeZone,
          summary: `室溫於 ${heatStart} 後上升 +${tempRiseC}°C（由 22.0°C 升至 ${(22 + Number(tempRiseC)).toFixed(1)}°C）；依實測曲線重算死亡窗口為 ${deathWindow}`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        }),
      ],
      labResult: {
        summary: `已提取${pack.crimeZone}當晚室溫曲線。初報採用基準室溫 22.0°C，推估死亡窗口為 ${reportedDeathWindow}；實測於 ${heatStart} 由 22.0°C 升至 ${(22 + Number(tempRiseC)).toFixed(1)}°C（+${tempRiseC}°C），冷卻因而放緩，窗口前移至 ${deathWindow}。`,
        isAbnormal: true,
        tone: 'info',
        chartKind: 'temp',
        metricLabel: '室溫紀錄與冷卻修正表',
        headers: ['紀錄時間', '實測室溫', '調節動作', '重算死亡窗口參考'],
        extraRows: [
          { colA: fmtIsoDateTime(killMin - 10), colB: '22.0°C', colC: '恒溫自動模式', colD: '基準參數' },
          { colA: fmtIsoDateTime(killMin + 4), colB: '22.4°C', colC: '手動調升暖風/停冷', colD: '冷卻速率放緩' },
          { colA: fmtIsoDateTime(killMin + 22), colB: `${(22 + Number(tempRiseC)).toFixed(1)}°C`, colC: '高溫維持 18 分鐘', colD: `對應 ${deathWindow}` },
        ],
        stampText: '檢驗完成 · 溫控曲線已提取',
      },
      data: {
        metaFields: [
          { label: '設備範圍', value: `${pack.crimeZone}獨立溫控終端` },
          { label: '原始狀態', value: '表面顯示目前室溫；歷史曲線須化驗讀取' },
        ],
        headers: ['時間', '位置', '表面讀數'],
        rows: [
          [fmtIsoDateTime(killMin - 10), pack.crimeZone, '22.0°C'],
          [fmtIsoDateTime(discoveryMin), pack.crimeZone, '22.5°C（發現時已回復常溫）'],
        ],
      },
    };
    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}走廊體感備忘與溫控照片`,
      subtitle: `證人提供 · ${fmtExifDateTime(killMin + 4)} 自動校時相片`,
      description: `${witness.name}交出當晚行經${pack.crimeZone}門外時因感覺異常悶熱而隨手拍下之公共走廊電子溫度計相片。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-TEMP',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `證人相片記錄 ${heatStart} 現場周邊顯示異常升溫至 ${(22 + Number(tempRiseC)).toFixed(1)}°C`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: '自動對時照片（UTC+8）',
        exif: [
          { label: '拍攝時間', value: `${fmtExifDateTime(killMin + 4)}（網路自動校時）` },
          { label: '顯示溫度', value: `${(22 + Number(tempRiseC)).toFixed(1)}°C（高於鄰室基準約 ${tempRiseC}°C）` },
          { label: '證人備註', value: '當時感應出風口已無冷風，室內明顯悶熱' },
        ],
      },
    };
    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'physical',
        acceptedReasons: ['physical', 'spacetime'],
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：環境升溫 +${tempRiseC}°C 改變死亡窗口`,
        clashLine: `${killer.name}以初報死亡窗口（${reportedDeathWindow}）作為不在場證明依據，但溫控日誌證實室溫於 ${heatStart} 異常升高，修正後窗口前移至 ${deathWindow}。`,
        detailLine: '初報採標準室溫 22.0°C 推估，與實測環境條件不符，導致死亡時間窗口前移。',
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'spacetime',
        acceptedReasons: ['spacetime', 'physical'],
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：異常升溫發生時間早於宣稱在場時刻`,
        clashLine: `${witness.name}於 ${heatStart} 拍下異常悶熱與高溫紀錄，顯示${pack.crimeZone}環境於 ${alibiFakeTime} 前已被干擾，與表面死亡窗口前提不符。`,
        detailLine: '當事人引述之表面時段不足以構成有效不在場證明。',
        derivedCardId: 'CX-2',
      }
    );
  } else if (trickSubtype === 'secret_route') {
    const openSec = rng.int(90, 110);
    routeOpenSec = openSec;
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: '後勤服務通道消防門磁力紀錄',
      subtitle: '後勤服務通道消防門 · 無身份辨識機能',
      description: `自後勤服務通道消防門取出之磁力日誌，僅記錄門扇推開時間與秒數，無刷卡讀寫功能。此門通往連接${alibiZone}後方與${pack.crimeZone}側廊之捷徑通道。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'primary',
      placementCategory: 'device_chip',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        makePointTimeline({
          id: 'TL-CHIP-LAB',
          minutes: killMin - 1,
          actor: '消防防火門磁力紀錄',
          location: '後勤服務通道消防門',
          summary: `無讀卡通道於 ${fmtTime(killMin - 1)} 被推開 ${openSec} 秒；實測通道往返${alibiZone}與${pack.crimeZone}僅需 1 分 40 秒`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        }),
      ],
      labResult: {
        summary: '已提取防火門磁力啟閉秒數及兩區距離實測表（註：防火門並無身份識別晶片），請自行與宣稱之移動耗時核對。',
        isAbnormal: true,
        tone: 'info',
        chartKind: 'route',
        metricLabel: '動線距離與防火門啟閉紀錄',
        headers: ['路線 / 事件', '啟閉時間', '實測耗時 / 秒數', '備註'],
        extraRows: [
          { colA: '主走廊大路', colB: '常規動線', colC: '單程 7–8 分（來回 15 分）', colD: '設電子門禁' },
          { colA: '後勤消防通道', colB: fmtTime(killMin - 1), colC: `門扇推開 ${openSec} 秒`, colD: '實測來回 1 分 40 秒' },
          { colA: '日間巡檢紀錄', colB: '18:00', colC: '門扇推開 24 秒', colD: '保潔員登記' },
        ],
        stampText: '檢驗完成 · 磁力啟閉日誌已提取',
      },
      data: {
        metaFields: [
          { label: '設備性質', value: '消防防火門磁力感應器（無身份辨識）' },
          { label: '通道位置', value: `連接${alibiZone}後方與${pack.crimeZone}側廊` },
        ],
        headers: ['時間', '位置', '狀態'],
        rows: [
          ['18:00', '後勤服務通道消防門', '日間例行檢查'],
          [fmtTime(killMin - 1), '後勤服務通道消防門', `門扇推開 ${openSec} 秒`],
          [discoveryTime, '主走廊門禁', '重案組封鎖'],
        ],
      },
    };
    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}後樓梯鞋印與門栓相片`,
      subtitle: '證人提供 · 自動校時相片',
      description: `${witness.name}聽到後樓梯傳來急促門響後拍下後勤服務通道消防門底墊上尚未乾透的潮濕鞋印與未歸位之門栓照片。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-ROUTE',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `證人相片顯示後勤服務通道消防門底墊留有新鮮潮濕鞋印且門栓未完全復位`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: '自動對時照片（UTC+8）',
        exif: [
          { label: '拍攝時間', value: `${fmtTime(killMin + 2)}（網路自動校時）` },
          { label: '畫面地點', value: `連接${alibiZone}與${pack.crimeZone}之後勤服務通道消防門` },
          { label: '異常細節', value: '門鎖緩衝器剛回彈，地面見新鮮腳印' },
        ],
      },
    };
    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：隱藏通道往返僅需 1 分 40 秒`,
        clashLine: `${killer.name}聲稱「由${alibiZone}行大路過${pack.crimeZone}來回最少十五分鐘」，但後勤服務通道消防門磁力紀錄顯示 ${fmtTime(killMin - 1)} 門扇曾開啟 ${openSec} 秒，且實測通道來回僅需 1 分 40 秒。`,
        detailLine: '表面移動時間限制僅適用於主走廊大路，不適用於捷徑通道。',
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'physical',
        acceptedReasons: ['physical', 'spacetime'],
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：後樓梯新鮮鞋印推翻耗時不在場主張`,
        clashLine: `${witness.name}於 ${fmtTime(killMin + 2)} 拍下後勤服務通道消防門未復位門栓與新鮮濕鞋印。${killer.name}原話是「由${alibiZone}行大路過${pack.crimeZone}來回最少十五分鐘，${alibiFakeTime} 我啱啱仲喺${alibiZone}，點可能折返？」`,
        detailLine: '鞋印與門栓紀錄顯示案發前後有人經此捷徑通行，與上述耗時不在場主張不符。',
        derivedCardId: 'CX-2',
      }
    );
  } else if (trickSubtype === 'double_decoy') {
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: '置物櫃登記與衣料纖維樣本袋',
      subtitle: '後勤更衣區 · 實體證物紀錄',
      description: `自後勤置物櫃收集之領用紀錄與門框刮落纖維樣本。表面僅列制服型號；纖維成分、施力高度與慣用手方向須由化驗所讀取。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'secondary',
      placementCategory: 'paper_doc',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        makePointTimeline({
          id: 'TL-CHIP-LAB',
          minutes: alibiFakeMin,
          actor: '纖維與身形鑑識',
          location: alibiZone,
          summary: `對照顯示走廊刮落纖維屬 ${witness.heightCm} cm ± 2／${witness.handedness === 'left' ? '左側' : '右側'}袖口磨損之混紡外套`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        }),
      ],
      labResult: {
        summary: '已提取外套袖口纖維成分、門側觸碰高度及施力慣用手分析，請自行與各嫌疑人基本檔案（身高／慣用手）核對。',
        isAbnormal: true,
        tone: 'info',
        chartKind: 'fiber',
        metricLabel: '衣料纖維與身形測量表',
        headers: ['採樣項目', '實測特徵', '身高估測', '施力側'],
        extraRows: [
          { colA: '走廊轉角刮落纖維', colB: '混紡防風布（暗灰）', colC: `${witness.heightCm} cm ± 2`, colD: `${witness.handedness === 'left' ? '左側' : '右側'}袖口磨損` },
          { colA: `${killer.role}標準外套`, colB: '純棉斜紋布（藏青）', colC: `${killer.heightCm} cm ± 2`, colD: `${killer.handedness === 'left' ? '左側' : '右側'}袖口磨損` },
        ],
        stampText: '檢驗完成 · 纖維與身形數據已提取',
      },
      data: {
        metaFields: [
          { label: '採集來源', value: `後勤置物櫃與${alibiZone}轉角` },
          { label: '原始狀態', value: '多款深色外套外觀相似；細部成分須化驗比對' },
        ],
        headers: ['型號', '顏色', '存放位置'],
        rows: [
          ['標準防風外套', '深色', '公共置物架（多名人員共用）'],
          ['斜紋工作外套', '深色', '固定儲物櫃'],
        ],
      },
    };
    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}走廊清晰角度截圖`,
      subtitle: '證人提供 · 修正辨識紀錄',
      description: `${witness.name}經重新核對手機連拍之清晰角度相片後，發現當時逆光所見之同款外套背影並非${killer.name}本人。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-DECOY',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `清晰角度相片顯示被目擊背影實為${witness.handedness === 'left' ? '左手' : '右手'}持袋且身高明顯不同，與初報辨識不符`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: '自動對時連拍原圖（UTC+8）',
        exif: [
          { label: '拍攝時間', value: `${alibiFakeTime}（網路自動校時）` },
          { label: '畫面細節', value: `背影著同款深色外套，身高約 ${witness.heightCm} cm，${witness.handedness === 'left' ? '左手' : '右手'}持物` },
          { label: '證人補充', value: '當時逆光且僅見背影，誤以為同款外套即為當事人' },
        ],
      },
    };
    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'physical',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：現場纖維與身形數據不符`,
        clashLine: `${killer.name}以走廊目擊作為不在場證明，但纖維與施力測量顯示現場衣料特徵屬身高 ${witness.heightCm} cm、慣用${witness.handedness === 'left' ? '左手' : '右手'}者，與其檔案（${killer.heightCm} cm／慣用${killer.handedness === 'left' ? '左手' : '右手'}）不符。`,
        detailLine: '兩組獨立資料顯示被目擊者之客觀物理特徵與當事人不同。',
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'cognition',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：清晰角度推翻逆光背影誤認`,
        clashLine: `${witness.name}連拍清晰畫面證明原本認錯之同款外套背影並非${killer.name}本人，修正原先錯誤認知。`,
        detailLine: '不可再用已被證人撤回之誤認作為不在場證明。',
        derivedCardId: 'CX-2',
      }
    );
  } else if (trickSubtype === 'staged_discovery') {
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: '死者裝置同步與觸控紀錄模組',
      subtitle: '數碼證物 · 系統底層日誌',
      description: `自${victimName}隨身裝置提取之操作與雲端同步快取紀錄。表面僅列短訊送出時間；實體觸控解鎖與雲端排程來源須送交化驗所讀取。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'secondary',
      placementCategory: 'digital_item',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        makePointTimeline({
          id: 'TL-CHIP-RAW',
          minutes: alibiFakeMin,
          actor: `死者 ${victimName} 裝置`,
          location: '通訊紀錄',
          summary: `表面顯示死者帳號於 ${dateIsoForMin(alibiFakeMin)} ${alibiFakeTime} 送出短訊`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        }),
        makePointTimeline({
          id: 'TL-CHIP-LAB-1',
          minutes: killMin - 3,
          actor: '裝置底層觸控日誌',
          location: '未標示位置（本機觸控紀錄）',
          summary: `最後一次實體觸控解鎖：讀取訊息並鎖屏`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        }),
        makePointTimeline({
          id: 'TL-CHIP-LAB-2',
          minutes: killMin + 2,
          actor: '裝置底層觸控日誌',
          location: '未標示位置（雲端佇列）',
          summary: `雲端佇列建立「仍在房內」排程草稿（無指紋驗證）`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        }),
        makePointTimeline({
          id: 'TL-CHIP-LAB-3',
          minutes: alibiFakeMin,
          actor: '裝置底層觸控日誌',
          location: '雲端排程',
          summary: `雲端排程自動送出「仍在房內」訊息（螢幕全程黑屏）`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        }),
      ],
      labResult: {
        summary: '已還原死者裝置的實體觸控與雲端自動送出對照紀錄，請自行比對表面短訊日期與時間。',
        isAbnormal: true,
        tone: 'info',
        chartKind: 'sync',
        metricLabel: '裝置操作與雲端排程對照表',
        headers: ['紀錄日期與時間', '事件類型', '觸發來源', '解鎖狀態'],
        extraRows: [
          { colA: `${dateIsoForMin(killMin - 3)} ${fmtTime(killMin - 3)}`, colB: '讀取訊息並鎖屏', colC: '實體觸控／生物辨識', colD: '已解鎖' },
          { colA: `${dateIsoForMin(killMin + 2)} ${fmtTime(killMin + 2)}`, colB: '建立排程草稿', colC: '雲端佇列介面', colD: '無指紋驗證' },
          { colA: `${dateIsoForMin(alibiFakeMin)} ${alibiFakeTime}`, colB: '送出「仍在房內」訊息', colC: '雲端排程自動發送', colD: '螢幕全程黑屏' },
        ],
        stampText: '檢驗完成 · 裝置同步日誌已提取',
      },
      data: {
        metaFields: [
          { label: '設備對象', value: `${victimName}之隨身通訊裝置` },
          { label: '原始狀態', value: '表面顯示送訊日期與時間；觸控與排程來源須化驗讀取' },
        ],
        headers: ['日期與時間', '訊息摘要'],
        rows: [
          [`${dateIsoForMin(killMin - 3)} ${fmtTime(killMin - 3)}`, '收到一般工作通知'],
          [`${dateIsoForMin(alibiFakeMin)} ${alibiFakeTime}`, '「我仲喺入面，陣間再聯絡」'],
        ],
      },
    };
    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}門外敲門無回應紀錄`,
      subtitle: '證人提供 · 通訊時間戳',
      description: `${witness.name}在收到「仍在房內」短訊同一分鐘敲門確認，但門內完全無任何動靜。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-MSG',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `證人於收到訊息當刻敲門未獲回應，室內完全靜音`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: '通訊與走廊確認紀錄（UTC+8）',
        chat: [
          { sender: victimName, time: alibiFakeTime, text: '我仲喺入面，陣間再聯絡。' },
          { sender: witness.name, time: fmtTime(alibiFakeMin + 1), text: '我頭先企喺門口敲咗幾下冇人應，亦聽唔到入面有聲。', mine: true },
        ],
      },
    };
    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'cognition',
        acceptedReasons: ['cognition', 'spacetime'],
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：最後短訊屬雲端排程自動送出`,
        clashLine: `${killer.name}以 ${alibiFakeTime} 短訊證明死者尚在生，但裝置底層紀錄證實該訊息由排程自動送出，且自 ${fmtTime(killMin - 3)} 起已無實體觸控解鎖。`,
        detailLine: '發送時間不等同死者本人操作裝置之存活時間。',
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：收訊同刻門外敲門毫無動靜`,
        clashLine: `${witness.name}證實 ${alibiFakeTime} 收到短訊當刻於門外敲門毫無回應，與${killer.name}宣稱死者當時仍在活動之說法矛盾。`,
        detailLine: '時間點之現場狀態推翻假「最後存活」前提。',
        derivedCardId: 'CX-2',
      }
    );
  } else if (trickSubtype === 'recycled_receipt') {
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      cardStyle: 'receipt',
      title: '商戶消費熱感收據（現場尋獲）',
      subtitle: '鄰街夜間咖啡小館 · 紙本熱感收據',
      description: `於現場容器內尋獲的熱感消費收據，背面有${killer.name}手寫姓名縮寫註記。表面印有交易日期 ${prevEventDateIso}（${prevEventWeekday}）、時間 ${alibiFakeTime} 及「${prevEventWeekday}限定餐」品項；授權批次序號與銀行清算日須送交化驗所核驗。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'secondary',
      placementCategory: 'receipt',
      mentionedSuspectIds: [killer.id],
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        {
          id: 'TL-CHIP-RAW',
          dateLabel: shortSlashDateForMin(alibiFakeMin, -1),
          time: alibiFakeTime,
          sortMinutes: alibiFakeMin,
          actor: killer.name,
          location: '鄰街夜間咖啡小館',
          summary: `現場尋獲收據表面印有 ${prevEventDateIso}（${prevEventWeekday}）${alibiFakeTime}「${prevEventWeekday}限定餐」消費紀錄`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        },
        {
          id: 'TL-CHIP-LAB',
          dateLabel: shortSlashDateForMin(alibiFakeMin, -1),
          time: `${prevEventDateIso} 同段`,
          sortMinutes: killMin - 40,
          actor: '收銀批次核驗',
          location: '鄰街夜間咖啡小館',
          summary: `授權碼批次 #D-1 屬 ${prevEventDateIso}（${prevEventWeekday}）營業批次；案發當晚（${eventDateIso}，${eventWeekday}）營業批次為 #D-2`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        },
      ],
      labResult: {
        summary: `已核對收銀授權批次號與銀行清算日。收據批次 #D-1 屬於 ${prevEventDateIso}（${prevEventWeekday}）營業日；案發當晚（${eventDateIso}，${eventWeekday}）營業批次為 #D-2。`,
        isAbnormal: true,
        tone: 'info',
        chartKind: 'batch',
        metricLabel: '收據授權批次與營業日對照',
        headers: ['單據項目', '批次代碼', '授權營業日', '對應餐牌'],
        extraRows: [
          { colA: '現場尋獲收據', colB: '#D-1-0482', colC: `${prevEventDateIso}（${prevEventWeekday}）`, colD: `${prevEventWeekday}限定餐` },
          { colA: '當晚同期抽樣', colB: '#D-2-0117', colC: `${eventDateIso}（${eventWeekday}）`, colD: `${eventWeekday}常規菜單` },
        ],
        stampText: '檢驗完成 · 批次序號已提取',
      },
      data: {
        metaFields: [
          { label: '商戶名稱', value: '鄰街夜間咖啡小館' },
          { label: '交易日期', value: `${prevEventDateIso}（${prevEventWeekday}） ${alibiFakeTime}` },
          { label: '備註與筆跡', value: `外帶 · ${prevEventWeekday}限定餐（背面見 ${killer.name} 縮寫）` },
          { label: '授權批次／清算日', value: '（須送交化驗所核驗）' },
        ],
        headers: ['日期與時間', '項目', '狀態'],
        rows: [
          [`${prevEventDateIso}（${prevEventWeekday}） ${alibiFakeTime}`, `${prevEventWeekday}限定餐及熱飲`, '批次與清算日待化驗'],
        ],
      },
    };
    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}當晚商戶門口與餐牌照片`,
      subtitle: '證人提供 · 自動校時相片',
      description: `${witness.name}交出當晚於外圍買飲料時拍下之街景與商戶牌價相片，畫面顯示${nightWeather}，門口立牌標明當晚僅供應「${eventWeekday}常規菜單」，並無「${prevEventWeekday}限定餐」。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-RCPT',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `證人相片證實 ${eventDateIso}（${eventWeekday}）當晚商戶供應常規菜單，並無${prevEventWeekday}限定餐`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: '自動對時街景原圖（UTC+8）',
        exif: [
          { label: '拍攝日期', value: `${eventDateIso}（${eventWeekday}）` },
          { label: '拍攝時間', value: `${alibiFakeTime}（網路自動校時）` },
          { label: '天氣與地面', value: nightWeather },
          { label: '牌價告示', value: `${eventWeekday}常規菜單（無${prevEventWeekday}限定餐）` },
        ],
      },
    };
    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'physical',
        acceptedReasons: ['physical', 'spacetime'],
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：單據批次與授權營業日屬 ${prevEventDateIso}（${prevEventWeekday}）`,
        clashLine: `${killer.name}聲稱 ${alibiFakeTime} 身處館外購買「${prevEventWeekday}限定餐」，但現場尋獲收據之授權批次（#D-1）屬前一日（${prevEventDateIso}，${prevEventWeekday}），與案發當晚（${eventDateIso}，${eventWeekday}）批次（#D-2）不符。`,
        detailLine: '客觀批次序號與清算營業日排除該單據作為當晚證明。',
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'cognition',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：當晚僅供${eventWeekday}常規菜單，戳穿限定餐說詞`,
        clashLine: `${witness.name}於 ${eventDateIso}（${eventWeekday}）當晚拍得商戶立牌僅供應${eventWeekday}常規菜單，直接反駁${killer.name}聲稱當晚購買「${prevEventWeekday}限定餐」的說法。`,
        detailLine: `所述餐點與單據均屬於前一日（${prevEventDateIso}，${prevEventWeekday}）而非案發當晚實況。`,
        derivedCardId: 'CX-2',
      }
    );
  } else {
    // forged_access
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: '門禁 UID 審計晶片',
      subtitle: `${pack.cardLabel}系統 · 實體晶片`,
      description: `由門鎖控制盒取出之原始晶片，記錄所有進出卡片之十六進制 UID 序號與對應員工正本名冊。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'primary',
      placementCategory: 'device_chip',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        makePointTimeline({
          id: 'TL-CHIP-RAW1',
          minutes: alibiFakeMin,
          actor: killer.name,
          location: alibiZone,
          summary: `系統記錄${killer.name}之${pack.cardLabel}於${alibiZone}刷卡`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        }),
        makePointTimeline({
          id: 'TL-CHIP-RAW2',
          minutes: alibiFakeMin + 2,
          actor: killer.name,
          location: pack.crimeZone,
          summary: `門禁系統記錄同一登記卡主於${pack.crimeZone}刷卡`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        }),
        makePointTimeline({
          id: 'TL-CHIP-LAB',
          minutes: alibiFakeMin,
          actor: 'UID 審計讀取',
          location: alibiZone,
          summary: `實測讀取序號 ${killerFakeSerial}，與發卡正本 ${serialMap[killer.id]} 末碼及金鑰欄位不符（另兩區步行至少需 7 分鐘）`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        }),
      ],
      labResult: {
        summary: '已讀取各筆感應卡號與發卡名冊，請逐字核對「實測 UID」與「發卡正本 UID」（兩區實際步行需時 7–9 分鐘）。',
        isAbnormal: true,
        tone: 'info',
        chartKind: 'serial',
        metricLabel: '門禁卡片 UID 對照紀錄',
        headers: ['持卡人', '時間與地點', '實測 UID', '發卡正本 UID'],
        extraRows: rng.shuffle([
          { colA: innocents[0].name, colB: `${fmtTime(inn0SingleSwipeMin)} ${otherZone}`, colC: serialMap[innocents[0].id], colD: serialMap[innocents[0].id] },
          { colA: killer.name, colB: `${alibiFakeTime} ${alibiZone}`, colC: killerFakeSerial, colD: serialMap[killer.id] },
          { colA: killer.name, colB: `${cloneSwipeTime} ${pack.crimeZone}`, colC: serialMap[killer.id], colD: serialMap[killer.id] },
        ]),
        stampText: '檢驗完成 · 紀錄已提取',
      },
      data: {
        metaFields: [
          { label: '設備範圍', value: `${alibiZone}與${pack.crimeZone}外通道` },
          { label: '原始狀態', value: '表面僅列刷卡清單；UID 與加密校驗須送交化驗所讀取' },
        ],
        headers: ['時間', '登記卡主', '區域'],
        rows: [
          [fmtTime(inn0SingleSwipeMin), innocents[0].name, otherZone],
          [alibiFakeTime, killer.name, alibiZone],
          [cloneSwipeTime, killer.name, pack.crimeZone],
        ],
      },
    };

    // Match witness evidence title/context to witness's ACTUAL job role!
    const isSecurityWitness =
      witness.role.includes('保安') ||
      witness.role.includes('領班') ||
      witness.role.includes('主管');

    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: isSecurityWitness
        ? `${witness.name}巡邏記錄截圖`
        : `${witness.name}手機走廊相片`,
      subtitle: isSecurityWitness
        ? '證人交出 · 值班走廊截圖'
        : '證人交出 · 離場手機原檔',
      description: isSecurityWitness
        ? `${witness.name}（${witness.role}）交出值班巡視走廊時記錄之畫面，證實兩區之間當時並無捷徑開放。`
        : `${witness.name}（${witness.role}）交代當晚於走廊處理私事時以手機拍下之畫面，意外拍得${killer.name}出現於${pack.crimeZone}門外。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-CORRIDOR',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `${witness.name}畫面顯示${killer.name}此時正於${pack.crimeZone}門外刷卡`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: isSecurityWitness ? '走廊巡視截圖（UTC+8）' : '手機原圖 EXIF（UTC+8）',
        exif: [
          { label: '畫面時間', value: cloneSwipeTime },
          { label: '出現人物', value: `${killer.name}正於${pack.crimeZone}門外刷卡` },
          { label: '距離備註', value: `與${alibiZone}相距至少 7 分鐘步行路程` },
        ],
      },
    };

    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'physical',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：${alibiZone}刷卡序號不吻合`,
        clashLine: `${alibiFakeTime} 於${alibiZone}讀取之卡片序號（${killerFakeSerial}）與${killer.name}正本（${serialMap[killer.id]}）最後碼不符，且兩分鐘後正本出現於${pack.crimeZone}。`,
        detailLine: '兩組獨立紀錄對照顯示所刷卡片序號與正本不符。',
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：兩分鐘跨區物理上不可能`,
        clashLine: `${witness.name}提供之截圖證實 ${killer.name} 於 ${cloneSwipeTime} 正身處${pack.crimeZone}，與 ${alibiFakeTime} 身處${alibiZone}相隔僅 2 分鐘。`,
        detailLine: '兩區步行耗時至少 7 分鐘，宣稱之不在場證明無法成立。',
        derivedCardId: 'CX-2',
      }
    );
  }

  // Override with Option A stolen_card implementation when trickSubtype === 'stolen_card'
  if (trickSubtype === 'stolen_card') {
    const preCrimeLogEntries = rng.shuffle([
      {
        name: witness.name,
        minutes: stolenWitnessDropMin,
        note: '案發前進出',
      },
      {
        name: proxyRefInnocent.name,
        minutes: stolenInnVisitMin,
        note: '案發前進出',
      },
      {
        name: killer.name,
        minutes: stolenTakeMin,
        note: '案發前進出',
      },
    ]);
    contradictionPairs.length = 0;
    evChip = {
      id: 'EV-CHIP',
      code: 'P-02',
      type: 'physical',
      role: 'core',
      title: '門禁 UID 與分區出入晶片',
      subtitle: `${pack.cardLabel}系統 · 實體晶片`,
      description: `由門鎖控制盒取出之審計晶片。表層僅顯示${pack.crimeZone}之拍卡名單；卡片正本 UID 核驗及${pack.secondaryZone}案發前進出紀錄須送交化驗所讀取。`,
      sourceTruthId: 'T-MECHANISM',
      sourceKind: 'hotspot',
      sceneZone: 'primary',
      placementCategory: 'device_chip',
      isPhysical: true,
      needsLabForClue: true,
      timelineEvents: [
        makePointTimeline({
          id: 'TL-CHIP-PRE-W',
          minutes: stolenWitnessDropMin,
          actor: witness.name,
          location: pack.secondaryZone,
          summary: `案發前${witness.name}曾進出${pack.secondaryZone}`,
          sourceCode: 'P-02',
          kind: 'record',
          requiresLab: true,
          layer: 'revised',
        }),
        makePointTimeline({
          id: 'TL-CHIP-PRE-I',
          minutes: stolenInnVisitMin,
          actor: proxyRefInnocent.name,
          location: pack.secondaryZone,
          summary: `案發前${proxyRefInnocent.name}曾進出${pack.secondaryZone}`,
          sourceCode: 'P-02',
          kind: 'record',
          requiresLab: true,
          layer: 'revised',
        }),
        makePointTimeline({
          id: 'TL-CHIP-PRE-K',
          minutes: stolenTakeMin,
          actor: killer.name,
          location: pack.secondaryZone,
          summary: `案發前${killer.name}曾進出${pack.secondaryZone}`,
          sourceCode: 'P-02',
          kind: 'record',
          requiresLab: true,
          layer: 'revised',
        }),
        makePointTimeline({
          id: 'TL-CHIP-RAW',
          minutes: alibiFakeMin,
          actor: witness.name,
          location: pack.crimeZone,
          summary: `門禁系統記錄${witness.name}之${pack.cardLabel}開啟${pack.crimeZone}`,
          sourceCode: 'P-02',
          kind: 'record',
          layer: 'surface',
          supersededByEvidenceId: 'EV-CHIP',
        }),
        makePointTimeline({
          id: 'TL-CHIP-LAB',
          minutes: alibiFakeMin,
          actor: 'UID 審計讀取',
          location: pack.crimeZone,
          summary: `實測序號 ${serialMap[witness.id]} 與${witness.name}正本完全吻合（未經複製），無法單憑卡號確認持卡者身份`,
          sourceCode: 'P-02',
          kind: 'forensic',
          requiresLab: true,
          layer: 'revised',
        }),
      ],
      labResult: {
        summary: `已核驗案發門禁 UID 確為${witness.name}正本卡（未經複製，與複製卡手法不同）。下表併列${pack.secondaryZone}案發前 3 名進出紀錄供交叉核實，未有直接指認誰取走卡片。`,
        isAbnormal: true,
        tone: 'info',
        chartKind: 'serial',
        metricLabel: '門禁 UID 核驗與分區案發前進出紀錄',
        headers: ['區域／項目', '時間', '登記姓名', '實測／狀態'],
        extraRows: [
          {
            colA: `${pack.crimeZone}（案發）`,
            colB: alibiFakeTime,
            colC: witness.name,
            colD: `UID ${serialMap[witness.id]}（正本吻合）`,
          },
          ...preCrimeLogEntries.map((entry) => ({
            colA: `${pack.secondaryZone}（案發前）`,
            colB: fmtTime(entry.minutes),
            colC: entry.name,
            colD: entry.note,
          })),
        ],
        stampText: '檢驗完成 · 正本 UID 與分區紀錄已提取',
      },
      data: {
        metaFields: [
          { label: '設備範圍', value: `${pack.crimeZone}及${pack.secondaryZone}` },
          { label: '原始狀態', value: '表層僅列案發門禁拍卡名單；UID 核驗及分區進出待化驗讀取' },
        ],
        headers: ['時間', '區域', '登記卡主', '動作'],
        rows: [
          [fmtTime(inn0SingleSwipeMin), otherZone, innocents[0].name, '拍卡離開'],
          [alibiFakeTime, pack.crimeZone, witness.name, '拍卡進入'],
          [discoveryTime, pack.crimeZone, '當值巡樓員（總卡）', '開啟巡查'],
        ],
      },
    };

    evWitnessReveal = {
      id: 'EV-W-REVEAL',
      code: 'M-01',
      type: 'device',
      role: 'core',
      title: `${witness.name}手機${alibiZone}即時相片`,
      subtitle: `卡主交出 · ${fmtChatDateTime(alibiFakeMin)} 原檔紀錄`,
      description: `${witness.name}遭追問正本${pack.cardLabel}為何開啟${pack.crimeZone}後，交出 ${alibiFakeTime} 身處${alibiZone}之手機原圖（附 EXIF 定位時間），證明當時與卡片分處兩地。`,
      sourceTruthId: 'T-WITNESS-ACT',
      sourceKind: 'interrogation',
      timelineEvents: [
        {
          id: 'TL-WIT-AWAY',
          dateLabel: witnessActSpec.dateLabel,
          time: witnessActSpec.time,
          sortMinutes: witnessActSpec.minutes,
          actor: witness.name,
          location: witnessActSpec.location,
          summary: `${witness.name}手機原圖證實本人於 ${alibiFakeTime} 身處${alibiZone}，與${pack.crimeZone}刷卡分離`,
          sourceCode: 'M-01',
          kind: 'device',
        },
      ],
      data: {
        deviceTitle: '手機原圖 EXIF（UTC+8）',
        exif: [
          { label: '拍攝時間', value: `${dateIsoForMin(alibiFakeMin)} ${alibiFakeTime}` },
          { label: '拍攝地點', value: `${alibiZone}（與${pack.crimeZone}分離）` },
          { label: '核驗備註', value: `與正本${pack.cardLabel}開啟${pack.crimeZone}時間完全重疊` },
        ],
      },
    };

    contradictionPairs.push(
      {
        id: 'CP-1',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evChip.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        requiresLabOnB: true,
        title: `矛盾發現：否認到過副區但進出紀錄有其名`,
        clashLine: `${killer.name}聲稱案發前冇去過${pack.secondaryZone}，但化驗紀錄顯示${killer.name}於 ${fmtTime(stolenTakeMin)} 曾進出該處。`,
        detailLine: '同一時段另有兩名關係人進出該區，單憑此列只能證明這句口供不實，未能斷定是誰取走門禁卡。',
        derivedCardId: 'CX-1',
      },
      {
        id: 'CP-2',
        evidenceAId: evKillerAlibiTestimony.id,
        evidenceBId: evWitnessReveal.id,
        correctReason: 'spacetime',
        targetSuspectId: killer.id,
        sourceFakeTruthId: 'T-FAKE-ALIBI',
        title: `矛盾發現：卡主本人與正本卡身處兩地`,
        clashLine: `${witness.name}提供之原圖證實本人於 ${alibiFakeTime} 身處${alibiZone}，與同一時間開啟${pack.crimeZone}之正本${pack.cardLabel}完全衝突。`,
        detailLine: '正本卡並未複製，卻在案發當刻與卡主分離，直接推翻「卡主本人開門」之說詞。',
        derivedCardId: 'CX-2',
      }
    );
  }

  // Normalize all contradiction pair accepted reasons from the single reviewed table
  const trickReasonSpec = TRICK_CONTRADICTION_REASONS[trickSubtype];
  contradictionPairs.forEach((cp) => {
    const spec = cp.id === 'CP-1' ? trickReasonSpec.cp1 : cp.id === 'CP-2' ? trickReasonSpec.cp2 : null;
    if (spec) {
      cp.correctReason = spec.correctReason;
      cp.acceptedReasons = [...spec.acceptedReasons];
    }
  });

  contradictionPairs.push({
    id: 'CP-MOTIVE',
    evidenceAId: 'EV-T-KILLER-REL',
    evidenceBId: 'EV-MOTIVE-DOC',
    correctReason: 'cognition',
    acceptedReasons: ['cognition'],
    targetSuspectId: killer.id,
    sourceFakeTruthId: 'T-FAKE-ALIBI',
    title: `矛盾發現：${killer.name}否認嚴重私怨，與備忘所載爭議不符`,
    clashLine: `${killer.name}否認與死者${victimName}有嚴重私怨，但${victimName}署名備忘顯示雙方仍就未解決的爭議催收或拒絕讓步。`,
    detailLine: '關係口供與內部備忘在是否存在嚴重爭執一事上互相否定。',
    derivedCardId: 'CX-MOTIVE',
  });

  evidence.push(
    evIntro,
    evAutopsy,
    evMotiveDoc,
    evDecoyMotiveDoc,
    evWeapon,
    evDecoyWeapon,
    evDecoyWeapon2,
    evChip,
    evKillerAlibiTestimony,
    evWitnessReveal
  );

  // Killer relation & witness testimony cards (all 3 interrogation topics generate dossier cards!)
  const killerFrictionDecoy = frictionPhraseCantonese(killer, decoySuspect);
  const killerRelReply = rng.pick([
    `「我同${victimName}冇嚴重私怨，最多只係意見唔合，根本唔至於動手。講真，${decoySuspect.name}同${witness.name}近排同我一樣對佢好唔滿意，而且我同${decoySuspect.name}${killerFrictionDecoy}。」`,
    `「我同${victimName}冇乜嚴重過節，平時有啲爭執唔代表會殺人。其實唔止我，${decoySuspect.name}同${witness.name}自己同${victimName}都講唔埋，我同佢哋之間關係一向幾緊繃。」`,
    `「${victimName}平日處事咁強硬，但我同佢冇嚴重私怨，冇必要落毒手。反而${decoySuspect.name}同我${killerFrictionDecoy}，${witness.name}近排亦一樣情緒唔穩定。」`,
  ]);
  const killerWitReply =
    trickSubtype === 'stolen_card'
      ? rng.pick([
          `「我冇去過${pack.crimeZone}，門禁機寫邊個張卡就係邊個囉，唔好樣樣賴我。」`,
          `「嗰陣燈光暗暗地，我淨係專心處理自己啲嘢，真係冇留意邊個出入過${pack.crimeZone}。」`,
          `「${pack.secondaryZone}平時咁多人出入放嘢，我邊會記得邊個行過櫃架邊？」`,
        ])
      : rng.pick([
          `「冇呀，我一直留喺${alibiZone}。${witness.name}嗰晚應該都仲喺${pack.areaLabel}。」`,
          `「我當晚淨係專心處理手頭上嘅嘢，真係冇留意其他人幾時出入過${pack.crimeZone}。」`,
          `「走廊燈光暗暗地，我印象中好似聽過腳步聲，但睇唔清楚係邊個。」`,
        ]);

  const evKillerRelId = 'EV-T-KILLER-REL';
  const evKillerWitId = 'EV-T-KILLER-WIT';
  evidence.push(
    {
      id: evKillerRelId,
      code: `T-${killerOrderNum}b`,
      type: 'testimony',
      role: 'auxiliary',
      title: `${killer.name}口供（關係）`,
      subtitle: '警署筆錄 · 關係陳述',
      description: `${killer.name}否認與死者${victimName}有嚴重私怨，並提及自己與${decoySuspect.name}、${witness.name}之間同樣存有摩擦。`,
      sourceTruthId: 'T-FAKE-ALIBI',
      sourceKind: 'interrogation',
      data: {
        speakerId: killer.id,
        speakerName: `${killer.name}（${killer.role}）`,
        quote: killerRelReply,
      },
    },
    {
      id: evKillerWitId,
      code: `T-${killerOrderNum}c`,
      type: 'testimony',
      role: 'auxiliary',
      title: `${killer.name}口供（異常目擊）`,
      subtitle: '警署筆錄 · 目擊陳述',
      description: `${killer.name}聲稱當晚並未目擊其他人接近${pack.crimeZone}。`,
      sourceTruthId: 'T-FAKE-ALIBI',
      sourceKind: 'interrogation',
      data: {
        speakerId: killer.id,
        speakerName: `${killer.name}（${killer.role}）`,
        quote: killerWitReply,
      },
    }
  );

  // Set up killer interrogation topics (Cantonese dialogue only!)
  killer.topics = [
    {
      id: 'alibi',
      label: '詢問當晚行蹤',
      questionLine: `「${killer.name}，${reportedDeathWindow} 呢段時間你身處邊度？」`,
      replyLine: evKillerAlibiTestimony.data.quote ?? '',
      unlocksEvidenceId: evKillerAlibiTestimony.id,
      contradictableByIds: ['CX-1', 'CX-2'],
    },
    {
      id: 'relation',
      label: '詢問與死者關係',
      questionLine: `「你同${victimName}最近有冇咩利益或者工作摩擦？」`,
      replyLine: killerRelReply,
      unlocksEvidenceId: evKillerRelId,
    },
    {
      id: 'witness',
      label: '詢問是否見過異常',
      questionLine: `「當晚你有冇見到其他人接近${pack.crimeZone}？」`,
      replyLine: killerWitReply,
      unlocksEvidenceId: evKillerWitId,
    },
  ];
  const updatedAlibiMap: Record<TrickSubtype, string> = {
    clock_tamper: `「……好，我認係較快咗${recordUnit}個鐘！但我唔係兇手，我嗰晚只係唔想俾人知我行開過！」`,
    proxy_checkin: `「……唔好拉${witness.name}落水，張卡係我叫佢幫我拍。但咁唔代表人係我殺嘅！」`,
    delayed_device: `「……好，段定時腳本係我提早寫落嘅！我只係想早啲行開，但唔代表我殺咗人！」`,
    forged_access: `「……冇錯，張複製卡係我整嘅。但係避開門禁紀錄唔等於我動過手！」`,
    stolen_card: `「……就算${witness.name}當時唔喺${pack.crimeZone}又點？${pack.secondaryZone}咁多人都出入過，你憑咩咬定係我攞佢張卡？」`,
    loop_recording: `「……好，段畫面係我重播咗前面嗰節！我只係怕主管知我偷懶，唔代表我殺咗人！」`,
    death_time_shift: `「……嗰陣我只係覺得冷氣太凍結尾調高咗少少！溫差唔係我有意搞出嚟嘅！」`,
    secret_route: `「……好啦，條防火門捷徑的確行得通，但係${pack.areaLabel}咁多人都知呢條路，點解淨係針對我？」`,
    double_decoy: `「……可能佢睇錯咗同款外套嘅人啫，我嗰晚確實有喺附近經過，但絕對冇動過手！」`,
    staged_discovery: `「……段排程短訊唔關我事！佢可能平時自己習慣咗較定時間報平安呢！」`,
    recycled_receipt: `「……哎呀，可能係我喺銀包攞錯咗前一日（${prevEventWeekday}）張單咋！邊至於話我專登造假？」`,
  };
  const onContradictionMap: Record<TrickSubtype, string> = {
    clock_tamper: `「……好，我認係將${recordUnit}調快咗 ${clockShift} 分鐘！我只係唔想俾人知我嗰段時間行開過……但係你單憑個鐘就話我殺人，會唔會太武斷？」`,
    proxy_checkin: `「……唔好再逼${witness.name}喇。張卡係我拜託佢代拍嘅，佢唔知發生咗咩事……但係咁都證明唔到我入過${pack.crimeZone}動手。」`,
    delayed_device: `「……算你狠，連定時排程日誌都挖得出！我係預先較好自動回報，但你點證明人係我殺？」`,
    forged_access: `「……連序號差一碼同跨區時間差都俾你對晒？我認張副卡係我嘅，但係咁只證明我隱瞞行蹤，唔代表我殺咗人！」`,
    stolen_card: `「……就算佢交得出張相證實自己唔喺現場，張正本卡俾人攞咗都唔一定係我做㗎！${pack.secondaryZone}案發前唔止我一個去過！」`,
    loop_recording: `「……連重複影格同空調底噪都對到？係，段片唔係即時，但係隱瞞偷懶唔等於我係兇手！」`,
    death_time_shift: `「……就算間房真係升溫令死亡時間唔同，亦可能只係冷氣故障或者其他原因，你憑咩一口咬定係我調高？」`,
    secret_route: `「……好啦，條防火門捷徑的確行得通，但係${pack.areaLabel}咁多人都知呢條路，點解淨係針對我？」`,
    double_decoy: `「……好，我認嗰個著同款外套嘅人唔係我，但咁只證明證人睇錯，一樣證明唔到我喺現場動手！」`,
    staged_discovery: `「……連雲端排程都俾你查出？就算短訊唔係佢本人即時發，又點證明係我設落去嘅？」`,
    recycled_receipt: `「……我係記錯咗日期，將前一日（${prevEventWeekday}）買限定餐張舊單當成當晚，但咁最多係記錯，唔可以就此定我罪呀！」`,
  };
  const chipReactionMap: Record<TrickSubtype, string> = {
    clock_tamper: `「部${recordUnit}有時係會自己慢幾分鐘或者快幾分鐘，你攞塊晶片出嚟想說明乜嘢？」`,
    proxy_checkin: `「監控角度斜又有誤差，拎住嘢換隻手拍卡都好正常，你唔好樣樣賴我。」`,
    delayed_device: `「系統後台成日有自動維護任務啦，點可以話係我預先設定？」`,
    forged_access: `「系統讀取卡號有時會跳碼或者重疊，點可以就憑一組號碼認定係我做假？」`,
    stolen_card: `「門禁機白紙黑字寫係正本卡拍入去，${pack.secondaryZone}案發前咁多人出入過，你問返卡主啦。」`,
    loop_recording: `「監控壓縮卡頓有時會停格啦，你唔好樣樣當人造假。」`,
    death_time_shift: `「冷氣機夜晚自動調節或者跳掣好平常，唔好賴落我度。」`,
    secret_route: `「保潔員平日成日都會推開道防火門透氣啦，開過門有咩咁出奇？」`,
    double_decoy: `「同款深色外套${pack.areaLabel}都有好多人著，一兩條纖維證明到啲咩？」`,
    staged_discovery: `「手機排程同雲端同步成日自己行，死前較落都唔出奇。」`,
    recycled_receipt: `「商戶收銀機未過數印錯日期同批次碼都見過唔少，你問商戶好過問我。」`,
  };
  killer.updatedAlibiLine = updatedAlibiMap[trickSubtype];
  killer.confrontEvidenceIds = [evChip.id, evWeapon.id, evWitnessReveal.id, evMotiveDoc.id, 'CX-1', 'CX-2'];
  killer.confrontReactions.onContradiction = {
    expression: 'broken',
    line: onContradictionMap[trickSubtype],
  };
  killer.confrontReactions.onKeyEvidence = {
    expression: 'nervous',
    line: '「……你攞呢件證據出嚟問，係咪想屈我？唔好靠估呀！」',
  };
  killer.confrontReactionsByEvidenceId = {
    [evWeapon.id]: {
      expression: 'nervous',
      line: `「件${weapon}平時就擺喺${pack.crimeZone}，大把人都接觸過，你連樣本比對都未做就攞嚟問我？」`,
      matchedLine: `「……就算上面驗到有我指紋又點？我平日成日入房同${victimName}開會，摸過件${weapon}有咩咁出奇？你唔好急住定罪！」`,
    },
    [evChip.id]: {
      expression: 'nervous',
      line: chipReactionMap[trickSubtype],
    },
    [evWitnessReveal.id]: {
      expression: 'angry',
      line:
        trickSubtype === 'proxy_checkin'
          ? `「……${witness.name}連段對話紀錄都交咗俾你？係，我係有搵過佢幫手，但咁唔等於我係兇手！」`
          : trickSubtype === 'stolen_card'
            ? `「……就算${witness.name}嗰刻真係喺${alibiZone}，又點證明張正本卡係我攞去拍？」`
            : `「……你點會搵到${witness.name}呢份紀錄？佢都只係估估下，唔代表我有入過房動手！」`,
    },
    [evMotiveDoc.id]: {
      expression: 'guarded',
      line:
        killer.roleCategory === 'personal' || killer.roleCategory === 'visitor'
          ? `「……係，我同${victimName}之前確係為咗呢件事有啲爭執。但係兩個人之間有過拗撬好正常，咁就叫殺人動機咩？」`
          : killer.roleCategory === 'partner'
            ? `「……係，我同${victimName}之前確係為咗呢件事有啲爭執。但係合作做嘢邊會冇意見不合？咁就叫殺人動機咩？」`
            : killer.roleCategory === 'management'
              ? `「……係，我同${victimName}之前確係為咗呢件事有啲爭執。但係管理方向唔同拗兩句好平常，咁就叫殺人動機咩？」`
              : `「……係，我同${victimName}之前確係為咗呢件事有啲爭執。但係邊個返工唔會同上面鬧意見？咁就叫殺人動機咩？」`,
    },
    ['CX-2']: {
      expression: 'broken',
      line: (
        {
          clock_tamper: `「……${witness.name}張相拍到我喺標準時間 ${realEventTime} 就已經離開${alibiZone}？就算我記錯或者講錯時間，都唔等於係我落手！」`,
          proxy_checkin: `「……連${witness.name}手頭上段對話你都攞到？係，張卡係我拜託佢代拍，但佢根本唔知我當晚做過咩！」`,
          delayed_device: `「……${witness.name}張相拍到 ${alibiFakeTime} 部終端前面無人又點？就算係預先較好排程，都唔代表人係我殺！」`,
          forged_access: `「……${witness.name}張相證實 ${cloneSwipeTime} 我喺${pack.crimeZone}門外刷卡又點？我只係經過門口搵下人，證明唔到係我動手！」`,
          stolen_card: `「……好，就算${witness.name}交得出${alibiZone}原圖證明佢唔喺現場，張卡點解會喺${pack.crimeZone}拍過？${pack.secondaryZone}案發前唔止我一個去過！」`,
          loop_recording: `「……${witness.name}段訊息講到 ${alibiFakeTime} 冷氣停咗同有廣播報時又點？我行開一陣唔代表我係兇手！」`,
          death_time_shift: `「……連${witness.name}記錄到 ${heatStartTime} 門口異常悶熱你都查埋出嚟？就算室溫升過、死亡時段早咗，亦證明唔到係我做！」`,
          secret_route: `「……${witness.name}影到後勤消防門有鞋印又點？${pack.areaLabel}咁多人行過呢度，憑幾隻腳印就話我經條通道折返行兇？」`,
          double_decoy: `「……${witness.name}搵返張清晰角度截圖認錯人又點？我冇靠嗰件外套去誤導任何人，你一樣冇直接證據指證我！」`,
          staged_discovery: `「……就算${witness.name}收到短訊嗰一刻敲門無人應，亦可能係${victimName}當時啱啱出事或者唔方便應門，點可以因為咁就話係我設排程？」`,
          recycled_receipt: `「……${witness.name}影到間小館當晚（${eventWeekday}）只賣常規菜單？係我記錯咗日前買限定餐張舊單當成當晚，但記錯日子唔代表我殺人！」`,
        } as Record<TrickSubtype, string>
      )[trickSubtype],
    },
  };

  // Set up witness (Q16c: reveals evWitnessReveal when confronted with relevant item or red herring!)
  // Gate every red-herring template strictly by owner's explicit roleCategory, using NEUTRAL_RED_HERRINGS as fallback.
  const shuffledRH = rng.shuffle(pack.redHerrings);
  const shuffledNeutralRH = rng.shuffle(NEUTRAL_RED_HERRINGS);
  const usedRHTitles = new Set<string>();
  const pickRedHerringFor = (owner: SuspectProfile): RedHerringTemplate => {
    const ownerCat: RoleCategory = owner.roleCategory ?? 'staff';
    const eligiblePack = shuffledRH.filter((tpl) => tpl.allowedRoleCategories.includes(ownerCat));
    const unusedEligiblePack = eligiblePack.filter((tpl) => !usedRHTitles.has(tpl.docTitle));
    const eligibleNeutral = shuffledNeutralRH.filter((tpl) =>
      tpl.allowedRoleCategories.includes(ownerCat)
    );
    const unusedNeutral = eligibleNeutral.filter((tpl) => !usedRHTitles.has(tpl.docTitle));
    const picked =
      unusedEligiblePack[0] ??
      unusedNeutral[0] ??
      eligiblePack[0] ??
      eligibleNeutral[0] ??
      NEUTRAL_RED_HERRINGS[0];
    usedRHTitles.add(picked.docTitle);
    return picked;
  };
  const rhItems: EvidenceItem[] = [];
  const witnessRH = pickRedHerringFor(witness);

  const resolveRedHerringLedgerKind = (
    owner: SuspectProfile,
    tpl: (typeof pack.redHerrings)[number]
  ): LedgerKind | undefined => {
    if (tpl.displayKind !== 'memo') return undefined;
    const baseKind: LedgerKind = tpl.ledgerKind ?? 'equipment_stock';
    if (baseKind === 'personal_note') return 'personal_note';
    if (getRoleBucket(owner) === 'visitor' && baseKind === 'equipment_stock') {
      return 'visitor_log';
    }
    return baseKind;
  };

  const redHerringDisplayTitle = (
    tpl: (typeof pack.redHerrings)[number],
    ledgerKind: LedgerKind | undefined
  ): string => {
    if (ledgerKind === 'visitor_log') return '前台訪客簽到簿';
    if (ledgerKind === 'wine_stock') return '酒水庫存盤點登記簿';
    return tpl.docTitle;
  };

  const resolveEmailAddressing = (
    tpl: (typeof pack.redHerrings)[number]
  ): { recipient: string; salutation: string; colleague: boolean } => {
    const titleAndShort = `${tpl.docTitle} ${tpl.short}`;
    const explicit =
      tpl.metaFields?.find((m) => m.label.includes('收件人'))?.value ??
      tpl.metaFields?.find((m) => m.label.includes('預設收件人'))?.value;
    if (/租鋪|租約/.test(titleAndShort)) {
      return { recipient: '地產代理', salutation: '地產代理先生／小姐：', colleague: false };
    }
    if (/解約/.test(titleAndShort)) {
      return { recipient: '陳律師', salutation: '陳律師：', colleague: false };
    }
    if (/獵頭/.test(titleAndShort)) {
      return { recipient: '獵頭顧問', salutation: '獵頭顧問：', colleague: false };
    }
    if (/轉職回覆|私營醫院/.test(titleAndShort)) {
      return { recipient: '私營醫院招聘聯絡人', salutation: '私營醫院招聘聯絡人：', colleague: false };
    }
    if (/試鏡/.test(titleAndShort)) {
      return { recipient: '劇團聯絡人', salutation: '劇團聯絡人：', colleague: false };
    }
    if (/面試確認|技術面試/.test(titleAndShort)) {
      return { recipient: '招聘聯絡人', salutation: '招聘聯絡人：', colleague: false };
    }
    if (/面試回覆|下月入職|對面新開/.test(titleAndShort)) {
      return { recipient: '會所聯絡人', salutation: '會所聯絡人：', colleague: false };
    }
    if (/離職諮詢|鑑定顧問聘約|辭職意向|拍賣行/.test(titleAndShort)) {
      const recipient = explicit ?? '拍賣行聯絡人';
      return { recipient, salutation: `${recipient}：`, colleague: false };
    }
    if (/修復/.test(titleAndShort)) {
      return { recipient: '外來藏家', salutation: '外來藏家：', colleague: false };
    }
    if (/私單|快閃/.test(titleAndShort)) {
      return { recipient: '私人客戶', salutation: '私人客戶：', colleague: false };
    }
    if (/航程|遊艇/.test(titleAndShort)) {
      return { recipient: '同行友人', salutation: '同行友人：', colleague: false };
    }
    if (/辭職|離職/.test(titleAndShort)) {
      const recipient = explicit ?? '人事部／直屬主管';
      return { recipient, salutation: `${recipient}：`, colleague: true };
    }
    const recipient = explicit ?? '相關聯絡人';
    return { recipient, salutation: `${recipient}：`, colleague: false };
  };

  const buildRedHerringData = (
    owner: SuspectProfile,
    counterpart: SuspectProfile,
    tpl: (typeof pack.redHerrings)[number],
    time: string,
    timeMin?: number
  ): EvidenceItem['data'] => {
    const effectiveMin = timeMin ?? killMin;
    const ownerName = owner.name;
    const ownerBucket = getRoleBucket(owner);
    const counterpartBucket = getRoleBucket(counterpart);
    const sameInternal = ownerBucket !== 'visitor' && counterpartBucket !== 'visitor';

    if (tpl.displayKind === 'chat' && tpl.chatLine) {
      const chatTime = fmtChatDateTime(effectiveMin - 4);
      const replyTime = fmtChatDateTime(effectiveMin);
      const chatSource = `${tpl.docTitle}${tpl.chatLine}${tpl.short}`;
      const isEscapeDebtChat = ownerBucket !== 'visitor' && /逃生門|追數|催逼/.test(chatSource);
      const isRefundChat = /退訂/.test(chatSource);
      const isLeakChat = /demo|Demo|體驗券|贈票|公關票|回扣/.test(chatSource);
      const contactDisplay = isEscapeDebtChat ? victimName : counterpart.name;
      const chatText = isEscapeDebtChat
        ? `「今晚呢筆數唔好再拖！我喺逃生門等咗你十幾分鐘，唔交代清楚我直接入嚟搵你算數！」`
        : isRefundChat
          ? `「啲客催退訂催到爆，你再咁樣拖落去我就直接交畀${victimName}同全場講！」`
          : isLeakChat
            ? `「呢件事${victimName}就快查到，你陣間一定要幫我頂住口供，千祈唔好爆出嚟！」`
            : tpl.chatLine;
      const replyText = isEscapeDebtChat
        ? '「你冷靜啲，唔好喺走廊亂講，陣間見面先算！」'
        : isRefundChat
          ? '「你收聲先！呢單嘢唔好再喺群組提，今晚收工私下解決。」'
          : isLeakChat
            ? '「你唔好再發訊息留底喇，聽晚見面再傾！」'
            : tpl.chatReply ?? `「呢件事唔好再喺訊息講，今晚見面解決。」`;
      return {
        deviceTitle: `${contactDisplay} · 通訊紀錄`,
        chat: [
          { sender: ownerName, time: chatTime, text: chatText, mine: true },
          { sender: contactDisplay, time: replyTime, text: replyText },
        ],
      };
    }
    if (tpl.displayKind === 'email') {
      const addressing = resolveEmailAddressing(tpl);
      const subjectField =
        tpl.metaFields?.find((m) => m.label.includes('主旨'))?.value ?? tpl.short;
      const draftDate = `${dateCnForMin(effectiveMin)} ${time}`;
      const titleAndShort = `${tpl.docTitle} ${tpl.short}`;
      const frictionLine =
        addressing.colleague && sameInternal
          ? `此外，近日本人與${counterpart.name}在工作分工及安排上屢有意見分歧，日前討論亦不歡而散，令本人難以繼續配合。`
          : '';

      let salutation = addressing.salutation;
      let bodyParagraph = `謹先致函確認「${tpl.short}」之相關安排，目前本人正整理所需細節，盼能儘早妥善處理。`;
      let closingAsk = '若閣下方便，煩請儘速回覆以確認後續時間及聯絡方式；此事項暫不擬對外公開。';
      let signOffBlock = `${ownerName}\n敬上\n${draftDate}`;

      if (/辭職|離職/.test(titleAndShort) && !/諮詢|租鋪|租約|意向/.test(titleAndShort)) {
        salutation = addressing.salutation;
        bodyParagraph = '本人經過慎重考慮，現正式提出辭職申請，並預計於下週起辦理手頭工作及交接事宜。相關資料與跟進清單將於離職前整理妥當，務求減低對團隊運作之影響。';
        closingAsk = '衷心感謝過去一段時間之指導與信任，尚祈體諒並協助安排後續離職手續。';
      } else if (/解約/.test(titleAndShort)) {
        bodyParagraph = '就早前電話提及之獨家合約事宜，本人欲進一步了解若選擇提前終止合約，須提前多少日發出書面通知，以及實際違約金之計算方式。';
        closingAsk = '此函件目前仍屬草稿，暫無意知會內部人員；待閣下方便時，煩請先以電話簡覆潛在風險。';
      } else if (/租鋪|租約/.test(titleAndShort)) {
        bodyParagraph = '已細閱貴方傳送之鄰區地舖資料，其面積及人流均尚算符合本人預算與需要。想進一步查詢租金可有議價空間，以及最快可簽約交場之日期。';
        closingAsk = '本人暫未向現職單位透露自行開業之計劃，煩請儘量於下班後再行聯絡。';
      } else if (/獵頭|面試|轉職|試鏡|聘約|辭職意向|離職諮詢/.test(titleAndShort)) {
        bodyParagraph = `感謝閣下早前聯絡。關於「${subjectField}」之條件與時間安排，本人大致認為可行；現職尚有部分工作待為收尾，但樂意配合安排進一步洽談。`;
        closingAsk = '另請確認下週可否安排於下班後或較為隱秘之地點會面，本人暫不希望現職團隊知悉求職意向。';
      } else if (/修復|私單|報價/.test(titleAndShort)) {
        bodyParagraph = `關於閣下早前委託本人私下跟進之「${tpl.short.replace(/^私下/, '')}」事宜，經評估所需工作量後，初步擬按私人報價處理，並不納入場內公帳。`;
        closingAsk = '時間上煩請儘量配合本人休假或下班後進行；確認無誤後請回覆本郵件，並切勿於公開群組提及此事。';
      } else if (/航程|遊艇/.test(titleAndShort)) {
        bodyParagraph = '週末須提早備妥所需物資。是次屬私人相約友人出海行程，切勿登記於正式航行日誌之內。';
        closingAsk = '出發前請再次核實天氣及泊位安排，避免驚動其他當值人員。';
        signOffBlock = `${ownerName}\n${draftDate}`;
      }

      const letterParagraphs = [
        salutation,
        bodyParagraph,
        ...(frictionLine ? [frictionLine] : []),
        closingAsk,
        signOffBlock,
      ];

      return {
        metaFields: [
          { label: '收件人', value: addressing.recipient },
          { label: '寄件人', value: ownerName },
          { label: '主旨', value: subjectField },
          { label: '日期', value: draftDate },
        ],
        reportBody: letterParagraphs,
      };
    }
    if (tpl.displayKind === 'transfer') {
      const eventDate = dateIsoForMin(effectiveMin);
      const earlyDayDate = effectiveMin >= 1440 ? dateIsoForMin(0) : eventDate;
      const priorTxMin = effectiveMin - 16;
      const txNote =
        tpl.metaFields?.find((m) => m.label.includes('備註'))?.value ?? '私單尾數 · 勿入公帳';
      const txChannel =
        tpl.metaFields?.find((m) => m.label.includes('類別'))?.value ?? '轉數快（私人戶口）';
      const rows: string[][] = [
        [`${earlyDayDate} 09:12`, '自動轉帳（水電雜費）', '-HK$ 680', '已結算', '常規繳費'],
        [
          `${dateIsoForMin(priorTxMin)} ${fmtTime(priorTxMin)}`,
          '便利店電子支付',
          '-HK$ 38',
          '已結算',
          '日常消費',
        ],
        [`${eventDate} ${time}`, txChannel, '+HK$ 4,800', '已入帳', txNote],
      ];
      return {
        metaFields: [
          { label: '帳戶持有人', value: ownerName },
          { label: '帳單日期', value: eventDate },
        ],
        headers: ['日期時間', '交易項目', '金額', '狀態', '備註／摘要'],
        rows,
        ...(sameInternal
          ? {
              reportBody: [
                `帳戶附記：${eventDate}　${counterpart.name}曾致電查詢對帳憑證。`,
              ],
            }
          : {}),
      };
    }

    const eventDate = dateIsoForMin(effectiveMin);
    const earlyShiftDate = effectiveMin >= 1440 ? dateIsoForMin(0) : eventDate;
    const shiftDateLabel = dateCnForMin(effectiveMin);
    const shiftPeriodFor = (lastMin: number) =>
      lastMin >= 1440 ? '跨夜值班 18:00–04:00' : '晚班 18:00–24:00';
    const resolvedLedgerKind: LedgerKind =
      resolveRedHerringLedgerKind(owner, tpl) ?? 'equipment_stock';
    const primaryMetaLabel = tpl.metaFields?.[0]?.label ?? '';
    const primaryMetaVal = tpl.metaFields?.[0]?.value ?? tpl.short;
    const secondaryMetaVal = tpl.metaFields?.[1]?.value ?? '待覆核';

    if (resolvedLedgerKind === 'personal_note') {
      return {
        metaFields: [
          { label: '書寫人', value: ownerName },
          { label: '登記日期', value: shiftDateLabel },
          ...(tpl.metaFields ?? []),
        ],
        reportBody: [
          `留記事項：當晚 ${time} 暫存一宗私人物件，暫勿轉告其他人。`,
          `補充備註：預定翌晨自行領回，不涉及${pack.orgLabel}公物或當晚交接。`,
          `—— ${ownerName}`,
        ],
      };
    }

    let logBookTitle = '物品交接與盤點登記簿';
    let headers: string[];
    let rows: string[][];
    let handNote = '';

    const isVisitorGenericLog = resolvedLedgerKind === 'visitor_log';

    if (isVisitorGenericLog) {
      logBookTitle = '前台訪客簽到簿';
      headers = ['簽到時間', '訪客姓名', '拜訪對象', '簽退時間', '櫃檯備註'];
      rows = [
        [`${earlyShiftDate} 18:20`, '陳記速遞員', '前台收件', '18:26', '文件袋 1 件'],
        [`${eventDate} ${time}`, ownerName, victimName, '未簽退', '自報約見'],
        [`${dateIsoForMin(killMin + 10)} ${fmtTime(killMin + 10)}`, '外賣專員', '值班室', fmtTime(killMin + 14), '熱飲外賣'],
      ];
      handNote = `櫃檯交接備註：「${ownerName} 當晚登記約見 ${victimName}，截至交更仍未簽退。」`;
    } else if (resolvedLedgerKind === 'wine_stock') {
      logBookTitle = '酒水庫存盤點登記簿';
      const specificFromMeta = /品項/.test(primaryMetaLabel) ? primaryMetaVal : '';
      const bottleFromDesc =
        tpl.docDescription.match(/(波爾多紅酒|陳年紅酒|單一麥芽威士忌|干邑|威士忌|紅酒)[^，。、]*/)?.[0] ?? '';
      const cleanBottle = (specificFromMeta || bottleFromDesc || primaryMetaVal).replace(/\s*[×x]\s*1$/, '');
      headers = ['時間', '品項', '應存', '實存', '開瓶／簽單', '盤點備註'];
      rows = [
        ['18:05', '氣泡礦泉水 750ml', '6', '5', '帳單 #1042', '早班交接'],
        ['18:08', '單一麥芽威士忌 700ml', '2', '2', '—', '早班交接'],
        [time, cleanBottle, '4', '3', '無', '數量不符，待覆核'],
      ];
      handNote = `交更備註：${time} 當班盤點發現數量不符`;
    } else if (resolvedLedgerKind === 'print_queue') {
      logBookTitle = '影印機佇列日誌';
      const docName =
        tpl.metaFields?.find((m) => m.label.includes('標題'))?.value ?? primaryMetaVal;
      headers = ['日期時間', '操作者', '文件名稱', '頁數', '佇列狀態'];
      rows = [
        [`${earlyShiftDate} 17:42`, '早班行政', '會議室預約週表', '2 頁', '已完成'],
        [`${earlyShiftDate} 18:19`, '會計部', '月度報銷摘要', '5 頁', '已完成'],
        [
          `${eventDate} ${time}`,
          ownerBucket === 'visitor' ? `訪客終端（${ownerName} 陪同列印）` : ownerName,
          docName,
          '3 頁',
          '已列印（佇列於 2 分鐘後清除）',
        ],
      ];
      handNote =
        ownerBucket === 'visitor'
          ? `現場註記：影印機旁回收盤遺留皺褶副本，邊角夾有 ${ownerName} 留存備忘。`
          : sameInternal
            ? `交接留言（${counterpart.name}）：「已通知核對文件權限。」`
            : '現場註記：影印機旁回收盤遺留皺褶副本，右上角見鉛筆記號。';
    } else if (resolvedLedgerKind === 'medicine_log') {
      logBookTitle = '藥房領用登記簿';
      headers = ['日期時間', '藥品名稱', '應存', '實存', '處方／經手'];
      rows = [
        [`${earlyShiftDate} 16:30`, '生理鹽水 100ml', '10 瓶', '9 瓶', '處方 #M-218'],
        [`${earlyShiftDate} 17:50`, '消炎貼布', '8 盒', '8 盒', '早班盤點'],
        [
          `${eventDate} ${time}`,
          primaryMetaVal,
          '12 排',
          '9 排',
          ownerBucket === 'visitor' ? `無處方（備註關聯：${ownerName}）` : `無處方（值班：${ownerName}）`,
        ],
      ];
      handNote =
        ownerBucket === 'visitor'
          ? `交更欄：配藥區曾見 ${ownerName} 駐足查詢，數量短缺待翌晨盤點確認。`
          : sameInternal
            ? `交更欄：藥櫃鎖匙＝${ownerName}；${counterpart.name} 註「待核對數量」。`
            : `交更欄：當班藥櫃鑰匙簽領＝${ownerName}。`;
    } else if (resolvedLedgerKind === 'cash_ledger') {
      logBookTitle = '現金與單據備存簿';
      const rawCashHint = `${tpl.docTitle}${tpl.short}`;
      const cashItemLabel =
        tpl.metaFields?.find((m) => /款項|項目|品項|內容/.test(m.label))?.value ??
        (/影印|複印/.test(rawCashHint)
          ? '影印費'
          : /洗錶|修錶|錶/.test(rawCashHint)
            ? '腕錶保養費'
            : /拍攝|快閃|商拍/.test(rawCashHint)
              ? '攝影製作費'
              : '現金雜項支出');
      headers = ['日期時間', '項目', '登帳狀態', '經手人／備註'];
      rows = [
        [`${earlyShiftDate} 15:20`, '常規物料採購', '已入公帳', '早班行政'],
        [`${eventDate} ${time}`, cashItemLabel, '未入系統', `${ownerName}（${secondaryMetaVal}）`],
      ];
      handNote = sameInternal
        ? `紙角鉛筆註（${counterpart.name}）：「此單未見部門審批。」`
        : '紙角手寫註：「私人現金處理，暫勿入公帳。」';
    } else if (resolvedLedgerKind === 'system_reset') {
      logBookTitle = '測試機操作日誌';
      headers = ['日期時間', '操作帳號', '動作', '結果'];
      rows = [
        [`${earlyShiftDate} 16:15`, 'CI-BOT', '日常構建同步', '正常'],
        [`${eventDate} ${time}`, ownerName, '刪除／重設設定檔', '手動還原中'],
      ];
      handNote = sameInternal
        ? `值班交接（${counterpart.name}）：「測試設定變動，請確認責任歸屬。」`
        : '值班註記：待例會回報設定檔異動原因。';
    } else {
      logBookTitle = '物品與器材盤點登記簿';
      const itemLabel =
        tpl.short
          .replace(/^(損壞|遺失|弄丟|弄破|私下)/, '')
          .replace(/(未報備|未登記|未申報)$/, '')
          .trim() || primaryMetaVal || '雜項物品盤點';
      headers = ['時間', '登記項目', '早班狀態', '當班盤點', '經手／簽收'];
      rows = [
        ['18:00', '常規備品套組', '齊全', '齊全', '早班交接'],
        [time, itemLabel, '完好', primaryMetaVal, ownerName],
      ];
      handNote = sameInternal
        ? `手寫批註（${counterpart.name}）：「請 ${ownerName} 翌晨補交說明。」`
        : `手寫備註：邊角見 ${ownerName} 簽收筆跡，${secondaryMetaVal}。`;
    }

    return {
      metaFields: [
        { label: '簿冊類別', value: logBookTitle },
        { label: '登記日期', value: shiftDateLabel },
        {
          label: '當班時段',
          value: shiftPeriodFor(isVisitorGenericLog ? Math.max(effectiveMin, killMin + 14) : effectiveMin),
        },
      ],
      headers,
      rows,
      ...(handNote ? { reportBody: [handNote] } : {}),
    };
  };

  const describeRedHerringArtifact = (
    tpl: (typeof pack.redHerrings)[number]
  ): string => {
    if (tpl.displayKind === 'chat') return `自通訊裝置匯出之對話紀錄，詳情見下方原文。`;
    if (tpl.displayKind === 'email') return `自裝置草稿匣檢獲之未發送郵件草稿，詳情見下方信件。`;
    if (tpl.displayKind === 'transfer') return `自電子裝置匯出之交易明細紀錄，詳情見下方表冊。`;
    if (tpl.ledgerKind === 'personal_note') {
      return `於${pack.secondaryZone}檢獲之手寫便條，內容詳見下方原文。`;
    }
    if (tpl.ledgerKind === 'wine_stock') {
      return `於${pack.secondaryZone}檢獲之酒水庫存盤點登記簿，詳情見下方原始表冊與交接註記。`;
    }
    return `於${pack.secondaryZone}檢獲之${tpl.docSubtitle}，詳情見下方原始表冊與交接註記。`;
  };

  const witnessPlan = innocentPlans.find((p) => p.inn.id === witness.id);
  const witnessRhMin = witnessPlan ? witnessPlan.rhTimeMin : killMin - 46;
  const witnessRhTime = fmtTime(witnessRhMin);
  const witnessCounterpart = decoySuspect.id !== witness.id ? decoySuspect : killer;
  const witnessRhLedgerKind = resolveRedHerringLedgerKind(witness, witnessRH);
  const witnessRhData = buildRedHerringData(
    witness,
    witnessCounterpart,
    witnessRH,
    witnessRhTime,
    witnessRhMin
  );
  const witnessRhTitle = redHerringDisplayTitle(witnessRH, witnessRhLedgerKind);
  const witnessRhSubtitle =
    witnessRhLedgerKind === 'visitor_log'
      ? '大堂前台 · 紙本登記簿影本'
      : witnessRhLedgerKind === 'wine_stock'
        ? `${pack.secondaryZone} · 盤點登記簿影本`
        : witnessRH.docSubtitle;
  const witnessRhDesc =
    witnessRhLedgerKind === 'visitor_log'
      ? '大堂前台留存的當晚訪客簽到登記簿，記載訪客與快遞的進出簽退紀錄。'
      : describeRedHerringArtifact(witnessRH);
  const evWitnessRH: EvidenceItem = {
    id: 'EV-RH-1',
    code: 'P-03',
    type: witnessRH.displayKind === 'chat' ? 'device' : 'physical',
    role: 'red_herring',
    title: witnessRhTitle,
    subtitle: witnessRhSubtitle,
    description: witnessRhDesc,
    sourceTruthId: witnessPlan ? witnessPlan.truthId : 'T-INN-0',
    sourceKind: 'hotspot',
    sceneZone: 'secondary',
    placementCategory: witnessRH.placementCategory,
    allowedRoleCategories: [...witnessRH.allowedRoleCategories],
    ...(witnessRhLedgerKind ? { ledgerKind: witnessRhLedgerKind } : {}),
    mentionedSuspectIds: [witness.id, witnessCounterpart.id],
    isPhysical: witnessRH.displayKind !== 'chat',
    needsLabForClue: false,
    labResult: {
      summary: '未檢出與本案相關之生物跡痕或竄改痕跡，內容屬一般內部／私人紀錄。',
      isAbnormal: false,
      tone: 'normal',
      chartKind: 'trace',
      metricLabel: '跡痕篩檢',
      normalLabel: '基準值',
      normalValue: '常規物件',
      measuredLabel: '樣本結果',
      measuredValue: '未見異常',
      ratio: 12,
      stampText: '檢驗完成 · 未見異常',
    },
    data: witnessRhData,
  };
  rhItems.push(evWitnessRH);
  evidence.push(evWitnessRH);

  // Grouped per-trick witness dialogue bundle so alibi, pre-confrontation hint,
  // analyzed EV-CHIP reaction, and post-confrontation reveal stay side by side.
  const witnessDialogueByTrick: Record<
    TrickSubtype,
    {
      alibi: string;
      witnessHint: string;
      chipReply: string;
      updatedLine: string;
    }
  > = {
    clock_tamper: {
      alibi: `「我當時喺${otherZone}忙緊，之後就行走廊走咗。」`,
      witnessHint: '「嗰晚我覺得時間好似有啲唔對路，但冇細心睇。」',
      chipReply: isDigitalLock
        ? '「你出示嘅校時晶片顯示電子門鎖時鐘同主伺服器唔一致。」'
        : '「你出示嘅校時晶片顯示讀卡機時鐘同主伺服器唔一致。」',
      updatedLine: isDigitalLock
        ? '「既然你查到部電子門鎖時鐘唔對路，我都無謂再隱瞞……我當晚經過剛巧影低咗一張連背景時鐘嘅相，你睇下係咪有關。」'
        : '「既然你查到部讀卡機時鐘唔對路，我都無謂再隱瞞……我當晚經過剛巧影低咗一張連背景時鐘嘅相，你睇下係咪有關。」',
    },
    proxy_checkin: {
      alibi: `「我當時喺${otherZone}忙緊，之後就提早離開，其他嘢……唔方便講太多。」`,
      witnessHint: '「……唔好意思，嗰晚啲事我唔想惹麻煩，唔好再問咁多得唔得？」',
      chipReply: '「你出示嘅關鍵幀睇到個身形偏矮又伸同一隻手拍卡……好難再兜落去。」',
      updatedLine: `「算啦，唔瞞你喇……我怕借卡幫人打卡俾${pack.orgLabel}追究，所以頭先唔敢認。${alibiFakeTime} 張卡確實係我幫${killer.name}代拍，對話紀錄喺度。」`,
    },
    delayed_device: {
      alibi: `「我當時喺${otherZone}忙緊，之後就行走廊走咗。」`,
      witnessHint: `「嗰陣行經${alibiZone}出面見門內黑鼆鼆，只係隱約閃過一下螢幕光，我趕住走冇留神。」`,
      chipReply: '「你出示嘅排程快取日誌原來有後台預設執行嘅痕跡。」',
      updatedLine: `「既然你查到嗰段回報唔係當時手動操作，我都坦白講——我當晚經過嗰陣拍到${alibiZone}無人開燈嘅相，原圖交俾你。」`,
    },
    forged_access: {
      alibi: `「我當時喺${otherZone}忙緊，之後就行走廊走咗。」`,
      witnessHint: `「我離開之前好似見過${alibiZone}個門禁燈閃過一下，但嗰陣忙住私事冇行近睇。」`,
      chipReply: '「你出示嘅門禁晶片顯示卡號同正本對唔上。」',
      updatedLine: `「既然你查到張門禁卡序號對唔上，我都無謂再隱瞞……其實我當晚經過走廊剛巧影低咗${pack.crimeZone}門外嘅畫面，你睇下係咪有關。」`,
    },
    stolen_card: {
      alibi: `「我嗰晚一直留喺${alibiZone}處理私事，之後就離開咗。」`,
      witnessHint: `「早少少返${pack.secondaryZone}嗰陣，我見過有條影喺櫃架邊行過，但睇唔清係邊個……其他事我唔知。」`,
      chipReply: `「你話我張正本卡 ${alibiFakeTime} 喺${pack.crimeZone}拍過？冇可能！我嗰刻根本唔喺嗰邊！」`,
      updatedLine: `「我搵返手機入面嗰陣喺${alibiZone}影低嘅原圖，時間正正係 ${alibiFakeTime}！我根本同張卡分開咗，一定係有人事前偷咗我張卡嚟嫁禍！」`,
    },
    loop_recording: {
      alibi: `「我當時喺${otherZone}忙緊，之後就行走廊走咗。」`,
      witnessHint: '「嗰晚臨走前走廊機電聲同平時節奏好似有少少唔同，中間仲突然靜咗一陣，我唔太肯定幾點。」',
      chipReply: '「你出示嘅影音緩衝記憶卡顯示畫面有重複。」',
      updatedLine: '「既然你查到嗰陣嘅異常，我都坦白講——我當時行過走廊其實有即時發訊息記低停冷氣同廣播報時，時間紀錄喺度。」',
    },
    death_time_shift: {
      alibi: `「我當時喺${otherZone}忙緊，之後就行走廊走咗。」`,
      witnessHint: `「嗰晚行經${pack.crimeZone}外走廊總覺得空氣有啲翳焗唔流通，風口亦似停咗陣，但當時趕時間冇細查。」`,
      chipReply: '「你出示嘅溫控曲線顯示案發時段室溫有異常升高。」',
      updatedLine: `「見你已經查到溫控紀錄，我都唔隱瞞——嗰晚經過${pack.crimeZone}門外確實覺得熱浪撲面，我怕出事順手影低咗走廊電子溫度計，相片交俾你。」`,
    },
    secret_route: {
      alibi: `「我當時喺${otherZone}忙緊，之後就行走廊走咗。」`,
      witnessHint: '「我行經後廊嗰陣隱約聽到安全門急促響過一下，但轉過去睇已經靜晒。」',
      chipReply: '「你出示嘅後勤服務通道消防門磁力紀錄顯示案發時段門扇曾經開啟。」',
      updatedLine: '「唔再收埋喇，嗰晚我聽到後樓梯防火門急促響過之後行近望過，影咗張鞋印同門栓未歸位嘅相，你自己對下。」',
    },
    double_decoy: {
      alibi: `「我當時喺${otherZone}忙緊，之後就行走廊走咗。」`,
      witnessHint: '「逆光嗰陣見過個著同款深色外套嘅背影，但身形同走路姿勢好似有少少怪，我唔敢肯定係邊個。」',
      chipReply: '「你出示嘅纖維同身形數據顯示目擊背影未必係同一個人。」',
      updatedLine: `「其實我手機仲有連拍清晰角度，重新放大睇返個背影身形同${witness.handedness === 'left' ? '左手' : '右手'}拎袋，唔似原本以為嗰個人，原圖交俾你。」`,
    },
    staged_discovery: {
      alibi: `「我當時喺${otherZone}忙緊，之後就行走廊走咗。」`,
      witnessHint: `「我當晚手機收過${victimName}一條簡短訊息，但行近房門總覺得入面靜到好唔尋常。」`,
      chipReply: '「你出示嘅裝置紀錄顯示短訊唔係死者當時親手送出。」',
      updatedLine: '「唔再隱瞞喇，其實我收到短訊同一分鐘就敲過門，入面完全冇人應，當時嘅對話紀錄喺度，你參考下。」',
    },
    recycled_receipt: {
      alibi: `「我當時喺${otherZone}忙緊，之後就行走廊走咗。」`,
      witnessHint: '「我嗰晚出去買嘢飲，間舖好似照舊賣平時嗰啲嘢。」',
      chipReply: '「你出示嘅收據核驗顯示授權批次同餐牌日期都屬前一日，對唔上案發當晚。」',
      updatedLine: `「唔好意思頭先唔敢講實——我當晚喺商戶門口順手影咗街景同牌價相，畫面寫明當晚只賣${eventWeekday}常規菜單，根本冇${prevEventWeekday}限定餐。」`,
    },
  };
  const witnessDialogue = witnessDialogueByTrick[trickSubtype];
  const witnessReplyAlibi = witnessDialogue.alibi;
  const motiveHearsayLine = (target: SuspectProfile): string => {
    const tCat = target.roleCategory ?? 'staff';
    switch (target.motiveCategory) {
      case '金錢':
        if (tCat === 'personal' || tCat === 'visitor') {
          return `近期聽講${target.name}因為一筆私數未傾掂，同${victimName}黑晒面。`;
        }
        if (/租金/.test(target.motiveDetail) && /拖欠|積欠/.test(target.motiveDetail)) {
          return `近期聽講${target.name}追討積欠租金追得好緊，同${victimName}試過黑晒面。`;
        }
        return `近期聽講${target.name}因為條數同周轉問題，俾${victimName}追得好緊。`;
      case '利益':
        if (tCat === 'personal') {
          return `前排聽講${target.name}同${victimName}為咗家族或私人權益拗得好僵。`;
        }
        if (tCat === 'visitor') {
          return `前排聽見${target.name}同${victimName}為咗退費同合約條款講到面左左。`;
        }
        return `前排聽見${target.name}同${victimName}傾合約同權益分配，好似講到面左左。`;
      case '報復':
        if (tCat === 'service') {
          return `早排聽講${target.name}因為投訴同扣薪件事對${victimName}一直好唔忿氣。`;
        }
        return `早排聽講${target.name}因為之前被否決定投訴單嘢，對${victimName}一直好唔忿氣。`;
      case '秘密':
        return `我見過${target.name}同${victimName}閉門嘈過一次，好似係驚有私事或者秘密會被踢爆。`;
      default:
        return `佢哋兩個私底下好似一直有心結，前兩日仲見${target.name}情緒好激動咁搵${victimName}。`;
    }
  };

  const baseWitnessRel = witness.motiveSpokenHint
    ? witness.motiveSpokenHint.replace(/[。！？]*」$/, '')
    : `「我同${victimName}係有過少少摩擦，不過早幾日已經交咗俾上面處理`;
  const witnessPeerMention =
    decoySuspect.id !== witness.id
      ? `另外我同${decoySuspect.name}${frictionPhraseCantonese(witness, decoySuspect)}；至於${killer.name}，`
      : '';
  const killerHearsay = witnessPeerMention
    ? motiveHearsayLine(killer).replace(killer.name, '佢')
    : motiveHearsayLine(killer);
  const witnessReplyRelation = `${baseWitnessRel}；${witnessPeerMention}${killerHearsay}」`;
  const witnessReplyWitness = witnessDialogue.witnessHint;
  const witnessInnIdx = Math.max(0, innocents.findIndex((s) => s.id === witness.id));
  const witnessTruthId = `T-INN-${witnessInnIdx}`;

  const witnessTestimonyId = 'EV-T-INN-0';
  const witnessRelId = 'EV-T-INN-0-REL';
  const witnessWitId = 'EV-T-INN-0-WIT';
  const witnessCodeNum = String(witnessIdx + 1).padStart(2, '0');
  evidence.push(
    {
      id: witnessTestimonyId,
      code: `T-${witnessCodeNum}a`,
      type: 'testimony',
      role: 'auxiliary',
      title: `${witness.name}口供（行蹤）`,
      subtitle: '警署筆錄 · 行蹤陳述',
      description:
        trickSubtype === 'proxy_checkin'
          ? `${witness.name}於警署聲稱當晚於${otherZone}處理事務後提早離開。`
          : trickSubtype === 'stolen_card'
            ? `${witness.name}於警署聲稱當晚留於${alibiZone}處理私事後離開。`
            : `${witness.name}於警署聲稱案發時段身處${otherZone}，其後經走廊離開。`,
      sourceTruthId: witnessTruthId,
      sourceKind: 'interrogation',
      data: {
        speakerId: witness.id,
        speakerName: `${witness.name}（${witness.role}）`,
        quote: witnessReplyAlibi,
      },
    },
    {
      id: witnessRelId,
      code: `T-${witnessCodeNum}b`,
      type: 'testimony',
      role: 'auxiliary',
      title: `${witness.name}口供（關係）`,
      subtitle: '警署筆錄 · 關係陳述',
      description:
        decoySuspect.id !== witness.id
          ? `${witness.name}表示與${decoySuspect.name}之間曾因溝通與立場產生摩擦，亦提及近期${killer.name}與死者${victimName}之間的衝突傳聞。`
          : `${witness.name}表示與死者${victimName}僅屬普通工作往來，並提及近期${killer.name}與死者之間的摩擦傳聞。`,
      sourceTruthId: witnessTruthId,
      sourceKind: 'interrogation',
      supportsMotiveOf: [killer.id],
      mentionedSuspectIds: [killer.id, ...(decoySuspect.id !== witness.id ? [decoySuspect.id] : [])],
      data: {
        speakerId: witness.id,
        speakerName: `${witness.name}（${witness.role}）`,
        quote: witnessReplyRelation,
      },
    },
    {
      id: witnessWitId,
      code: `T-${witnessCodeNum}c`,
      type: 'testimony',
      role: 'auxiliary',
      title: `${witness.name}口供（異常目擊）`,
      subtitle: '警署筆錄 · 目擊陳述',
      description: `${witness.name}於問話中對當晚異常情況有所保留，語氣略顯猶豫。`,
      sourceTruthId: witnessTruthId,
      sourceKind: 'interrogation',
      data: {
        speakerId: witness.id,
        speakerName: `${witness.name}（${witness.role}）`,
        quote: witnessReplyWitness,
      },
    }
  );

  witness.topics = [
    {
      id: 'alibi',
      label: '詢問當晚行蹤',
      questionLine: `「${witness.name}，案發時段你喺邊度？」`,
      replyLine: witnessReplyAlibi,
      unlocksEvidenceId: witnessTestimonyId,
    },
    {
      id: 'relation',
      label: '詢問與死者關係',
      questionLine: `「你同${victimName}關係點樣？」`,
      replyLine: witnessReplyRelation,
      unlocksEvidenceId: witnessRelId,
    },
    {
      id: 'witness',
      label: '詢問是否見過異常',
      questionLine: '「你有冇見過其他人做過奇怪嘢或者聽到異常動靜？」',
      replyLine: witnessReplyWitness,
      unlocksEvidenceId: witnessWitId,
    },
  ];
  const witnessChipConfrontLine = `${witnessDialogue.chipReply.replace(/」$/, '')}${witnessDialogue.updatedLine.replace(/^「/, '')}`;
  witness.updatedAlibiLine = witnessDialogue.updatedLine;
  witness.confrontEvidenceIds = [evWitnessRH.id, evChip.id, evWitnessReveal.id, 'CX-1', 'CX-2'];
  witness.revealEvidenceIdOnConfront = evWitnessReveal.id;
  witness.confrontReactions.onRedHerring = {
    expression: 'nervous',
    line: appendRedHerringHint(witnessRH.admitCantonese),
  };
  witness.confrontReactionsByEvidenceId = {
    ...(witness.confrontReactionsByEvidenceId ?? {}),
    [evChip.id]: {
      expression: 'nervous',
      line: witnessChipConfrontLine,
    },
    [evWitnessReveal.id]: {
      expression: 'nervous',
      line: witnessDialogue.updatedLine,
    },
    'CX-1': {
      expression: 'nervous',
      line: `「呢兩份證據講緊${killer.name}嘅不在場證明。我可以對住紀錄如實回答，唔會當冇睇過。」`,
    },
    'CX-2': {
      expression: 'nervous',
      line: `「呢段紀錄用咗我之前留低嘅資料。我承認先前隱瞞，詳情以原本紀錄為準。」`,
    },
  };
  witness.confrontReactions.onKeyEvidence = {
    expression: 'nervous',
    line: witnessChipConfrontLine,
  };

  // Distinct HK Cantonese dialogue pools with plausible resolvable gaps for innocent suspects
  const staffAlibiSlots = rng.shuffle([0, 1, 2, 3, 4]);
  const visitorAlibiSlots = rng.shuffle([0, 1, 2, 3]);
  const innocentWitnessPool = rng.shuffle([
    `「當晚${pack.areaLabel}幾靜，我收拾完臨走前隱約聽過遠處有門鎖輕響，但睇唔清楚邊個。」`,
    `「我行經走廊望過${alibiZone}方向，門內燈光一直著住，以為仲有人留低做嘢。」`,
    `「我當時低頭趕住覆訊息準備走，經過走廊轉角並冇太留心身邊有冇其他人經過。」`,
    `「我臨走前留意到${pack.crimeZone}嗰邊門扇一直關實，門外氣氛有啲唔尋常。」`,
    `「我折返整理隨身物品準備離開嗰陣，覺得今晚${pack.areaLabel}特別安靜，好似大家都走得七七八八。」`,
  ]);

  // Remaining innocent suspects
  innocents.forEach((inn, idx) => {
    if (inn.id === witness.id) return;
    const rhTpl = pickRedHerringFor(inn);
    const hasExtraRh = rhItems.length < cfg.redHerringCount;
    let extraRhId: string | undefined;
    const innPlan = innocentPlans.find((p) => p.inn.id === inn.id);
    const innLeaveMin = innPlan ? innPlan.claimedLeaveMin : killMin - 42;
    const innPrepTime = fmtTime(innLeaveMin - 14);
    const innLeaveTime = fmtTime(innLeaveMin);

    if (hasExtraRh) {
      extraRhId = `EV-RH-${rhItems.length + 1}`;
      const rhCounterpart = inn.id === killer.id ? decoySuspect : killer;
      const rhMin = innPlan ? innPlan.rhTimeMin : killMin - 46;
      const rhTime = fmtTime(rhMin);
      const rhLedgerKind = resolveRedHerringLedgerKind(inn, rhTpl);
      const rhData = buildRedHerringData(inn, rhCounterpart, rhTpl, rhTime, rhMin);
      const rhEv: EvidenceItem = {
        id: extraRhId,
        code: `P-0${rhItems.length + 3}`,
        type: rhTpl.displayKind === 'chat' ? 'device' : 'physical',
        role: 'red_herring',
        title: redHerringDisplayTitle(rhTpl, rhLedgerKind),
        subtitle:
          rhLedgerKind === 'visitor_log'
            ? '大堂前台 · 紙本登記簿影本'
            : rhLedgerKind === 'wine_stock'
              ? `${pack.secondaryZone} · 盤點登記簿影本`
              : rhTpl.docSubtitle,
        description:
          rhLedgerKind === 'visitor_log'
            ? '大堂前台留存的當晚訪客簽到登記簿，記載訪客與快遞的進出簽退紀錄。'
            : describeRedHerringArtifact(rhTpl),
        sourceTruthId: `T-INN-${idx}`,
        sourceKind: 'hotspot',
        sceneZone: 'secondary',
        placementCategory: rhTpl.placementCategory,
        allowedRoleCategories: [...rhTpl.allowedRoleCategories],
        ...(rhLedgerKind ? { ledgerKind: rhLedgerKind } : {}),
        mentionedSuspectIds: [inn.id, rhCounterpart.id],
        isPhysical: rhTpl.displayKind !== 'chat',
        needsLabForClue: false,
        labResult: {
          summary: '物件表面僅見日常使用痕跡，未檢出與本案相關之異常跡痕。',
          isAbnormal: false,
          tone: 'normal',
          chartKind: 'trace',
          metricLabel: '跡痕篩檢',
          normalLabel: '基準值',
          normalValue: '常規物件',
          measuredLabel: '樣本結果',
          measuredValue: '未見異常',
          ratio: 8,
          stampText: '檢驗完成 · 未見異常',
        },
        data: rhData,
      };
      rhItems.push(rhEv);
      evidence.push(rhEv);
    }

    const innSuspectIdx = suspects.findIndex((s) => s.id === inn.id);
    const innCodeNum = String(innSuspectIdx + 1).padStart(2, '0');
    const innTestimonyId = `EV-T-INN-${idx + 1}`;
    const innRelId = `EV-T-INN-${idx + 1}-REL`;
    const innWitId = `EV-T-INN-${idx + 1}-WIT`;
    const staffAlibiPool = [
      `「我 ${innPrepTime} 左右一直喺${otherZone}整理報表——中途有行出門口攞鎖匙，約 ${innLeaveTime} 走，完全冇入過去${pack.crimeZone}。」`,
      `「我 ${innPrepTime} 喺${otherZone}覆緊供應商電話，之後約 ${innLeaveTime} 收線離開，絕對冇行近過${pack.crimeZone}。」`,
      `「我 ${innPrepTime} 左右喺${otherZone}執緊嘢，中途行開一陣再返去執番私人物件，到 ${innLeaveTime} 先正式走。」`,
      `「嗰陣我喺${otherZone}點齊物料準備收工，期間去過洗手間，約 ${innLeaveTime} 就走咗，冇見過${victimName}。」`,
      `「我留喺${otherZone}隔籬覆緊私人訊息，唔想俾主管知先講得含糊少少，大約 ${innLeaveTime} 已經離場。」`,
    ];
    const visitorAlibiPool = [
      `「我 ${innPrepTime} 喺${otherZone}等緊覆電，期間淨係去過洗手間，約 ${innLeaveTime} 離開，冇入過${pack.crimeZone}。」`,
      `「我 ${innPrepTime} 左右本來喺${otherZone}執嘢，中途行開一陣再返去執番私人物件，到 ${innLeaveTime} 先正式離場。」`,
      `「嗰陣我喺${otherZone}處理緊自己私事，約 ${innLeaveTime} 已經離開現場，真係冇見過${victimName}。」`,
      `「我喺${otherZone}打咗一輪私人電話，約 ${innLeaveTime} 就直接走咗，唔想俾人知同邊個聯絡先冇提咁多。」`,
    ];
    const innAlibiReply =
      getRoleBucket(inn) !== 'staff'
        ? visitorAlibiPool[visitorAlibiSlots[idx % visitorAlibiSlots.length]]
        : staffAlibiPool[staffAlibiSlots[idx % staffAlibiSlots.length]];
    const selfDisputeLead = inn.motiveSpokenHint
      ? inn.motiveSpokenHint.replace(/[。！？]*」$/, '')
      : `「老實講我之前同${victimName}係有過啲意見不合，不過已經處理緊`;
    const peerCandidates = suspects.filter((other) => other.id !== inn.id && other.id !== killer.id);
    const peerTarget = peerCandidates[idx % Math.max(1, peerCandidates.length)];
    // Do NOT repeat the killer's motive rumor on every innocent — only idx === 0 mentions killer hearsay; others discuss peer friction.
    const innRelReply =
      idx === 0
        ? `${selfDisputeLead}；另外我同${killer.name}${frictionPhraseCantonese(inn, killer)}，${motiveHearsayLine(killer)}${peerTarget ? ` 至於${peerTarget.name}，我同佢${frictionPhraseCantonese(inn, peerTarget)}。` : ''}」`
        : `${selfDisputeLead}；${
            peerTarget
              ? idx % 3 === 0
                ? `我同${peerTarget.name}${frictionPhraseCantonese(inn, peerTarget)}，最近氣氛都幾僵。`
                : idx % 3 === 1
                  ? `講起${peerTarget.name}，我同佢${frictionPhraseCantonese(inn, peerTarget)}，佢近排都幾大壓力。`
                  : `我同${peerTarget.name}一向唔算好夾，${frictionPhraseCantonese(inn, peerTarget)}。`
              : `大家都係各自做返自己份內事，少啲過節。`
          }」`;
    const innWitReply = innocentWitnessPool[idx % innocentWitnessPool.length];

    evidence.push(
      {
        id: innTestimonyId,
        code: `T-${innCodeNum}a`,
        type: 'testimony',
        role: 'auxiliary',
        title: `${inn.name}口供（行蹤）`,
        subtitle: '警署筆錄 · 行蹤陳述',
        description: /返過嚟|折返/.test(innAlibiReply)
          ? `${inn.name}於警署聲稱原於 ${innPrepTime} 左右收拾，期間曾折返${otherZone}取回私人物件並於 ${innLeaveTime} 離開，未曾進入${pack.crimeZone}。`
          : `${inn.name}於警署聲稱案發前身處${otherZone}一帶並於 ${innLeaveTime} 離開，未曾進入${pack.crimeZone}。`,
        sourceTruthId: `T-INN-${idx}`,
        sourceKind: 'interrogation',
        data: {
          speakerId: inn.id,
          speakerName: `${inn.name}（${inn.role}）`,
          quote: innAlibiReply,
        },
      },
      {
        id: innRelId,
        code: `T-${innCodeNum}b`,
        type: 'testimony',
        role: 'auxiliary',
        title: `${inn.name}口供（關係）`,
        subtitle: '警署筆錄 · 關係陳述',
        description: peerTarget
          ? `${inn.name}說明其與死者${victimName}之往來情況，並提及自己與${killer.name}及${peerTarget.name}之間同樣存在過節與摩擦。`
          : `${inn.name}說明其與死者${victimName}之往來情況，並提及自己與${killer.name}之間的摩擦。`,
        sourceTruthId: `T-INN-${idx}`,
        sourceKind: 'interrogation',
        data: {
          speakerId: inn.id,
          speakerName: `${inn.name}（${inn.role}）`,
          quote: innRelReply,
        },
      },
      {
        id: innWitId,
        code: `T-${innCodeNum}c`,
        type: 'testimony',
        role: 'auxiliary',
        title: `${inn.name}口供（異常目擊）`,
        subtitle: '警署筆錄 · 目擊陳述',
        description: `${inn.name}講述其當晚於現場之所見所聞。`,
        sourceTruthId: `T-INN-${idx}`,
        sourceKind: 'interrogation',
        data: {
          speakerId: inn.id,
          speakerName: `${inn.name}（${inn.role}）`,
          quote: innWitReply,
        },
      }
    );

    inn.topics = [
      {
        id: 'alibi',
        label: '詢問當晚行蹤',
        questionLine: `「${inn.name}，${reportedDeathWindow} 你身處邊度？」`,
        replyLine: innAlibiReply,
        unlocksEvidenceId: innTestimonyId,
      },
      {
        id: 'relation',
        label: '詢問與死者關係',
        questionLine: `「你同${victimName}有冇過節？」`,
        replyLine: innRelReply,
        unlocksEvidenceId: innRelId,
      },
      {
        id: 'witness',
        label: '詢問是否見過異常',
        questionLine: `「你有冇留意到其他人嘅行蹤？」`,
        replyLine: innWitReply,
        unlocksEvidenceId: innWitId,
      },
    ];
    inn.updatedAlibiLine = hasExtraRh
      ? '「我已經講晒喇，真係只係個人私事，唔關命案事。」'
      : inn.topics[0].replyLine;
    const isDecoyOwner = inn.id === decoySuspect.id;
    const isDecoy2Owner = inn.id === decoySuspect2.id;
    const isDailyPrintOwner = inn.id === dailyPrintOwner.id;
    const decoyConfrontIds: string[] = [];
    if (extraRhId) decoyConfrontIds.push(extraRhId);
    if (isDecoyOwner) {
      decoyConfrontIds.push(evDecoyWeapon.id, evDecoyMotiveDoc.id);
    }
    if (isDecoy2Owner && !decoyConfrontIds.includes(evDecoyWeapon2.id)) {
      decoyConfrontIds.push(evDecoyWeapon2.id);
    }
    if (isDailyPrintOwner && !decoyConfrontIds.includes(evWeapon.id)) {
      decoyConfrontIds.push(evWeapon.id);
    }
    if (decoyConfrontIds.length > 0) {
      inn.confrontEvidenceIds = decoyConfrontIds;
      inn.confrontReactions.onRedHerring = {
        expression: 'guarded',
        line: rhTpl.admitCantonese,
      };
      const customMap: Record<
        string,
        { expression: Expression; line: string; matchedLine?: string }
      > = {};
      if (isDecoyOwner) {
        customMap[evDecoyWeapon.id] = {
          expression: 'nervous',
          line: `「件${decoyWeaponName}我之前係執過一下，上面撻污漬係${decoy1StainMat}，絕對唔係血！」`,
          matchedLine: `「好啦我承認昨晚我有入過一下摸過件${decoyWeaponName}，但我走嘅時候${victimName}仲好哋哋！化驗都驗到唔係死者嘅血啦！」`,
        };
        customMap[evDecoyMotiveDoc.id] = {
          expression: 'guarded',
          line: `「份投訴信係我寫嘅，因為我真係好嬲佢……但係嬲歸嬲，我絕對冇膽量去殺人！」`,
        };
      }
      if (isDecoy2Owner) {
        customMap[evDecoyWeapon2.id] = {
          expression: 'guarded',
          line: `「嗰件${decoyWeapon2Name}係我平時喺${pack.secondaryZone}用開嘅，上面啲漬唔係血嚟㗎！」`,
          matchedLine: `「我確係有用過件${decoyWeapon2Name}整嘢，上面驗到係普通污漬同我指紋，同${victimName}遇害完全無關！」`,
        };
      }
      if (isDailyPrintOwner) {
        const isExtDaily = getRoleBucket(inn) === 'visitor';
        customMap[evWeapon.id] = {
          expression: 'guarded',
          line: isExtDaily
            ? `「件${weapon}平時擺喺度，我之前上嚟見佢嗰陣順手搬開過，如果驗到係底層乾紋（${wDailyFpId}），嗰啲真係好耐之前掂過留低㗎！」`
            : `「件${weapon}平時擺喺度，日頭交接文件時我可能順手搬開過，如果驗到係底層乾紋（${wDailyFpId}），嗰啲真係之前掂過留低㗎！」`,
          matchedLine: `「側面乾層被擦斷嘅 ${wDailyFpId} 確係我之前移位留低，但係拖痕邊緣覆喺暗紅痕上面嘅 ${wForceFpId} 一定唔關我事！」`,
        };
      }
      if (Object.keys(customMap).length > 0) {
        inn.confrontReactionsByEvidenceId = customMap;
      }
    }
  });

  // Noise items (everyday physical receipts / docs placed on secondary zone)
  const noisePool = rng.shuffle(pack.noiseItems);
  for (let i = 0; i < cfg.noiseCount; i++) {
    const n = noisePool[i % noisePool.length];
    const owner = innocents[i % innocents.length];
    const ownerPlan = innocentPlans.find((p) => p.inn.id === owner.id);
    const noiseMin = Math.min(
      killMin - 35 + i * 10,
      (ownerPlan ? ownerPlan.claimedLeaveMin : killMin - 42) - 4 + i * 2
    );
    const noiseTime = fmtTime(noiseMin);
    evidence.push({
      id: `EV-NOISE-${i + 1}`,
      code: `N-0${i + 1}`,
      type: 'physical',
      role: 'noise',
      title: n.title,
      subtitle: `${n.subtitle} · 雜項物證`,
      description: n.description,
      sourceTruthId: `T-INN-${i % innocents.length}`,
      sourceKind: 'hotspot',
      sceneZone: 'secondary',
      placementCategory: 'receipt',
      isPhysical: true,
      needsLabForClue: false,
      timelineEvents: [
        makePointTimeline({
          id: `TL-NOISE-${i + 1}`,
          minutes: noiseMin,
          actor: owner.name,
          location: n.location,
          summary: `消費紀錄：${n.merchant}（${n.item}）`,
          sourceCode: `N-0${i + 1}`,
          kind: 'record',
        }),
      ],
      labResult: {
        summary: '熱感紙／一般憑證未見塗改痕跡，交易時間與明細已完整保留。',
        isAbnormal: false,
        tone: 'normal',
        chartKind: 'trace',
        metricLabel: '異常檢測指數',
        normalLabel: '基準',
        normalValue: '正常',
        measuredLabel: '樣本',
        measuredValue: '未見塗改',
        ratio: 5,
        stampText: '檢驗完成 · 未見塗改',
      },
      data: {
        metaFields: [
          { label: '商戶', value: n.merchant },
          { label: '持有人', value: owner.name },
        ],
        headers: ['時間', '項目', '地點'],
        rows: [[noiseTime, n.item, n.location]],
      },
    });
  }

  // Semantic hotspot assignment: guarantee every item ONLY spawns on a realistic matching location!
  const sceneEvItems = evidence.filter((e) => e.sourceKind === 'hotspot');
  const categoryOf = (ev: EvidenceItem): EvidencePlacementCategory =>
    ev.placementCategory ?? 'paper_doc';

  const chosenMap = new Map<string, Hotspot>();
  const usedHotspotIds = new Set<string>();

  // Assign most constrained categories first (e.g. device_chip -> digital_item -> weapon -> receipt -> paper_doc)
  const prioritized = [...sceneEvItems].sort((a, b) => {
    const capA = pack.hotspots.filter((h) => h.allowedCategories.includes(categoryOf(a))).length;
    const capB = pack.hotspots.filter((h) => h.allowedCategories.includes(categoryOf(b))).length;
    return capA - capB;
  });

  const categoryFallbacks = (cat: EvidencePlacementCategory): EvidencePlacementCategory[] => {
    if (cat === 'receipt') return ['receipt', 'paper_doc'];
    if (cat === 'paper_doc') return ['paper_doc', 'receipt'];
    if (cat === 'digital_item') return ['digital_item', 'paper_doc'];
    return [cat];
  };

  const chipCardStyleByTrick: Record<TrickSubtype, EvidenceCardStyle> = {
    clock_tamper: 'chip',
    proxy_checkin: 'chip',
    forged_access: 'chip',
    stolen_card: 'chip',
    delayed_device: 'chip',
    loop_recording: 'chip',
    recycled_receipt: 'receipt',
    staged_discovery: 'device_log',
    death_time_shift: 'temp_log',
    secret_route: 'door_mag',
    double_decoy: 'fiber_bag',
  };
  evChip.cardStyle = chipCardStyleByTrick[trickSubtype];

  for (const ev of prioritized) {
    const cat = categoryOf(ev);
    const desiredZone =
      ev.id === 'EV-CHIP' && trickSubtype === 'death_time_shift'
        ? 'primary'
        : ev.id === 'EV-CHIP' && trickSubtype === 'double_decoy'
          ? 'secondary'
          : ev.sceneZone ?? (cat === 'weapon' || cat === 'device_chip' ? 'primary' : 'secondary');
    const otherZoneName = desiredZone === 'primary' ? 'secondary' : 'primary';
    const zones: Array<'primary' | 'secondary'> = [desiredZone, otherZoneName];
    let pickedTpl: (typeof pack.hotspots)[number] | undefined;

    if (ev.id === 'EV-CHIP' && trickSubtype === 'secret_route') {
      const doorCandidates = rng.shuffle(
        pack.hotspots.filter(
          (tpl) =>
            !usedHotspotIds.has(tpl.id) &&
            tpl.allowedCategories.includes('device_chip') &&
            /門|梯|廊|出口|通道|鎖/.test(tpl.label)
        )
      );
      if (doorCandidates[0]) pickedTpl = doorCandidates[0];
    }

    if (!pickedTpl) {
      for (const zone of zones) {
        for (const accept of categoryFallbacks(cat)) {
          const candidates = rng.shuffle(
            pack.hotspots.filter(
              (tpl) =>
                tpl.zone === zone &&
                tpl.allowedCategories.includes(accept) &&
                !usedHotspotIds.has(tpl.id)
            )
          );
          if (candidates[0]) {
            pickedTpl = candidates[0];
            break;
          }
        }
        if (pickedTpl) break;
      }
    }
    if (!pickedTpl) {
      const unused = rng.shuffle(pack.hotspots.filter((tpl) => !usedHotspotIds.has(tpl.id)));
      pickedTpl = unused.find((tpl) => tpl.zone === desiredZone) ?? unused[0];
    }
    if (!pickedTpl) continue;

    if (ev.id === 'EV-CHIP' && trickSubtype === 'secret_route') {
      // Reuse the door's scene position, but present it as the unguarded fire door.
      pickedTpl = {
        ...pickedTpl,
        label: '後勤服務通道消防門',
        observation: '厚重的防火門未設讀卡機或密碼鎖，門框內側裝有磁力啟閉感應器。',
      };
    }

    usedHotspotIds.add(pickedTpl.id);
    const hs: Hotspot = {
      id: pickedTpl.id,
      label: pickedTpl.label,
      zone: pickedTpl.zone,
      x: pickedTpl.x,
      y: pickedTpl.y,
      observation: pickedTpl.observation,
      isExclusionary: false,
      allowedCategories: pickedTpl.allowedCategories.includes(cat)
        ? pickedTpl.allowedCategories
        : [...pickedTpl.allowedCategories, cat],
      evidenceId: ev.id,
    };
    ev.hotspotId = hs.id;
    ev.sceneZone = pickedTpl.zone;

    if (ev.id === 'EV-CHIP') {
      if (trickSubtype === 'recycled_receipt') {
        ev.description = ev.description.replace('於現場容器內尋獲', `於「${pickedTpl.label}」尋獲`);
      } else if (trickSubtype === 'staged_discovery') {
        ev.description = ev.description.replace(
          /(自|由)([^取拆收提]{1,42})(提取)/,
          `於「${pickedTpl.label}」檢獲、$1$2$3`
        );
      } else {
        ev.description = ev.description.replace(
          /(自|由)[^取拆收提]{1,42}(取出|拆出|收集)/,
          `$1「${pickedTpl.label}」$2`
        );
      }
      if (trickSubtype === 'double_decoy' && ev.data.metaFields) {
        const srcField = ev.data.metaFields.find((m) => m.label === '採集來源');
        if (srcField) {
          srcField.value = `「${pickedTpl.label}」與${alibiZone}轉角`;
        }
      }
    }

    if (cat === 'weapon') {
      const rawWeaponName = ev.title.replace(/^沾有深色痕跡的/, '');
      const wKind = classifyWeaponKind(rawWeaponName);
      if (wKind === 'sharp') {
        ev.hotspotStyle = 'weapon_sharp';
        hs.observation = `${pickedTpl.observation} 旁置有一件金屬細長器具。`;
        hs.observeDetail = `「${pickedTpl.label}」旁的「${rawWeaponName}」具細長邊緣，表面與縫隙留有暗沉痕跡與潛伏指紋，建議收存送驗。`;
      } else if (wKind === 'ligature') {
        ev.hotspotStyle = 'weapon_ligature';
        hs.observation = `${pickedTpl.observation} 旁見一條深色柔軟織帶物件。`;
        hs.observeDetail = `「${pickedTpl.label}」旁的「${rawWeaponName}」質地柔軟細長，表面留有暗沉微跡與潛伏指紋，建議收存送驗。`;
      } else {
        ev.hotspotStyle = 'weapon_blunt';
        hs.observation = `${pickedTpl.observation} 旁放有一件具份量的陳設物件。`;
        hs.observeDetail = `「${pickedTpl.label}」旁的「${rawWeaponName}」材質厚重，表面留有暗沉污漬與潛伏指紋，建議收存送驗。`;
      }
    } else if (ev.id === 'EV-CHIP' && ev.cardStyle === 'receipt') {
      ev.hotspotStyle = 'receipt';
      hs.observation = `${pickedTpl.observation} 內裡露出一張摺疊的熱感消費收據。`;
      hs.observeDetail = `「${pickedTpl.label}」內收據表面印有商戶交易日期、時間與品項，背面留有手寫註記，批次序號與清算日須送交化驗所核驗。`;
      hs.hiddenUntilChecked = true;
    } else if (ev.id === 'EV-CHIP' && ev.cardStyle === 'device_log') {
      ev.hotspotStyle = 'device_log';
      hs.observation = `${pickedTpl.observation} 旁置有處於休眠狀態的同步終端裝置。`;
      hs.observeDetail = `「${pickedTpl.label}」喚醒後可見通訊與草稿紀錄頁面，底層推送狀態與最後觸控紀錄須交由化驗所讀取。`;
    } else if (ev.id === 'EV-CHIP' && ev.cardStyle === 'temp_log') {
      ev.hotspotStyle = 'temp_log';
      hs.observation = `${pickedTpl.observation} 附近設有環境溫控紀錄模組。`;
      hs.observeDetail = `「${pickedTpl.label}」表面僅顯示當前室溫，連續溫度曲線日誌須收存移交化驗所匯出核對。`;
      hs.hiddenUntilChecked = true;
    } else if (ev.id === 'EV-CHIP' && ev.cardStyle === 'door_mag') {
      ev.hotspotStyle = 'door_mag';
      hs.observation = pickedTpl.observation;
      hs.observeDetail = `「${pickedTpl.label}」感應模組僅記錄開關秒數，不具身份辨識或讀卡功能；歷史啟閉紀錄須收存讀取。`;
      hs.hiddenUntilChecked = true;
    } else if (ev.id === 'EV-CHIP' && ev.cardStyle === 'fiber_bag') {
      ev.hotspotStyle = 'fiber_bag';
      hs.observation = `${pickedTpl.observation} 邊緣勾住少量暗灰混紡衣料纖維。`;
      hs.observeDetail = `「${pickedTpl.label}」纖維沾附高度與磨損方向異常，建議以樣本袋封存並送交化驗所檢測。`;
      hs.hiddenUntilChecked = true;
    } else if (cat === 'device_chip') {
      ev.hotspotStyle = 'device_chip';
      hs.observation = `${pickedTpl.observation} 側邊設有門禁／紀錄終端檢修槽。`;
      hs.observeDetail = `「${pickedTpl.label}」檢修蓋螺絲邊緣見新鮮刮痕，內部為可讀寫儲存模組，底層原始日誌須收存送驗。`;
      hs.hiddenUntilChecked = true;
    } else if (cat === 'digital_item') {
      const isEmailLike = /電郵|草稿/.test(ev.title);
      const alreadyHasDevice = /手機|電腦|筆電|終端|裝置|平板/.test(pickedTpl.observation);
      ev.hotspotStyle = ev.data.chat ? 'digital_chat' : isEmailLike ? 'digital_email' : 'digital_other';
      const deviceDesc = ev.data.chat
        ? '一部處於休眠狀態的手機，喚醒後可見通訊對話畫面。'
        : isEmailLike
          ? '一部尚未登出電郵草稿匣的便攜裝置。'
          : '一件電子裝置，螢幕處於休眠狀態。';
      hs.observation = alreadyHasDevice
        ? pickedTpl.observation
        : `${pickedTpl.observation} 旁放有${deviceDesc}`;
      hs.observeDetail = ev.data.chat
        ? `「${pickedTpl.label}」旁裝置螢幕停留在即時通訊對話頁面，顯示特定時間點的訊息往來紀錄。`
        : isEmailLike
          ? `「${pickedTpl.label}」畫面停留在草稿匣頁面，可查閱收件人與未發送內文。`
          : `「${pickedTpl.label}」喚醒後可見螢幕停留於私人通訊或紀錄頁面，核對日期後確認非系統預設生成。`;
    } else if (cat === 'receipt') {
      ev.hotspotStyle = 'receipt';
      hs.observation = `${pickedTpl.observation} 夾雜一張折疊的消費單據。`;
      hs.observeDetail = `「${pickedTpl.label}」抽檢可見單據列印日期與金額，可收存作為時空核對參考。`;
      hs.hiddenUntilChecked = true;
    } else {
      const lk = ev.ledgerKind;
      const docStyle = ev.paperView?.docStyle;
      if (lk === 'print_queue') {
        ev.hotspotStyle = 'paper_print_queue';
        hs.observation = `${pickedTpl.observation} 旁置有一疊列印佇列紀錄頁。`;
        hs.observeDetail = `「${pickedTpl.label}」紙面印有電腦佇列時間、頁數與操作紀錄，可收存核對。`;
      } else if (lk === 'system_reset') {
        ev.hotspotStyle = 'paper_system_log';
        hs.observation = `${pickedTpl.observation} 旁放有一份列印的系統操作日誌。`;
        hs.observeDetail = `「${pickedTpl.label}」表內載有帳號操作時間與結果，旁附簡短交接備註。`;
      } else if (lk === 'cash_ledger') {
        ev.hotspotStyle = 'paper_cash_ledger';
        hs.observation = `${pickedTpl.observation} 旁夾有一張折疊的現金單據與備存表頁。`;
        hs.observeDetail = `「${pickedTpl.label}」紙頁記載現金項目、登帳狀態及經手人手寫註記。`;
      } else if (lk === 'visitor_log') {
        ev.hotspotStyle = 'paper_visitor_log';
        hs.observation = `${pickedTpl.observation} 檯面擺放著一本裝訂訪客簽到簿冊。`;
        hs.observeDetail = `「${pickedTpl.label}」簿頁依序記載訪客簽到、拜訪對象與櫃檯備註。`;
      } else if (lk && lk !== 'personal_note') {
        ev.hotspotStyle = 'paper_stock_ledger';
        hs.observation = `${pickedTpl.observation} 旁置有一本裝訂登記簿冊。`;
        hs.observeDetail = `「${pickedTpl.label}」簿頁內載有多筆依序登記的盤點紀錄，邊緣留有手寫備註。`;
      } else if (ev.id === 'EV-MOTIVE-DOC') {
        ev.hotspotStyle = 'paper_torn_memo';
        hs.observation = `${pickedTpl.observation} 旁放有一份對摺的內部備忘。`;
        hs.observeDetail = `「${pickedTpl.label}」旁的備忘紙頁完整，可辨認收發人、主旨與簽署。`;
      } else if (ev.id === 'EV-DECOY-MOTIVE') {
        ev.hotspotStyle = 'paper_complaint_copy';
        hs.observation = `${pickedTpl.observation} 旁夾有一疊影印函件副本。`;
        hs.observeDetail = `「${pickedTpl.label}」旁影印函件呈墨粉質感，邊角微捲，內文為尚未寄出之函件內容。`;
      } else if (docStyle === 'complaint' || lk === 'personal_note') {
        ev.hotspotStyle = 'paper_note';
        hs.observation = `${pickedTpl.observation} 旁留有一張寫有字跡的備忘紙頁。`;
        hs.observeDetail = `「${pickedTpl.label}」紙面留有手寫或列印備忘內容，可收存作為查核線索。`;
      } else {
        ev.hotspotStyle = 'paper_note';
        hs.observation = `${pickedTpl.observation} 旁留有一份書面便條紙頁。`;
        hs.observeDetail = `「${pickedTpl.label}」紙頁載有可查核之紀錄內容。`;
      }
      hs.hiddenUntilChecked = true;
    }
    chosenMap.set(hs.id, hs);
  }

  // Sync recycled_receipt T-MECHANISM to the actual venue room where the old receipt was placed
  if (trickSubtype === 'recycled_receipt') {
    const placedChipZone = evChip.sceneZone === 'secondary' ? pack.secondaryZone : pack.crimeZone;
    const mechRow = truth.find((t) => t.id === 'T-MECHANISM');
    if (mechRow) mechRow.location = placedChipZone;
  }

  // Ensure BOTH primary and secondary zones always have exclusionary spots as well
  const remainingPrimary = rng.shuffle(
    pack.hotspots.filter((tpl) => tpl.zone === 'primary' && !usedHotspotIds.has(tpl.id))
  );
  const remainingSecondary = rng.shuffle(
    pack.hotspots.filter((tpl) => tpl.zone === 'secondary' && !usedHotspotIds.has(tpl.id))
  );
  const fillQueue = [
    ...remainingPrimary.slice(0, 2),
    ...remainingSecondary.slice(0, 2),
    ...remainingPrimary.slice(2),
    ...remainingSecondary.slice(2),
  ];
  const sanitizeExclusionObservation = (label: string, rawObs: string): string => {
    const withoutLabel = rawObs.startsWith(label) ? rawObs.slice(label.length) : rawObs;
    const affirmativeObs = withoutLabel
      .replace(/(?:未見|並無|並未|無)[^，。；]*/g, '')
      .replace(/隱藏物件/g, '');
    if (
      /備忘|便條|字條|紙條|紙張|紙頁|紙片|紙團|紙屑|碎紙|廢紙|單據|小票|收據|發票|運單|清單|名單|草稿|信封|文件|列印|手機|電腦|筆電|終端|裝置|平板|相機|名片|日記|紀錄|記錄|合約|帳單|密碼紙|記帳|殘頁|筆記|便箋|膠片|便簽|日誌|報表|手寫|錄音筆|錄音帶|錄音檔|錄音機|文件籃|飲用水|紅酒|重物|物件|纖維|污漬|可再細查|細查|露出|夾著|滑落|散落|遺留/.test(
        affirmativeObs
      )
    ) {
      return `${label}周邊整齊如常，未見遺留文件、電子裝置或與本案相關之可疑物件。`;
    }
    return rawObs;
  };

  for (const tpl of fillQueue) {
    if (chosenMap.size >= cfg.hotspotCount) break;
    if (chosenMap.has(tpl.id)) continue;
    chosenMap.set(tpl.id, {
      id: tpl.id,
      label: tpl.label,
      zone: tpl.zone,
      x: tpl.x,
      y: tpl.y,
      surfaceObservation: sanitizeExclusionObservation(tpl.label, tpl.observation),
      observation: sanitizeExclusionObservation(tpl.label, tpl.observation),
      observeDetail: `${tpl.label}近距核對後，${sanitizeExclusionObservation(tpl.label, tpl.observation)}`,
      isExclusionary: true,
      allowedCategories: tpl.allowedCategories,
    });
  }

  const hotspots: Hotspot[] = Array.from(chosenMap.values());

  // Item #8: Shuffle ALL scene hotspot evidence into uniform neutral sequential codes (E-01, E-02, ...)
  // so players cannot skip distractions by memorizing P-01/P-02/N-01!
  const shuffledSceneEv = rng.shuffle(evidence.filter((e) => e.sourceKind === 'hotspot'));
  shuffledSceneEv.forEach((ev, idx) => {
    const newCode = `E-${String(idx + 1).padStart(2, '0')}`;
    ev.code = newCode;
    if (ev.timelineEvents) {
      ev.timelineEvents.forEach((tl) => {
        tl.sourceCode = newCode;
      });
    }
  });

  // Attach realistic Neo-Noir StorageChipCard views to EV-CHIP (all 10 trick subtypes)
  const chipUidPrefix = `${BG_PREFIX[background]}-${rng.int(10, 99)}`;
  const buildChipSurfaceRows = (): { time: string; zone: string; subject: string; note?: string }[] => {
    if (evChip.data.rows && evChip.data.rows.length > 0) {
      if (trickSubtype === 'clock_tamper') {
        // data.rows = [time, cardHolder, zone, action]
        return evChip.data.rows.map((r) => ({
          time: r[0] ?? alibiFakeTime,
          zone: r[2] ?? alibiZone,
          subject: r[3] ? `${r[1] ?? ''} — ${r[3]}` : (r[1] ?? ''),
        }));
      }
      if (trickSubtype === 'forged_access') {
        // data.rows = [time, cardHolder, zone]
        return evChip.data.rows.map((r) => ({
          time: r[0] ?? alibiFakeTime,
          zone: r[2] ?? alibiZone,
          subject: r[1] ?? '',
        }));
      }
      if (trickSubtype === 'proxy_checkin' || trickSubtype === 'stolen_card') {
        // data.rows = [time, zone, cardHolder, action]
        return evChip.data.rows.map((r) => ({
          time: r[0] ?? alibiFakeTime,
          zone: r[1] ?? alibiZone,
          subject: r[3] ? `${r[2] ?? ''} — ${r[3]}` : (r[2] ?? ''),
        }));
      }
      if (trickSubtype === 'staged_discovery') {
        // data.rows = [time, summary]
        return evChip.data.rows.map((r) => ({
          time: r[0] ?? alibiFakeTime,
          zone: '通訊紀錄',
          subject: r[1] ?? '',
        }));
      }
      return evChip.data.rows.map((r) => ({
        time: r[0] ?? alibiFakeTime,
        zone: r[1] ?? alibiZone,
        subject: r[2] ?? '',
        note: r[3],
      }));
    }
    return [
      {
        time: alibiFakeTime,
        zone: alibiZone,
        subject: evChip.title,
        note: '表層系統狀態顯示正常',
      },
    ];
  };
  const clockTamperEvents =
    trickSubtype === 'clock_tamper'
      ? [
          {
            sortMin: inn0ChipEnterMin,
            localTime: fmtTime(inn0ChipEnterMin),
            location: otherZone,
            action: `${innocents[0].name} · 進入`,
            serverTime: fmtTime(inn0ChipEnterMin),
            offsetLabel: '+0',
          },
          {
            sortMin: inn0ChipLeaveMin,
            localTime: fmtTime(inn0ChipLeaveMin),
            location: otherZone,
            action: `${innocents[0].name} · 離開`,
            serverTime: fmtTime(inn0ChipLeaveMin),
            offsetLabel: '+0',
          },
          {
            sortMin: clockCalibrateLocalMin - clockShift,
            localTime: fmtTime(clockCalibrateLocalMin),
            location: alibiZone,
            action: '校時紀錄',
            serverTime: fmtTime(clockCalibrateLocalMin - clockShift),
            offsetLabel: `+${clockShift}`,
            isAnomaly: true,
          },
          {
            sortMin: clockSurfaceEnterMin - clockShift,
            localTime: clockEnterTime,
            location: alibiZone,
            action: `${killer.name} · 進入`,
            serverTime: fmtTime(clockSurfaceEnterMin - clockShift),
            offsetLabel: `+${clockShift}`,
            isAnomaly: true,
          },
          {
            sortMin: clockSurfaceLeaveMin - clockShift,
            localTime: clockLeaveTime,
            location: alibiZone,
            action: `${killer.name} · 離開`,
            serverTime: realEventTime,
            offsetLabel: `+${clockShift}`,
            isAnomaly: true,
          },
          {
            sortMin: discoveryMin,
            localTime: discoveryTime,
            location: pack.crimeZone,
            action: '巡樓員 · 進入',
            serverTime: discoveryTime,
            offsetLabel: '+0',
          },
        ]
          .sort((a, b) => a.sortMin - b.sortMin)
          .map(({ sortMin: _sortMin, ...row }) => row)
      : undefined;
  const chipForensicRowsByTrick: Record<
    TrickSubtype,
    { label: string; value: string; isAnomaly?: boolean }[]
  > = {
    clock_tamper: (() => {
      const parseOvernightMin = (hhmm: string) => {
        const [h, m] = hhmm.split(':').map(Number);
        const adjH = (h || 0) < 12 ? (h || 0) + 24 : (h || 0);
        return adjH * 60 + (m || 0);
      };
      const rows = (evChip.data.rows ?? []).map((r) => {
        const surface = r[0] ?? alibiFakeTime;
        const holder = r[1] ?? '';
        const zone = r[2] ?? alibiZone;
        const action = r[3] ?? '進入';
        const isShifted = zone === alibiZone && holder === killer.name;
        const real =
          isShifted && action === '進入'
            ? fmtTime(clockSurfaceEnterMin - clockShift)
            : isShifted
              ? realEventTime
              : surface;
        const diff = isShifted ? clockShift : 0;
        return {
          sortMin: parseOvernightMin(real),
          label: `${real} ${zone}（真實）`,
          value: isShifted
            ? `表層 ${surface} → 標準 ${real}（${holder} · ${action} · 調快 +${diff} 分鐘）`
            : `表層 ${surface} → 標準 ${real}（${holder} · ${action} · 差 0 分鐘）`,
          isAnomaly: isShifted,
        };
      });
      rows.sort((a, b) => a.sortMin - b.sortMin);
      return rows.map(({ label, value, isAnomaly }) => ({ label, value, isAnomaly }));
    })(),
    proxy_checkin: (evChip.labResult?.extraRows ?? []).map((er, idx) => {
      const surf = evChip.data.rows?.[idx];
      const holder = surf?.[2] ?? '';
      const isAnom = er.colA.includes(alibiZone) && er.colA.includes(alibiFakeTime);
      return {
        label: er.colA,
        value: `卡主 ${holder} · 身形：${er.colB} · ${er.colC ?? ''}${/雙手/.test(er.colC ?? '') ? '' : '拍卡'}（${er.colD ?? ''}）`,
        isAnomaly: isAnom,
      };
    }),
    forged_access: [
      { label: '實測感應 UID', value: killerFakeSerial, isAnomaly: true },
      { label: '發卡正本 UID', value: serialMap[killer.id] },
      { label: '加密金鑰狀態', value: '無對應合法註冊金鑰', isAnomaly: true },
      { label: '註冊名冊查詢', value: '該 UID 從未於主系統登錄', isAnomaly: true },
    ],
    stolen_card: [
      { label: `${pack.crimeZone}實測感應 UID`, value: `${serialMap[witness.id]}（與${witness.name}正本完全吻合）` },
      { label: '卡片真偽核驗', value: '合法金鑰正本卡（未經複製）' },
      ...(evChip.labResult?.extraRows ?? [])
        .filter((er) => er.colA.includes(pack.secondaryZone))
        .map((er) => ({
          label: er.colA,
          value: `${er.colB} · ${er.colC ?? ''} · ${er.colD ?? '案發前進出'}`,
        })),
      { label: '推論限制', value: '僅能確認真卡開門，未能單憑門禁確認持卡者身份', isAnomaly: true },
    ],
    delayed_device: [
      { label: '表層發送時間', value: alibiFakeTime },
      { label: '排程建立時間', value: realEventTime, isAnomaly: true },
      { label: '觸發模式', value: '預設定時自動執行（非現場手動）', isAnomaly: true },
      { label: '批次紀錄狀態', value: '已於隱藏佇列取回原始建立戳記' },
    ],
    loop_recording: [
      { label: '檢核區段', value: `${alibiFakeTime} 附近片段` },
      { label: '影格重複檢測', value: '與早前錄影區段逐格完全吻合', isAnomaly: true },
      { label: '環境音頻譜', value: '空調與報時底噪出現循環斷層', isAnomaly: true },
      { label: '校驗結論', value: '非當晚即時影像串流' },
    ],
    death_time_shift: [
      { label: '案發前基準室溫', value: `22.0°C（${pack.crimeZone}恆溫維持）` },
      { label: '升溫開始時間', value: heatStartTime, isAnomaly: true },
      { label: '案發後溫度偏移', value: `由 22.0°C 上升 +${tempRiseC}°C，至 ${(22 + Number(tempRiseC)).toFixed(1)}°C`, isAnomaly: true },
      { label: '法醫初報死亡窗', value: `${reportedDeathWindow}（依基準室溫 22.0°C 推估）` },
      { label: '冷卻模型修正窗', value: `${deathWindow}（室溫升高減緩降溫）`, isAnomaly: true },
      { label: '修正依據', value: `初報採 22.0°C；${heatStartTime} 起實測升溫 +${tempRiseC}°C，故將窗口前移` },
    ],
    secret_route: [
      { label: '主走廊標準耗時', value: '14–16 分鐘（需經過讀卡閘機）' },
      { label: '後勤服務通道消防門開啟', value: `${fmtTime(killMin - 1)} 門扇推開 ${routeOpenSec} 秒`, isAnomaly: true },
      { label: '消防通道實測耗時', value: '單程約 50 秒（來回 1 分 40 秒）', isAnomaly: true },
      { label: '磁力鎖狀態', value: '案發時段未上鎖且未設讀卡紀錄', isAnomaly: true },
      { label: '通道跡痕', value: '門栓未完全復位' },
    ],
    double_decoy: [
      { label: '現場纖維材質', value: '混紡防風布（暗灰）' },
      { label: '估算身高範圍', value: `${witness.heightCm} cm ± 2`, isAnomaly: true },
      {
        label: '袖口磨損位置',
        value: `${witness.handedness === 'left' ? '左側袖口（慣用左手特徵）' : '右側袖口（慣用右手特徵）'}`,
        isAnomaly: true,
      },
      { label: '對照備註', value: '請與嫌疑人身高／慣用手檔案核對' },
    ],
    staged_discovery: [
      { label: '雲端訊息送出時間', value: `${dateIsoForMin(alibiFakeMin)} ${alibiFakeTime}` },
      { label: '雲端草稿建立時間', value: `${dateIsoForMin(killMin + 2)} ${fmtTime(killMin + 2)}（排程自動發送）`, isAnomaly: true },
      { label: '裝置最後觸控解鎖', value: `${dateIsoForMin(killMin - 3)} ${fmtTime(killMin - 3)} 起再無任何實體操作`, isAnomaly: true },
      { label: '網路狀態', value: '伺服器定時佇列推送' },
    ],
    recycled_receipt: [
      { label: '現場尋獲收據批次', value: `#D-1-0482（${prevEventDateIso}，${prevEventWeekday}）`, isAnomaly: true },
      { label: '當晚營業批次', value: `#D-2-0117（${eventDateIso}，${eventWeekday}）` },
      { label: '品項菜單核對', value: `${prevEventWeekday}限定餐 ≠ ${eventWeekday}常規菜單`, isAnomaly: true },
      { label: '當晚天候參考（F-01）', value: nightWeather },
    ],
  };
  const chipConclusionByTrick: Record<TrickSubtype, string> = {
    clock_tamper: `${alibiZone}${recordUnit}本地時鐘較主伺服器快 ${clockShift} 分鐘，校時發生於 ${fmtTime(clockCalibrateLocalMin)}（本地）／${fmtTime(clockCalibrateLocalMin - clockShift)}（主伺服器）。只有${alibiZone}此${independentClockNoun}時鐘被調快，其他${independentClockNoun}仍與主伺服器同步，故表層${accessNoun}時間不可直接採信。`,
    proxy_checkin: '關鍵幀觀察顯示拍卡者身形相對讀卡機基準線與卡主有明顯落差（伸手左右僅屬輔助）；影像解像度有限未能確認身份，需併合其他紀錄核實。',
    forged_access: '此卡片感應 UID 未見於發卡正本名冊，屬無加密金鑰之非法複製副卡。',
    stolen_card: `開啟${pack.crimeZone}之卡片屬${witness.name}正本（未經複製），但${pack.secondaryZone}案發前曾有多名關係人進出，未能單憑卡號鎖定持卡者。`,
    delayed_device: '此筆紀錄實為提早設定之自動排程，無法證明案發當刻有人在場操作。',
    loop_recording: '監控片段存在影格完全重複與背景音斷層，屬於早前預錄內容重播。',
    death_time_shift: `室溫於案發後異常升高 +${tempRiseC}°C 減緩冷卻，初報死亡窗口應修正回較早時段。`,
    secret_route: '未設門禁之消防通道可直接折返，來回耗時遠低於主走廊標準路線。',
    double_decoy: '通道刮落纖維與施力特徵顯示該背影體型與慣用手異於部分嫌疑人，需交叉核對。',
    staged_discovery: `最後訊息於 ${dateIsoForMin(alibiFakeMin)} ${alibiFakeTime} 由雲端排程自動送出，裝置自 ${dateIsoForMin(killMin - 3)} ${fmtTime(killMin - 3)} 起已無實體觸控紀錄。`,
    recycled_receipt: `此收據授權批次屬 ${prevEventDateIso}（${prevEventWeekday}）營業日且印有「${prevEventWeekday}限定餐」，並非案發當晚（${eventDateIso}，${eventWeekday}）之消費紀錄。`,
  };
  const chipHotspot = evChip.hotspotId ? chosenMap.get(evChip.hotspotId) : undefined;
  if (evChip.cardStyle !== 'receipt') {
    evChip.chipView = {
      deviceLabel: evChip.title,
      uidPreview:
        evChip.cardStyle === 'chip'
          ? trickSubtype === 'forged_access'
            ? `${killerFakeSerial}`
            : trickSubtype === 'stolen_card'
              ? `${serialMap[witness.id]}`
              : `${chipUidPrefix}-${rng.int(10, 99)}-${rng.int(1000, 9999)}`
          : '',
      capturedAt: `${dateIsoForMin(discoveryMin)} ${discoveryTime}`,
      capturedPlace:
        trickSubtype === 'clock_tamper'
          ? `${alibiZone}${recordUnit}`
          : chipHotspot?.label ?? (evChip.sceneZone === 'secondary' ? pack.secondaryZone : pack.crimeZone),
      surfaceStatus:
        trickSubtype === 'clock_tamper'
          ? '本地時鐘'
          : trickSubtype === 'forged_access' || trickSubtype === 'stolen_card'
            ? '系統顯示有效'
            : trickSubtype === 'proxy_checkin'
              ? '表層日誌正常'
              : evChip.cardStyle === 'door_mag'
                ? '無讀卡辨識'
                : '系統未報錯',
      surfaceSubtitle:
        trickSubtype === 'clock_tamper'
          ? `終端自行寫入的${accessNoun}紀錄（本地時鐘）`
          : undefined,
      surfaceHint:
        trickSubtype === 'clock_tamper'
          ? '以上時間為終端本地時鐘所記錄，尚未與主伺服器校時。'
          : trickSubtype === 'forged_access'
            ? '表層感應讀值未顯示加密校驗結果；前綴欄位與其他員工卡格式略見微差。'
            : trickSubtype === 'stolen_card'
              ? `表層僅列出${pack.crimeZone}拍卡記錄；正本 UID 核驗與${pack.secondaryZone}案發前進出紀錄位於審計分區。`
              : trickSubtype === 'proxy_checkin'
                ? '一般讀卡機僅匯出文字名單，同步寫入之加密監控關鍵幀位於隱藏分區。'
              : evChip.cardStyle === 'door_mag'
                ? '消防門磁力感應器僅記錄門扇啟閉時間與秒數，不具備身份識別功能。'
                : evChip.cardStyle === 'fiber_bag'
                  ? '現場僅能確認顏色與外觀質感，需於化驗所比對纖維結構與磨損特徵。'
                  : '原始介面僅顯示表層數值，底層紀錄與校驗欄位須於化驗所讀取。',
      surfaceHeaders:
        trickSubtype === 'loop_recording'
          ? ['時間區段', '畫面顯示內容', '檔案狀態']
          : trickSubtype === 'staged_discovery'
            ? ['日期與時間', '紀錄來源', '訊息摘要']
            : trickSubtype === 'death_time_shift'
              ? ['日期與時間', '區域', '溫度讀數']
              : trickSubtype === 'double_decoy'
                ? ['衣物款式', '顏色', '存放位置']
                : trickSubtype === 'delayed_device'
                  ? ['日期與時間', '操作帳號', '事件摘要']
                  : trickSubtype === 'secret_route'
                    ? ['時間', '感應位置', '狀態紀錄']
                    : trickSubtype === 'clock_tamper'
                      ? [`${accessNoun}時間`, '區域', isDigitalLock ? '開鎖使用者／動作' : '人員／動作']
                      : ['日期與時間', '區域', '人員／動作'],
      surfaceRows: buildChipSurfaceRows(),
      ...(trickSubtype === 'clock_tamper'
        ? {
            forensicStatusTitle: '本地時鐘狀態',
            forensicStatusLines: [
              {
                text: `晶片記錄最後一次校時：${fmtTime(clockCalibrateLocalMin)}（本地） ／ ${fmtTime(clockCalibrateLocalMin - clockShift)}（主伺服器）`,
              },
              {
                text: `與主伺服器時差：${alibiZone}${recordUnit}本地快 ${clockShift} 分鐘`,
                isHighlight: true,
              },
              {
                text: `只有${alibiZone}${recordUnit}時鐘被手動調快；其他${independentClockNoun}時差仍為 +0`,
                isHighlight: true,
              },
            ],
            forensicEventTitle: '原始事件（本地時間 → 換算後）',
            forensicEventHeaders: ['本地時間', '地點', '動作', '換算後（主伺服器）', '時差'] as [
              string,
              string,
              string,
              string,
              string,
            ],
            forensicEventRows: clockTamperEvents,
          }
        : {}),
      forensicRows: chipForensicRowsByTrick[trickSubtype] ?? [],
      forensicConclusion: chipConclusionByTrick[trickSubtype],
      lockedBody:
        trickSubtype === 'clock_tamper'
          ? `請攜帶此證物前往「政府化驗所」進行初檢，方可讀取${alibiZone}${recordUnit}本地時鐘、校時紀錄與時間差對照。`
          : trickSubtype === 'proxy_checkin'
            ? '請攜帶此證物前往「政府化驗所」進行初檢，方可讀取同步監控關鍵幀與拍卡身形觀察。'
            : trickSubtype === 'forged_access' || trickSubtype === 'stolen_card'
              ? '請攜帶此證物前往「政府化驗所」進行初檢，方可讀取卡片 UID 與分區出入核驗結果。'
              : '請攜帶此證物前往「政府化驗所」進行初檢，方可讀取此裝置的底層紀錄。',
    };
  }

  // Attach warm aged PaperDocCard views to all paper documents (motive doc, decoy motive, paper red herrings/noise)
  const attachPaperView = (ev: EvidenceItem) => {
    const splitSignOff = (lines: string[], fallback: string) => {
      if (lines.length > 1) {
        const last = lines[lines.length - 1].trim();
        if (/^(此致|敬上|謹啟|——|--|署名[:：])/.test(last) || /敬上\s*$/.test(last)) {
          return { body: lines.slice(0, -1), signOff: last };
        }
      }
      return { body: lines, signOff: fallback };
    };

    if (ev.id === 'EV-MOTIVE-DOC') {
      const killerBucket = getRoleBucket(killer);
      const rawLines = ev.data.reportBody ?? [];
      const { body, signOff } = splitSignOff(rawLines, `—— ${victimName}`);
      ev.paperView = {
        docStyle: 'memo',
        stampLabel: killerBucket === 'visitor' ? '跟進備忘' : '內部稽核',
        dateStamp: threeDaysAgoDate,
        headerLines: (ev.data.metaFields ?? [
          { label: '發件人', value: victimName },
          { label: '收件人', value: killer.name },
        ]).map((m) => ({ label: m.label, value: m.value })),
        paragraphs: body.map((text, idx) =>
          idx === 1
            ? {
                text,
                flagNote: '事項牽涉重大利害，日期早於案發三日，可作為潛在背景參考。',
              }
            : { text }
        ),
        signOff,
        forensicNotes: [
          '紙張批次：一般 80g 辦公列印紙，與現場影印機領用批次相符。',
          '墨水與印色：單一雷射碳粉，覆核印章屬常見事務印泥。',
          `簽署筆跡：紙尾「${victimName}」簽署與死者日常公務文件一致。`,
        ],
        forensicConclusion: '此內部備忘紙材與簽署真實，屬案發前既有之正式覆核通知。',
      };
    } else if (ev.id === 'EV-DECOY-MOTIVE') {
      const rawLines = ev.data.reportBody ?? [];
      const { body, signOff } = splitSignOff(rawLines, `${decoySuspect.name}\n敬上`);
      ev.paperView = {
        docStyle: 'complaint',
        stampLabel: '未寄副本',
        dateStamp: twoDaysAgoDate,
        headerLines: (ev.data.metaFields ?? [
          { label: '收件人', value: victimName },
          { label: '發函人', value: decoySuspect.name },
        ]).map((m) => ({ label: m.label, value: m.value })),
        paragraphs: body.map((text, idx) =>
          idx === 1
            ? {
                text,
                flagNote: '情緒措辭偏強，但仍屬常見爭議或訴求表達。',
              }
            : { text }
        ),
        signOff,
        forensicNotes: [
          '紙張成分：一般影印紙影本，未檢出血液或化學溶劑殘留。',
          '紅筆批註：為一般油性原子筆，書寫時間早於案發當晚。',
          '檔案狀態：信件未見郵戳或收文編號，屬具名草擬後未發出之副本。',
        ],
        forensicConclusion: '此函件為真實影印副本，無偽造痕跡；內容僅證實存在一般爭執背景。',
      };
    } else if (ev.placementCategory === 'paper_doc' && !ev.paperView) {
      const hasLogTable = Boolean(ev.data.headers && ev.data.rows && ev.data.rows.length > 0);
      const bodyLines = ev.data.reportBody ?? (hasLogTable ? [] : [ev.description]);
      const fallbackAuthor =
        ev.data.metaFields?.find((m) => /發件|發函|寄件|帳戶|撰寫/.test(m.label))?.value;
      const fallbackSignOff = fallbackAuthor
        ? `—— ${fallbackAuthor}`
        : `—— ${venueName} 值班交接紀錄`;
      const { body, signOff } = splitSignOff(bodyLines, fallbackSignOff);
      const logCaption =
        ev.data.metaFields?.find((m) => m.label === '簿冊類別')?.value ?? ev.title;
      const resolvedPaperDate = (() => {
        const regRaw =
          ev.data.metaFields?.find((m) => /^(登記日期|帳單日期|草稿日期)$/.test(m.label))?.value ?? '';
        const cnM = regRaw.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/);
        if (cnM) {
          return `${cnM[1]}-${cnM[2].padStart(2, '0')}-${cnM[3].padStart(2, '0')}`;
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(regRaw)) return regRaw;
        for (const r of [...(ev.data.rows ?? [])].reverse()) {
          const isoM = String(r[0] ?? '').match(/^(\d{4}-\d{2}-\d{2})/);
          if (isoM) return isoM[1];
        }
        return eventDateIso;
      })();
      ev.paperView = {
        docStyle: ev.title.includes('信') || ev.title.includes('便條') || ev.title.includes('私') ? 'complaint' : 'memo',
        stampLabel: hasLogTable ? '登記簿影本' : '現場紙本',
        dateStamp: resolvedPaperDate,
        headerLines: (ev.data.metaFields ?? [{ label: '來源', value: ev.subtitle }])
          .filter((m) => !(hasLogTable && m.label === '簿冊類別'))
          .map((m) => ({
            label: m.label,
            value: m.value,
          })),
        ...(hasLogTable
          ? {
              logTable: {
                caption: logCaption,
                headers: ev.data.headers!,
                rows: ev.data.rows!.map((cells) => ({ cells })),
                footnote: body.length > 0 ? body.join('\n') : undefined,
              },
              paragraphs: [],
            }
          : {
              paragraphs: body.map((text) => ({ text })),
            }),
        signOff,
        forensicNotes: [
          '紙材檢測：一般事務用紙／登記簿頁，未檢出血液或異常痕跡。',
          '狀態紀錄：已建檔備查，可配合問話核實是否與案情有關。',
        ],
        forensicConclusion: '此紙本文件未檢出物理偽造或命案相關生物跡痕。',
      };
    }
  };
  evidence.forEach(attachPaperView);

  // Build dense, mutual pairwise friction edges (A -> BCDEF, B -> ACDEF, etc.)
  // tailored to each pair's real-world role context (staff / partner / visitor).
  const relationships: RelationshipEdge[] = [];
  for (let i = 0; i < suspects.length; i++) {
    for (let j = i + 1; j < suspects.length; j++) {
      const a = suspects[i];
      const b = suspects[j];
      const bA = getRoleBucket(a);
      const bB = getRoleBucket(b);
      const pairIdx = i * suspects.length + j;

      if ((a.id === witness.id && b.id === killer.id) || (b.id === witness.id && a.id === killer.id)) {
        const w = a.id === witness.id ? a : b;
        const k = a.id === killer.id ? a : b;
        const wClash = frictionPhraseCantonese(w, k);
        relationships.push(
          {
            id: `REL-${w.id}-${k.id}`,
            fromId: w.id,
            toId: k.id,
            kind: trickSubtype === 'proxy_checkin' ? 'coverup' : 'witnessed_arg',
            label: trickSubtype === 'proxy_checkin' ? '私人拜託往來' : '目擊私下爭執',
            gossipLine:
              trickSubtype === 'proxy_checkin'
                ? `「……${k.name}當晚係急急腳搵過我幫個細忙，我同佢之前已經${wClash}，當晚以為純粹係趕時間唔想遲到啫。」`
                : `「我同${k.name}${wClash}，${spokenMotiveGossip(k.name, k.motiveCategory, k.roleCategory, k.motiveDetail).replace(/^「|」$/g, '')}」`,
            requiredTrust: 45,
          },
          {
            id: `REL-${k.id}-${w.id}`,
            fromId: k.id,
            toId: w.id,
            kind: 'rivalry',
            label: '互相忌憚防備',
            gossipLine:
              trickSubtype === 'proxy_checkin'
                ? `「……${w.name}份人好小心眼，成日驚呢樣驚嗰樣，我同佢${wClash}，佢自己對${victimName}亦一向有微言。」`
                : `「${w.name}成日留意住我呢邊啲動靜，我同佢${wClash}，佢自己嗰晚鬼鬼祟祟唔知收埋啲乜。」`,
            requiredTrust: 45,
          }
        );
        continue;
      }

      if (a.isKiller || b.isKiller) {
        const k = a.isKiller ? a : b;
        const other = a.isKiller ? b : a;
        const otherBucket = getRoleBucket(other);
        const kBucket = getRoleBucket(k);
        const kGossip = spokenMotiveGossip(k.name, k.motiveCategory, k.roleCategory, k.motiveDetail).replace(/^「|」$/g, '');

        if (otherBucket === 'visitor' || kBucket === 'visitor') {
          const visitorSide = otherBucket === 'visitor' ? other : k;
          const nonVisitorSide = otherBucket === 'visitor' ? k : other;
          const isVisitorKiller = kBucket === 'visitor';
          relationships.push(
            {
              id: `REL-${other.id}-${k.id}`,
              fromId: other.id,
              toId: k.id,
              kind: 'witnessed_arg',
              label: '現場立場衝突',
              gossipLine: isVisitorKiller
                ? `「${k.name}（${k.role}）每次上嚟都好激動又不停追究，我同佢之前拗過幾次好唔愉快；而且${kGossip}」`
                : `「我每次嚟呢度問進度，${k.name}（${k.role}）態度都好敷衍又推搪，我同佢早就炒過幾次；而且${kGossip}」`,
              requiredTrust: 45,
            },
            {
              id: `REL-${k.id}-${other.id}`,
              fromId: k.id,
              toId: other.id,
              kind: 'rivalry',
              label: '溝通態度過節',
              gossipLine: isVisitorKiller
                ? `「${nonVisitorSide.name}（${nonVisitorSide.role}）成日幫住${victimName}敷衍我，我同佢梗係冇好面色俾佢睇，佢自己同${victimName}都唔算咬弦。」`
                : `「${visitorSide.name}（${visitorSide.role}）次次上嚟都情緒失控咁嘈，成日要我執手尾，我對佢真係好煩；佢對${victimName}積怨重過我十倍。」`,
              requiredTrust: 45,
            }
          );
          continue;
        }

        if (otherBucket === 'partner' || kBucket === 'partner') {
          relationships.push(
            {
              id: `REL-${other.id}-${k.id}`,
              fromId: other.id,
              toId: k.id,
              kind: 'debt',
              label: '合作／權益摩擦',
              gossipLine: `「我同${k.name}（${k.role}）近期因為條款同費用分擔拗得好僵，佢對我一直有成見；而且${kGossip}」`,
              requiredTrust: 45,
            },
            {
              id: `REL-${k.id}-${other.id}`,
              fromId: k.id,
              toId: other.id,
              kind: 'debt',
              label: '合作／權益摩擦',
              gossipLine: `「條數同協議從來跟規矩辦，係${other.name}（${other.role}）自己諸多要求先搞到關係緊繃，佢對${victimName}一樣好多怨氣。」`,
              requiredTrust: 45,
            }
          );
          continue;
        }

        const killerFrictionKinds: { kind: RelationshipEdge['kind']; label: string; toK: string; fromK: string }[] = [
          {
            kind: 'rivalry',
            label: '權責推諉摩擦',
            toK: `「我同${k.name}近排為咗工作分工同推卸責任有過唔少磨擦，佢對我一直好大成見；而且${kGossip}」`,
            fromK: `「${other.name}成日覺得我搶佢功勞定推波俾佢，對我好大心病；佢自己近排同${victimName}亦講唔埋。」`,
          },
          {
            kind: 'debt',
            label: '帳目／資源爭拗',
            toK: `「之前部門核數同資源分配，${k.name}硬係將責任推落我度，搞到我同佢幾唔愉快。另外${kGossip}」`,
            fromK: `「條數同資源從來都係跟規矩分，係${other.name}自己計較兼唔忿氣先成日同我拗，佢對${victimName}一樣有怨氣。」`,
          },
          {
            kind: 'witnessed_arg',
            label: '互相猜忌過節',
            toK: `「之前無意中撞見${k.name}緊張兮兮咁處理嘢，佢以為我會周圍講，之後就成日針對我……${kGossip}」`,
            fromK: `「${other.name}最鍾意多事插手其他人啲嘢，我同佢向來唔算投契，早幾日仲聽見佢同${victimName}語氣好衝。」`,
          },
        ];
        const tpl = killerFrictionKinds[pairIdx % killerFrictionKinds.length];
        relationships.push(
          {
            id: `REL-${other.id}-${k.id}`,
            fromId: other.id,
            toId: k.id,
            kind: tpl.kind,
            label: tpl.label,
            gossipLine: tpl.toK,
            requiredTrust: 45,
          },
          {
            id: `REL-${k.id}-${other.id}`,
            fromId: k.id,
            toId: other.id,
            kind: tpl.kind,
            label: tpl.label,
            gossipLine: tpl.fromK,
            requiredTrust: 45,
          }
        );
        continue;
      }

      if (bA === 'visitor' || bB === 'visitor') {
        if (bA === 'visitor' && bB === 'visitor') {
          relationships.push(
            {
              id: `REL-${a.id}-${b.id}`,
              fromId: a.id,
              toId: b.id,
              kind: 'rivalry',
              label: '立場衝突不快',
              gossipLine: `「之前喺現場碰見過${b.name}，大家各有各嘅訴求同立場，講過兩句已經互睇唔順眼；佢同${victimName}亦一向有爭拗。」`,
              requiredTrust: 45,
            },
            {
              id: `REL-${b.id}-${a.id}`,
              fromId: b.id,
              toId: a.id,
              kind: 'rivalry',
              label: '立場衝突不快',
              gossipLine: `「${a.name}喺${victimName}面前講話好難聽，我同佢一向冇乜好講，佢自己對${victimName}一樣好有怨氣。」`,
              requiredTrust: 45,
            }
          );
        } else {
          const visitor = bA === 'visitor' ? a : b;
          const insider = bA === 'visitor' ? b : a;
          relationships.push(
            {
              id: `REL-${visitor.id}-${insider.id}`,
              fromId: visitor.id,
              toId: insider.id,
              kind: 'witnessed_arg',
              label: '接待溝通摩擦',
              gossipLine: `「我每次過嚟，${insider.name}（${insider.role}）態度都好生硬又敷衍，我同佢拗過好幾次；另外佢同${victimName}之間好似都唔太妥。」`,
              requiredTrust: 45,
            },
            {
              id: `REL-${insider.id}-${visitor.id}`,
              fromId: insider.id,
              toId: visitor.id,
              kind: 'rivalry',
              label: '投訴糾紛磨擦',
              gossipLine: `「${visitor.name}（${visitor.role}）成日上嚟又投訴又大聲講嘢，搞到我成日要頂住個場面，佢同${victimName}之前亦試過爭執到面紅耳熱。」`,
              requiredTrust: 45,
            }
          );
        }
        continue;
      }

      if (bA === 'partner' || bB === 'partner') {
        relationships.push(
          {
            id: `REL-${a.id}-${b.id}`,
            fromId: a.id,
            toId: b.id,
            kind: 'debt',
            label: '對接條款磨擦',
            gossipLine: `「我同${b.name}（${b.role}）喺合約細節同進度對接上一向多拗撬，佢近排同${victimName}傾條件亦傾到好僵。」`,
            requiredTrust: 45,
          },
          {
            id: `REL-${b.id}-${a.id}`,
            fromId: b.id,
            toId: a.id,
            kind: 'debt',
            label: '對接條款磨擦',
            gossipLine: `「${a.name}（${a.role}）處理要求成日拖延兼推卸，我同佢關係本來就唔好……佢對${victimName}嘅決定一向都有微言。」`,
            requiredTrust: 45,
          }
        );
        continue;
      }

      const peerFrictionThemes: {
        kind: RelationshipEdge['kind'];
        label: string;
        aToB: string;
        bToA: string;
      }[] = [
        {
          kind: 'rivalry',
          label: '交接職務磨擦',
          aToB: `「我同${b.name}向來喺交接安排上有磨擦，佢成日遲交嘢又推落我度；早排仲見佢同${victimName}講嘢唔太客氣。」`,
          bToA: `「${a.name}成日喺背後講我不是，我同佢一向唔算夾。其實佢自己早前同${victimName}傾安排時面色都好差。」`,
        },
        {
          kind: 'debt',
          label: '款項／報銷過節',
          aToB: `「${b.name}之前因為報銷同私人周轉搵我幫過手，但一直拖住未清，搞到大家見面好尷尬，佢近排同${victimName}亦為條數煩緊。」`,
          bToA: `「${a.name}成日喺人前單單打打提住以前少少錢銀瓜葛，我同佢關係其實幾僵……佢對${victimName}嘅決定一向都有微言。」`,
        },
        {
          kind: 'witnessed_arg',
          label: '懷疑打小報告',
          aToB: `「我見過${b.name}同${victimName}喺門口黑晒面，佢一直擔心我會向上面多口，所以平時對我好有戒心。」`,
          bToA: `「${a.name}最鍾意打小報告，我之前同${victimName}拗過兩句佢望實晒，所以我同佢平時都係能避就避。」`,
        },
        {
          kind: 'coverup',
          label: '互揭失誤猜忌',
          aToB: `「之前一次工作出錯我同${b.name}互相遮瞞過，事後反而日日驚對方反咬一口，關係越嚟越差，佢近排亦避開${victimName}。」`,
          bToA: `「${a.name}成日驚舊事累到自己，一見我同${victimName}講嘢就緊張兮兮，搞到我哋兩個私底下成日頂唔順對方。」`,
        },
      ];
      const theme = peerFrictionThemes[pairIdx % peerFrictionThemes.length];
      relationships.push(
        {
          id: `REL-${a.id}-${b.id}`,
          fromId: a.id,
          toId: b.id,
          kind: theme.kind,
          label: theme.label,
          gossipLine: theme.aToB,
          requiredTrust: 45,
        },
        {
          id: `REL-${b.id}-${a.id}`,
          fromId: b.id,
          toId: a.id,
          kind: theme.kind,
          label: theme.label,
          gossipLine: theme.bToA,
          requiredTrust: 45,
        }
      );
    }
  }

  const trickExplanationMap: Record<TrickSubtype, string> = {
    clock_tamper: `${killer.name}將${alibiZone}的${recordUnit}手動調快 ${clockShift} 分鐘，令真實時間 ${realEventTime} 之${accessNoun}紀錄顯示為 ${clockLeaveTime}，試圖掩蓋於 ${deathWindow} 前往${pack.crimeZone}以「${weapon}」行兇。`,
    proxy_checkin: `${killer.name}委託${witness.name}於 ${alibiFakeTime} 代刷${pack.cardLabel}，製造身處${alibiZone}的假象，實際於 ${deathWindow} 前往${pack.crimeZone}以「${weapon}」行兇。`,
    delayed_device: `${killer.name}提早於 ${realEventTime} 在${alibiZone}終端預設定時排程，令系統於 ${alibiFakeTime} 自動發出假在場紀錄，實際於 ${deathWindow} 前往${pack.crimeZone}以「${weapon}」行兇。`,
    forged_access: `${killer.name}使用複製副卡（UID：${killerFakeSerial}）於${alibiZone}製造假紀錄，2 分鐘後本人於${pack.crimeZone}刷正本卡（UID：${serialMap[killer.id]}），並以「${weapon}」行兇。`,
    stolen_card: `${killer.name}案發前趁隙於${pack.secondaryZone}取走${witness.name}之正本${pack.cardLabel}（UID：${serialMap[witness.id]}），並於 ${alibiFakeTime} 用以開啟${pack.crimeZone}企圖嫁禍，實際於 ${deathWindow} 以「${weapon}」行兇。`,
    loop_recording: `${killer.name}於${alibiZone}監控系統循環重播早前片段，掩蓋於 ${deathWindow} 前往${pack.crimeZone}以「${weapon}」行兇之空檔。`,
    death_time_shift: `${killer.name}於 ${deathWindow} 行兇後調高${pack.crimeZone}室溫 +${tempRiseC}°C 減慢屍體冷卻，誤導初報將死亡時間窗延後至 ${reportedDeathWindow}，從而以 ${alibiFakeTime} 的真實行蹤製造不在場證明。`,
    secret_route: `${killer.name}聲稱兩區經主走廊往返需 15 分鐘，實際利用無讀卡之消防服務通道折返${pack.crimeZone}以「${weapon}」行兇（實測來回僅 1 分 40 秒）。`,
    double_decoy: `${killer.name}利用同款深色外套製造視錯覺，令證人將身形不同且慣用${witness.handedness === 'left' ? '左手' : '右手'}之${witness.name}誤認為本人，掩蓋其於 ${deathWindow} 前往${pack.crimeZone}以「${weapon}」行兇。`,
    staged_discovery: `${killer.name}於 ${deathWindow} 行兇後，利用死者裝置之雲端排程於 ${alibiFakeTime} 自動發送短訊製造「最後存活」假象。`,
    recycled_receipt: `${killer.name}挪用 ${prevEventDateIso}（${prevEventWeekday}）印有「${prevEventWeekday}限定餐」與舊批次碼（#D-1）之舊收據，充當案發當晚（${eventDateIso}，${eventWeekday}）${alibiFakeTime} 館外消費的不在場證明。`,
  };
  const trickExplanation = trickExplanationMap[trickSubtype];
  const mechanismTruthRow = truth.find((t) => t.id === 'T-MECHANISM');
  const factSheetCharacters: Record<string, CharacterFact> = {};
  for (const s of suspects) {
    const surfaceInn = truth.find(
      (t) => !t.isFake && t.actorId === s.id && t.id !== 'T-MECHANISM' && t.id !== 'T-WITNESS-ACT'
    );
    factSheetCharacters[s.id] = {
      id: s.id,
      name: s.name,
      role: s.role,
      relation: s.relation,
      roleCategory: s.roleCategory ?? 'staff',
      isKiller: s.isKiller,
      isWitness: s.id === witness.id,
      handedness: s.handedness,
      heightCm: s.heightCm,
      spokenAlibiLocation: s.isKiller ? killerAlibiTimelineLocation : surfaceInn?.location ?? otherZone,
    };
  }
  const factSheetEvidence: Record<string, EvidenceFact> = {};
  for (const ev of evidence) {
    const isWeaponEv = ev.placementCategory === 'weapon' || ev.id === 'EV-WEAPON' || ev.id.startsWith('EV-DECOY-WEAPON');
    factSheetEvidence[ev.id] = {
      id: ev.id,
      code: ev.code,
      role: ev.role,
      ...(ev.ledgerKind ? { ledgerKind: ev.ledgerKind } : {}),
      ...(ev.hotspotStyle ? { hotspotStyle: ev.hotspotStyle } : {}),
      ...(ev.samples ? { sampleLocationDescs: ev.samples.map((smp) => smp.locationDesc) } : {}),
      ...(ev.allowedRoleCategories ? { allowedRoleCategories: [...ev.allowedRoleCategories] } : {}),
      ...(isWeaponEv ? { isWeapon: true, isDecoyWeapon: Boolean(ev.isDecoyWeapon) } : {}),
    };
  }
  const factSheet: CaseFactSheet = {
    version: 1,
    scene: {
      backgroundId: background,
      backgroundName: pack.name,
      areaLabel: pack.areaLabel,
      orgLabel: pack.orgLabel,
      crimeZone: pack.crimeZone,
      secondaryZoneName: pack.secondaryZone,
      alibiZone,
      recordUnitName: recordUnit,
    },
    characters: factSheetCharacters,
    trick: {
      subtype: trickSubtype,
      label: TRICK_LABELS[trickSubtype],
      killTime,
      deathWindow,
      reportedDeathWindow,
      alibiFakeTime: trickSubtype === 'clock_tamper' ? clockLeaveTime : alibiFakeTime,
      mechanismTruthId: mechanismTruthRow?.id ?? 'T-MECHANISM',
      mechanismLocation: mechanismTruthRow?.location ?? alibiZone,
      killerAlibiTimelineLocation,
      killerRebuttal3A: KILLER_REBUTTAL_3A_BY_TRICK[trickSubtype],
      timelineSupersededByContradictionIds: killerTimelineSupersededByContradictionIds,
      witnessAlibiLine: witnessDialogue.alibi,
      witnessHintLine: witnessDialogue.witnessHint,
      witnessChipReply: witnessDialogue.chipReply,
      witnessUpdatedLine: witnessDialogue.updatedLine,
    },
    evidence: factSheetEvidence,
  };

  return {
    seed: seed.toUpperCase(),
    caseCode,
    caseDate: crimeDateIso,
    caseWeekday: crimeWeekday,
    weatherText: nightWeather,
    isTutorial: false,
    background,
    backgroundName: pack.name,
    sceneImage: pack.sceneImage,
    secondaryZoneName: pack.secondaryZone,
    secondarySceneImage: pack.secondarySceneImage,
    sceneAreaLabel: pack.areaLabel,
    sceneOrgLabel: pack.orgLabel,
    trickSubtype,
    trickLabel: TRICK_LABELS[trickSubtype],
    difficulty,
    victimName,
    victimAge,
    victimRole,
    crimeZone: pack.crimeZone,
    alibiZone,
    killTime,
    deathWindow: reportedDeathWindow,
    briefingSummary: `案發日期 ${dateCnForMin(killMin)}（${crimeWeekday}），${discoveryPeriodLabel} 於${venueName}${pack.crimeZone}發現${victimName}（${victimRole}）遇害，初報推估死亡時間窗為 ${reportedDeathWindow}（天候：${nightWeather}）。警方來電已接聽。請前往現場採證並送交化驗所檢驗，再赴警署盤問關係人、組合矛盾卡；收存足夠證物、完成化驗並簽發矛盾卡後，方可進行四要素結案。`,
    policeCallIntro: `「喂，呢度係重案組許承澤。${venueName}出咗單命案，死者係${victimRole}${victimName}。現場已經封鎖好，你方便即刻過嚟幫手嗎？」`,
    policeCallTopics: [
      {
        id: 'pc_time',
        label: '確認死亡時間與發現經過',
        answerLine: `「法醫初步估計死者喺 ${reportedDeathWindow} 之間遇害，${discoveryTime} 先至由巡邏人員發現。」`,
      },
      {
        id: 'pc_suspects',
        label: '現場留有哪些相關人士',
        answerLine: `「當晚留喺${pack.orgLabel}嘅一共有 ${suspects.length} 名關係人，全部已經帶咗返警署等問話。」`,
      },
      {
        id: 'pc_lab',
        label: '確認調查資源與注意事項',
        answerLine: `「整宗案一共得 ${cfg.maxAp} 點行動力（AP）可以用，現場勘察、問話同化驗所檢驗都會消耗 AP，記得審慎揀最關鍵嘅線索去查。」`,
      },
    ],
    sceneIntroLine: `「我已經整理咗初步勘察單同法醫報告，其他線索就需要你自己喺現場逐點檢查同查證喇。」`,
    liaisonName: LIAISON_OFFICER.name,
    liaisonPortrait: LIAISON_OFFICER.portrait,
    maxAp: cfg.maxAp,
    labLimit: null,
    truth,
    suspects,
    relationships,
    evidence,
    hotspots,
    contradictionPairs,
    factSheet,
    solution: {
      killerId: killer.id,
      motiveCategory: killer.motiveCategory,
      motiveEvidenceIds: [evMotiveDoc.id, witnessRelId],
      trickSubtype,
      weapon,
      weaponOptions,
      coreEvidenceIds: [evWeapon.id, evChip.id, evKillerAlibiTestimony.id],
      requiredContradictionIds: contradictionPairs.filter((c) => c.id === 'CP-1' || c.id === 'CP-2').map((c) => c.id),
      summary: `真兇為${killer.role}${killer.name}，作案動機屬於「${killer.motiveCategory}」：${killer.motiveDetail}。`,
      trickExplanation,
      narrative: {
        cause: `${killer.name}因「${killer.motiveCategory}」而對${victimName}積怨已久：${killer.motiveDetail}。事發三日前已收到限期覆核備忘，壓力急劇升溫。`,
        execution: trickExplanation,
        coverUp: dispInfo.coverUpBeat,
      },
    },
  };
}

export function generateVerifiedCaseV3(
  seed: string,
  difficulty: Exclude<Difficulty, 'tutorial'>,
  nameTheme: NameTheme = 'hk'
): CaseData {
  const pinnedTrick = pickPinnedTrick(seed, difficulty, nameTheme);
  let bestFallback: CaseData | null = null;
  let bestFallbackErrors = Infinity;
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = {
      ...buildCaseAttempt(seed, difficulty, attempt, nameTheme, pinnedTrick),
      nameTheme,
    };
    const report = solveCase(candidate);
    const lintReport = lintCaseNarrative(candidate);
    if (report.pass && lintReport.pass) {
      return candidate;
    }
    const coreChecksOk =
      report.checks.allTruthLinked &&
      report.checks.zeroInnocentContradictions &&
      report.checks.uniqueKiller &&
      report.checks.reachableChain &&
      report.checks.labBudgetOk &&
      report.checks.apBudgetOk &&
      report.checks.fourSlotRejectsGuess &&
      report.checks.semanticHotspotMatch;
    const combinedErrors = report.errors.length + lintReport.errorCount;
    if (coreChecksOk && combinedErrors < bestFallbackErrors) {
      bestFallback = candidate;
      bestFallbackErrors = combinedErrors;
    }
  }
  return (
    bestFallback ?? {
      ...buildCaseAttempt(seed, difficulty, 0, nameTheme, pinnedTrick),
      nameTheme,
    }
  );
}
