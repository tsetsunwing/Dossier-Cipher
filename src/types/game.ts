import type { CaseFactSheet, HotspotStyle, LedgerKind } from './factSheet';

export type BackgroundId =
  | 'office'
  | 'hotel'
  | 'gallery'
  | 'library'
  | 'clinic'
  | 'dining'
  | 'studio'
  | 'yacht'
  | 'watchmaker'
  | 'theater'
  | 'startup'
  | 'photo'
  | 'spa';
export type TrickSubtype =
  | 'clock_tamper'
  | 'proxy_checkin'
  | 'forged_access'
  | 'stolen_card'
  | 'delayed_device'
  | 'loop_recording'
  | 'death_time_shift'
  | 'secret_route'
  | 'double_decoy'
  | 'staged_discovery'
  | 'recycled_receipt';
export type Difficulty = 'tutorial' | 'easy' | 'normal' | 'hard';
export type NameTheme = 'hk' | 'short_drama';
export type Expression = 'calm' | 'guarded' | 'nervous' | 'angry' | 'broken';
export type LocationId = 'office' | 'scene' | 'police' | 'lab';
export type SceneZone = 'primary' | 'secondary';
export type SuspectMood = 'cooperative' | 'guarded' | 'hostile';
export type SuspectPersonality = 'composed' | 'defensive' | 'anxious' | 'gossipy';
export type GamePhase = 'title' | 'playing' | 'verdict';

export type SceneAction = 'observe' | 'check' | 'collect';

export type MotiveCategory = '金錢' | '利益' | '報復' | '秘密' | '情感';

export type RoleCategory =
  | 'management'
  | 'staff'
  | 'service'
  | 'partner'
  | 'personal'
  | 'visitor';

export interface RelationshipEdge {
  id: string;
  fromId: string;
  toId: string;
  kind: 'debt' | 'witnessed_arg' | 'coverup' | 'rivalry';
  label: string;
  gossipLine: string; // Natural Cantonese spoken line from fromId about toId
  requiredTrust: number; // Minimum trust meter needed for fromId to reveal this
  unlocksEvidenceId?: string;
}

export type EvidencePlacementCategory =
  | 'weapon'
  | 'device_chip'
  | 'paper_doc'
  | 'digital_item'
  | 'receipt';

export type ConflictReason = 'spacetime' | 'physical' | 'cognition';

export type EvidenceType = 'physical' | 'record' | 'device' | 'testimony' | 'report';
export type EvidenceRole =
  | 'alibi_fake'
  | 'core'
  | 'auxiliary'
  | 'noise'
  | 'red_herring'
  | 'contradiction';

export type EvidenceSourceKind = 'scene_intro' | 'hotspot' | 'interrogation' | 'derived';

export interface PortraitSpec {
  gender?: 'male' | 'female';
  skin: string;
  hair: string;
  hairStyle: 'short' | 'swept' | 'bob' | 'bun' | 'long' | 'parted' | 'buzz';
  attire: 'suit' | 'coat' | 'knit' | 'blazer' | 'trench' | 'uniform' | 'labcoat';
  attireColor: string;
  accentColor: string;
  glasses: boolean;
  earring: boolean;
  jawWidth: 'narrow' | 'medium' | 'broad';
}

export interface TruthEvent {
  id: string;
  time: string;
  minutes: number;
  actorId: string;
  location: string;
  action: string;
  isFake: boolean;
}

export interface RecordRow {
  label: string;
  value: string;
}

export interface ChatBubble {
  sender: string;
  time: string;
  text: string; // Cantonese allowed inside direct chat quotes
  mine?: boolean;
}

export interface LabAnalysisResult {
  summary: string; // Written Traditional Chinese
  isAbnormal: boolean;
  tone: 'normal' | 'info' | 'warning' | 'critical';
  chartKind: 'clock' | 'count' | 'serial' | 'trace' | 'temp' | 'audio' | 'route' | 'batch' | 'sync' | 'fiber';
  metricLabel: string;
  normalLabel?: string;
  normalValue?: string;
  measuredLabel?: string;
  measuredValue?: string;
  ratio?: number; // 0..100 visual comparison bar percentage
  extraRows?: { colA: string; colB: string; colC: string; colD?: string }[];
  headers?: string[];
  stampText: string;
}

