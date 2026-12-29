import { ActiveSession, HistoryRecord } from '../types/game';

const SESSION_KEY = 'noir_v3_session';
const HISTORY_KEY = 'noir_v3_history';

export function saveSession(session: ActiveSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSession(): ActiveSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<ActiveSession>;
    if (!p.seed || !p.difficulty || !Array.isArray(p.collectedEvidenceIds)) {
      return null;
    }
    return {
      seed: p.seed,
      difficulty: p.difficulty,
      isTutorial: Boolean(p.isTutorial),
      location:
        p.location === 'scene' || p.location === 'police' || p.location === 'lab'
          ? p.location
          : 'office',
      activeSceneZone: p.activeSceneZone === 'secondary' ? 'secondary' : 'primary',
      callAccepted: Boolean(p.callAccepted),
      callAskedTopicIds: Array.isArray(p.callAskedTopicIds) ? p.callAskedTopicIds : [],
      policeHintText: p.policeHintText ?? null,
      sceneIntroSeen: Boolean(p.sceneIntroSeen),
      activeSuspectId: p.activeSuspectId ?? null,
      activeTopicId: p.activeTopicId ?? null,
      ap: typeof p.ap === 'number' ? p.ap : 68,
      maxAp: typeof p.maxAp === 'number' ? p.maxAp : 68,
      credibility: typeof p.credibility === 'number' ? p.credibility : 44,
      labUsesUsed: typeof p.labUsesUsed === 'number' ? p.labUsesUsed : 0,
      labComparisons: Array.isArray(p.labComparisons) ? p.labComparisons : [],
      collectedEvidenceIds: p.collectedEvidenceIds,
      analyzedEvidenceIds: Array.isArray(p.analyzedEvidenceIds) ? p.analyzedEvidenceIds : [],
      inspectedHotspotIds: Array.isArray(p.inspectedHotspotIds) ? p.inspectedHotspotIds : [],
      hotspotActionsByHotspot:
        p.hotspotActionsByHotspot && typeof p.hotspotActionsByHotspot === 'object'
          ? p.hotspotActionsByHotspot
          : {},
      discoveredContradictionIds: Array.isArray(p.discoveredContradictionIds)
        ? p.discoveredContradictionIds
        : [],
      askedTopicsBySuspect:
        p.askedTopicsBySuspect && typeof p.askedTopicsBySuspect === 'object'
          ? p.askedTopicsBySuspect
          : {},
      chatHistoryBySuspect:
        p.chatHistoryBySuspect && typeof p.chatHistoryBySuspect === 'object'
          ? p.chatHistoryBySuspect
          : {},
      updatedSuspectIds: Array.isArray(p.updatedSuspectIds) ? p.updatedSuspectIds : [],
      rewardedEvidencePerSuspect:
        p.rewardedEvidencePerSuspect && typeof p.rewardedEvidencePerSuspect === 'object'
          ? p.rewardedEvidencePerSuspect
          : {},
      suspectExpressions:
        p.suspectExpressions && typeof p.suspectExpressions === 'object'
          ? p.suspectExpressions
          : {},
      suspectTrust:
        p.suspectTrust && typeof p.suspectTrust === 'object' ? p.suspectTrust : {},
      selectedEvidenceId: null,
      pendingCombineIds: null,
      confrontLog: Array.isArray(p.confrontLog) ? p.confrontLog : [],
      recentStampId: null,
      wrongAccusations: typeof p.wrongAccusations === 'number' ? p.wrongAccusations : 0,
      apExtensionsUsed: typeof p.apExtensionsUsed === 'number' ? p.apExtensionsUsed : 0,
      followUpEvidence: Array.isArray(p.followUpEvidence) ? p.followUpEvidence : [],
    };
  } catch {
    return null;
  }
}

export function loadHistory(): HistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendHistory(entry: HistoryRecord): HistoryRecord[] {
  const prev = loadHistory();
  const next = [entry, ...prev.filter((r) => r.id !== entry.id)].slice(0, 30);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore
  }
}

export interface AudioMotionPrefs {
  muted: boolean;
  bgmVolume: number;
  sfxVolume: number;
  reduceMotion: boolean;
}

const PREFS_KEY = 'noir_v3_prefs';

export const DEFAULT_AUDIO_PREFS: AudioMotionPrefs = {
  muted: false,
  bgmVolume: 0.25,
  sfxVolume: 0.18,
  reduceMotion: false,
};

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

export function loadAudioPrefs(): AudioMotionPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PREFS };
    const p = JSON.parse(raw) as Partial<AudioMotionPrefs>;
    return {
      muted: Boolean(p.muted),
      bgmVolume: clampUnit(p.bgmVolume, DEFAULT_AUDIO_PREFS.bgmVolume),
      sfxVolume: clampUnit(p.sfxVolume, DEFAULT_AUDIO_PREFS.sfxVolume),
      reduceMotion: Boolean(p.reduceMotion),
    };
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
  }
}

export function saveAudioPrefs(prefs: AudioMotionPrefs): void {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        muted: Boolean(prefs.muted),
        bgmVolume: clampUnit(prefs.bgmVolume, DEFAULT_AUDIO_PREFS.bgmVolume),
        sfxVolume: clampUnit(prefs.sfxVolume, DEFAULT_AUDIO_PREFS.sfxVolume),
        reduceMotion: Boolean(prefs.reduceMotion),
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

