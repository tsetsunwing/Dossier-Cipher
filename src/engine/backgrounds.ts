import {
  BackgroundId,
  EvidencePlacementCategory,
  MotiveCategory,
  PortraitSpec,
  RoleCategory,
} from '../types/game';
import type { LedgerKind } from '../types/factSheet';
import { createExtraBackgroundPacks } from './extraBackgrounds';
import officeDesk from '../assets/images/hero_dossier_desk_1797949646603.jpg';
import rainyWindow from '../assets/images/rainy_window_backdrop_1797961898778.jpg';
import sceneOffice from '../assets/images/office_crime_scene_1797961895525.jpg';
import sceneOfficeSecondary from '../assets/images/office_pantry_secondary_1798215234346.jpg';
import sceneHotel from '../assets/images/hotel_crime_scene_1797961896691.jpg';
import sceneHotelSecondary from '../assets/images/bg_vintage_bar_1797949648037.jpg';
import sceneGallery from '../assets/images/bg_midnight_gallery_1797949649343.jpg';
import sceneGallerySecondary from '../assets/images/gallery_restoration_secondary.jpeg';
import sceneLibrary from '../assets/images/library_crime_scene.jpeg';
import sceneLibrarySecondary from '../assets/images/library_lounge_secondary.jpeg';
import sceneClinic from '../assets/images/clinic_crime_scene.jpeg';
import sceneClinicSecondary from '../assets/images/clinic_reception_secondary.jpeg';
import sceneDining from '../assets/images/dining_vip_primary.jpeg';
import sceneDiningSecondary from '../assets/images/dining_pantry_secondary.jpeg';
import sceneStudio from '../assets/images/studio_control_primary.jpeg';
import sceneStudioSecondary from '../assets/images/studio_lounge_secondary.jpeg';
import sceneYacht from '../assets/images/yacht_cabin_primary.jpeg';
import sceneYachtSecondary from '../assets/images/yacht_deck_secondary.jpeg';
import sceneWatchmaker from '../assets/images/watchmaker_primary.jpeg';
import sceneWatchmakerSecondary from '../assets/images/watchmaker_lobby_secondary.jpeg';
import sceneTheater from '../assets/images/theater_dressing_primary.jpeg';
import sceneTheaterSecondary from '../assets/images/theater_corridor_secondary.jpeg';
import sceneStartup from '../assets/images/startup_office_primary.jpeg';
import sceneStartupSecondary from '../assets/images/startup_pantry_secondary.jpeg';
import scenePhoto from '../assets/images/photo_studio_primary.jpeg';
import scenePhotoSecondary from '../assets/images/photo_darkroom_secondary.jpeg';
import sceneSpa from '../assets/images/spa_suite_primary.jpeg';
import sceneSpaSecondary from '../assets/images/spa_locker_secondary.jpeg';
import policeStation from '../assets/images/bg_manor_corridor_1797949647489.jpg';
import forensicLab from '../assets/images/bg_forensic_archive_1797949649173.jpg';

export const ASSETS = {
  officeDesk,
  rainyWindow,
  sceneOffice,
  sceneOfficeSecondary,
  sceneHotel,
  sceneHotelSecondary,
  sceneGallery,
  sceneGallerySecondary,
  sceneLibrary,
  sceneLibrarySecondary,
  sceneClinic,
  sceneClinicSecondary,
  sceneDining,
  sceneDiningSecondary,
  sceneStudio,
  sceneStudioSecondary,
  sceneYacht,
  sceneYachtSecondary,
  sceneWatchmaker,
  sceneWatchmakerSecondary,
  sceneTheater,
  sceneTheaterSecondary,
  sceneStartup,
  sceneStartupSecondary,
  scenePhoto,
  scenePhotoSecondary,
  sceneSpa,
  sceneSpaSecondary,
  policeStation,
  forensicLab,
};

export const LIAISON_OFFICER = {
  name: '許承澤',
  title: '重案組聯絡警官',
  portrait: {
    gender: 'male',
    skin: '#D6B196',
    hair: '#22242A',
    hairStyle: 'parted',
    attire: 'uniform',
    attireColor: '#1F2C3D',
    accentColor: '#C9A063',
    glasses: false,
    earring: false,
    jawWidth: 'broad',
  } as PortraitSpec,
};

export interface HotspotTemplate {
  id: string;
  label: string;
  zone: 'primary' | 'secondary';
  x: number;
  y: number;
  allowedCategories: EvidencePlacementCategory[];
  observation: string; // Written Traditional Chinese
}

