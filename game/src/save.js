// LocalStorage persistence for unlocked medals, best lap records, championship trophies & selected kart.

const SAVE_KEY = 'hotpot_gp_save_v1';

export function loadSaveData() {
  const fallback = {
    selectedKartId: 'tripe-turbo',
    selectedTrackIdx: 0,
    unlockedMedals: [],
    bestLaps: {},
    championshipWins: 0,
    racesFinished: 0,
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
      unlockedMedals: Array.isArray(parsed.unlockedMedals) ? parsed.unlockedMedals : [],
      bestLaps: parsed.bestLaps && typeof parsed.bestLaps === 'object' ? parsed.bestLaps : {},
    };
  } catch {
    return fallback;
  }
}

export function writeSaveData(data) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Private browsing or disabled storage: gracefully stay in memory.
  }
}
