import { BackgroundId, RoleCategory } from '../types/game';
import type { BackgroundPack, HotspotTemplate, RoleTemplate } from './backgrounds';

export interface SceneAssetMap {
  sceneGallery: string;
  sceneGallerySecondary: string;
  sceneLibrary: string;
  sceneLibrarySecondary: string;
  sceneClinic: string;
  sceneClinicSecondary: string;
  sceneDining: string;
  sceneDiningSecondary: string;
  sceneStudio: string;
  sceneStudioSecondary: string;
  sceneYacht: string;
  sceneYachtSecondary: string;
  sceneWatchmaker: string;
  sceneWatchmakerSecondary: string;
  sceneTheater: string;
  sceneTheaterSecondary: string;
  sceneStartup: string;
  sceneStartupSecondary: string;
  scenePhoto: string;
  scenePhotoSecondary: string;
  sceneSpa: string;
  sceneSpaSecondary: string;
}

function makeRoles(
  items: [string, string, RoleCategory, RoleTemplate['motiveCategory'], string[], RoleTemplate['attire'], string, string, number][]
): RoleTemplate[] {
  return items.map(([role, relation, roleCategory, motiveCategory, motivePool, attire, attireColor, accentColor, glassesChance]) => ({
    role,
    relation,
    roleCategory,
    motiveCategory,
    motivePool,
    attire,
    attireColor,
    accentColor,
    glassesChance,
  }));
}

function makeStandardHotspots(
  prefix: string,
  primary: [string, string, number, number, HotspotTemplate['allowedCategories'], string][],
  secondary: [string, string, number, number, HotspotTemplate['allowedCategories'], string][]
): HotspotTemplate[] {
  return [
    ...primary.map(([id, label, x, y, allowedCategories, observation]) => ({
      id: `${prefix}_${id}`,
      label,
      zone: 'primary' as const,
      x,
      y,
      allowedCategories,
      observation,
    })),
    ...secondary.map(([id, label, x, y, allowedCategories, observation]) => ({
      id: `${prefix}_${id}`,
      label,
      zone: 'secondary' as const,
      x,
      y,
      allowedCategories,
      observation,
    })),
  ];
}