export interface EvidenceData {
  // Structured mixed table (zero red flags inside raw table)
  headers?: string[];
  rows?: string[][];
  metaFields?: RecordRow[];
  // Device messages / photos
  deviceTitle?: string;
  chat?: ChatBubble[];
  exif?: RecordRow[];
  // Testimony quote (Cantonese allowed inside quote)
  speakerId?: string;
  speakerName?: string;
  quote?: string;
  // Formal report / physical observation (Written Traditional Chinese)
  reportCode?: string;
  reportBody?: string[];
  // Contradiction derived summary
  sourceIds?: [string, string];
  clashLine?: string;
  targetSuspectId?: string;
  reason?: ConflictReason;
}

export interface TimelineEventEntry {
  id: string;
  time: string;
  dateLabel?: string;
  sortMinutes: number;
  actor: string;
  location: string;
  summary: string; // Objective Written Traditional Chinese
  sourceCode: string;
  kind: 'record' | 'testimony' | 'forensic' | 'device';
  requiresLab?: boolean;
  layer?: 'surface' | 'revised';
  supersededByEvidenceId?: string;
  supersededByContradictionIds?: string[];
  verificationNote?: string;
  verifiedState?: 'verified' | 'contradicted';
}

export type EvidenceSampleKind = 'stain' | 'fingerprint' | 'fiber' | 'dna';

export interface EvidenceSample {
  id: string; // Case-wide continuous ID: STN-01, FP-01, FIB-01, DNA-01
  kind: EvidenceSampleKind;
  sourceEvidenceId: string;
  locationDesc: string; // e.g., 邊緣殘跡 / 日常握持側 / 施力血跡層
  layerNote?: string; // e.g., 乾燥底層 / 血跡表層滑痕
  isForceLayer?: boolean; // True for murder-force fingerprint layer
  isBlood?: boolean; // True if stain is actual blood post-lab
  confirmedMaterial?: string; // e.g., 血跡 / 紅酒與茶漬 / 深色顏料
  matchesVictim?: boolean;
  matchesSuspectId?: string;
}

export type EvidenceCardStyle =
  | 'chip'
  | 'receipt'
  | 'device_log'
  | 'temp_log'
  | 'door_mag'
  | 'fiber_bag';

export type WeaponDisposition = 'wiped_return' | 'hidden_corner' | 'improvised_rush';

export interface ForensicComparisonResult {
  id: string;
  evidenceId: string;
  personId: string; // 'victim' or suspect id
  personName: string;
  isMatch: boolean;
  matchKind: 'blood' | 'fingerprint' | 'stain' | 'fiber' | 'dna' | 'none';
  sampleId?: string;
  sampleKind?: EvidenceSampleKind;
  isForceLayer?: boolean;
  note: string; // Written Traditional Chinese
}

export interface StorageChipEventRow {
  localTime: string;
  location: string;
  action: string;
  serverTime: string;
  offsetLabel: string;
  isAnomaly?: boolean;
}

export interface StorageChipView {
  deviceLabel: string; // e.g., 門禁終端晶片 / 溫控日誌模組 / 錄影記憶卡
  uidPreview: string; // e.g., TC-18F-02-••••
  capturedAt: string; // YYYY-MM-DD HH:MM
  capturedPlace: string;
  surfaceStatus: string; // Neutral pre-lab status e.g. 系統顯示有效
  surfaceSubtitle?: string; // e.g., 終端自行寫入的刷卡紀錄（本地時鐘）
  surfaceHint?: string; // Footer note for surface panel
  surfaceHeaders?: [string, string, string];
  surfaceRows: { time: string; zone: string; subject: string; note?: string }[];
  forensicStatusTitle?: string; // e.g., 本地時鐘狀態
  forensicStatusLines?: { text: string; isHighlight?: boolean }[];
  forensicEventTitle?: string; // e.g., 原始事件（本地時間 → 換算後）
  forensicEventHeaders?: [string, string, string, string, string];
  forensicEventRows?: StorageChipEventRow[];
  forensicRows: { label: string; value: string; isAnomaly?: boolean }[];
  forensicConclusion: string; // Objective 1-line forensic fact (NEVER names killer!)
  lockedBody?: string; // Pre-lab locked-partition hint; must only promise results this chip actually yields
}

