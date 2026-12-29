import {
  ActiveSession,
  CaseData,
  InterrogationTopic,
  QuestionCategory,
  SuspectPersonality,
  SuspectProfile,
} from '../types/game';
import { isDigitalLockDevice } from '../engine/accessDevice';

export const QUESTION_CATEGORY_META: {
  id: QuestionCategory;
  label: string;
  hint: string;
}[] = [
  { id: 'spacetime', label: '時空座標', hint: '鎖定案發時段位置、目擊與移動時間' },
  { id: 'physical', label: '行為與環境', hint: '檢驗現場感官細節、觸碰與隨身物品' },
  { id: 'cognition', label: '關係與認知', hint: '核查動機脈絡、人際關係與交叉說法（受信任度影響）' },
  { id: 'targeted', label: '針對性追問', hint: '隨對應物證或他人證言逐一解鎖' },
];

export interface ExpandedTopic extends InterrogationTopic {
  category: QuestionCategory;
  locked: boolean;
  lockedReason?: string;
}

function getPersonalityReply(
  personality: SuspectPersonality,
  map: Record<SuspectPersonality, string>
): string {
  return map[personality] ?? map.composed;
}

/**
 * Expands each suspect's base topics (alibi / relation / witness) into
 * personality-driven Cantonese questions, relationship-edge gossip gated by trust,
 * and STRICT per-suspect clue-gated targeted follow-up questions.
 * Never dumps raw written `motiveDetail` inside spoken Cantonese quotes.
 */
