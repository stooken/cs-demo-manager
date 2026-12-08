import { describe, expect, it } from 'vite-plus/test';
import type { Clutch } from 'csdm/common/types/clutch';
import { TeamNumber } from 'csdm/common/types/counter-strike';
import type { Kill } from 'csdm/common/types/kill';
import type { Match } from 'csdm/common/types/match';
import type { Round } from 'csdm/common/types/round';
import { defaultSettings } from 'csdm/node/settings/default-settings';
import { buildPlayersRoundsSequences } from './build-players-rounds-sequences';
import { getPlayerHighlights } from './get-player-highlights';

function kill(roundNumber: number, tick: number, overrides: Partial<Kill> = {}) {
  return {
    roundNumber,
    tick: (roundNumber - 1) * 1000 + tick,
    killerSteamId: 'player',
    victimSteamId: 'enemy',
    killerSide: TeamNumber.T,
    victimSide: TeamNumber.CT,
    ...overrides,
  } as Kill;
}

function clutch(roundNumber: number, opponentCount: number, won = true) {
  return { roundNumber, opponentCount, won, clutcherSteamId: 'player' } as Clutch;
}

function makeMatch(kills: Kill[], clutches: Clutch[] = []) {
  const rounds = Array.from({ length: 6 }, (_, index) => ({
    number: index + 1,
    startTick: index * 1000,
    endTick: index * 1000 + 900,
    endOfficiallyTick: index * 1000 + 999,
  })) as Round[];
  return {
    tickrate: 10,
    tickCount: 5990,
    players: [
      { steamId: 'player', name: 'Player' },
      { steamId: 'enemy', name: 'Enemy' },
    ],
    rounds,
    kills,
    clutches,
  } as Match;
}

describe('fragmovie highlights', () => {
  it('ranks more kills first, then larger won clutches, headshots, faster kills and earlier rounds', () => {
    const match = makeMatch(
      [
        kill(1, 10),
        kill(1, 300),
        kill(2, 10),
        kill(2, 300),
        kill(3, 10),
        kill(3, 20),
        kill(4, 10),
        kill(4, 400, { isHeadshot: true }),
        kill(5, 10),
        kill(5, 400),
        kill(6, 10),
        kill(6, 200),
        kill(6, 300),
      ],
      [clutch(1, 4, false), clutch(5, 2), { ...clutch(2, 3), clutcherSteamId: 'enemy' }],
    );
    const highlights = getPlayerHighlights(match, 'player', 2, 2);
    expect(highlights.map((highlight) => highlight.roundNumber)).toEqual([6, 5, 4, 3, 1, 2]);
    expect(highlights[1].clutchOpponents).toBe(2);
    expect(highlights[2].headshotCount).toBe(1);
  });

  it('ignores team kills, suicides, other players and kills outside the match rounds', () => {
    const match = makeMatch([
      kill(1, 100, { victimSide: TeamNumber.T }),
      kill(2, 100, { victimSteamId: 'player' }),
      kill(3, 100, { killerSteamId: 'enemy' }),
      kill(7, 100),
    ]);
    expect(getPlayerHighlights(match, 'player', 2, 2)).toEqual([]);
  });

  it('includes the clutch result and clamps padding to the round and demo boundaries', () => {
    const match = makeMatch([kill(1, 3), kill(2, 4), kill(6, 980)], [clutch(1, 1), clutch(2, 2)]);
    const highlights = getPlayerHighlights(match, 'player', 2, 12);
    expect(highlights).toMatchObject([
      { roundNumber: 2, startTick: 1000, endTick: 1999 },
      { roundNumber: 1, startTick: 1, endTick: 999 },
      { roundNumber: 6, startTick: 5960, endTick: 5990 },
    ]);
  });

  it('keeps a single kill at the end of the demo playable with zero padding', () => {
    const match = makeMatch([kill(6, 990)]);
    expect(getPlayerHighlights(match, 'player', 0, 0)).toMatchObject([{ startTick: 5989, endTick: 5990 }]);
  });

  it('generates one sequence per selected round in match order with the chosen POV and voices', () => {
    const options = {
      match: makeMatch([kill(1, 100), kill(2, 100), kill(3, 700), kill(3, 100)]),
      steamIds: ['player'],
      rounds: [3, 1],
      fragmovie: true,
      startSecondsBeforeEvent: 2,
      endSecondsAfterEvent: 3,
      firstSequenceNumber: 4,
      settings: defaultSettings.video,
      voiceSteamIds: ['enemy'],
    };
    const sequences = buildPlayersRoundsSequences(options);
    expect(sequences).toMatchObject([
      { number: 4, startTick: 80, endTick: 130 },
      { number: 5, startTick: 2080, endTick: 2730 },
    ]);
    expect(sequences[1].playerCameras).toEqual([{ tick: 2080, playerSteamId: 'player', playerName: 'Player' }]);
    expect(sequences[1].playersOptions).toMatchObject([
      { highlightKill: true, isVoiceEnabled: false },
      { highlightKill: false, isVoiceEnabled: true },
    ]);
    expect(buildPlayersRoundsSequences({ ...options, rounds: [] })).toEqual([]);
  });
});