export interface PaperDocView {
  docStyle: 'memo' | 'complaint';
  stampLabel: string; // e.g., 內部稽核 / 未寄出副本 / 影印檔案
  dateStamp: string; // YYYY-MM-DD
  headerLines: { label: string; value: string }[];
  logTable?: {
    caption?: string;
    headers: string[];
    rows: { cells: string[] }[];
    footnote?: string;
  };
  paragraphs: { text: string; flagNote?: string }[]; // flagNote only revealed post-lab in annotated mode
  signOff: string;
  forensicNotes: string[]; // Objective lab basis (ink, paper batch, registry, cross-ref)
  forensicConclusion: string; // Objective 1-line forensic fact (NEVER names killer!)
}

export interface EvidenceItem {
  id: string;
  code: string;
  type: EvidenceType;
  role: EvidenceRole;
  title: string; // Written Traditional Chinese
  subtitle: string; // Written Traditional Chinese
  description: string; // Written Traditional Chinese objective summary
  sourceTruthId: string;
  sourceKind: EvidenceSourceKind;
  sceneZone?: SceneZone;
  hotspotId?: string;
  placementCategory?: EvidencePlacementCategory;
  // Physical evidence / lab mechanics
  isPhysical?: boolean; // Can be submitted to Forensic Lab
  needsLabForClue?: boolean; // True if lab unlocks key contradiction data
  canMatchSample?: boolean; // True if extracted biological/fingerprint sample supports interactive Lab matching
  matchesSuspectId?: string; // Hidden truth for Lab comparison matching
  matchesVictim?: boolean; // Hidden truth for victim bloodstain Lab comparison
  sampleLabels?: string[]; // Neutral continuous sample IDs extracted by Lab (e.g. STN-01, FP-01)
  samples?: EvidenceSample[]; // Structured continuous samples tied to sourceEvidenceId
  woundMatchNote?: string; // Forensic wound/shape correlation description
  woundMatchesVictimInjury?: boolean; // True when forensic wound shape matches victim injury
  weaponDisposition?: WeaponDisposition;
  mentionedSuspectIds?: string[]; // Suspects explicitly named in this evidence card
  supportsMotiveOf?: string[]; // Suspect IDs whose motive this evidence documents
  allowedRoleCategories?: RoleCategory[]; // Applicable suspect role categories for red-herring templates
  ledgerKind?: LedgerKind; // Explicit paper ledger/note presentation kind
  hotspotStyle?: HotspotStyle; // Explicit hotspot appearance classification
  isDecoyWeapon?: boolean; // Convincing secondary object with innocent suspect's fingerprint
  cardStyle?: EvidenceCardStyle; // Distinguishes chips from paper receipts / logs / fiber bags
  timelineEvents?: TimelineEventEntry[];
  labResult?: LabAnalysisResult;
  chipView?: StorageChipView;
  paperView?: PaperDocView;
  // Shown after lab completes (e.g. unlocks extra table rows!)
  unlockedHeaders?: string[];
  unlockedRows?: string[][];
  unlockedExif?: RecordRow[];
  unlockedChat?: ChatBubble[];
  data: EvidenceData;
}

export interface ContradictionPair {
  id: string;
  evidenceAId: string;
  evidenceBId: string;
  correctReason: ConflictReason;
  acceptedReasons?: ConflictReason[];
  targetSuspectId: string;
  sourceFakeTruthId: string;
  requiresLabOnA?: boolean;
  requiresLabOnB?: boolean;
  title: string; // Written Traditional Chinese
  clashLine: string; // Written Traditional Chinese
  detailLine: string; // Written Traditional Chinese
  derivedCardId: string;
}