export interface RoleTemplate {
  role: string;
  relation: string;
  roleCategory: RoleCategory;
  motiveCategory: MotiveCategory;
  motivePool: string[]; // Written Traditional Chinese
  attire: PortraitSpec['attire'];
  attireColor: string;
  accentColor: string;
  glassesChance: number;
}

export interface RedHerringTemplate {
  short: string; // Written Traditional Chinese
  docTitle: string; // Written Traditional Chinese
  docSubtitle: string; // Written Traditional Chinese
  docDescription: string; // Written Traditional Chinese
  placementCategory: EvidencePlacementCategory;
  displayKind: 'email' | 'transfer' | 'memo' | 'chat';
  ledgerKind?: LedgerKind;
  allowedRoleCategories: RoleCategory[];
  metaFields?: { label: string; value: string }[];
  contactName?: string; // Other person for genuine 2-person chat
  chatLine?: string; // Cantonese direct quote inside device message
  chatReply?: string; // Optional reply from other person
  admitCantonese: string; // Cantonese spoken confession
}

export const ALL_ROLE_CATEGORIES: RoleCategory[] = [
  'management',
  'staff',
  'service',
  'partner',
  'personal',
  'visitor',
];

export const NEUTRAL_RED_HERRINGS: RedHerringTemplate[] = [
  {
    short: '因個人週轉急於低價轉售隨身手錶',
    docTitle: '二手交易私訊紀錄',
    docSubtitle: '買賣平台 · 私訊對話',
    docDescription: '交易平台對話顯示案發當晚與一名買家急於確認二手手錶出售價格與交收安排。',
    placementCategory: 'digital_item',
    displayKind: 'chat',
    allowedRoleCategories: ALL_ROLE_CATEGORIES,
    contactName: '二手買家',
    chatLine: '「急用錢，呢個價今晚拍板，聽日即刻交收。」',
    chatReply: '「可以，聽朝帶齊單據見面。」',
    admitCantonese: '「係呀我爭人錢要急放隻私人物品，但關呢單命案咩事？我完全冇動機郁手！」',
  },
  {
    short: '深夜收到財務催款短訊而隱瞞行蹤',
    docTitle: '催款簡訊截圖',
    docSubtitle: '手機對話 · 私人聯絡',
    docDescription: '手機紀錄顯示當晚曾收到關於私人帳單逾期的催逼短訊。',
    placementCategory: 'digital_item',
    displayKind: 'chat',
    allowedRoleCategories: ALL_ROLE_CATEGORIES,
    contactName: '財務聯絡人',
    chatLine: '「陣間方便再覆你，唔好再打過嚟！」',
    chatReply: '「聽日中午之前一定要交代清楚。」',
    admitCantonese: '「我確係爭緊少少私數，怕俾人知先口啞啞，但同命案絕對無關！」',
  },
  {
    short: '私下寄存私人包裹並要求暫緩通知他人',
    docTitle: '私人寄物備忘便條',
    docSubtitle: '手寫紀錄 · 雜項便條',
    docDescription: '便條記載一宗尚未公開的個人物品交收及暫存安排。',
    placementCategory: 'paper_doc',
    displayKind: 'memo',
    ledgerKind: 'personal_note',
    allowedRoleCategories: ALL_ROLE_CATEGORIES,
    metaFields: [
      { label: '備註', value: '私人物品暫存，勿轉告他人' },
      { label: '狀態', value: '待翌日領回' },
    ],
    admitCantonese: '「嗰件係我私人物件唔想俾人知先鬼鬼祟祟寄存，絕對唔關命案事！」',
  },
];

export interface BackgroundPack {
  id: BackgroundId;
  name: string;
  sceneImage: string;
  secondarySceneImage: string;
  areaLabel: string; // e.g., 成層樓 / 成隻船 / 成個後台
  orgLabel: string; // e.g., 公司 / 酒店 / 劇團 / 會所
  venues: string[];
  victimRoles: string[];
  crimeZone: string;
  alibiZones: string[];
  secondaryZone: string;
  recordUnitNames: string[];
  cardLabel: string;
  weapons: string[];
  roles: RoleTemplate[];
  hotspots: HotspotTemplate[];
  noiseItems: {
    title: string;
    subtitle: string;
    description: string;
    merchant: string;
    item: string;
    location: string;
  }[];
  redHerrings: RedHerringTemplate[];
}

export const SURNAMES = [
  '陳', '黃', '林', '張', '李', '王', '吳', '劉', '蔡', '楊',
  '鄧', '鄭', '謝', '郭', '洪', '曾', '廖', '賴', '徐', '周',
  '葉', '蘇', '莊', '呂', '江', '何', '蕭', '羅', '高', '潘',
  '簡', '朱', '鍾', '游', '彭', '詹', '胡', '施', '沈', '余',
  '趙', '盧', '梁', '顏', '柯', '孫', '翁', '馬',
  // Added from Hong Kong common surnames library
  '譚', '黎', '范', '區', '莫', '文', '鄺', '關', '阮', '許',
  '方', '馮', '陸', '溫', '嚴',
];

