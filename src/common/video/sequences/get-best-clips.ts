import { WeaponType } from 'csdm/common/types/counter-strike';

type ClipKill = {
  roundNumber: number;
  roundStart: number;
  roundEnd: number;
  officialEnd: number;
  tick: number;
  headshot: boolean;
  weaponType: WeaponType;
  clutch: number | null;
};

type ClipShot = { roundNumber: number; tick: number };

export type BestClip = {
  checksum: string;
  roundNumber: number;
  startTick: number;
  endTick: number;
  kills: number;
  headshots: number;
  shots: number | null;
  span: number;
  clutch: number;
  score: number;
  points: { kills: number; pace: number; efficiency: number; headshots: number; clutch: number };
};

function scoreClip(
  checksum: string,
  tickrate: number,
  tickCount: number,
  events: ClipKill[],
  shots: ClipShot[],
  clutch: number,
): BestClip {
  const first = events[0];
  const last = events.at(-1) ?? first;
  const padding = Math.round(2 * tickrate);
  const startTick = Math.max(1, first.roundStart, first.tick - padding);
  const finish = clutch ? Math.max(last.tick, first.roundEnd) : last.tick;
  const endTick = Math.min(tickCount, first.officialEnd, finish + padding);
  const span = (last.tick - first.tick) / tickrate;
  const kills = events.length;
  const headshots = events.filter((event) => event.headshot).length;
  // Include misses in the lead-in. Don't award efficiency when shot telemetry is missing or ambiguous.
  const attempts = shots.filter(({ tick }) => tick >= startTick && tick <= last.tick);
  const excluded: WeaponType[] = [
    WeaponType.Grenade,
    WeaponType.World,
    WeaponType.Equipment,
    WeaponType.Melee,
    WeaponType.Unknown,
  ];
  const shotCount = events.every(
    (event) =>
      !excluded.includes(event.weaponType) && attempts.some(({ tick }) => event.tick >= tick && event.tick - tick <= 1),
  )
    ? attempts.length
    : null;
  const points = {
    kills: Math.min(60, kills * 14),
    pace: kills > 1 ? Math.round(20 * Math.max(0, 1 - span / (5 * (kills - 1)))) : 0,
    efficiency: shotCount ? Math.round(10 * Math.min(1, kills / shotCount)) : 0,
    headshots: Math.min(10, 4 * headshots),
    clutch: Math.min(20, 5 * clutch),
  };

  return {
    checksum,
    roundNumber: first.roundNumber,
    startTick,
    endTick,
    kills,
    headshots,
    shots: shotCount,
    span,
    clutch,
    points,
    score: Math.min(
      100,
      Object.values(points).reduce((sum, value) => sum + value, 0),
    ),
  };
}

export function compareClips(a: BestClip, b: BestClip) {
  return (
    b.score - a.score || b.kills - a.kills || b.clutch - a.clutch || a.span - b.span || a.roundNumber - b.roundNumber
  );
}

export function getBestClips(
  checksum: string,
  tickrate: number,
  tickCount: number,
  kills: ClipKill[],
  shots: ClipShot[],
) {
  if (tickrate <= 0 || tickCount <= 0) {
    return [];
  }

  const shotsByRound = Map.groupBy(shots, (shot) => shot.roundNumber);
  const clips: BestClip[] = [];
  for (const [number, events] of Map.groupBy(kills, (kill) => kill.roundNumber)) {
    const sorted = events
      .filter(
        (event) => event.tick >= Math.max(1, event.roundStart) && event.tick <= Math.min(tickCount, event.officialEnd),
      )
      .sort((a, b) => a.tick - b.tick);
    if (!sorted.length) {
      continue;
    }

    const roundShots = shotsByRound.get(number) ?? [];
    const clutch = sorted[0].clutch ?? 0;
    let best = scoreClip(checksum, tickrate, tickCount, sorted, roundShots, clutch);
    // A short run can beat a long round. Keep a won clutch intact through the result.
    if (!clutch) {
      let start = 0;
      for (let i = 1; i <= sorted.length; i++) {
        if (i < sorted.length && sorted[i].tick - sorted[i - 1].tick <= 5 * tickrate) {
          continue;
        }
        if (i - start >= 2 && i - start < sorted.length) {
          const burst = scoreClip(checksum, tickrate, tickCount, sorted.slice(start, i), roundShots, 0);
          if (compareClips(burst, best) < 0) {
            best = burst;
          }
        }
        start = i;
      }
    }
    if (best.endTick > best.startTick) {
      clips.push(best);
    }
  }
  return clips.sort(compareClips).slice(0, 3);
}