export type QuestionCategory = 'spacetime' | 'physical' | 'cognition' | 'targeted';

export interface InterrogationTopic {
  id: string;
  category?: QuestionCategory;
  label: string; // Written Traditional Chinese
  questionLine: string; // Cantonese spoken question by detective
  replyLine: string; // Cantonese spoken reply by suspect
  unlocksEvidenceId?: string; // Testimony card auto-extracted (Q16a)
  contradictableByIds?: string[]; // Evidence/contradiction IDs that break this reply
}

export interface SuspectProfile {
  id: string;
  name: string;
  age: number;
  heightCm?: number;
  handedness?: 'left' | 'right';
  role: string;
  relation: string;
  roleCategory?: RoleCategory;
  motiveCategory: MotiveCategory;
  motiveDetail: string; // Written Traditional Chinese (for dossier/solution only — NEVER spoken verbatim)
  motiveSpokenHint?: string; // Natural Cantonese vague admission
  motiveGossipLine?: string; // Natural Cantonese hearsay others might say about this suspect
  personality?: SuspectPersonality;
  isKiller: boolean;
  isAccomplice?: boolean;
  portrait: PortraitSpec;
  topics: InterrogationTopic[];
  updatedAlibiLine: string; // Cantonese after breakthrough
  confrontEvidenceIds: string[];
  revealEvidenceIdOnConfront?: string; // Q16c: innocent witness reveals new clue!
  confrontReactions: {
    onContradiction: { expression: Expression; line: string };
    onKeyEvidence: { expression: Expression; line: string };
    onRedHerring: { expression: Expression; line: string };
    onIrrelevant: { expression: Expression; line: string };
  };
  confrontReactionsByEvidenceId?: Record<
    string,
    {
      expression: Expression;
      line: string;
      matchedLine?: string; // Optional stronger reply when fingerprint/sample is already matched in Lab
    }
  >;
}

export interface Hotspot {
  id: string;
  label: string; // Written Traditional Chinese
  zone?: SceneZone;
  x: number; // percent 0..100
  y: number; // percent 0..100
  observation: string; // Written Traditional Chinese objective inspection text (revealed after inspect for exclusionary spots)
  surfaceObservation?: string; // Plausibly suspicious surface description shown before spending AP to inspect
  observeDetail?: string; // Revealed by spending AP on 觀察細節
  checkDetail?: string; // Revealed by spending AP on 翻查／核對
  requiresActionBeforeCollect?: 'observe' | 'check'; // Meaningful gate: must observe/check first to reveal/collect
  hiddenUntilChecked?: boolean; // Surface looks ordinary until checked!
  isExclusionary?: boolean; // Meaningful rule-out info
  allowedCategories?: EvidencePlacementCategory[];
  evidenceId?: string;
}

export interface PoliceCallTopic {
  id: string;
  label: string; // Written Traditional Chinese
  answerLine: string; // Cantonese spoken answer from Liaison Officer
}

export interface CaseSolution {
  killerId: string;
  motiveCategory: MotiveCategory;
  motiveEvidenceIds: string[]; // Valid collected evidence IDs supporting the killer's motive
  trickSubtype: TrickSubtype;
  weapon: string;
  weaponOptions: string[];
  coreEvidenceIds: string[];
  requiredContradictionIds: string[]; // At least one must be discovered & attached
  summary: string; // Written Traditional Chinese
  trickExplanation: string; // Written Traditional Chinese
  narrative?: {
    cause: string; // 【起因】
    execution: string; // 【過程】
    coverUp: string; // 【收拾】
  };
}