export const MALE_GIVEN_NAMES = [
  '志豪', '家明', '偉強', '國輝', '啟文', '振宇', '天佑', '景行', '耀宗',
  '健朗', '浩然', '日新', '正軒', '俊賢', '樂謙', '卓凡', '世昌', '冠廷',
  '國權', '澤民', '永康', '順發', '仁傑', '學良', '敬業', '少華', '文彬',
  '達明', '瑞昌', '逸朗', '培德', '昇陽', '維新', '仲賢', '漢榮', '柏濤',
  '厚德', '慶豐', '建邦', '忠信', '銘輝', '海峰', '光耀', '展鵬', '兆基',
  // Added from Hong Kong common male given names library
  '梓軒', '宇軒', '子謙', '樂軒', '子朗', '家樂', '俊傑', '卓霖', '子軒',
  '俊熙', '浩賢', '梓朗', '俊軒', '浩軒', '柏熹', '子樂', '卓軒', '柏熙',
  '俊熹', '卓謙', '思行', '嘉俊', '俊彥', '思齊', '思澄', '家熙', '天樂',
  '家俊', '卓希', '嘉豪', '天朗', '俊希', '梓樂', '樂然', '卓峰', '家豪',
  '浩銘', '文軒', '柏謙', '梓浩', '卓賢', '諾軒', '樂恆', '朗軒', '智軒',
  '柏賢', '彥廷', '子喬', '希桐', '子傑', '皓軒', '柏朗', '日朗', '家榮',
  '柏霖', '梓鋒', '嘉銘', '家希', '柏言', '晉熙', '家傑', '家銘', '浩朗',
  '子健', '諾謙', '文傑', '子浩', '柏希', '卓楠', '思睿', '樂希', '一諾',
  '卓言', '浩文', '俊霖', '文希', '文謙', '俊樂', '焯然', '智朗', '銘軒',
  '博謙', '嘉謙', '梓謙', '柏喬', '浚軒', '柏軒', '柏然', '立言', '君豪',
  '家寶', '梓熙', '諾言', '俊銘', '皓天', '英傑', '俊輝',
];

export const FEMALE_GIVEN_NAMES = [
  '詠詩', '嘉欣', '雅婷', '慧儀', '思敏', '芷晴', '麗珊', '曉嵐', '韻芝',
  '佩玲', '婉儀', '美琪', '秀蓮', '翠珊', '靜雯', '樂妍', '可盈', '淑貞',
  '潔儀', '倩文', '敏芝', '寶怡', '綺華', '穎彤', '心悠', '善美', '燕玲',
  '冰心', '玉婷', '若蘭', '巧兒', '舒婷', '錦霞', '映紅', '采薇', '沛珊',
  '宛兒', '雪琪', '曼華', '凱琳', '惠芳', '丹妮', '卓琳', '曉君', '婉雯',
  // Added from Hong Kong common female given names library
  '凱晴', '曉晴', '子晴', '曉彤', '紫晴', '嘉怡', '梓晴', '樂瑤', '芷欣',
  '心怡', '詩雅', '樂晴', '樂怡', '曉琳', '穎欣', '嘉慧', '心悅', '芷瑩',
  '嘉琪', '穎怡', '嘉敏', '凱婷', '天恩', '樂兒', '詠欣', '凱盈', '卓穎',
  '卓盈', '穎琳', '嘉熙', '曉瑩', '嘉儀', '雅雯', '詠琳', '樂恩', '心柔',
  '曉澄', '思穎', '雅晴', '頌恩', '芷悠', '晞彤', '海晴', '芷琪', '凱欣',
  '嘉雯', '欣桐', '詠恩', '穎心', '欣彤', '皓晴', '子淇', '鎧澄', '凱澄',
  '嘉希', '嘉穎', '安琪', '詠彤', '穎芯', '嘉晴', '希彤', '可晴', '雅琳',
  '子恩', '曉恩', '詩晴', '愷晴', '卓瑤', '映彤', '巧晴', '穎妍', '子欣',
  '家瑜', '凱瑩', '嘉瑩', '穎詩', '恩彤', '芷妍', '曉桐', '穎晞', '靜怡',
  '嘉晞', '凱喬', '可兒', '嘉琳', '曉楠', '可欣', '芷盈', '明慧', '凱淇',
];