export function createExtraBackgroundPacks(
  ASSETS: SceneAssetMap
): Record<Exclude<BackgroundId, 'office' | 'hotel'>, BackgroundPack> {
  return {
  gallery: {
    id: 'gallery',
    name: '美術館',
    sceneImage: ASSETS.sceneGallery,
    secondarySceneImage: ASSETS.sceneGallerySecondary,
    areaLabel: '成個展館',
    orgLabel: '美術館',
    venues: ['中環當代藝術館西翼', '西九午夜畫廊', '尖沙咀星海美術館'],
    victimRoles: ['策展總監', '藝術館長', '首席修復顧問'],
    crimeZone: '主展廳',
    alibiZones: ['庫房入口', '監控室', '導賞接待處'],
    secondaryZone: '修復室與庫房',
    recordUnitNames: ['展廳門禁讀卡機', '庫房感應終端', '區門打卡機'],
    cardLabel: '館員感應卡',
    weapons: ['銅製雕塑底座', '厚身水晶獎座', '實心大理石鎮石', '重型金屬畫架夾', '美工界刀', '雕刻平口鑿', '展品懸掛鋼絲', '厚麻布畫袋肩帶'],
    roles: makeRoles([
      ['副策展人', '直屬下屬', 'management', '利益', ['原定主導展覽策展名單被臨時撤換，雙方就署名安排爆發爭議', '私人贊助抽成爭議面臨曝光'], 'blazer', '#2B3038', '#9C7C46', 0.45],
      ['畫作修復師', '技術人員', 'staff', '秘密', ['曾私下隱瞞名畫受損紀錄', '發現贗品調包痕跡後相關報告遭強行擱置'], 'labcoat', '#323A42', '#6B8B8E', 0.6],
      ['藝術經紀', '外部合作', 'partner', '金錢', ['競投差價拖欠數月，面臨追討', '寄售作品帳目出現大額缺口'], 'suit', '#253142', '#7A2E30', 0.5],
      ['夜班保安', '合約職員', 'service', '金錢', ['欠下外債，曾被質疑私借備用鑰匙', '違規離崗遭扣薪警告'], 'uniform', '#202E3D', '#B89B5E', 0.15],
      ['館長助理', '貼身下屬', 'staff', '報復', ['推薦進修名額遭否決', '多年整理之研究資料被據為己有'], 'knit', '#2C3A42', '#8B685C', 0.3],
      ['主要贊助人', '資金拍檔', 'partner', '利益', ['股權與冠名權談判破裂', '擬收回千萬級捐贈款項'], 'trench', '#312E2C', '#753333', 0.55],
    ]),
    hotspots: makeStandardHotspots(
      'gal',
      [
        ['window', '落地玻璃雨幕牆', 13, 40, [], '巨型落地強化玻璃窗覆滿雨痕，結構完好無破口，可排除由窗外強行潛入。'],
        ['pedestal', '中央雕塑黑石底座', 50, 56, ['weapon'], '黑色底座邊緣留有輕微刮痕，附近地面光線昏暗。'],
        ['door', '展廳玻璃感應門', 29, 50, ['device_chip'], '門框旁之門禁感應面板運作如常，側蓋螺絲略見新鮮擦痕。'],
        ['bench', '展廳暗角地面', 34, 76, ['weapon'], '展廳中央偏左的地面陰影處擺放著一件沉重物件，表面難以直接看清。'],
        ['wall', '天花軌道射燈組', 50, 18, [], '懸吊式展廳射燈運作正常，未見剪線或人為破壞痕跡。'],
        ['corner', '清水模主牆角', 82, 54, [], '右側清水模牆面乾燥平整，未見掛畫割損或藏匿機關。'],
      ],
      [
        ['table', '修復木質工作檯', 48, 68, ['weapon', 'digital_item', 'paper_doc'], '木檯放著畫框與數份整理到一半的文件。'],
        ['cabinet', '黑色平圖文件櫃', 68, 54, ['paper_doc', 'receipt'], '櫃門掛著銅鎖，頂層及抽屜邊角露出列印紙。'],
        ['crate', '右側運輸木箱旁', 83, 76, ['paper_doc', 'receipt'], '木箱表面貼著運單，邊緣縫隙可再細查。'],
        ['pc', '左側器材與檔案架', 11, 46, ['digital_item'], '層架上放著平板電腦與備用紀錄裝置，機身尚存微溫。'],
        ['bin', '畫框暫存架底', 50, 38, ['receipt', 'paper_doc'], '畫框與紙箱角落堆有碎紙與揉皺便條。'],
        ['door2', '庫房藍色走廊門', 22, 44, [], '半掩木門後方通往走廊，門鎖未損壞、地面乾爽。'],
      ]
    ),
    noiseItems: [
      { title: '畫材店購買收據', subtitle: '地面街鋪', description: '一張購買保護漆及棉手套的收據。', merchant: '藝軒畫材', item: '棉手套、保護漆', location: '地面街鋪' },
      { title: '咖啡車外賣單據', subtitle: '美術館廣場', description: '一張購買熱拿鐵的外賣小票。', merchant: '港灣咖啡車', item: '熱拿鐵', location: '美術館廣場' },
      { title: '快遞運費簽收單', subtitle: '收發室', description: '一般印刷展冊的同城快遞簽收聯。', merchant: '快捷速運', item: '展覽宣傳冊', location: '收發室' },
      { title: '停車場繳費單', subtitle: '地庫 B1', description: '晚間三小時泊車繳費收據。', merchant: '美術館地庫', item: '泊車 3 小時', location: '地庫 B1' },
      { title: '花店訂購小票', subtitle: '商業中心地下', description: '開幕禮花籃尾款收據。', merchant: '白蘭花舍', item: '開幕花籃', location: '商業中心地下' },
    ],
    redHerrings: [
      { short: '私下接單做私人畫作修復', docTitle: '私人修復報價單草稿', docSubtitle: '手機備忘 · 未發送紀錄', docDescription: '紀錄顯示有人私下承接外來藏家畫作修復並未向館方申報。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['management', 'staff'], metaFields: [{ label: '備註', value: '私人收費，勿經館帳' }], admitCantonese: '「我係偷偷接咗單外快幫人修畫，驚館方知先唔敢講出嚟啫！」' },
      { short: '查詢轉職至拍賣行', docTitle: '未發送辭職意向草稿', docSubtitle: '電腦草稿匣 · 系統備份', docDescription: '草稿提及準備跳槽至競爭拍賣行。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['management', 'staff', 'service'], metaFields: [{ label: '預設收件人', value: '拍賣行聯絡人' }], admitCantonese: '「我係打算過檔去拍賣行，但唔會因為咁就殺人掛！」' },
      { short: '損壞普通展品邊框未報備', docTitle: '修補膠水與清單備忘', docSubtitle: '手寫便條 · 雜項紀錄', docDescription: '便條記載某展品木框出現輕微刮痕，希望翌晨自行修補。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'equipment_stock', allowedRoleCategories: ['management', 'staff', 'service'], metaFields: [{ label: '狀態', value: '自行處理中，未上報' }], admitCantonese: '「哎……我係唔小心刮花咗個畫框驚俾人鬧先隱瞞，真係唔關命案事！」' },
    ],
  },

  library: {
    id: 'library',
    name: '私人會所書房',
    sceneImage: ASSETS.sceneLibrary,
    secondarySceneImage: ASSETS.sceneLibrarySecondary,
    areaLabel: '成間會所',
    orgLabel: '會所',
    venues: ['山頂私人會所', '中環資深大律師樓', '舊灣仔紳士俱樂部'],
    victimRoles: ['首席合夥人', '名譽會長', '資深大律師'],
    crimeZone: '閱覽書房',
    alibiZones: ['資料室', '露台長廊', '秘書處'],
    secondaryZone: '吸煙室與咖啡角',
    recordUnitNames: ['會所門禁讀卡機', '書房感應鎖', '區門簽到機'],
    cardLabel: '會員磁卡',
    weapons: ['黃銅檯燈座', '厚重水晶鎮紙', '古董青銅擺設', '實木象棋箱', '銀質拆信刀', '雪茄雙刃剪', '絲質領帶', '真皮書帶繩'],
    roles: makeRoles([
      ['法律合夥人', '多年拍檔', 'partner', '利益', ['事務所拆夥條件談判破裂', '大客委託名單分配出現分歧'], 'suit', '#253142', '#7A2E30', 0.65],
      ['私人秘書', '貼身下屬', 'staff', '秘密', ['曾替死者保管機密協議，近期遭質疑洩密', '發現帳目異常被警告封口'], 'blazer', '#2B3038', '#9C7C46', 0.4],
      ['會所管家', '長期職員', 'service', '金錢', ['私人投資虧損，向死者借款遭拒', '酒窖盤點短缺疑將被問責'], 'uniform', '#202E3D', '#B89B5E', 0.2],
      ['實習律師', '部門後輩', 'staff', '報復', ['功勞被全數奪走且評核不合格', '續聘合約遭臨時撤回'], 'knit', '#2C3A42', '#567B8A', 0.5],
      ['家族代表', '外部顧問', 'personal', '利益', ['遺囑執行條款存在嚴重衝突', '信託基金監管權即將易手'], 'trench', '#312E2C', '#753333', 0.55],
      ['舊友兼債主', '私交關係', 'personal', '金錢', ['千萬級借貸到期未獲償還', '抵押物權屬文件遭扣留'], 'coat', '#362D31', '#8B685C', 0.3],
    ]),
    hotspots: makeStandardHotspots(
      'lib',
      [
        ['window', '拱形雨窗', 19, 38, [], '窗鎖由內扣實，玻璃完好無損。'],
        ['desk', '紅木大書桌', 36, 70, ['weapon'], '書桌放有水晶球、黃銅檯燈與數件沉重桌面擺設。'],
        ['door', '門禁讀卡機', 91, 44, ['device_chip'], '木門右側之電子讀卡機表面完整，指示燈亮著。'],
        ['chair', '酒紅真皮扶手椅', 26, 57, ['weapon'], '皮椅扶手旁放有一件沉重物件。'],
        ['clock', '壁掛古董擺鐘', 34, 29, [], '時鐘運作正常，與標準時間吻合。'],
        ['shelf', '高層書架與木梯', 61, 38, [], '精裝書排列整齊，木梯靜止靠牆，未見抽動翻找痕跡。'],
      ],
      [
        ['sofa', '墨綠絲絨沙發', 14, 72, ['paper_doc', 'receipt'], '沙發縫隙邊緣露出半截摺疊紙張。'],
        ['table', '茶几與冷咖啡', 26, 82, ['digital_item', 'receipt'], '低茶几放置著一隻冷掉的咖啡杯與玻璃杯墊。'],
        ['cabinet', '木質邊櫃與酒器', 37, 58, ['weapon', 'paper_doc', 'receipt'], '邊櫃放著水晶酒器及數份摺疊備忘文件。'],
        ['counter', '咖啡吧檯與玻璃架', 56, 48, ['digital_item'], '檯面留有處於休眠狀態的手提裝置。'],
        ['bin', '吧檯旁編織廢紙簍', 51, 76, ['paper_doc', 'receipt'], '桶內散落少量揉皺紙團。'],
        ['glassdoor', '走廊玻璃雙開門', 75, 46, [], '玻璃門並無撬動痕跡，門鎖完好。'],
      ]
    ),
    noiseItems: [
      { title: '雪茄剪保養收據', subtitle: '地面精品店', description: '一張工具保養與打火石購買單據。', merchant: '紳士工藝', item: '保養服務', location: '地面精品店' },
      { title: '的士電子收據', subtitle: '會所正門', description: '晚間抵達會所正門的車資收據。', merchant: '市區的士', item: '車資 HK$82', location: '會所正門' },
      { title: '書店購書小票', subtitle: '中環地鐵站', description: '購買兩本財經法律書籍的單據。', merchant: '商務書局', item: '法學期刊 x2', location: '中環地鐵站' },
      { title: '茶葉專賣收據', subtitle: '上環老鋪', description: '普洱餅茶禮盒購買小票。', merchant: '茗香茶莊', item: '普洱禮盒', location: '上環老鋪' },
      { title: '洗衣店取件單', subtitle: '商業街', description: '西裝乾洗取件收據。', merchant: '雅潔乾洗', item: '西裝乾洗', location: '商業街' },
    ],
    redHerrings: [
      { short: '私下將重要卷宗帶出複印', docTitle: '影印店現金收據與備忘', docSubtitle: '私人紀錄 · 紙本單據', docDescription: '單據記載深夜曾複印大批文件，未經會所登記。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'cash_ledger', allowedRoleCategories: ['management', 'staff', 'service', 'partner'], metaFields: [{ label: '備註', value: '私下備份，勿入系統' }], admitCantonese: '「我係偷偷拎份草稿出去影印備份，怕俾人知先唔敢講！」' },
      { short: '私下聯繫獵頭準備跳槽', docTitle: '獵頭電郵草稿', docSubtitle: '電腦草稿匣 · 電子備份', docDescription: '一封討論新事務所薪酬條件的未發送回覆。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['staff', 'partner'], metaFields: [{ label: '主旨', value: '轉職條件確認' }], admitCantonese: '「我確係同獵頭傾緊過檔，但點會因為咁對佢動手！」' },
      { short: '未經同意取走酒櫃名酒', docTitle: '酒窖盤點短缺紀錄', docSubtitle: '手寫紀錄 · 紙本便條', docDescription: '紀錄顯示少了一支高價威士忌，懷疑遭內部人員取用。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'wine_stock', allowedRoleCategories: ['management', 'staff', 'service'], metaFields: [{ label: '狀態', value: '待翌晨覆核' }], admitCantonese: '「係我手多多拎咗支酒飲……貴還貴，我冇殺過人呀！」' },
    ],
  },

  clinic: {
    id: 'clinic',
    name: '私家診所',
    sceneImage: ASSETS.sceneClinic,
    secondarySceneImage: ASSETS.sceneClinicSecondary,
    areaLabel: '成間診所',
    orgLabel: '診所',
    venues: ['中環專科醫務中心', '跑馬地私家診所', '尖沙咀海景醫療中心'],
    victimRoles: ['主診醫生', '診所院長', '合夥藥劑師'],
    crimeZone: '主診症室',
    alibiZones: ['藥房內室', '檢驗室', '檔案庫'],
    secondaryZone: '接待處與藥房通道',
    recordUnitNames: ['診室門禁讀卡機', '藥房電子鎖', '考勤感應器'],
    cardLabel: '職員門禁卡',
    weapons: ['厚重玻璃擺設', '金屬醫療托盤座', '實心水晶獎盃', '重型不鏽鋼鎮紙', '不鏽鋼解剖刀', '尖頭醫療剪刀', '橡膠止血帶', '儀器電源線'],
    roles: makeRoles([
      ['駐診醫生', '合夥拍檔', 'partner', '利益', ['診所股份轉讓出現重大爭議', '醫療事故責任歸屬談判破裂'], 'labcoat', '#323A42', '#6B8B8E', 0.6],
      ['資深護士', '長期職員', 'staff', '秘密', ['曾隱瞞錯發處方紀錄', '發現不正常藥品流向但遭威脅'], 'uniform', '#243440', '#8FB4C9', 0.3],
      ['藥劑師', '部門主管', 'management', '金錢', ['進貨回扣問題面臨審查', '私人周轉欠債急需填補'], 'labcoat', '#2E363E', '#9C7C46', 0.55],
      ['接待主任', '行政人員', 'staff', '報復', ['晉升與加薪被無故取消', '投訴排班問題反遭警告'], 'blazer', '#2B3038', '#8B685C', 0.25],
      ['醫療代表', '外部供應', 'partner', '利益', ['獨家供應合約即將被終止', '違規贊助款項遭追查'], 'suit', '#253142', '#7A2E30', 0.45],
      ['長期病人家屬', '往來人士', 'personal', '情感', ['對治療失誤指控一直未獲回覆', '就醫療失誤賠償金額多次追討未果，爭議持續惡化'], 'coat', '#362D31', '#753333', 0.2],
    ]),
    hotspots: makeStandardHotspots(
      'cli',
      [
        ['blinds', '百葉簾窗邊', 22, 24, [], '百葉簾放下，窗鎖由內扣緊。'],
        ['desk', '醫生診症檯', 42, 68, ['weapon'], '檯面放有病歷夾、金屬彎盤與玻璃鎮紙。'],
        ['door', '門禁感應器', 84, 42, ['device_chip'], '門禁面板安裝於門側，指示燈亮著。'],
        ['cabinet', '上鎖金屬藥品櫃', 69, 44, [], '藥品櫃鎖頭完好，未見強行撬開。'],
        ['chair', '醫生旋轉皮椅', 15, 70, ['weapon'], '皮椅略為轉開，旁側暗處放置一件重物。'],
        ['monitor', '診症螢幕與鍵盤', 31, 50, [], '螢幕與鍵盤未見異常破壞，顯示預設桌面。'],
      ],
      [
        ['reception', '接待處電腦與印表機', 33, 56, ['digital_item'], '電腦處於休眠狀態，旁側放置熱感印表機。'],
        ['printer', '藥房發藥機台', 86, 52, ['weapon', 'receipt', 'paper_doc'], '櫃檯發藥機旁整齊留出一小塊工作空位。'],
        ['filecab', '病歷鐵皮櫃', 44, 48, ['paper_doc'], '抽屜縫隙夾著一份未歸檔文件。'],
        ['waitchair', '候診區深色座椅', 8, 70, ['receipt', 'paper_doc'], '座椅下方滑落一張皺褶紙條。'],
        ['trash', '藥房配藥櫃檯底', 92, 72, ['paper_doc', 'receipt'], '下層櫃門邊混雜著碎紙與舊便條。'],
        ['exit', '走廊盡頭逃生門', 74, 46, [], '此門通往外廊逃生梯，門檻乾燥無明顯腳印，並非連接後勤區域與主診症室的後勤服務通道消防門。'],
      ]
    ),
    noiseItems: [
      { title: '便利店夜宵單據', subtitle: '地面轉角', description: '購買三文治及豆奶的熱感紙小票。', merchant: '街角便利店', item: '三文治、豆奶', location: '地面轉角' },
      { title: '藥廠樣品簽收單', subtitle: '接待櫃檯', description: '一般非處方維他命樣品簽收紀錄。', merchant: '康泰醫藥', item: '樣品箱 x1', location: '接待櫃檯' },
      { title: '泊車繳費小票', subtitle: '大廈地庫', description: '晚間時租泊車費用收據。', merchant: '地庫收費亭', item: '泊車 2 小時', location: '大廈地庫' },
      { title: '外賣平台小票', subtitle: '茶水檯', description: '晚餐外賣雲吞麵的電子小票。', merchant: '明記麵家', item: '雲吞麵', location: '茶水檯' },
      { title: '影印紙送貨單', subtitle: '儲物室', description: 'A4 列印紙兩箱送貨紀錄。', merchant: '辦公供應社', item: '列印紙 x2', location: '儲物室' },
    ],
    redHerrings: [
      { short: '私下替親友開立普通止痛藥', docTitle: '未登記領藥便條', docSubtitle: '手寫草稿 · 藥房紀錄', docDescription: '便條記載私下取用數排常規止痛藥，未入系統。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'medicine_log', allowedRoleCategories: ['management', 'staff', 'partner'], metaFields: [{ label: '品項', value: '一般止痛藥' }], admitCantonese: '「我係唔想經手續先順手攞咗少少止痛藥俾屋企人，但絕對冇害佢！」' },
      { short: '上班期間覆診私人債務電話', docTitle: '未接來電與簡訊截圖', docSubtitle: '手機通話 · 私人聯絡', docDescription: '連續多通與財務公司相關的簡訊紀錄。', placementCategory: 'digital_item', displayKind: 'chat', allowedRoleCategories: ['management', 'staff', 'service', 'partner', 'personal'], contactName: '財務聯絡人', chatLine: '「陣間再覆你，唔好再打嚟診所電話！」', chatReply: '「聽日中午之前一定要覆。」', admitCantonese: '「係呀我爭緊少少卡數，怕俾其他人聽到先鬼祟講電話，唔關命案事！」' },
      { short: '計劃轉往私營醫院應診', docTitle: '未發送轉職回覆草稿', docSubtitle: '電腦草稿匣 · 電子備份', docDescription: '討論離職日期與薪金待遇的電郵草稿。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['management', 'staff'], metaFields: [{ label: '主旨', value: '面試後續安排' }], admitCantonese: '「我確係搵緊新工，但唔至於為咗辭職去殺人掛。」' },
    ],
  },

  dining: {
    id: 'dining',
    name: '私房菜酒樓',
    sceneImage: ASSETS.sceneDining,
    secondarySceneImage: ASSETS.sceneDiningSecondary,
    areaLabel: '成間酒樓',
    orgLabel: '酒樓',
    venues: ['灣仔翠華私房菜', '中環海景粵菜館', '尖沙咀名廚私房菜'],
    victimRoles: ['餐飲集團股東', '行政總廚合夥人', '酒樓東主'],
    crimeZone: '貴賓包廂',
    alibiZones: ['冷菜備餐間', '紅酒酒窖', '賬房'],
    secondaryZone: '備餐廊道',
    recordUnitNames: ['包廂電子鎖', '後廚感應器', '員工打卡機'],
    cardLabel: '員工感應卡',
    weapons: ['厚底水晶醒酒器', '銅製火鍋湯勺座', '重型瓷器花瓶', '玻璃轉盤鎮座', '不鏽鋼切肉刀', '廚房重型骨剪', '圍裙棉質繫帶', '酒袋粗麻繩'],
    roles: makeRoles([
      ['行政總廚', '技術合夥', 'management', '利益', ['菜單與品牌分成遭壓價', '新分店合夥權被臨時抽起'], 'uniform', '#2B3038', '#C9A063', 0.15],
      ['酒樓經理', '營運管理', 'management', '金錢', ['食材採購差價面臨核帳', '私人賭債被追討甚急'], 'suit', '#253142', '#7A2E30', 0.35],
      ['侍酒師', '部門職員', 'service', '秘密', ['曾私下出售藏酒未登帳', '發現偽造年份酒標籤事件'], 'blazer', '#2C3A42', '#8B4A4A', 0.45],
      ['資深傳菜員', '合約職員', 'service', '報復', ['排班與獎金評核爭議期間多次遭公開責難，並接獲解僱警告', '獎金被無故扣減'], 'uniform', '#202E3D', '#B89B5E', 0.1],
      ['投資拍檔', '股權拍檔', 'partner', '利益', ['收購估值談判破裂', '擬拆夥自立門戶'], 'trench', '#312E2C', '#753333', 0.55],
      ['財務會計', '直屬下屬', 'staff', '金錢', ['帳目虧空即將被審計覆核', '報銷單據存在偽造嫌疑'], 'knit', '#2E363E', '#567B8A', 0.7],
    ]),
    hotspots: makeStandardHotspots(
      'din',
      [
        ['window', '包廂落地窗', 16, 30, [], '窗鎖由內扣實，玻璃完整無裂紋。'],
        ['table', '圓形紅木餐桌', 51, 69, ['weapon'], '餐桌擺放著玻璃轉盤與水晶醒酒器。'],
        ['door', '包廂電子鎖', 91, 46, ['device_chip'], '電子門鎖燈號穩定，側面蓋板似有拆裝細痕。'],
        ['sideboard', '紅木邊櫃與冰桶', 22, 58, ['weapon'], '邊櫃放著銀質茶壺、高腳杯與沉重冰桶。'],
        ['screen', '刺繡摺疊屏風', 58, 46, [], '屏風擺放平穩，後方並無隱藏空間。'],
        ['lamp', '中央水晶吊燈', 50, 16, [], '燈具運作正常，未見異常損毀。'],
      ],
      [
        ['counter', '不鏽鋼備餐檯單據座', 14, 78, ['weapon', 'receipt', 'paper_doc'], '不鏽鋼備餐檯表面整潔，金屬單據座置於角落。'],
        ['winerack', '深木紅酒架', 38, 30, ['paper_doc', 'receipt'], '深木紅酒架下層設有小型儲物格與交更登記架。'],
        ['tray', '堆疊備餐托盤', 36, 64, ['paper_doc', 'receipt'], '托盤邊緣夾著一張揉皺紙條。'],
        ['tablet', '備餐區咖啡機與點單角', 29, 56, ['digital_item'], '檯面留有員工聯絡裝置與待整理紀錄。'],
        ['apron', '圍裙掛鉤旁', 45, 52, ['digital_item', 'receipt'], '圍裙口袋內放有物件。'],
        ['exit', '後廚雙開圓窗門', 56, 48, [], '推門未接電子讀卡系統，門邊乾爽。'],
      ]
    ),
    noiseItems: [
      { title: '海鮮批發送貨單', subtitle: '後門收貨處', description: '傍晚新鮮石斑與鮑魚送貨簽收單。', merchant: '海港海鮮行', item: '鮮貨批發', location: '後門收貨處' },
      { title: '便利店付款小票', subtitle: '鄰街地鋪', description: '購買香口膠與汽水的收據。', merchant: '角街便利店', item: '汽水、香口膠', location: '鄰街地鋪' },
      { title: '煤氣公司繳費通知', subtitle: '賬房檯面', description: '例行商業爐具月費帳單。', merchant: '中華煤氣', item: '月費帳單', location: '賬房檯面' },
      { title: '布草清洗收據', subtitle: '交收角', description: '檯布及餐巾定期送洗回單。', merchant: '潔雅洗衣', item: '檯布一批', location: '交收角' },
      { title: '停車繳費票', subtitle: '附近商場', description: '晚間三小時泊車小票。', merchant: '商業停車場', item: '泊車 3 小時', location: '附近商場' },
    ],
    redHerrings: [
      { short: '私下預留名酒並未登帳', docTitle: '酒水缺口手寫備忘', docSubtitle: '備餐間 · 盤點單據', docDescription: '記載少了一支陳年紅酒，沒有正常開瓶結帳紀錄。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'wine_stock', allowedRoleCategories: ['management', 'staff', 'service'], metaFields: [{ label: '狀態', value: '未見住客簽單' }], admitCantonese: '「我係偷偷留起支酒諗住收工拎返屋企……但絕對冇入房動過手！」' },
      { short: '與供應商私下聯絡談回扣', docTitle: '私人短訊截圖', docSubtitle: '手機通訊 · 私人對話', docDescription: '提及下月採購報價可以另行私下安排。', placementCategory: 'digital_item', displayKind: 'chat', allowedRoleCategories: ['management', 'staff', 'service', 'partner'], contactName: '食材供應商', chatLine: '「呢批報價唔好寫太高，尾數我另外同你計。」', chatReply: '「收到，聽日電話再傾。」', admitCantonese: '「我係賺咗少少回扣……但犯法還犯法，我冇可能殺人！」' },
      { short: '打算離職自立門戶', docTitle: '租鋪查詢電郵草稿', docSubtitle: '電腦草稿匣 · 電子備份', docDescription: '草稿提及正在物色鄰區舖位準備開新店。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['management', 'staff', 'service', 'partner'], metaFields: [{ label: '主旨', value: '舖位租約詳情' }], admitCantonese: '「我係想自己開鋪，但根本唔需要搞出人命先走到！」' },
    ],
  },

  studio: {
    id: 'studio',
    name: '錄音工作室',
    sceneImage: ASSETS.sceneStudio,
    secondarySceneImage: ASSETS.sceneStudioSecondary,
    areaLabel: '成間工作室',
    orgLabel: '工作室',
    venues: ['觀塘獨立音樂公司', '中環午夜製作中心', '灣仔星聲音樂總部'],
    victimRoles: ['唱片監製', '公司創辦人', '金牌經理人'],
    crimeZone: '錄音控制室',
    alibiZones: ['剪接小室', '唱片庫', '茶水接待處'],
    secondaryZone: '藝人休息廊',
    recordUnitNames: ['隔音門禁鎖', '錄音室感應器', '簽到終端機'],
    cardLabel: '工作室門卡',
    weapons: ['金屬音樂獎座', '厚重水晶擺設', '實心音箱壓石', '銅製麥克風底座', '折疊線材剝皮刀', '金屬剪線鉗', 'XLR 音訊連接線', '結他尼龍背帶'],
    roles: makeRoles([
      ['混音工程師', '技術人員', 'staff', '利益', ['主打歌版稅署名爭議激烈', '加班費與分紅遭長期拖欠'], 'knit', '#2C3A42', '#567B8A', 0.4],
      ['簽約歌手', '旗下藝人', 'partner', '報復', ['雪藏合約導致三年無法發片', '私密醜聞被威脅公開'], 'coat', '#362D31', '#8B685C', 0.2],
      ['版權經理', '管理層', 'management', '金錢', ['擅自轉讓母帶授權差價曝光', '私人投資失利急需套現'], 'suit', '#253142', '#7A2E30', 0.65],
      ['助理監製', '直屬下屬', 'staff', '秘密', ['私下備份未公開 demo 流出', '偽造試音評估紀錄'], 'blazer', '#2B3038', '#9C7C46', 0.35],
      ['樂手領隊', '合作夥伴', 'partner', '金錢', ['巡演酬勞被大幅扣起', '墊支器材費用久未報銷'], 'trench', '#312E2C', '#753333', 0.25],
      ['宣傳主管', '部門主管', 'management', '利益', ['推廣預算全數轉予新人', '面臨部門裁撤風險'], 'blazer', '#2D343E', '#698399', 0.5],
    ]),
    hotspots: makeStandardHotspots(
      'stu',
      [
        ['window', '錄音隔音玻璃', 33, 34, [], '隔音玻璃完好無損，可見對面昏暗錄音間。'],
        ['console', '大型調音控台', 38, 66, ['weapon'], '控台旁側擺放著一件沉重金屬獎座與器材。'],
        ['door', '隔音門密碼鎖', 87, 40, ['device_chip'], '隔音門電子鎖面板運作正常，邊框有細小擦痕。'],
        ['speaker', '監聽音箱座旁', 13, 50, ['weapon'], '音箱腳架旁放著一件未收妥的厚重物件。'],
        ['rack', '器材機架', 62, 56, [], '線材整齊插著，燈號運作正常。'],
        ['chair', '皮製工作椅', 66, 78, [], '椅墊未見破損或異常污漬。'],
      ],
      [
        ['sofa', '復古真皮沙發', 26, 68, ['paper_doc', 'receipt'], '沙發縫隙夾著一份摺疊合約草稿。'],
        ['table', '茶几與煙灰缸', 39, 82, ['weapon', 'digital_item', 'receipt'], '低矮茶几中央放著玻璃煙灰缸與杯墊。'],
        ['shelf', '黑膠唱片架', 24, 36, ['paper_doc'], '唱片封套之間夾著摺疊便條。'],
        ['pc', '列印與印表機角', 73, 58, ['digital_item'], '印表機旁放置一部休眠終端，機身微溫。'],
        ['bin', '小冰箱旁廢紙簍', 88, 80, ['paper_doc', 'receipt'], '小冰箱旁放置一個廢紙簍，內有日常雜物。'],
        ['corridor', '走廊盡頭門', 57, 46, [], '走廊盡頭逃生門未接電子讀卡系統。'],
      ]
    ),
    noiseItems: [
      { title: '器材線材收據', subtitle: '旺角音訊店', description: '購買兩條 XLR 音訊連接線的小票。', merchant: '聲域器材', item: '音訊線 x2', location: '旺角音訊店' },
      { title: '宵夜外賣小票', subtitle: '茶餐廳', description: '乾炒牛河及凍檸茶外賣單。', merchant: '樂記冰室', item: '乾炒牛河', location: '茶餐廳' },
      { title: '便利店購物單', subtitle: '工廈樓下', description: '能量飲品與電池購買小票。', merchant: '便利站', item: '飲品、電池', location: '工廈樓下' },
      { title: '泊車電子收據', subtitle: '工廈停車場', description: '晚間四小時泊車紀錄。', merchant: '工廈管理處', item: '泊車 4 小時', location: '工廈停車場' },
      { title: '影印歌詞單據', subtitle: '快印店', description: '彩印演示冊 10 份收據。', merchant: '快印中心', item: '演示冊 10 份', location: '快印中心' },
    ],
    redHerrings: [
      { short: '私下與競爭廠牌洽談解約', docTitle: '解約諮詢電郵草稿', docSubtitle: '電腦草稿匣 · 電子備份', docDescription: '草稿詢問律師如何提前終止獨家合約。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['management', 'staff', 'partner'], metaFields: [{ label: '主旨', value: '合約違約金查詢' }], admitCantonese: '「係呀我係想離開呢度轉去第二間，但絕對冇殺過監製！」' },
      { short: '偷偷外流一段 Demo 給朋友', docTitle: '即時通訊傳檔紀錄', docSubtitle: '手機對話 · 私人備份', docDescription: '短訊顯示曾將未混音樣本發給外部朋友試聽。', placementCategory: 'digital_item', displayKind: 'chat', allowedRoleCategories: ['management', 'staff', 'partner'], contactName: '舊拍檔', chatLine: '「段 demo 你聽完即刻 del 咗佢，千祈唔好傳開！」', chatReply: '「放心，收到了。」', admitCantonese: '「我係唔應該私底下俾人聽 demo，但呢啲頂多賠錢啫，點會殺人！」' },
      { short: '遺失借出的器材配件', docTitle: '器材盤點缺件備忘', docSubtitle: '手寫便條 · 雜項紀錄', docDescription: '紀錄顯示一隻高價耳機不見蹤影。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'equipment_stock', allowedRoleCategories: ['management', 'staff', 'service', 'partner'], metaFields: [{ label: '備註', value: '待補購歸還' }], admitCantonese: '「隻耳機係我唔小心整唔見，驚俾人鬧先冇出聲！」' },
    ],
  },

  yacht: {
    id: 'yacht',
    name: '豪華遊艇',
    sceneImage: ASSETS.sceneYacht,
    secondarySceneImage: ASSETS.sceneYachtSecondary,
    areaLabel: '成隻船',
    orgLabel: '船上',
    venues: ['白沙灣泊位「海月號」', '香港仔遊艇會「星辰號」', '深灣私人遊艇'],
    victimRoles: ['遊艇船主', '船務合夥人', '投資富商'],
    crimeZone: '主船艙',
    alibiZones: ['下層輪機室', '駕駛橋樓', '碼頭閘口'],
    secondaryZone: '甲板休憩與茶水艙',
    recordUnitNames: ['船艙電子門鎖', '泊位感應閘', '登船打卡機'],
    cardLabel: '船員電子卡',
    weapons: ['重型黃銅羅盤', '厚底威士忌酒瓶', '實木船舵把手', '銅製船燈底座', '不鏽鋼魚線刀', '多功能折疊刀', '尼龍繫船纜繩', '救生圈粗麻索'],
    roles: makeRoles([
      ['船長', '受僱管理', 'management', '秘密', ['曾擅自改變航線運送私貨', '航海日誌存在偽造紀錄'], 'uniform', '#1E2A36', '#B89B5E', 0.2],
      ['商業合夥人', '投資拍檔', 'partner', '利益', ['海外資產轉移談判破裂', '面臨股權清盤威脅'], 'suit', '#253142', '#7A2E30', 0.5],
      ['私人助理', '貼身下屬', 'staff', '金錢', ['投資虧損向船主借貸遭拒', '代管現金出現短缺'], 'blazer', '#2B3038', '#9C7C46', 0.4],
      ['前伴侶', '私人關係', 'personal', '情感', ['分手協議突然被撤回', '分手財產安排與登船約談事宜反覆爭執，始終未能達成共識'], 'coat', '#362D31', '#9C706B', 0.25],
      ['輪機技師', '合約職員', 'service', '報復', ['維修失誤責任全被推卸', '工傷賠償遲遲未獲處理'], 'knit', '#2C3A42', '#567B8A', 0.3],
      ['遊艇經紀', '外部合作', 'partner', '金錢', ['高額傭金拖欠半年', '買賣合約條款遭單方面修改'], 'trench', '#312E2C', '#753333', 0.55],
    ]),
    hotspots: makeStandardHotspots(
      'yac',
      [
        ['porthole', '圓弧舷窗玻璃', 9, 40, [], '圓形舷窗緊鎖，玻璃完好，排除由海面潛入。'],
        ['table', '胡桃木矮几', 29, 78, ['weapon'], '胡桃木矮几放有空威士忌杯與玻璃杯墊。'],
        ['door', '船艙電子門鎖', 84, 44, ['device_chip'], '電子門鎖指示燈正常，螺絲位置略見新刮痕。'],
        ['bed', '雙人床鋪側緣', 84, 76, ['weapon'], '床鋪邊緣放置一件異常物件。'],
        ['panel', '牆面控制開關板', 87, 60, [], '燈光與冷氣開關正常，未見損壞。'],
        ['ceiling', '艙內書桌抽屜', 60, 56, [], '胡桃木書桌抽屜緊閉，無撬動痕跡。'],
      ],
      [
        ['sofa', '甲板白色沙發', 20, 72, ['paper_doc', 'receipt'], '抱枕旁滑落數張摺疊紙張。'],
        ['bar', '吧檯咖啡機與水槽', 64, 54, ['weapon', 'digital_item', 'receipt'], '吧檯上擺著不鏽鋼咖啡機，水槽邊仍有少許水漬。'],
        ['locker', '船艙木框玻璃門', 83, 52, ['paper_doc', 'receipt'], '門框側縫夾著一份手寫備忘。'],
        ['galley', '上部柚木吊櫃', 64, 32, ['digital_item'], '上部柚木吊櫃門半掩，內層空間略顯凌亂。'],
        ['bin', '甲板柚木茶几', 38, 82, ['paper_doc', 'receipt', 'weapon'], '甲板柚木茶几桌面乾爽，下層格略顯凌亂。'],
        ['rail', '雨夜船舷欄杆', 38, 48, [], '欄杆外雨勢持續，未見異常攀爬痕跡。'],
      ]
    ),
    noiseItems: [
      { title: '碼頭燃油簽收單', subtitle: '補給站', description: '傍晚例行柴油補給收據。', merchant: '海灣油站', item: '船用燃油', location: '補給站' },
      { title: '冰塊與飲料單', subtitle: '會所超市', description: '購買冰塊與梳打水的小票。', merchant: '碼頭便利店', item: '冰塊、梳打水', location: '會所超市' },
      { title: '的士電子收據', subtitle: '遊艇會閘口', description: '晚間抵達遊艇會的車資單據。', merchant: '市區的士', item: '車資 HK$94', location: '遊艇會閘口' },
      { title: '繩纜五金收據', subtitle: '船具店', description: '購買備用尼龍繩的收據。', merchant: '港航五金', item: '船用繩纜', location: '船具店' },
      { title: '咖啡廳外賣單', subtitle: '會所大堂', description: '購買兩杯美式咖啡的收據。', merchant: '海景咖啡', item: '美式咖啡 x2', location: '會所大堂' },
    ],
    redHerrings: [
      { short: '私下將船泊去離島約會', docTitle: '私人航程備忘', docSubtitle: '手機備忘 · 電子紀錄', docDescription: '記載私下借用遊艇接待私人朋友的安排。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['management', 'staff', 'service'], metaFields: [{ label: '備註', value: '勿記錄入正式日誌' }], admitCantonese: '「我係偷偷開過架船去兜風，怕俾船主鬧先唔敢認！」' },
      { short: '欠債急放名貴手錶', docTitle: '二手交易私訊', docSubtitle: '買賣平台 · 私訊對話', docDescription: '急於以低價出手一隻私人手錶周轉。', placementCategory: 'digital_item', displayKind: 'chat', allowedRoleCategories: ['management', 'staff', 'service', 'partner', 'personal', 'visitor'], contactName: '錶行買家', chatLine: '「急用錢，聽日碼頭門口交收得唔得？」', chatReply: '「可以，帶齊單據。」', admitCantonese: '「係呀我爭人錢要急賣隻錶，但關命案咩事！」' },
      { short: '私自飲用船艙名酒', docTitle: '酒品短缺清單', docSubtitle: '手寫便條 · 雜項紀錄', docDescription: '紀錄顯示吧櫃少了一瓶高價干邑。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'wine_stock', allowedRoleCategories: ['management', 'staff', 'service'], metaFields: [{ label: '狀態', value: '未登記開瓶' }], admitCantonese: '「我係偷飲咗少少酒啫，冇膽量殺人呀！」' },
    ],
  },

  watchmaker: {
    id: 'watchmaker',
    name: '鐘錶珠寶鑑定室',
    sceneImage: ASSETS.sceneWatchmaker,
    secondarySceneImage: ASSETS.sceneWatchmakerSecondary,
    areaLabel: '成間錶行',
    orgLabel: '錶行',
    venues: ['中環名錶中心', '尖沙咀私人珠寶行', '上環百年鐘錶行'],
    victimRoles: ['首席鑑定師', '珠寶行東主', '拍賣顧問'],
    crimeZone: '鑑定密室',
    alibiZones: ['金庫前廳', '接待區', '維修工坊'],
    secondaryZone: '前廳與交收櫃檯',
    recordUnitNames: ['密室門禁讀卡機', '金庫感應面板', '考勤打卡終端'],
    cardLabel: '員工門禁卡',
    weapons: ['重型黃銅放大鏡座', '水晶評測獎座', '實心大理石壓石', '金屬錶架底座', '不鏽鋼開蓋撬刀', '精密斜口剪', '保險櫃束線帶', '絲絨袋抽繩'],
    roles: makeRoles([
      ['高級鑑定師', '直屬下屬', 'staff', '秘密', ['曾發出虛假真品鑑定書', '私下調換送檢零件'], 'labcoat', '#323A42', '#9C7C46', 0.75],
      ['維修師傅', '技術骨幹', 'staff', '報復', ['功勞被佔且遭減薪警告', '被誣指遺失古董錶芯'], 'knit', '#2C3A42', '#567B8A', 0.65],
      ['店舖經理', '營運管理', 'management', '金錢', ['店內帳目短缺面臨核數', '外圍欠債急需還款'], 'suit', '#253142', '#7A2E30', 0.4],
      ['私人買家', '長期熟客', 'visitor', '利益', ['高價購入疑似贗品求退費遭拒', '轉售合約糾紛激烈'], 'trench', '#312E2C', '#753333', 0.45],
      ['保安領班', '合約職員', 'service', '金錢', ['曾被質疑私下關閉鏡頭', '欠下私人借貸'], 'uniform', '#202E3D', '#B89B5E', 0.15],
      ['合夥股東', '資金拍檔', 'partner', '利益', ['分店擴張分歧嚴重', '擬撤資收回股權'], 'blazer', '#2B3038', '#8B685C', 0.5],
    ]),
    hotspots: makeStandardHotspots(
      'wat',
      [
        ['clock', '古董掛牆擺鐘', 69, 22, [], '時鐘運行正常，指針與標準時間吻合。'],
        ['desk', '絲絨鑑定木桌', 48, 72, ['weapon'], '綠燈照耀著桌面，放有多件金屬鑑定擺設。'],
        ['door', '強化門電子鎖', 87, 52, ['device_chip'], '門禁面板完好，側面螺絲略見新鮮擦痕。'],
        ['safe', '角落復古保險箱', 50, 48, [], '保險箱門緊鎖，無撬動或暴力痕跡。'],
        ['display', '玻璃飾品展示櫃', 28, 28, ['weapon'], '玻璃櫃內陳列顯微鏡與鐘罩，層板放有一件沉重座架。'],
        ['lamp', '綠色銀行檯燈', 25, 54, [], '黃銅燈座穩固，未見異常跡象。'],
      ],
      [
        ['counter', '大理石接待檯', 24, 52, ['digital_item', 'receipt'], '大理石接待檯表面光潔，邊角放著黑色筆筒與立牌。'],
        ['chair', '絲絨賓客椅', 16, 78, ['paper_doc', 'receipt'], '椅側滑落數張摺疊紙張。'],
        ['filecab', '高身深木文件櫃', 48, 54, ['weapon', 'paper_doc'], '櫃頂及抽屜露出一份備忘草稿。'],
        ['umbrella', '入口黃銅傘架', 69, 72, ['receipt', 'paper_doc'], '傘架旁地面遺留一張潮濕小票。'],
        ['bin', '櫃旁黑色廢紙簍', 56, 69, ['paper_doc', 'receipt'], '廢紙簍壓著揉皺的清單。'],
        ['entrance', '臨街玻璃大門', 84, 48, [], '大門由內反鎖，無外力破壞。'],
      ]
    ),
    noiseItems: [
      { title: '抹錶布批發單', subtitle: '前廳收發處', description: '購買絨布及手套的單據。', merchant: '精密用品社', item: '絨布、手套', location: '前廳收發處' },
      { title: '咖啡店外賣小票', subtitle: '地面轉角', description: '兩杯熱茶外賣收據。', merchant: '皇室茶廊', item: '伯爵茶 x2', location: '地面轉角' },
      { title: '快遞簽收聯', subtitle: '接待櫃檯', description: '一般印刷目錄的送貨簽收單。', merchant: '順達速運', item: '拍賣目錄', location: '接待櫃檯' },
      { title: '泊車繳費單', subtitle: '地庫 B2', description: '晚間時租泊車小票。', merchant: '商業大廈', item: '泊車 2 小時', location: '地庫 B2' },
      { title: '五金螺絲小票', subtitle: '維修工坊', description: '購買微型螺絲批套裝的收據。', merchant: '精工五金', item: '螺絲批組', location: '維修工坊' },
    ],
    redHerrings: [
      { short: '私下接單幫熟客洗錶', docTitle: '私單收費便條', docSubtitle: '手寫紀錄 · 未入公帳', docDescription: '記載替熟客保養名錶並直接收取現金。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'cash_ledger', allowedRoleCategories: ['management', 'staff'], metaFields: [{ label: '備註', value: '私人現金收費' }], admitCantonese: '「我係偷接咗單私房保養賺少少外快，但唔會殺人呀！」' },
      { short: '打算跳槽到對手拍賣行', docTitle: '離職諮詢電郵草稿', docSubtitle: '電腦草稿匣 · 電子備份', docDescription: '與拍賣行討論轉職年薪的未發送回覆。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['management', 'staff'], metaFields: [{ label: '主旨', value: '鑑定顧問聘約' }], admitCantonese: '「係呀我想過檔，但點會因為咁搞出人命！」' },
      { short: '遺失普通錶盒證明卡', docTitle: '遺失配件備忘', docSubtitle: '前廳紀錄 · 紙本便條', docDescription: '記載交收期間遺失一張空白保固卡。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'equipment_stock', allowedRoleCategories: ['management', 'staff', 'service'], metaFields: [{ label: '狀態', value: '補辦中' }], admitCantonese: '「張空白卡係我唔見咗驚俾上面追究，唔關命案事！」' },
    ],
  },

  theater: {
    id: 'theater',
    name: '小劇場後台',
    sceneImage: ASSETS.sceneTheater,
    secondarySceneImage: ASSETS.sceneTheaterSecondary,
    areaLabel: '成個後台',
    orgLabel: '劇團',
    venues: ['灣仔小劇場', '上環藝術劇團', '尖沙咀黑盒劇場'],
    victimRoles: ['劇團導演', '當紅主演', '藝術總監'],
    crimeZone: '主角化妝間',
    alibiZones: ['燈控室', '道具庫', '售票處'],
    secondaryZone: '後台走廊與燈控角',
    recordUnitNames: ['後台門禁面板', '化妝室密碼鎖', '簽到打卡機'],
    cardLabel: '劇團工作證',
    weapons: ['金屬舞台道具座', '厚重玻璃香水瓶', '實心鑄鐵燈架座', '重型獎盃', '裁縫金屬長剪', '道具仿製短劍', '舞台幕簾拉繩', '燈具電源粗纜'],
    roles: makeRoles([
      ['副導演', '多年拍檔', 'partner', '利益', ['劇本署名權遭獨佔', '新季製作主導權被奪'], 'blazer', '#2B3038', '#9C7C46', 0.4],
      ['候補演員', '後輩同事', 'staff', '報復', ['試鏡機會被刻意壓下', '排練期間遭當眾羞辱'], 'coat', '#362D31', '#8B685C', 0.2],
      ['燈光指導', '技術骨幹', 'staff', '金錢', ['設備採購回扣遭查問', '薪資拖欠數月未發'], 'knit', '#2C3A42', '#567B8A', 0.3],
      ['服裝師', '部門職員', 'staff', '秘密', ['曾遺失借來之古董戲服', '私下轉售道具被撞破'], 'trench', '#312E2C', '#753333', 0.35],
      ['劇團經理', '行政管理', 'management', '金錢', ['票房帳目出現嚴重缺口', '贊助商擬追究違約'], 'suit', '#253142', '#7A2E30', 0.55],
      ['駐團編劇', '創作夥伴', 'partner', '情感', ['私下戀情決裂後遭排擠', '私人情感關係曝光後引發劇烈情感糾葛與排斥'], 'blazer', '#2D343E', '#9C706B', 0.5],
    ]),
    hotspots: makeStandardHotspots(
      'the',
      [
        ['mirror', '化妝鏡燈座', 57, 34, [], '燈泡微溫正常運作，鏡面完好無裂。'],
        ['counter', '化妝長檯面', 56, 60, ['weapon'], '化妝長檯擺滿燈泡鏡與整齊梳妝用品。'],
        ['door', '後台密碼鎖', 77, 47, ['device_chip'], '門鎖面板表面無異樣，側緣有輕微擦痕。'],
        ['rack', '戲服掛架與道具箱', 16, 54, ['weapon'], '戲服與木箱陰影處隱藏著沉重舞台道具。'],
        ['chair', '酒紅絲絨座椅', 40, 72, [], '椅墊平整，未見明顯拉扯跡象。'],
        ['vent', '左上通風百葉口', 29, 10, [], '百葉柵欄穩固，無人為拆動痕跡。'],
      ],
      [
        ['desk', '燈控混音作業桌', 72, 62, ['weapon', 'digital_item', 'paper_doc'], '桌面擺著混音器與一卷黑色絕緣膠帶。'],
        ['locker', '鐵製狹長儲物櫃', 16, 46, ['paper_doc', 'receipt'], '櫃門半掩，夾著數張備忘紙。'],
        ['cable', '桌下線材膠箱', 84, 84, ['receipt', 'paper_doc'], '桌下線材膠箱蓋子微微掀開，箱內纏著多捆電線。'],
        ['clip', '壁掛排期記錄板', 82, 56, ['digital_item'], '壁掛排期板下方設有小型置物架。'],
        ['bin', '牆掛後備線纜', 89, 30, ['paper_doc', 'receipt'], '後備線纜整齊掛於牆鉤上，未見異常翻動。'],
        ['exit', '走廊盡頭逃生門', 34, 46, [], '此門通往劇場外側逃生梯，門檻乾爽，並非連接後勤區域與主角化妝間的後勤服務通道消防門。'],
      ]
    ),
    noiseItems: [
      { title: '舞台膠帶收據', subtitle: '器材店', description: '購買兩捲黑色舞台膠帶的收據。', merchant: '演藝補給', item: '舞台膠帶 x2', location: '器材店' },
      { title: '便利店飲品單', subtitle: '劇場對面', description: '購買潤喉糖與溫水的小票。', merchant: '街角便利店', item: '潤喉糖、水', location: '劇場對面' },
      { title: '外賣飯盒單據', subtitle: '後台休息處', description: '排練期間購買三盒便當的小票。', merchant: '好味燒臘', item: '飯盒 x3', location: '後台休息處' },
      { title: '乾洗戲服票', subtitle: '洗衣鋪', description: '演出服裝例行送洗回單。', merchant: '潔淨乾洗', item: '戲服兩套', location: '洗衣鋪' },
      { title: '的士車資收據', subtitle: '劇場側門', description: '晚間抵達後台的市區的士單。', merchant: '市區的士', item: '車資 HK$58', location: '劇場側門' },
    ],
    redHerrings: [
      { short: '私下與競爭劇團試鏡', docTitle: '試鏡通知電郵草稿', docSubtitle: '電腦草稿匣 · 電子備份', docDescription: '準備瞞著導演參加外部試鏡的電郵回覆。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['staff', 'partner'], metaFields: [{ label: '主旨', value: '下週秘密試鏡確認' }], admitCantonese: '「我係偷偷報咗第二間劇團試鏡，但點會因此殺人！」' },
      { short: '弄丟舞台小道具', docTitle: '道具缺件備忘', docSubtitle: '手寫便條 · 雜項紀錄', docDescription: '紀錄顯示少了一枚一般舞台仿製道具。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'equipment_stock', allowedRoleCategories: ['management', 'staff', 'service', 'partner'], metaFields: [{ label: '狀態', value: '自行補購中' }], admitCantonese: '「件道具係我唔見咗，驚俾導演鬧先冇聲張！」' },
      { short: '私下聯絡黃牛售出公關票', docTitle: '私人轉讓簡訊', docSubtitle: '手機通訊 · 私人對話', docDescription: '短訊提及私下轉讓兩張內部贈票收取現金。', placementCategory: 'digital_item', displayKind: 'chat', allowedRoleCategories: ['management', 'staff', 'service', 'partner'], contactName: '票務聯絡人', chatLine: '「兩張前排票陣間交收，千祈唔好畀劇團知。」', chatReply: '「收到，唔會講。」', admitCantonese: '「我係貪小便宜賣咗兩張贈票……但絕對冇害過導演！」' },
    ],
  },

  startup: {
    id: 'startup',
    name: '深夜科創空間',
    sceneImage: ASSETS.sceneStartup,
    secondarySceneImage: ASSETS.sceneStartupSecondary,
    areaLabel: '成層樓',
    orgLabel: '公司',
    venues: ['數碼港科創中心 14 樓', '鰂魚涌海濱創科基地', '科學園研發總部'],
    victimRoles: ['技術總監 CTO', '聯合創辦人', '產品總裁'],
    crimeZone: '創辦人玻璃房',
    alibiZones: ['伺服器區', '會議室 C', '前台區'],
    secondaryZone: '茶水與列印角',
    recordUnitNames: ['NFC 智慧門鎖', '區門感應終端', '員工打卡機'],
    cardLabel: 'NFC 員工卡',
    weapons: ['實心鋁製雕塑', '厚身水晶獎座', '大理石底座', '重型金屬顯示架', '精密拆機美工刀', '鋁合金裁紙器', '粗網線 CAT-6', '筆電電源充電器線'],
    roles: makeRoles([
      ['聯合創辦人', '股權拍檔', 'partner', '利益', ['新一輪融資稀釋股權嚴重', '產品主導權之爭破裂'], 'suit', '#253142', '#567B8A', 0.45],
      ['首席工程師', '技術骨幹', 'staff', '秘密', ['核心演算法抄襲風險將曝光', '私下複製資料庫備份'], 'knit', '#2C3A42', '#698399', 0.65],
      ['營運總監', '管理拍檔', 'management', '金錢', ['雲端服務採購虧空遭審計', '私人期權變現受阻'], 'blazer', '#2B3038', '#9C7C46', 0.35],
      ['產品設計師', '核心成員', 'staff', '報復', ['原創方案被強行推翻', '承諾之獎金取消'], 'coat', '#362D31', '#8B685C', 0.25],
      ['增長經理', '部門主管', 'management', '金錢', ['推廣數據造假面臨內部調查', '急需週轉還債'], 'trench', '#312E2C', '#7A2E30', 0.4],
      ['投資代表', '董事顧問', 'partner', '利益', ['業績未達標擬撤換管理層', '收購議案遭死者否決'], 'suit', '#222E3C', '#753333', 0.55],
    ]),
    hotspots: makeStandardHotspots(
      'sta',
      [
        ['window', '落地雨窗與海景', 16, 34, [], '高層玻璃完好，排除由外部強行闖入。'],
        ['desk', '極簡深色辦公桌', 61, 65, ['weapon'], '書桌放著雙螢幕與一件沉重鋁製雕塑。'],
        ['door', 'NFC 門禁讀卡機', 77, 46, ['device_chip'], '智慧門鎖面板燈號穩定，側面有細微撬痕。'],
        ['chair', '人體工學網椅', 33, 74, ['weapon'], '椅腳旁放有一件重物。'],
        ['monitor', '雙螢幕顯示器', 49, 56, [], '螢幕已自動鎖定，未見異常警告畫面。'],
        ['plant', '磨砂玻璃隔間', 70, 66, [], '隔間玻璃完好無損，可視外區未見異常活動。'],
      ],
      [
        ['counter', '濃縮咖啡吧檯', 26, 50, ['weapon', 'receipt', 'paper_doc'], '吧檯擺著咖啡機與兩個空玻璃杯。'],
        ['stool', '高腳吧檯與筆電', 12, 62, ['digital_item'], '一台手提電腦置於吧檯上，仍保持低功耗休眠。'],
        ['shelf', '文件盒與檔案架', 65, 38, ['paper_doc'], '資料夾縫隙露出一份對折紙本。'],
        ['printer', '共享大型影印機', 58, 64, ['digital_item', 'paper_doc'], '出紙槽留有幾張未取走的列印紀錄。'],
        ['bin', '三色分類回收桶', 24, 84, ['paper_doc', 'receipt'], '分類桶蓋半開，內裡疊放少量廢紙。'],
        ['stair', '盡頭玻璃逃生門', 86, 46, [], '逃生門未接電子讀卡系統，門檻乾爽。'],
      ]
    ),
    noiseItems: [
      { title: '咖啡豆訂購單', subtitle: '茶水間', description: '月度咖啡豆補給簽收小票。', merchant: '精品烘焙社', item: '咖啡豆 1kg', location: '茶水間' },
      { title: '外賣沙律小票', subtitle: '接待檯', description: '晚間輕食外賣收據。', merchant: '綠意輕食', item: '雞胸沙律', location: '接待檯' },
      { title: '的士電子收據', subtitle: '大廈正門', description: '深夜抵達園區的車資紀錄。', merchant: '市區的士', item: '車資 HK$76', location: '大廈正門' },
      { title: '轉接頭網購單', subtitle: '收發角', description: '購買 USB-C 轉接器的簽收聯。', merchant: '數碼配件店', item: '轉接器 x1', location: '收發角' },
      { title: '停車繳費小票', subtitle: '地庫 B1', description: '晚間四小時泊車紀錄。', merchant: '園區停車場', item: '泊車 4 小時', location: '地庫 B1' },
    ],
    redHerrings: [
      { short: '私下與競爭對手面試', docTitle: '面試確認電郵草稿', docSubtitle: '電腦草稿匣 · 電子備份', docDescription: '回覆另一間科創公司面試邀請的草稿。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['management', 'staff'], metaFields: [{ label: '主旨', value: '下週技術面試時間' }], admitCantonese: '「我係偷偷搵緊第二份工，但點會搞出人命！」' },
      { short: '上班期間偷炒加密貨幣虧損', docTitle: '交易提醒簡訊', docSubtitle: '手機對話 · 私人備份', docDescription: '提醒保證金不足的私人交易通知。', placementCategory: 'digital_item', displayKind: 'chat', allowedRoleCategories: ['management', 'staff', 'service', 'partner'], contactName: '交易朋友', chatLine: '「我唔敢睇戶口，今晚跌到肉赤，唔好再講喇。」', chatReply: '「頂住，聽日再睇。」', admitCantonese: '「輸咗少少錢係肉赤，但我絕對冇殺佢！」' },
      { short: '誤刪測試機設定紀錄', docTitle: '還原進度便條', docSubtitle: '手寫紀錄 · 雜項備忘', docDescription: '記載不小心刪除一份無關緊要的測試設定。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'system_reset', allowedRoleCategories: ['management', 'staff'], metaFields: [{ label: '狀態', value: '手動重設中' }], admitCantonese: '「我係整錯少少測試檔怕俾人鬧先靜雞雞整返！」' },
    ],
  },

  photo: {
    id: 'photo',
    name: '攝影工作室',
    sceneImage: ASSETS.scenePhoto,
    secondarySceneImage: ASSETS.scenePhotoSecondary,
    areaLabel: '成間影樓',
    orgLabel: '影樓',
    venues: ['觀塘工業大廈 9 樓', '火炭藝術村攝影棚', '新蒲崗商業攝影棚'],
    victimRoles: ['首席攝影師', '雜誌視覺總監', '工作室主理人'],
    crimeZone: '影樓主廳',
    alibiZones: ['修圖室', '器材庫', '貨運電梯口'],
    secondaryZone: '暗房通道與儲物間',
    recordUnitNames: ['影樓電子門鎖', '暗房感應器', '影樓打卡終端'],
    cardLabel: '工作室門卡',
    weapons: ['重型黃銅鏡頭座', '金屬燈架壓鐵', '厚重水晶獎座', '實心鋁製器材箱', '相紙裁切刀片', '金屬修邊長剪', '相機粗織背帶', '影棚燈具電源線'],
    roles: makeRoles([
      ['駐場修圖師', '技術人員', 'staff', '秘密', ['曾替死者修改爭議照片時間', '私下保留未公開原檔'], 'knit', '#2C3A42', '#567B8A', 0.6],
      ['攝影助理', '直屬下屬', 'staff', '報復', ['署名權被剝奪且超時無補薪', '遭指責弄壞高價鏡頭'], 'coat', '#362D31', '#8B685C', 0.25],
      ['造型總監', '合作夥伴', 'partner', '利益', ['品牌贊助合約分成不均', '客戶被私下撬走'], 'blazer', '#2B3038', '#9C7C46', 0.35],
      ['模特兒經理人', '外部合作', 'partner', '秘密', ['威脅公開未授權私密相片', '違約賠償談判破裂'], 'suit', '#253142', '#7A2E30', 0.45],
      ['器材出租商', '供應商', 'partner', '金錢', ['影樓拖欠高價器材租金半年', '索償無果起爭執'], 'trench', '#312E2C', '#753333', 0.3],
      ['合夥策展人', '資金拍檔', 'partner', '利益', ['影集版權收益分配破裂', '擬拆夥收回投資'], 'blazer', '#2D343E', '#698399', 0.5],
    ]),
    hotspots: makeStandardHotspots(
      'pho',
      [
        ['backdrop', '黑色無縫背景紙牆', 47, 38, [], '背景紙完整垂落，未見撕裂痕跡。'],
        ['desk', '木質修圖工作桌', 86, 66, ['weapon'], '桌上擺著雙螢幕與一件沉重黃銅鏡頭座。'],
        ['door', '鐵門數字密碼鎖', 72, 40, ['device_chip'], '門鎖外殼完整，側面螺絲位似有新刮痕。'],
        ['case', '金屬器材防撞箱', 56, 62, ['weapon'], '器材箱半開，箱內與旁邊放置一件厚重物件。'],
        ['softbox', '柔光箱與三腳架', 22, 54, [], '燈架與攝影機三腳架穩固立著。'],
        ['floor', '鐵窗與舊暖氣片', 10, 52, [], '窗鎖由內扣實，暖氣片旁地面乾爽。'],
      ],
      [
        ['sink', '不鏽鋼沖洗長槽', 47, 60, ['weapon', 'paper_doc', 'receipt'], '槽邊堆著數份未整理沖洗紀錄與紙條。'],
        ['clips', '懸掛底片乾燥夾', 50, 24, ['digital_item'], '紅燈微映下夾繩旁放置一部紀錄裝置。'],
        ['filecab', '舊鐵皮抽屜櫃', 66, 54, ['paper_doc', 'receipt'], '抽屜夾縫露出一份對折草稿。'],
        ['boxes', '相紙與檔案紙箱', 64, 36, ['paper_doc', 'receipt'], '相紙與檔案紙箱疊放在角落，箱蓋稍有移位。'],
        ['bin', '槽旁黑色廢料桶', 62, 70, ['paper_doc', 'receipt'], '工作槽旁放置黑色廢料桶，內有一般包裝雜物。'],
        ['darkdoor', '紅光暗房半掩門', 18, 52, [], '門檻乾爽，未見破壞痕跡。'],
      ]
    ),
    noiseItems: [
      { title: '黑白底片購買單', subtitle: '旺角相材店', description: '購買 120 黑白底片五捲的小票。', merchant: '光影器材', item: '底片 x5', location: '旺角相材店' },
      { title: '藥水配送簽收單', subtitle: '收發處', description: '例行顯影藥水送貨單。', merchant: '沖印供應社', item: '顯影液一箱', location: '收發處' },
      { title: '外賣咖啡單據', subtitle: '工廈樓下', description: '購買兩杯凍美式的收據。', merchant: '角落咖啡', item: '凍美式 x2', location: '工廈樓下' },
      { title: '的士電子收據', subtitle: '正門', description: '晚間抵達工廈的車資單據。', merchant: '市區的士', item: '車資 HK$64', location: '正門' },
      { title: '快遞運費單', subtitle: '接待桌', description: '寄送樣片相冊的回執。', merchant: '快捷速運', item: '樣片冊', location: '接待桌' },
    ],
    redHerrings: [
      { short: '私下接拍商業快閃單', docTitle: '私單報價草稿', docSubtitle: '手機備忘 · 電子紀錄', docDescription: '記載私下使用影樓接拍私人客戶未報備。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['staff', 'partner'], metaFields: [{ label: '備註', value: '收工後私人使用' }], admitCantonese: '「我係偷用個場幫朋友影咗輯相，怕俾主理人鬧先隱瞞！」' },
      { short: '遺失一盒普通相紙', docTitle: '耗材缺貨備忘', docSubtitle: '手寫紀錄 · 雜項便條', docDescription: '記載庫存少了一盒常規相紙。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'equipment_stock', allowedRoleCategories: ['staff', 'service'], metaFields: [{ label: '狀態', value: '補貨中' }], admitCantonese: '「盒相紙係我唔小心受潮報廢咗，唔關命案事！」' },
      { short: '與客戶私下爭執退訂', docTitle: '私訊對話截圖', docSubtitle: '通訊軟體 · 私人對話', docDescription: '對話提及客戶要求退還小額訂金。', placementCategory: 'digital_item', displayKind: 'chat', allowedRoleCategories: ['management', 'staff', 'partner'], contactName: '預約客人', chatLine: '「陣間再傾退訂，唔好再喺群組問。」', chatReply: '「好，收工聯絡你。」', admitCantonese: '「係有單客想退訂鬧兩句，但完全冇殺意！」' },
    ],
  },

  spa: {
    id: 'spa',
    name: '私人水療會所',
    sceneImage: ASSETS.sceneSpa,
    secondarySceneImage: ASSETS.sceneSpaSecondary,
    areaLabel: '成間會所',
    orgLabel: '會所',
    venues: ['中環高層水療會所', '尖東精品養生館', '銅鑼灣私人水療會所'],
    victimRoles: ['會所創辦人', '主要股東', '營運董事'],
    crimeZone: 'VIP 按摩套房',
    alibiZones: ['藥草調配室', '前台區', '儲物通道'],
    secondaryZone: '更衣走廊與休息區',
    recordUnitNames: ['木門電子感應鎖', '區門打卡機', '更衣室感應面板'],
    cardLabel: '會員感應卡',
    weapons: ['重型陶瓷香薰座', '厚身玻璃水壺', '實心大理石鎮座', '銅製燈具底座', '草藥剪枝鐵剪', '玻璃破裂瓶頸', '麻質浴簾拉繩', '芳療儀器電源線'],
    roles: makeRoles([
      ['會所店長', '管理拍檔', 'management', '利益', ['分紅條款遭單方面修改', '新分店管理權落空'], 'blazer', '#2B3038', '#9C7C46', 0.3],
      ['首席理療師', '技術骨幹', 'staff', '報復', ['遭無理投訴扣減獎金', '客戶資料被強行轉移'], 'uniform', '#243440', '#8FB4C9', 0.15],
      ['財務顧問', '外部合夥', 'partner', '金錢', ['預付卡資金缺口面臨審查', '投資失利急需補洞'], 'suit', '#253142', '#7A2E30', 0.6],
      ['VIP 熟客', '長期會員', 'visitor', '秘密', ['私下借貸交易恐被公開', '會所私密記錄遭洩漏'], 'trench', '#312E2C', '#753333', 0.4],
      ['前台主管', '行政職員', 'staff', '金錢', ['現金帳目短缺遭追問', '外圍欠債纏身'], 'knit', '#2C3A42', '#567B8A', 0.25],
      ['精油供應商', '合作夥伴', 'partner', '利益', ['獨家供應合約即將終止', '貨款拖欠數月'], 'coat', '#362D31', '#8B685C', 0.45],
    ]),
    hotspots: makeStandardHotspots(
      'spa',
      [
        ['window', '薄紗落地窗台', 29, 38, [], '窗鎖由內扣實，玻璃完好無損。'],
        ['table', '胡桃木香薰邊桌', 18, 74, ['weapon'], '邊桌放置著陶瓷香薰座與玻璃水壺。'],
        ['door', '木門電子感應鎖', 89, 50, ['device_chip'], '感應門鎖外觀整齊，側面螺絲位似有新刮痕。'],
        ['bed', '理療按摩床', 58, 64, ['weapon'], '床側毛巾下方與床邊放著一件沉重器皿。'],
        ['wall', '石牆嵌入式燈槽', 54, 22, [], '照明微暖穩定，未見異常損壞。'],
        ['corner', '床下毛巾置物層', 78, 80, [], '毛巾整齊疊放，未見翻動跡象。'],
      ],
      [
        ['locker', '胡桃木感應儲物櫃', 20, 38, ['weapon', 'paper_doc', 'receipt'], '胡桃木儲物櫃門面微合，感應鎖指示燈暗下。'],
        ['vanity', '木質梳妝洗手台', 59, 58, ['digital_item'], '檯面遺留一部處於休眠的裝置。'],
        ['hamper', '編織毛巾回收籃', 42, 72, ['paper_doc', 'receipt'], '籃邊滑落一張揉皺小票。'],
        ['bench', '長木更衣長凳', 21, 82, ['digital_item', 'paper_doc'], '長木更衣凳表面微有壓痕，角落空間略顯雜亂。'],
        ['bin', '梳妝台下層格', 57, 78, ['paper_doc', 'receipt'], '梳妝台下層置物格積存少量雜物與舊紙屑。'],
        ['svc', '走廊盡頭職員門', 80, 46, [], '職員門無電子讀卡系統，門檻乾爽。'],
      ]
    ),
    noiseItems: [
      { title: '香薰精油收據', subtitle: '收發處', description: '月度薰衣草精油補貨收據。', merchant: '植萃芳療', item: '精油禮箱', location: '收發處' },
      { title: '毛巾清洗單', subtitle: '後勤角', description: '定期毛巾與浴袍送洗單據。', merchant: '柔潔洗滌', item: '毛巾一批', location: '後勤角' },
      { title: '便利店飲品小票', subtitle: '大廈樓下', description: '購買礦泉水與喉糖的小票。', merchant: '街角便利店', item: '礦泉水、喉糖', location: '大廈樓下' },
      { title: '泊車繳費單', subtitle: '地庫 B1', description: '晚間時租泊車收據。', merchant: '商業大廈', item: '泊車 3 小時', location: '地庫 B1' },
      { title: '花茶外賣單', subtitle: '茶水檯', description: '洋甘菊花茶外賣小票。', merchant: '養生茶廊', item: '花茶 x2', location: '茶水檯' },
    ],
    redHerrings: [
      { short: '私下轉售會員體驗券', docTitle: '私下轉讓簡訊', docSubtitle: '手機對話 · 私人備份', docDescription: '提及將內部免費體驗券低價賣給朋友。', placementCategory: 'digital_item', displayKind: 'chat', allowedRoleCategories: ['management', 'staff', 'service'], contactName: '買券朋友', chatLine: '「體驗券我留咗畀你，陣間收工交收，唔好同店長講。」', chatReply: '「收到，唔會講出去。」', admitCantonese: '「我係偷偷賣咗兩張體驗券……但絕對冇殺人！」' },
      { short: '計劃轉往對面新開會所', docTitle: '面試回覆電郵草稿', docSubtitle: '電腦草稿匣 · 電子備份', docDescription: '與同行商議轉職與客源安排的草稿。', placementCategory: 'digital_item', displayKind: 'email', allowedRoleCategories: ['management', 'staff', 'service'], metaFields: [{ label: '主旨', value: '下月入職確認' }], admitCantonese: '「係呀我想過檔，但根本唔需要害死佢！」' },
      { short: '弄破一套高價浴袍', docTitle: '損耗補購便條', docSubtitle: '手寫紀錄 · 雜項備忘', docDescription: '記載一套進口浴袍洗壞未報備。', placementCategory: 'paper_doc', displayKind: 'memo', ledgerKind: 'equipment_stock', allowedRoleCategories: ['staff', 'service'], metaFields: [{ label: '狀態', value: '待補購' }], admitCantonese: '「件浴袍係我洗爛咗驚俾人鬧先靜雞雞收起！」' },
    ],
  },
  };
}