export interface CaseData {
  seed: string;
  caseCode: string;
  isTutorial?: boolean;
  background: BackgroundId;
  backgroundName: string;
  sceneImage: string;
  secondaryZoneName: string;
  secondarySceneImage: string;
  sceneAreaLabel?: string;
  sceneOrgLabel?: string;
  trickSubtype: TrickSubtype;
  trickLabel: string;
  difficulty: Difficulty;
  nameTheme?: NameTheme;
  victimName: string;
  victimAge: number;
  victimRole: string;
  crimeZone: string;
  alibiZone: string;
  killTime: string;
  deathWindow: string;
  caseDate?: string; // ISO YYYY-MM-DD of the crime night
  caseWeekday?: string; // e.g., 週三
  weatherText?: string; // Unified case-wide weather description
  briefingSummary: string; // Written Traditional Chinese
  policeCallIntro: string; // Cantonese
  policeCallTopics: PoliceCallTopic[];
  sceneIntroLine: string; // Cantonese
  liaisonName: string;
  liaisonPortrait: PortraitSpec;
  maxAp: number;
  labLimit: number | null; // null = unlimited
  truth: TruthEvent[];
  suspects: SuspectProfile[];
  relationships?: RelationshipEdge[];
  evidence: EvidenceItem[];
  hotspots: Hotspot[];
  contradictionPairs: ContradictionPair[];
  solution: CaseSolution;
  factSheet?: CaseFactSheet;
}

export interface ConfrontLogEntry {
  id: string;
  suspectId: string;
  suspectName: string;
  evidenceCode: string;
  evidenceTitle: string;
  result: 'contradiction' | 'key_evidence' | 'red_herring' | 'miss';
  reaction: string;
  expression: Expression;
  deltaCredibility: number;
}

export interface InterrogationChatEntry {
  id: string;
  kind: 'question' | 'confront';
  label: string;
  questionLine?: string;
  replyLine: string;
  result?: ConfrontLogEntry['result'];
  deltaCredibility?: number;
  unlocksNote?: string;
}

export interface ActiveSession {
  seed: string;
  difficulty: Difficulty;
  nameTheme?: NameTheme;
  isTutorial: boolean;
  location: LocationId;
  activeSceneZone?: SceneZone;
  callAccepted: boolean;
  callAskedTopicIds: string[];
  policeHintText: string | null;
  sceneIntroSeen: boolean;
  activeSuspectId: string | null;
  activeTopicId: string | null;
  ap: number;
  maxAp: number;
  credibility: number; // 0..10
  labUsesUsed: number;
  labComparisons?: ForensicComparisonResult[];
  collectedEvidenceIds: string[];
  readEvidenceIds?: string[];
  analyzedEvidenceIds: string[];
  inspectedHotspotIds: string[];
  hotspotActionsByHotspot?: Record<string, SceneAction[]>; // Tracks observe/check/collect done per hotspot
  discoveredContradictionIds: string[];
  askedTopicsBySuspect: Record<string, string[]>;
  chatHistoryBySuspect?: Record<string, InterrogationChatEntry[]>;
  updatedSuspectIds: string[];
  rewardedEvidencePerSuspect: Record<string, string[]>;
  suspectExpressions: Record<string, Expression>;
  suspectTrust?: Record<string, number>; // 0..100 mood/trust meter
  selectedEvidenceId: string | null;
  pendingCombineIds: [string, string] | null;
  confrontLog: ConfrontLogEntry[];
  recentStampId: string | null;
  wrongAccusations: number;
  apExtensionsUsed: number;
  followUpEvidence?: EvidenceItem[];
}

export interface AccusationPayload {
  suspectId: string;
  motiveEvidenceId: string;
  trickEvidenceId: string;
  weaponEvidenceId: string;
  contradictionId: string;
}

export interface VerdictResult {
  outcome: 'solved' | 'ap_exhausted' | 'credibility_zero';
  endingTitle: string;
  grade: 'S' | 'A' | 'B' | 'C' | 'F';
  contradictionsFound: number;
  contradictionsTotal: number;
  wrongAccusations: number;
  credibilityLeft: number; // Stores remaining AP for unified AP economy
  maxAp?: number;
  labUsesUsed: number;
  apExtensionsUsed: number;
  feedbackLine: string; // Written Traditional Chinese
}

export interface HistoryRecord {
  id: string;
  seed: string;
  caseCode: string;
  backgroundName: string;
  trickLabel: string;
  difficulty: Difficulty;
  outcome: VerdictResult['outcome'];
  grade: VerdictResult['grade'];
  closedAt: string;
}
