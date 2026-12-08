import { describe, expect, it } from 'vite-plus/test';
import { WeaponType } from 'csdm/common/types/counter-strike';
import { getBestClips } from './get-best-clips';

function round(roundNumber: number, ticks: number[], clutch: number | null = null) {
  return ticks.map((tick) => ({
    roundNumber,
    tick,
    roundStart: 10,
    roundEnd: 960,
    officialEnd: 995,
    clutch,
    headshot: true,
    weaponType: WeaponType.Rifle,
  }));
}

describe('Best clips', () => {
  it('ranks a clean burst above a slow four-kill round and returns three distinct rounds at most', () => {
    const kills = [
      ...round(1, [100, 300, 530, 900]),
      ...round(2, [118, 100, 110]),
      ...round(3, [90]),
      ...round(4, [80, 84]),
    ];
    const shots = [85, 100, 110, 118, 120].map((tick) => ({ tick, roundNumber: 2 }));
    const clips = getBestClips('match', 10, 1000, kills, shots);
    expect(clips.map((clip) => clip.roundNumber)).toEqual([2, 1, 4]);
    expect(clips[0]).toMatchObject({
      checksum: 'match',
      kills: 3,
      headshots: 3,
      shots: 4,
      span: 1.8,
      startTick: 80,
      endTick: 138,
      score: 76,
    });
    expect(clips[0].points).toEqual({ kills: 42, headshots: 10, pace: 16, clutch: 0, efficiency: 8 });
  });

  it('can isolate a burst inside a longer round and counts only shots in that burst and round', () => {
    const kills = round(5, [40, 700, 702, 704]);
    const shots = [...kills, { roundNumber: 4, tick: 701 }];
    const clips = getBestClips('match', 10, 1000, kills, shots);
    expect(clips).toHaveLength(1);
    expect(clips[0]).toMatchObject({ startTick: 680, endTick: 724, kills: 3, shots: 3 });
  });

  it('keeps a won clutch through the result and respects demo and round boundaries', () => {
    const kills = round(1, [12, 600, 605, 610], 3);
    const [clip] = getBestClips('match', 10, 970, kills, []);
    expect(clip).toMatchObject({ startTick: 10, endTick: 970, clutch: 3, kills: 4, shots: null });
    expect(clip.points.efficiency).toBe(0);
    expect(getBestClips('match', 10, 1200, round(1, [990]), [])[0].endTick).toBe(995);
  });

  it('does not reward missing shot records, utility events or one kill as a rapid multikill', () => {
    const kills = round(2, [30, 42]);
    expect(getBestClips('match', 10, 1000, kills, [kills[0]])[0].shots).toBeNull();
    const [single] = getBestClips('match', 10, 1000, [{ ...kills[0], weaponType: WeaponType.Grenade }], kills);
    expect(single.points).toMatchObject({ efficiency: 0, pace: 0 });
  });

  it('caps the score, handles simultaneous kills and uses round number for ties', () => {
    const kills = [3, 1].flatMap((number) => round(number, [80, 80, 81, 82, 83], 5));
    const clips = getBestClips('match', 10, 1000, kills, kills);
    expect(clips.map((clip) => [clip.roundNumber, clip.score])).toEqual([
      [1, 100],
      [3, 100],
    ]);
  });

  it('ignores malformed and empty rounds', () => {
    expect(getBestClips('match', 10, 1000, round(1, [1, 999]), [])).toEqual([]);
    expect(getBestClips('match', 0, 1000, round(1, [50]), [])).toEqual([]);
    expect(getBestClips('match', 10, 1000, [], [])).toEqual([]);
  });
});
