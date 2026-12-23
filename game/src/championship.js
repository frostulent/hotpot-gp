// Championship Points Table (12 Racers) & 8-Track Grand Prix / Time Trial / Boil-Over Battle Progression.

import { GAME_MANIFEST } from './manifest.js';
import { RACERS } from './racers.js';
import { TRACKS } from './tracks.js';

export function createChampionship(mode = 'grand-prix', startTrackIndex = 0, reverse = false) {
  const standings = {};
  for (const r of RACERS) {
    standings[r.id] = {
      id: r.id,
      racer: r,
      points: 0,
      lastPoints: 0,
      wins: 0,
      bestLap: Infinity,
      lastRank: 0,
      lastTime: 0,
    };
  }
  return {
    mode, // 'grand-prix' (8 tracks) | 'time-trial' | 'boil-battle' | 'quick'
    reverse,
    trackIndex: startTrackIndex,
    racesCompleted: 0,
    totalTracks: mode === 'grand-prix' ? TRACKS.length : 1,
    standings,
    complete: false,
  };
}

/** Award 12-racer championship points for a finished race & estimate finish times for AI still on track. */
export function recordRaceResults(champ, sortedKarts, raceTime) {
  const ptsTable = GAME_MANIFEST.race.pointsTable;
  for (let i = 0; i < sortedKarts.length; i++) {
    const k = sortedKarts[i];
    const pts = ptsTable[i] ?? 1;
    const entry = champ.standings[k.id];
    if (!entry) continue;
    entry.points += pts;
    entry.lastPoints = pts;
    entry.lastRank = i + 1;
    if (i === 0) entry.wins += 1;
    if (k.bestLapTime < entry.bestLap) entry.bestLap = k.bestLapTime;
    entry.lastTime = k.finished ? k.finishTime : raceTime + (GAME_MANIFEST.race.laps - k.progress) * 18 + i * 0.6;
  }
  champ.racesCompleted += 1;
  if (champ.racesCompleted >= champ.totalTracks) {
    champ.complete = true;
  }
}

/** Get sorted championship table (by total points desc, then wins desc, then lastRank asc). */
export function getChampionshipTable(champ) {
  return Object.values(champ.standings).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return (a.lastRank || 13) - (b.lastRank || 13);
  });
}

export function advanceChampionshipTrack(champ) {
  if (champ.complete) return false;
  champ.trackIndex = (champ.trackIndex + 1) % TRACKS.length;
  return true;
}