export const GIVEN_NAMES = [...MALE_GIVEN_NAMES, ...FEMALE_GIVEN_NAMES];

export const SKIN_TONES = ['#D8B49A', '#CFA485', '#E0C0A8', '#C6997A'];
export const HAIR_COLORS = ['#1E1D21', '#2B2420', '#3A322E', '#24262C'];
export const MALE_HAIR_STYLES: PortraitSpec['hairStyle'][] = [
  'short', 'swept', 'parted', 'buzz',
];
export const FEMALE_HAIR_STYLES: PortraitSpec['hairStyle'][] = [
  'bob', 'bun', 'long',
];
export const HAIR_STYLES: PortraitSpec['hairStyle'][] = [
  ...MALE_HAIR_STYLES,
  ...FEMALE_HAIR_STYLES,
];
export const JAW_WIDTHS: PortraitSpec['jawWidth'][] = ['narrow', 'medium', 'broad'];

export const BACKGROUND_PACKS: Record<BackgroundId, BackgroundPack> = {
  ...createExtraBackgroundPacks(ASSETS),
  office: {
    id: 'office',
    name: '寫字樓',
    sceneImage: ASSETS.sceneOffice,
    secondarySceneImage: ASSETS.sceneOfficeSecondary,
    areaLabel: '成層樓',
    orgLabel: '公司',
    venues: ['中環海港商業大廈 18 樓', '尖沙咀星光中心 22 樓', '灣仔嘉華金融廣場 15 樓'],
    victimRoles: ['財務董事', '執行合夥人', '營運總監'],
    crimeZone: '董事辦公室',
    alibiZones: ['機房', '檔案室', '會議室 B'],
    secondaryZone: '外區辦公與茶水間',
    recordUnitNames: ['門禁讀卡機', '考勤感應終端', '區門簽到機'],
    cardLabel: '員工門禁卡',
    weapons: ['重型黃銅鎮紙', '強化玻璃花瓶', '大理石筆座', '不鏽鋼保溫杯', '金屬裁紙刀', '重型鐵製剪刀', '尼龍識別證掛繩', '皮製公事包肩帶'],
    roles: [
      {
        role: '高級會計',
        relation: '直屬下屬',
        roleCategory: 'staff',
        motiveCategory: '金錢',
        motivePool: ['挪用公款填補私人債務，帳目即將面臨季度核數審查', '報銷帳目存在大額缺口，即將面臨內部審查'],
        attire: 'suit',
        attireColor: '#253142',
        accentColor: '#7A2E30',
        glassesChance: 0.7,
      },
      {
        role: '行政經理',
        relation: '直屬上司',
        roleCategory: 'management',
        motiveCategory: '利益',
        motivePool: ['晉升名單被臨時抽起，內部評核報告引發嚴重爭議', '外判合約回扣爭議瀕臨曝光'],
        attire: 'blazer',
        attireColor: '#2B3038',
        accentColor: '#9C7C46',
        glassesChance: 0.4,
      },
      {
        role: '資訊工程師',
        relation: '部門下屬',
        roleCategory: 'staff',
        motiveCategory: '秘密',
        motivePool: ['未經授權備份公司機密數據，已接獲移交法務處理之警告', '系統漏洞造成重大損失，責任報告正待簽署'],
        attire: 'knit',
        attireColor: '#2C3A42',
        accentColor: '#567B8A',
        glassesChance: 0.65,
      },
      {
        role: '私人助理',
        relation: '貼身下屬',
        roleCategory: 'staff',
        motiveCategory: '報復',
        motivePool: ['多年業績遭搶佔，調職申請亦被否決', '家人緊急醫療假與調班申請均遭駁回，雙方衝突持續升溫'],
        attire: 'coat',
        attireColor: '#362D31',
        accentColor: '#8B685C',
        glassesChance: 0.25,
      },
      {
        role: '夜間保安',
        relation: '合約職員',
        roleCategory: 'service',
        motiveCategory: '金錢',
        motivePool: ['因履約紀律與外圍債務爭議接獲解約警告', '未經登記私下借出備用鑰匙，相關門禁紀錄已被列為覆核項目'],
        attire: 'uniform',
        attireColor: '#202E3D',
        accentColor: '#B89B5E',
        glassesChance: 0.2,
      },
      {
        role: '業務合夥人',
        relation: '股權拍檔',
        roleCategory: 'partner',
        motiveCategory: '利益',
        motivePool: ['融資估值出現嚴重分歧，股份正面臨稀釋', '私下洽談敵意收購之事即將走漏風聲'],
        attire: 'trench',
        attireColor: '#312E2C',
        accentColor: '#753333',
        glassesChance: 0.5,
      },
    ],
    hotspots: [
      // Primary Crime Scene (董事辦公室): core weapon, lock chip, physical exclusionary clues
      { id: 'off_window', label: '落地雨窗窗台', zone: 'primary', x: 13, y: 38, allowedCategories: [], observation: '窗鎖由內部扣實，玻璃完整無裂紋，可排除由窗外強行侵入。' },
      { id: 'off_clock', label: '內室掛牆時鐘', zone: 'primary', x: 64, y: 33, allowedCategories: [], observation: '鐘擺與指針運作如常，時間與標準時間一致，未見人為停擺。' },
      { id: 'off_door', label: '走廊門禁機', zone: 'primary', x: 75, y: 47, allowedCategories: ['device_chip'], observation: '讀卡器外殼微溫，側邊檢修蓋有近期重新鎖緊的細微螺絲痕跡。' },
      { id: 'off_desk', label: '董事辦公桌', zone: 'primary', x: 24, y: 68, allowedCategories: ['weapon'], observation: '木桌表面整齊疊放數份未簽署的年度財務報表，桌緣留有輕微撞擊痕跡。' },
      { id: 'off_chair', label: '大班椅側邊', zone: 'primary', x: 35, y: 58, allowedCategories: ['weapon'], observation: '皮椅微微轉向玻璃窗一側，扶手皮革無拉扯破損痕跡。' },
      { id: 'off_plant', label: '角落盆栽', zone: 'primary', x: 28, y: 50, allowedCategories: [], observation: '土壤乾爽平整，盆緣無隱藏物件或異常刮擦。' },
      // Secondary Zone (外區辦公與茶水間): drafts, private records, receipts, peripheral clues
      { id: 'off_laptop', label: '共用區手提電腦', zone: 'secondary', x: 13, y: 62, allowedCategories: ['digital_item'], observation: '電腦處於休眠狀態，機身溫度略高，外殼未見明顯撬動跡象。' },
      { id: 'off_phone', label: '外區工作座機', zone: 'secondary', x: 52, y: 50, allowedCategories: ['digital_item'], observation: '聽筒整齊掛回原位，旁側黑咖啡已完全冷卻，顯示停放逾一小時。' },
      { id: 'off_cabinet', label: '鐵皮文件櫃', zone: 'secondary', x: 90, y: 72, allowedCategories: ['paper_doc', 'receipt'], observation: '最下層抽屜已上鎖，鑰匙孔周圍無刮花或暴力撬開痕跡。' },
      { id: 'off_bin', label: '影印角廢紙簍', zone: 'secondary', x: 31, y: 74, allowedCategories: ['paper_doc', 'receipt'], observation: '內部大多為碎紙條與折皺的會議草稿，底部隱約可見紙質單據。' },
      { id: 'off_glass', label: '茶水間儲物檯', zone: 'secondary', x: 65, y: 66, allowedCategories: ['weapon', 'paper_doc', 'receipt'], observation: '茶水間儲物檯表面整潔，角落放著文件籃與茶具。' },
      { id: 'off_stair', label: '後樓梯逃生門', zone: 'secondary', x: 85, y: 38, allowedCategories: [], observation: '此門通往後樓梯逃生梯，門檻乾燥無明顯腳印，並非連接辦公區與董事辦公室的後勤服務通道消防門。' },
    ],
    noiseItems: [
      {
        title: '便利店消費收據',
        subtitle: '大廈地下大堂',
        description: '一張熱感紙收據，記載晚間購買熱飲與飯糰的交易時間及金額。',
        merchant: '中環角街便利店',
        item: '熱檸茶、飯糰',
        location: '大廈地下大堂',
      },
      {
        title: '咖啡店外賣單據',
        subtitle: '鄰街地面鋪',
        description: '一張外賣收據，印有購買凍美式咖啡的交易時間。',
        merchant: '港灣咖啡館',
        item: '美式咖啡（凍）',
        location: '鄰街地面鋪',
      },
      {
        title: '停車場繳費單',
        subtitle: '地庫 B2 層',
        description: '時租泊車繳費收據，印有車輛進場時段及總金額。',
        merchant: '地庫收費亭',
        item: '晚間泊車 3 小時',
        location: '地庫 B2 層',
      },
      {
        title: '藥房購買小票',
        subtitle: '地鐵站出口',
        description: '一張零售收據，顯示購買止痛貼與潤喉糖各一件。',
        merchant: '文華藥房',
        item: '止痛貼、潤喉糖',
        location: '地鐵站出口',
      },
      {
        title: '影印社結帳單',
        subtitle: '商業廣場 1 樓',
        description: '列印服務結帳收據，記載彩色投影片 12 頁的付款紀錄。',
        merchant: '匯點打印社',
        item: '彩色投影片 12 頁',
        location: '商業廣場 1 樓',
      },
    ],
    redHerrings: [
      {
        short: '私下撰寫辭職電郵草稿，打算跳槽競爭對手',
        docTitle: '未發送電郵草稿記錄',
        docSubtitle: '電腦草稿匣 · 系統備份',
        docDescription: '電腦草稿匣內存有一封尚未發送的辭職信，草稿最後修改於案發當晚。',
        placementCategory: 'digital_item',
        displayKind: 'email',
        allowedRoleCategories: ['management', 'staff', 'service'],
        metaFields: [
          { label: '草稿主旨', value: '辭職通知及交接安排' },
          { label: '預設收件人', value: '人事部／直屬主管' },
          { label: '內文摘要', value: '提及預計下週離職並轉往同業任職' },
        ],
        admitCantonese: '「哎……我係寫咗封辭職信打算過檔，但咁唔代表我會殺人呀！嗰晚驚俾人撞見先唔敢講。」',
      },
      {
        short: '上班期間偷接私人外快，私下收款未申報',
        docTitle: '銀行轉帳通知截圖',
        docSubtitle: '手機相簿 · 電子憑證',
        docDescription: '手機截圖顯示一筆私人戶口轉帳紀錄，未經公司帳目系統登記。',
        placementCategory: 'digital_item',
        displayKind: 'transfer',
        allowedRoleCategories: ['management', 'staff', 'service'],
        metaFields: [
          { label: '轉帳類別', value: '轉數快（私人戶口）' },
          { label: '付款備註', value: '私單尾數 · 勿入公帳' },
          { label: '交易狀態', value: '已入帳' },
        ],
        admitCantonese: '「得啦得啦，我承認有偷接私單賺少少外快！但絕對唔會搞出人命。」',
      },
      {
        short: '私自查閱內部裁員評估表，擔心失去職位',
        docTitle: '列印佇列殘留記錄',
        docSubtitle: '影印機日誌 · 紙本影本',
        docDescription: '於現場尋獲一份皺褶的內部架構調整名單影本，列印紀錄隨後遭人刪除。',
        placementCategory: 'paper_doc',
        displayKind: 'memo',
        ledgerKind: 'print_queue',
        allowedRoleCategories: ['management', 'staff', 'service'],
        metaFields: [
          { label: '文件標題', value: '下季部門架構調整評估表' },
          { label: '狀態', value: '列印後 2 分鐘內手動清除佇列' },
          { label: '備註', value: '名單右上角有鉛筆圈畫記號' },
        ],
        admitCantonese: '「我係偷偷印咗份裁員名單想睇下有冇自己，唔想俾人知先口啞啞啫。」',
      },
    ],
  },

  hotel: {
    id: 'hotel',
    name: '酒店',
    sceneImage: ASSETS.sceneHotel,
    secondarySceneImage: ASSETS.sceneHotelSecondary,
    areaLabel: '成層樓',
    orgLabel: '酒店',
    venues: ['灣景精品酒店 12 樓', '尖東琥珀酒店 9 樓', '銅鑼灣海月飯店 14 樓'],
    victimRoles: ['集團執行董事', '古董收藏投資者', '獨立影業監製'],
    crimeZone: '套房睡房',
    alibiZones: ['後勤通道', '員工休息室', '酒吧廊'],
    secondaryZone: '貴賓酒吧廊',
    recordUnitNames: ['電子房卡門鎖', '後勤感應器', '員工打卡終端'],
    cardLabel: '酒店磁卡',
    weapons: ['水晶煙灰缸', '銅製床頭燈座', '厚底威士忌酒瓶', '重型開酒器', '不鏽鋼拆信刀', '折疊式修甲刀', '絲質浴袍腰帶', '床頭檯燈電源線'],
    roles: [
      {
        role: '夜班經理',
        relation: '管理接待',
        roleCategory: 'management',
        motiveCategory: '利益',
        motivePool: ['長期私吞貴賓套房差價，已接獲將向總部投訴之警告', '續約評核報告已列入多項違規紀錄，續聘安排面臨駁回'],
        attire: 'suit',
        attireColor: '#222E3C',
        accentColor: '#9C7C46',
        glassesChance: 0.45,
      },
      {
        role: '房務主管',
        relation: '工作往來',
        roleCategory: 'service',
        motiveCategory: '秘密',
        motivePool: ['曾未經登記私下借出主控房卡，相關門禁權限已被列入覆核', '套房失竊賠償爭議長期隱瞞未報'],
        attire: 'blazer',
        attireColor: '#2D343E',
        accentColor: '#698399',
        glassesChance: 0.35,
      },
      {
        role: '私人助理',
        relation: '貼身下屬',
        roleCategory: 'staff',
        motiveCategory: '金錢',
        motivePool: ['投資失利借款遭拒，更被要求即時離職', '代管簽署支票出現不明短缺'],
        attire: 'coat',
        attireColor: '#362B2E',
        accentColor: '#8B4A4A',
        glassesChance: 0.55,
      },
      {
        role: '前伴侶',
        relation: '前度關係',
        roleCategory: 'personal',
        motiveCategory: '情感',
        motivePool: ['分手財產分配協議談判破裂，雙方多次為財產清單發生爭執', '過往私密協議遭單方面反悔'],
        attire: 'knit',
        attireColor: '#312E3A',
        accentColor: '#9C706B',
        glassesChance: 0.25,
      },
      {
        role: '酒吧領班',
        relation: '工作往來',
        roleCategory: 'service',
        motiveCategory: '報復',
        motivePool: ['因服務投訴紀錄遭扣減薪資及公開處分，雙方多次發生正面衝突', '酒品差價帳目被威脅上報管理層'],
        attire: 'uniform',
        attireColor: '#1E2A36',
        accentColor: '#B89B5E',
        glassesChance: 0.15,
      },
      {
        role: '生意合夥人',
        relation: '共同投資',
        roleCategory: 'partner',
        motiveCategory: '利益',
        motivePool: ['海外併購資金虧空，相關異常帳目即將上報', '股權回購期限即將於本週末屆滿'],
        attire: 'trench',
        attireColor: '#2E2B29',
        accentColor: '#753333',
        glassesChance: 0.6,
      },
    ],
    hotspots: [
      // Primary Crime Scene (套房睡房)
      { id: 'hot_chain', label: '防盜門鏈', zone: 'primary', x: 34, y: 39, allowedCategories: [], observation: '門鏈自然垂落，金屬扣環無任何拉扯變形，證明並非暴力破門。' },
      { id: 'hot_blinds', label: '百葉簾窗台', zone: 'primary', x: 84, y: 34, allowedCategories: [], observation: '窗鎖從內部扣緊，高層玻璃完好，排除由窗外潛入可能。' },
      { id: 'hot_lock', label: '房門電子鎖', zone: 'primary', x: 32, y: 50, allowedCategories: ['device_chip'], observation: '感應鎖面板有近期維護螺絲痕跡，可提取讀寫晶片紀錄。' },
      { id: 'hot_minibar', label: '房內迷你吧台', zone: 'primary', x: 10, y: 50, allowedCategories: ['weapon'], observation: '吧櫃內少了一瓶飲用水與一瓶紅酒，冰桶仍有餘冰。' },
      { id: 'hot_nightstand', label: '床頭邊桌', zone: 'primary', x: 42, y: 66, allowedCategories: ['weapon'], observation: '威士忌杯底留有淺色酒液，旁邊的電話線並無拔出。' },
      { id: 'hot_bed', label: '凌亂被鋪', zone: 'primary', x: 64, y: 64, allowedCategories: [], observation: '被角翻開，床褥一側留有急促起身時壓出的深皺褶。' },
      // Secondary Zone (酒店貴賓酒吧廊 — matches bg_vintage_bar_1797949648037.jpg)
      { id: 'hot_pillow', label: '背光洋酒陳列架', zone: 'secondary', x: 18, y: 36, allowedCategories: ['digital_item', 'paper_doc'], observation: '琥珀色背光木架陳列多排洋酒，底層木槽夾著摺疊紙張與遺留裝置。' },
      { id: 'hot_switch', label: '吧檯內側工作台', zone: 'secondary', x: 54, y: 40, allowedCategories: ['digital_item', 'paper_doc'], observation: '暖黃吊燈下方的吧檯內側工作區放置著交更紀錄本與聯絡設備。' },
      { id: 'hot_chair', label: '真皮高腳吧凳', zone: 'secondary', x: 53, y: 76, allowedCategories: ['paper_doc', 'receipt'], observation: '一排深棕皮面吧凳下方滑落數張消費簽單與盤點紙條。' },
      { id: 'hot_cart', label: '雲石吧檯與酒杯', zone: 'secondary', x: 34, y: 58, allowedCategories: ['weapon', 'receipt', 'paper_doc'], observation: '深色雲石吧檯放著兩隻威士忌杯及黑色帳單夾，旁側擺有隨手器皿與單據。' },
      { id: 'hot_threshold', label: '窗邊木地板角落', zone: 'secondary', x: 84, y: 76, allowedCategories: ['paper_doc', 'receipt'], observation: '吧凳盡頭的實木地板邊角散落數張摺皺便條與消費小票。' },
      { id: 'hot_carpet', label: '臨街落地雨窗', zone: 'secondary', x: 84, y: 38, allowedCategories: [], observation: '格仔玻璃窗外雨勢不斷，窗鎖由內扣實，未見由外部撬開痕跡。' },
    ],
    noiseItems: [
      {
        title: '大堂咖啡廊單據',
        subtitle: '地面大堂',
        description: '一張咖啡廊消費收據，項目為熱朱古力及牛角包各一份。',
        merchant: '酒店大堂咖啡廊',
        item: '熱朱古力、牛角包',
        location: '地面大堂',
      },
      {
        title: '通宵藥房收據',
        subtitle: '街角對面',
        description: '一張藥房付款小票，顯示購買退燒貼及電解水。',
        merchant: '通宵藥房',
        item: '退燒貼、電解水',
        location: '街角對面',
      },
      {
        title: '的士電子車資收據',
        subtitle: '酒店落客區',
        description: '一張夜間市區的士電子車資收據，顯示下車地點為酒店正門。',
        merchant: '市區的士電子收據',
        item: '車資 HK$68',
        location: '酒店落客區',
      },
      {
        title: '停車場繳費單',
        subtitle: 'B1 層',
        description: '酒店地庫時租泊車繳費單，印有付款時間及金額。',
        merchant: '酒店停車場',
        item: '泊車 HK$120',
        location: 'B1 層',
      },
      {
        title: '販賣機交易記錄',
        subtitle: '員工通道口',
        description: '電子支付紀錄顯示於員工通道販賣機購買無糖烏龍茶一瓶。',
        merchant: '自動販賣機',
        item: '烏龍茶 x1',
        location: '員工通道口',
      },
    ],
    redHerrings: [
      {
        short: '私下取走客房吧櫃名貴紅酒，未作登記',
        docTitle: '酒水庫存盤點備忘',
        docSubtitle: '房務部 · 手寫盤點單',
        docDescription: '盤點單顯示案發當晚少了一支高價紅酒，且無正常開瓶結帳紀錄。',
        placementCategory: 'paper_doc',
        displayKind: 'memo',
        ledgerKind: 'wine_stock',
        allowedRoleCategories: ['management', 'staff', 'service'],
        metaFields: [
          { label: '缺損品項', value: '波爾多紅酒 750ml × 1' },
          { label: '帳目狀態', value: '未見住客簽單或開瓶紀錄' },
          { label: '經手備註', value: '交更時手寫記下缺口，待翌晨核實' },
        ],
        admitCantonese: '「我係偷偷拎咗支酒想返去飲……貴係貴咗少少，但我真係冇入過去搵佢！」',
      },
      {
        short: '案發前曾於逃生門與人激烈爭執追討舊帳',
        docTitle: '未接來電與簡訊截圖',
        docSubtitle: '手機通話紀錄 · 私人聯絡',
        docDescription: '手機紀錄顯示當晚連續四通未接來電與一段火藥味甚濃的催逼短訊。',
        placementCategory: 'digital_item',
        displayKind: 'chat',
        allowedRoleCategories: ['management', 'staff', 'service', 'partner', 'personal'],
        contactName: '舊債催討對象',
        chatLine: '「我喺逃生門等咗你十五分鐘，唔好再避！今晚唔交代清楚呢筆數，我直接上樓搵你算數！」',
        chatReply: '「你冷靜啲，唔好喺走廊嘈住人，我落去搵你。」',
        admitCantonese: '「嗰晚我確係好嬲咁喺逃生門打電話追數，怕俾人撞見先閃縮，但係我根本冇動手殺佢！」',
      },
      {
        short: '因急需週轉而私下議價出售名錶',
        docTitle: '二手交易私訊紀錄',
        docSubtitle: '買賣平台 · 私訊對話',
        docDescription: '交易平台對話顯示案發當晚與一名買家急於確認名錶出售價格與翌日交收安排。',
        placementCategory: 'digital_item',
        displayKind: 'chat',
        allowedRoleCategories: ALL_ROLE_CATEGORIES,
        contactName: '二手錶買家',
        chatLine: '「急用錢，隻錶呢個價今晚拍板，聽日即交收。」',
        chatReply: '「OK，聽朝十點地鐵站等。」',
        admitCantonese: '「係呀我爭人錢要急放隻錶，但關呢單命案咩事？我根本冇動機郁手！」',
      },
    ],
  },
};
