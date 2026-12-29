import type { BackgroundId, RoleCategory, TrickSubtype } from './game';

export type LedgerKind =
  | 'personal_note'
  | 'visitor_log'
  | 'wine_stock'
  | 'print_queue'
  | 'medicine_log'
  | 'cash_ledger'
  | 'system_reset'
  | 'equipment_stock';

export type HotspotStyle =
  | 'weapon_blunt'
  | 'weapon_sharp'
  | 'weapon_ligature'
  | 'receipt'
  | 'device_log'
  | 'temp_log'
  | 'door_mag'
  | 'fiber_bag'
  | 'device_chip'
  | 'digital_chat'
  | 'digital_email'
  | 'digital_other'
  | 'paper_torn_memo'
  | 'paper_complaint_copy'
  | 'paper_print_queue'
  | 'paper_system_log'
  | 'paper_cash_ledger'
  | 'paper_visitor_log'
  | 'paper_stock_ledger'
  | 'paper_note'
  | 'exclusionary';

export interface SceneFacts {
  backgroundId: BackgroundId;
  backgroundName: string;
  areaLabel: string;
  orgLabel: string;
  crimeZone: string;
  secondaryZoneName: string;
  alibiZone: string;
  recordUnitName?: string;
}

export interface CharacterFact {
  id: string;
  name: string;
  role: string;
  relation: string;
  roleCategory: RoleCategory;
  isKiller: boolean;
  isWitness: boolean;
  handedness?: 'left' | 'right';
  heightCm?: number;
  spokenAlibiLocation: string;
}

export interface TrickFacts {
  subtype: TrickSubtype;
  label: string;
  killTime: string;
  deathWindow: string;
  reportedDeathWindow: string;
  alibiFakeTime: string;
  mechanismTruthId: string;
  mechanismLocation: string;
  killerAlibiTimelineLocation: string;
  killerRebuttal3A: string;
  timelineSupersededByContradictionIds: string[];
  witnessAlibiLine?: string;
  witnessHintLine?: string;
  witnessChipReply?: string;
  witnessUpdatedLine?: string;
}

export interface EvidenceFact {
  id: string;
  code: string;
  role: string;
  ledgerKind?: LedgerKind;
  hotspotStyle?: HotspotStyle;
  sampleLocationDescs?: string[];
  allowedRoleCategories?: RoleCategory[];
  isWeapon?: boolean;
  isDecoyWeapon?: boolean;
}

export interface CaseFactSheet {
  version: 1;
  scene: SceneFacts;
  characters: Record<string, CharacterFact>;
  trick: TrickFacts;
  evidence: Record<string, EvidenceFact>;
}

export const KILLER_REBUTTAL_3A_BY_TRICK: Record<TrickSubtype, string> = {
  clock_tamper: '「進出紀錄上面白紙黑字寫住我嘅時間，你憑咩話部機時間唔準？」',
  proxy_checkin: '「張卡明明係我本人喺度拍嘅，你憑咩話係其他人代刷？」',
  forged_access: '「門禁紀錄明明係我張卡刷過，你憑咩話係複製卡？」',
  stolen_card: '「門禁機白紙黑字寫係佢張正本卡拍入去，唔通連部機都屈佢咩？」',
  delayed_device: '「系統明明係嗰陣由我部終端發送紀錄，你憑咩話係事前預設？」',
  loop_recording: '「錄影片段明明影到我成段時間都喺度，你憑咩話係舊片？」',
  death_time_shift: '「法醫初報嘅死亡時間明明同我當時位置無關，你憑咩話推算有錯？」',
  secret_route: '「行大路來回根本冇可能折返，你憑咩話我趕得切？」',
  double_decoy: '「證人明明見過著同款外套嘅人喺嗰區，你憑咩話唔係我？」',
  staged_discovery: '「死者嗰陣明明仲有發短訊報平安，你憑咩話佢已經出事？」',
  recycled_receipt: '「我明明有商戶收據證明嗰陣喺出面買嘢，你憑咩話張單係假？」',
};