export function buildCategorizedTopics(
  caseData: CaseData,
  suspect: SuspectProfile,
  session: ActiveSession
): ExpandedTopic[] {
  const baseById = new Map(suspect.topics.map((t) => [t.id, t]));
  const asked = session.askedTopicsBySuspect[suspect.id] ?? [];
  const collected = new Set(session.collectedEvidenceIds);
  const analyzed = new Set(session.analyzedEvidenceIds);
  const comparisons = session.labComparisons ?? [];
  const trust = session.suspectTrust?.[suspect.id] ?? 55;
  const personality: SuspectPersonality = suspect.personality ?? 'composed';
  const sceneFacts = caseData.factSheet?.scene;
  const charFact = caseData.factSheet?.characters[suspect.id];
  const areaLabel = sceneFacts?.areaLabel ?? caseData.sceneAreaLabel ?? '呢一帶';
  const orgLabel = sceneFacts?.orgLabel ?? caseData.sceneOrgLabel ?? '呢度';
  const crimeZone = sceneFacts?.crimeZone ?? caseData.crimeZone;
  const alibiZone = sceneFacts?.alibiZone ?? caseData.alibiZone;
  const clockChipEv = caseData.evidence.find((item) => item.id === 'EV-CHIP');
  const clockChipHotspot = caseData.hotspots.find((hotspot) => hotspot.id === clockChipEv?.hotspotId);
  const usesLockWording = isDigitalLockDevice(
    clockChipHotspot?.label ?? sceneFacts?.recordUnitName ?? '',
    clockChipHotspot?.observation ?? ''
  );
  const roleCategory = charFact?.roleCategory ?? suspect.roleCategory;

  const alibiTopic = baseById.get('alibi');
  const relationTopic = baseById.get('relation');
  const witnessTopic = baseById.get('witness');

  // Check if THIS suspect has an outgoing relationship edge
  const outgoingEdge = (caseData.relationships ?? []).find((e) => e.fromId === suspect.id) ?? null;
  const targetOfEdge = outgoingEdge
    ? caseData.suspects.find((s) => s.id === outgoingEdge.toId) ?? null
    : null;

  // Fallback neighbor ONLY if case has no relationships array at all
  const suspectIdx = Math.max(0, caseData.suspects.findIndex((s) => s.id === suspect.id));
  const fallbackOther =
    caseData.suspects.length > 1
      ? caseData.suspects[(suspectIdx + 1) % caseData.suspects.length]
      : null;

  const gossipTarget = targetOfEdge ?? fallbackOther;

  // Per-suspect clue gating (fixes mind-reading bug!)
  const hasChipAnalyzed = analyzed.has('EV-CHIP');
  const hasAnyFingerprintMatchForSuspect = comparisons.some(
    (r) => r.personId === suspect.id && r.matchKind === 'fingerprint' && r.isMatch
  );
  const hasAnySuspectWeaponMatch = comparisons.some(
    (r) => r.evidenceId === 'EV-WEAPON' && r.personId === suspect.id && r.isMatch
  );

  // Motive doc specifically mentioning / supporting THIS suspect
  const hasSuspectMotiveDoc = caseData.evidence.some(
    (e) =>
      collected.has(e.id) &&
      e.sourceKind === 'hotspot' &&
      Array.isArray(e.supportsMotiveOf) &&
      e.supportsMotiveOf.includes(suspect.id)
  );

  // Did another suspect specifically reveal gossip pointing to THIS suspect (with sufficient trust)?
  const hasHeardThisSuspectDispute = (caseData.relationships ?? []).some((edge) => {
    if (edge.toId !== suspect.id) return false;
    const speakerAsked = session.askedTopicsBySuspect[edge.fromId] ?? [];
    const speakerTrust = session.suspectTrust?.[edge.fromId] ?? 55;
    return (
      (speakerAsked.includes(`cog_rel_${edge.toId}`) || speakerAsked.includes('cog_other')) &&
      speakerTrust >= edge.requiredTrust
    );
  });

  const hasAskedCognition = asked.includes('cog_theory');
  const hasAskedAlibi = asked.includes('alibi');

  const parseCaseOvernightMin = (hhmm: string): number => {
    const [hStr, mStr] = hhmm.trim().split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) return 22 * 60;
    return (h < 12 ? h + 24 : h) * 60 + m;
  };
  const fmtHhMm = (mins: number): string => {
    const m = ((mins % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  const parseCaseBaseDate = (): Date => {
    const raw = caseData.caseDate;
    if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, d] = raw.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    return new Date();
  };
  const fmtMmDd = (mins: number): string => {
    const d = parseCaseBaseDate();
    d.setDate(d.getDate() + (mins >= 1440 ? 1 : mins < 0 ? -1 : 0));
    return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const deathStartRaw = caseData.deathWindow.split('–')[0]?.trim() || caseData.killTime;
  const deathEndRaw = caseData.deathWindow.split('–')[1]?.trim() || caseData.killTime;
  const deathStartMin = parseCaseOvernightMin(deathStartRaw);
  const deathEndMin = parseCaseOvernightMin(deathEndRaw);
  const actualKillMin = parseCaseOvernightMin(caseData.killTime);
  const chipAnalyzedForWindow = analyzed.has('EV-CHIP');
  const killerLeaveMin = actualKillMin - 15;
  const killerLeaveTime = fmtHhMm(killerLeaveMin);
  const truthEvtForSuspect = (caseData.truth ?? []).find(
    (t) =>
      !t.isFake &&
      t.actorId === suspect.id &&
      t.id !== 'T-MECHANISM' &&
      t.id !== 'T-WITNESS-ACT'
  );
  const innLastMin = truthEvtForSuspect
    ? truthEvtForSuspect.minutes
    : deathStartMin - 20;
  const innLastTime = fmtHhMm(innLastMin);
  const statedFallsInReportedWindow = innLastMin >= deathStartMin && innLastMin <= deathEndMin;
  const statedFallsInActualWindow =
    chipAnalyzedForWindow &&
    caseData.trickSubtype === 'death_time_shift' &&
    innLastMin >= actualKillMin - 5 &&
    innLastMin <= actualKillMin + 5;
  const isWitnessSuspect = charFact
    ? charFact.isWitness
    : !suspect.isKiller && Boolean(suspect.revealEvidenceIdOnConfront);
  const innocentWindowNote =
    !suspect.isKiller && (statedFallsInReportedWindow || statedFallsInActualWindow)
      ? `不過講真，${innLastTime} 係撞正咗${statedFallsInActualWindow && !statedFallsInReportedWindow ? '化驗改返嘅' : ''}死亡時段，但我嗰陣人喺${truthEvtForSuspect?.location ?? '自己崗位'}，根本冇入過${crimeZone}，只係講我離開附近嘅時間，唔好當我喺案發房入面。`
      : '';

  const list: ExpandedTopic[] = [];

  // 1. 時空座標 (spacetime)
  if (alibiTopic) {
    list.push({
      ...alibiTopic,
      category: 'spacetime',
      label: '案發時段行蹤與不在場證明',
      locked: false,
    });
  }
  list.push({
    id: 'st_leave',
    category: 'spacetime',
    label: '最後接觸死者與離開時間',
    questionLine: `你最後一次見到${caseData.victimName}或者離開${caseData.crimeZone}附近大概係幾點？`,
    replyLine: suspect.isKiller
      ? getPersonalityReply(personality, {
          composed: `「我記得出事之前大概 ${killerLeaveTime} 左右見過佢最後一面，當時一切正常，之後約莫 ${fmtHhMm(killerLeaveMin + 4)} 我就返去處理手頭嘢。」`,
          defensive: `「你問我幾點？應該係 ${killerLeaveTime} 左右最後見過佢！之後我就離開附近做自己嘢，佢嗰陣仲好哋哋。」`,
          anxious: `「……應該、應該係 ${killerLeaveTime} 左右啦，我大概 ${fmtHhMm(killerLeaveMin + 4)} 行開嗰陣走廊冇乜人，所以未必有其他人記得。」`,
          gossipy: `「${killerLeaveTime} 前後我喺附近見過佢一次，不過 ${fmtHhMm(killerLeaveMin + 4)} 左右就閃開咗，我平時行路快你知唔知。」`,
        })
      : isWitnessSuspect
        ? `${getPersonalityReply(personality, {
            composed: `「我大約 ${innLastTime} 左右由原本崗位行開，當時諗住執好嘢就離開。」`,
            defensive: `「大概 ${innLastTime} 我就收拾嘢離開原本嗰區，時間你可以對返紀錄。」`,
            anxious: `「我記性唔算好好……大約 ${innLastTime} 左右就由原本崗位行開咗。」`,
            gossipy: `「我大概 ${innLastTime} 左右已經執好嘢準備離開。」`,
          }).replace(/」$/, '')}${innocentWindowNote ? ` ${innocentWindowNote}` : ''}」`
        : `${getPersonalityReply(personality, {
            composed: `「我早啲時候大概 ${innLastTime} 就返去自己崗位整理嘢，未再見過${caseData.victimName}，應該可以核對出入紀錄。」`,
            defensive: `「大約 ${innLastTime} 我已經行開做自己嘢，之後完全冇再行近嗰邊，你查紀錄穩陣啲啦。」`,
            anxious: `「我記性唔算好好……但大概 ${innLastTime} 左右已經走開咗，肯定早過出事嗰段時間。」`,
            gossipy: `「我 ${innLastTime} 左右已經提早行開咗啦，嗰晚氣氛怪怪地我都唔想留太耐。」`,
          }).replace(/」$/, '')}${innocentWindowNote ? ` ${innocentWindowNote}` : ''}」`,
    locked: false,
  });

  // Expose calculated date metadata silently via helper if needed (kept clean on ExpandedTopic)
  void fmtMmDd;

  // 2. 行為與環境 (physical)
  if (witnessTopic) {
    list.push({
      ...witnessTopic,
      category: 'physical',
      label: '現場異常聲響與目擊細節',
      locked: false,
    });
  }
  list.push({
    id: 'ph_touch',
    category: 'physical',
    label: '有否觸碰現場物件或遺失物品',
    questionLine: `當晚你有冇掂過「${caseData.crimeZone}」入面嘅擺設或工具？自己有冇唔見隨身物品？`,
    replyLine: suspect.isKiller
      ? getPersonalityReply(personality, {
          composed: `「平日公事交收難免會接觸過檯面文件或擺設，不過當晚我根本冇入過去，隨身嘢亦齊晒。」`,
          defensive: `「平時出入咁多次，掂過一件半件有咩奇？唔好乜都入我數得唔得！」`,
          anxious: `「我、我當晚真係冇入去！只係日頭做嘢有時幫手整理過檯面，冇整唔見任何嘢。」`,
          gossipy: `「我個人好小心，冇亂掂佢啲嘢啦——反而其他人就唔敢講，成日有人出入。」`,
        })
      : isWitnessSuspect
        ? getPersonalityReply(personality, {
            composed: `「房入面啲擺設同工具我當晚冇掂過，隨身嘢亦冇唔見。」`,
            defensive: `「入面啲嘢我完全冇掂過，亦冇唔見任何隨身物品。」`,
            anxious: `「我當晚冇掂過入面啲擺設……隨身嘢應該都齊晒。」`,
            gossipy: `「入面啲擺設咁貴我點會亂掂，我隨身嘢全部喺齊度。」`,
          })
        : getPersonalityReply(personality, {
            composed: `「白天交收文件時可能接觸過門口附近，但當晚咁夜我冇再入過去。」`,
            defensive: `「冇呀，我連嗰度都冇行入去，點會掂到入面啲嘢？」`,
            anxious: `「應該冇……頂多係前幾日送嘢過去時摸過下，唔會留低乜嘢古怪嘢掛？」`,
            gossipy: `「我自己當然冇掂啦，佢房入面啲擺設咁貴，整爛賠唔起呀。」`,
          }),
    locked: false,
  });

  // 3. 關係與認知 (cognition)
  if (relationTopic) {
    list.push({
      ...relationTopic,
      category: 'cognition',
      label: '與死者關係及近期聯絡',
      locked: false,
    });
  }
  list.push({
    id: 'cog_theory',
    category: 'cognition',
    label: '對案件經過與死因的看法',
    questionLine: `警方仲未對外公開案情細節，你覺得${caseData.victimName}點解會突然遇害？`,
    replyLine: suspect.isKiller
      ? getPersonalityReply(personality, {
          composed: `「咁突然真係好可惜……佢平日得罪唔少人，會唔會係一時衝動或者有人想遮掩乜嘢？」`,
          defensive: `「我點知？我又唔係差人！佢平日個人咁乞人憎，出事邊有得估。」`,
          anxious: `「……我好驚呀，真係唔明點解會發生咁嘅事。我咩都唔知，唔好再迫我估喇。」`,
          gossipy: `「老實講我覺得一定係熟人做嘅，門窗又冇撬過，多數係近期俾佢逼得太緊嗰啲人。」`,
        })
      : getPersonalityReply(personality, {
          composed: `「我同大家一樣今朝先收到消息，貿然亂估對任何人都唔公平，都係睇番證據實際啲。」`,
          defensive: `「唔關我事就唔關我事，我唔會隨便幫你估邊個係兇手。」`,
          anxious: `「聽落真係好得人驚……應該唔會係街外人入嚟掛？${orgLabel}平時管理咁嚴。」`,
          gossipy: `「我覺得多數關${orgLabel}啲利益同帳目事啦，近排好似幾個人同佢都有拗撬。」`,
        }),
    locked: false,
  });

  const outgoingEdges = (caseData.relationships ?? []).filter((e) => e.fromId === suspect.id);

  if (outgoingEdges.length > 0) {
    for (const edge of outgoingEdges) {
      const target = caseData.suspects.find((s) => s.id === edge.toId);
      if (!target) continue;
      const reqTrust = edge.requiredTrust;
      const trustEnough = trust >= reqTrust;
      const edgeLabel = trustEnough
        ? `打聽與「${target.name}」的${edge.label}`
        : `打聽「${target.name}」近期動態`;
      const gossipReply =
        edge.gossipLine ||
        target.motiveGossipLine ||
        `「其實我同${target.name}平時合作都有啲磨擦，前排仲見過佢同${caseData.victimName}傾嘢時氣氛幾僵。」`;

      list.push({
        id: `cog_rel_${target.id}`,
        category: 'cognition',
        label: edgeLabel,
        questionLine: `你同${target.name}（${target.role}）之間平時有冇接觸或摩擦？佢同${caseData.victimName}近排又點樣？`,
        replyLine: gossipReply,
        locked: !trustEnough,
        lockedReason: `需信任度 ≥ ${reqTrust}%（目前 ${trust}%），可先詢問其他問題或核對證物提升信任`,
      });
    }
  } else if (gossipTarget) {
    const reqTrust = outgoingEdge?.requiredTrust ?? 50;
    const trustEnough = trust >= reqTrust;
    const edgeLabel =
      outgoingEdge && trustEnough
        ? `追問其與「${gossipTarget.name}」的${outgoingEdge.label}`
        : `打聽「${gossipTarget.name}」近期動態`;
    const gossipReply =
      outgoingEdge?.gossipLine ||
      gossipTarget.motiveGossipLine ||
      `「其實前排見過${gossipTarget.name}同${caseData.victimName}傾嘢時氣氛幾僵，但具體係咩我唔係好清楚。」`;

    list.push({
      id: 'cog_other',
      category: 'cognition',
      label: edgeLabel,
      questionLine: `你近排有冇留意到${gossipTarget.name}同${caseData.victimName}之間有咩唔尋常？`,
      replyLine: gossipReply,
      locked: !trustEnough,
      lockedReason: `需信任度 ≥ ${reqTrust}%（目前 ${trust}%），可先詢問其他問題或核對證物提升信任`,
    });
  }

  // 4. 針對性追問 (targeted — STRICT per-suspect clue gating & trick-aligned phrasing!)
  const targetedMetaByTrick: Record<
    CaseData['trickSubtype'],
    { label: string; question: string; excuse: string; lockedHint: string }
  > = {
    clock_tamper: {
      label: '【時空】門禁校時落差對質',
      question: usesLockWording
        ? `你話自己一直喺「${alibiZone}」，但化驗提取嘅電子門鎖校時表顯示時間明顯偏移，你點解釋？`
        : `你話自己一直喺「${alibiZone}」，但化驗提取嘅終端校時表顯示時間明顯偏移，你點解釋？`,
      excuse: `「……電子時鐘間中都會偏快偏慢，單憑校時數字就話我講大話，會唔會太草率？」`,
      lockedHint: '需先於政府化驗所完成終端校時晶片初檢',
    },
    proxy_checkin: {
      label: '【物理】監控身形與拍卡動作對質',
      question: `關鍵幀觀察顯示當時喺「${alibiZone}」拍卡嘅人，身形相對讀卡機基準線同你明顯唔吻合，伸手側亦唔同，你點解釋？`,
      excuse: `「……監控角度斜又有誤差，拎住嘢換隻手拍卡都好常見，唔好咁快定論。」`,
      lockedHint: '需先於政府化驗所完成監控儲存卡初檢',
    },
    forged_access: {
      label: '【物理】門禁卡 UID 序號不符對質',
      question: `你聲稱本人於「${alibiZone}」刷卡，但化驗顯示實測 UID 序號同你正本卡尾碼對唔上，你點解釋？`,
      excuse: `「……讀卡系統有時會跳碼或者重疊紀錄，單憑一組字元唔證明得乜嘢。」`,
      lockedHint: '需先於政府化驗所完成門禁 UID 審計晶片初檢',
    },
    stolen_card: {
      label: '【時空】正本門禁卡盜用與去向對質',
      question: `化驗確認開啟現場嘅係正本卡而非複製卡，但你口徑只係咬住張卡，仲交唔出自己當刻嘅可靠去向，你點解釋？`,
      excuse: `「……門禁機白紙黑字寫係佢張正本卡拍入去，唔通連部機都屈佢咩？你問返卡主好過問我。」`,
      lockedHint: '需先於政府化驗所完成門禁 UID 與分區出入晶片初檢',
    },
    delayed_device: {
      label: '【物理】終端定時排程紀錄對質',
      question: `你話自己當時親自喺終端操作回報，但快取日誌顯示作業早喺更早時間以排程建立，你點解釋？`,
      excuse: `「……系統後台成日自己行定時任務，唔可以一味賴落我頭上。」`,
      lockedHint: '需先於政府化驗所完成終端快取模組初檢',
    },
    loop_recording: {
      label: '【物理】監視畫面重複影格對質',
      question: `化驗顯示你所指證據段嘅影格雜湊值完全重複，而且背景空調底噪中斷，你點解釋？`,
      excuse: `「……監控壓縮卡頓有時會停格啦，我點知部主機有冇故障？」`,
      lockedHint: '需先於政府化驗所完成影音緩衝記憶卡初檢',
    },
    death_time_shift: {
      label: '【物理】現場異常升溫與溫控曲線對質',
      question: `化驗提取到案發前後室溫突然上升超過 5°C，改變咗法醫冷卻推算窗口，你當時有冇見過或掂過溫控？`,
      excuse: `「……夜晚冷氣跳掣或者自動調節好平常，你唔好樣樣扯到我身上。」`,
      lockedHint: '需先於政府化驗所完成溫控環境日誌初檢',
    },
    secret_route: {
      label: '【時空】防火通道啟閉與折返耗時對質',
      question: `你話行大路來回要十五分鐘不可能折返，但無讀卡防火門顯示案發時段曾被推開，而且捷徑來回唔使兩分鐘，你點解釋？`,
      excuse: `「……保潔員成日都會開下道門透氣，條路${areaLabel}都知，唔係得我一個。」`,
      lockedHint: '需先於政府化驗所完成防火門磁力日誌初檢',
    },
    double_decoy: {
      label: '【物理】走廊纖維成分與身形測量對質',
      question: `化驗顯示現場目擊位置刮落嘅外套纖維同慣用手施力側，與你本人檔案特徵唔符，你點解釋？`,
      excuse: `「……同款深色外套${areaLabel}都有好多人著，一兩條纖維證明到啲咩？」`,
      lockedHint: '需先於政府化驗所完成置物櫃與纖維樣本初檢',
    },
    staged_discovery: {
      label: '【認知】死者裝置排程短訊來源對質',
      question: `你強調「最後短訊」證明死者當時仍在生，但化驗顯示係雲端排程自動發送，之前已無實體觸控解鎖，你點解釋？`,
      excuse: `「……佢可能平時自己習慣較定排程報平安呢，點解一定係他人做手腳？」`,
      lockedHint: '需先於政府化驗所完成死者裝置同步日誌初檢',
    },
    recycled_receipt: {
      label: '【物理】收據批次序號與限定菜單對質',
      question: `現場尋獲嗰張有你註記嘅收據印住前一日限定餐，化驗亦確認授權批次屬 #D-1（前一日營業日），同當晚營業批次 #D-2 對唔上，你點解釋？`,
      excuse: `「……收銀機未過數印錯日子，或者我唔小心喺銀包攞錯咗舊單放低啫。」`,
      lockedHint: '需先於政府化驗所完成商戶收據批次核驗',
    },
  };
  const tgtMeta = targetedMetaByTrick[caseData.trickSubtype];
  const chipEv = caseData.evidence.find((e) => e.id === 'EV-CHIP');
  const proxyMeasure = chipEv?.labResult?.extraRows?.find((row) =>
    (row.colA ?? '').includes(alibiZone)
  );
  const proxyBuildText = String(proxyMeasure?.colB ?? '');
  const proxyHandText = String(proxyMeasure?.colC ?? '');
  const measuredHand: 'left' | 'right' | null = proxyHandText.includes('左')
    ? 'left'
    : proxyHandText.includes('右')
      ? 'right'
      : null;
  const isShorterBuild = /偏矮|明顯低於|矮小/.test(proxyBuildText);
  const readingMatchesSuspect =
    caseData.trickSubtype === 'proxy_checkin' &&
    isShorterBuild &&
    (suspect.heightCm ?? 172) <= 168 &&
    measuredHand !== null &&
    suspect.handedness === measuredHand;
  const targetedQuestion = readingMatchesSuspect
    ? `監控關鍵幀顯示當時喺「${alibiZone}」拍卡嘅人身形偏矮（頭頂低於讀卡機基準線），而且伸${measuredHand === 'left' ? '左' : '右'}手拍卡，雖然單憑伸手側未必作準，但身形好似同你接近，你點解釋？`
    : tgtMeta.question;
  const targetedInnocentReply = readingMatchesSuspect
    ? suspect.revealEvidenceIdOnConfront
      ? `「畫面見到個身形偏矮又伸${measuredHand === 'left' ? '左' : '右'}手拍卡……我唔再瞞你喇，當時確實係我幫人代拍，先前怕受牽連先唔敢講。」`
      : `「單憑模糊身形同伸手側好難作準，嗰次拍卡唔係我做嘅。你可以再核對我當時所在位置同出入紀錄。」`
    : `「如果呢份客觀紀錄真係同預期唔同，咁我都要重新諗下當時情況。不過我一直講嘅都係實話。」`;

  list.push({
    id: 'tgt_spacetime_chip',
    category: 'targeted',
    label: tgtMeta.label,
    questionLine: targetedQuestion,
    replyLine: suspect.isKiller
      ? getPersonalityReply(personality, {
          composed: tgtMeta.excuse,
          defensive: `「部機故障或者其他人搞出嚟關我咩事！唔好樣樣賴落我度！」`,
          anxious: `「點解、點解會咁嘅……我都唔知點解份紀錄會變成咁……」`,
          gossipy: `「系統同環境出異常邊個估到啫，可能係其他人搞鬼，點可以淨係咬住我？」`,
        })
      : targetedInnocentReply,
    locked: !(hasChipAnalyzed && hasAskedAlibi),
    lockedReason: !hasAskedAlibi
      ? '需先詢問「案發時段行蹤與不在場證明」'
      : tgtMeta.lockedHint,
  });

  const isExternalCategory =
    roleCategory === 'personal' ||
    roleCategory === 'visitor' ||
    roleCategory === 'partner';

  const hasAskedTouch = asked.includes('ph_touch');
  const touchReply = list.find((t) => t.id === 'ph_touch')?.replyLine ?? '';
  const admittedTouching = hasAskedTouch && /掂過|接觸過|整理過|移開過/.test(touchReply);
  const deniedTouching =
    hasAskedTouch && /冇掂過|冇再入|冇行入|冇入去|沒有掂/.test(touchReply) && !admittedTouching;

  list.push({
    id: 'tgt_physical_fp',
    category: 'targeted',
    label: '【物理】物證潛伏指紋吻合質疑',
    questionLine: admittedTouching
      ? `化驗所已經喺收存物證上面比對到同你吻合嘅指紋。你頭先自己講過有掂過現場物件，呢層指紋你點解釋？`
      : deniedTouching
        ? `化驗所已經喺收存物證上面比對到同你吻合嘅指紋。你之前話冇掂過，呢層指紋你點解釋？`
        : `化驗所已經喺收存物證上面比對到同你吻合嘅指紋，你點解釋？`,
    replyLine: hasAnySuspectWeaponMatch
      ? comparisons.some(
          (r) =>
            r.evidenceId === 'EV-WEAPON' &&
            r.personId === suspect.id &&
            r.isMatch &&
            r.isForceLayer === false
        )
        ? isExternalCategory
          ? `「……之前嚟探佢或者傾嘢嗰陣順手移開過件擺設啫！乾底層有被截斷嘅紋路有咩奇，拖痕邊緣覆喺暗紅痕上面嗰層又唔係我！」`
          : `「……日頭做嘢或交收時順手移開過件擺設啫！乾底層有被截斷嘅紋路有咩奇，拖痕邊緣覆喺暗紅痕上面嗰層又唔係我！」`
        : isExternalCategory
          ? `「……唔好淨係憑一層指紋就入我數，之前上嚟見佢我都有掂過擺設！」`
          : `「……唔好淨係憑一層指紋就入我數，日頭入房交嘢我都有掂過擺設！」`
      : `「件嘢平時就放喺嗰度，我之前經過唔覺意掂過一兩次一啲都唔出奇，但當晚絕對冇入過去。」`,
    locked: !hasAnyFingerprintMatchForSuspect,
    lockedReason: '需先於化驗所比對出與此人吻合的指紋樣本',
  });

  list.push({
    id: 'tgt_cognition_motive',
    category: 'targeted',
    label: '【認知】隱瞞與死者的私下糾紛',
    questionLine: asked.includes('relation')
      ? `你頭先仲話同${caseData.victimName}冇乜過節，但係文件同其他證言都指向你近期同佢有嚴重爭執，你係咪隱瞞緊啲嘢？`
      : `文件同其他證言都指向你近期同${caseData.victimName}有嚴重爭執，你係咪有啲嘢未講？`,
    replyLine: suspect.isKiller
      ? getPersonalityReply(personality, {
          composed: isExternalCategory
            ? `「……承認之前大家確實意見唔合，但係人與人之間有啲爭執好普遍，咁就認定我有殺意會唔會太牽強？」`
            : `「……承認之前大家確實意見唔合，但係職場衝突好普遍，咁就認定我有殺意會唔會太牽強？」`,
          defensive: isExternalCategory
            ? `「拗過幾句又有咩咁出奇！邊兩個人之間未試過鬧意見？你就係想捉我做代罪羔羊！」`
            : roleCategory === 'management'
              ? `「拗過幾句又有咩咁出奇！管理方向唔同爭執好平常，你就係想捉我做代罪羔羊！」`
              : `「拗過幾句又有咩咁出奇！邊個返工冇同上面嘈過？你就係想捉我做代罪羔羊！」`,
          anxious: `「……我係怕你知咗之後即時當我係兇手先唔敢講出嚟……但係嬲歸嬲，我真係冇諗過要佢死！」`,
          gossipy: `「哎呀，呢啲陳年拗撬我都以為冇人再提……係有啲唔開心，但邊至於去到殺人呢？」`,
        })
      : suspect.motiveSpokenHint ??
        `「嗰件事我承認大家有拗過幾句，之前唔想主動講係怕你誤會，但真係同佢遇害冇關係。」`,
    locked: !((hasSuspectMotiveDoc || hasHeardThisSuspectDispute) && (hasAskedCognition || hasHeardThisSuspectDispute)),
    lockedReason: !hasSuspectMotiveDoc && !hasHeardThisSuspectDispute
      ? '需先收存直接關聯「此人」的現場文件，或透過高信任問話聽到指向此人的證言'
      : '需先詢問「對案件經過與死因的看法」',
  });

  return list;
}

export function buildInterrogationTimelineEntries(
  caseData: CaseData,
  session: ActiveSession
): import('../types/game').TimelineEventEntry[] {
  const out: import('../types/game').TimelineEventEntry[] = [];
  const parseOvernightMin = (hhmm: string): number => {
    const [hStr, mStr] = hhmm.trim().split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) return 22 * 60;
    return (h < 12 ? h + 24 : h) * 60 + m;
  };
  const fmtHhMm = (mins: number): string => {
    const m = ((mins % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  const deathStartRaw = caseData.deathWindow.split('–')[0]?.trim() || caseData.killTime;
  const deathStartMin = parseOvernightMin(deathStartRaw);
  const actualKillMin = parseOvernightMin(caseData.killTime);
  const baseDayOffset = actualKillMin >= 1440 ? 1 : 0;

  const fmtSlashDate = (mins: number): string => {
    const raw = caseData.caseDate;
    const d =
      raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)
        ? (() => {
            const [y, m, day] = raw.split('-').map(Number);
            return new Date(y, m - 1, day);
          })()
        : new Date();
    const eventDayOffset = mins >= 1440 ? 1 : mins < 0 ? -1 : 0;
    d.setDate(d.getDate() + (eventDayOffset - baseDayOffset));
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  };

  caseData.suspects.forEach((suspect, idx) => {
    const asked = session.askedTopicsBySuspect[suspect.id] ?? [];
    if (!asked.includes('st_leave')) return;

    const truthEvt = (caseData.truth ?? []).find(
      (t) =>
        !t.isFake &&
        t.actorId === suspect.id &&
        t.id !== 'T-MECHANISM' &&
        t.id !== 'T-WITNESS-ACT'
    );
    const targetMin = suspect.isKiller
      ? actualKillMin - 15
      : truthEvt
        ? truthEvt.minutes
        : deathStartMin - 20;
    const targetTime = fmtHhMm(targetMin);
    const codeNum = String(idx + 1).padStart(2, '0');

    const charFact = caseData.factSheet?.characters[suspect.id];
    const isWit = charFact
      ? charFact.isWitness
      : !suspect.isKiller && Boolean(suspect.revealEvidenceIdOnConfront);
    out.push({
      id: `TL-ST-LEAVE-${suspect.id}`,
      dateLabel: fmtSlashDate(targetMin),
      time: targetTime,
      sortMinutes: targetMin,
      actor: suspect.name,
      location: suspect.isKiller ? `${caseData.factSheet?.scene.crimeZone ?? caseData.crimeZone}附近` : truthEvt?.location ?? '離開／崗位',
      summary: suspect.isKiller
        ? `時空座標追問：聲稱約 ${targetTime} 最後見到${caseData.victimName}，隨即於 ${fmtHhMm(targetMin + 4)} 離開`
        : isWit
          ? `時空座標追問：陳述約 ${targetTime} 左右離開原本崗位`
          : `時空座標追問：陳述約 ${targetTime} 已離開並返回崗位，之後未再靠近現場`,
      sourceCode: `T-${codeNum} · 時空座標`,
      kind: 'testimony',
      layer: 'surface',
    });
  });

  return out;
}

