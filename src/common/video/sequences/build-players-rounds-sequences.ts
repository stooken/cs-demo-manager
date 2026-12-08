import type { Sequence } from 'csdm/common/types/sequence';
import type { Match } from 'csdm/common/types/match';
import type { VideoSettings } from 'csdm/node/settings/settings';
import { buildPlayersOptions } from './build-players-options';
import { getPlayerHighlights } from './get-player-highlights';

type Options = {
  match: Match;
  steamIds: string[];
  rounds: number[];
  fragmovie?: boolean;
  startSecondsBeforeEvent: number;
  endSecondsAfterEvent: number;
  settings: Pick<
    VideoSettings,
    'showOnlyDeathNotices' | 'deathNoticesDuration' | 'showXRay' | 'showAssists' | 'recordAudio' | 'playerVoicesEnabled'
  >;
  firstSequenceNumber: number;
  // Steam IDs of the players whose voices must be heard, falls back to the "player voices" setting when undefined.
  voiceSteamIds?: string[];
};

function getRoundRanges(options: Options, steamId: string) {
  const { match, rounds, startSecondsBeforeEvent, endSecondsAfterEvent } = options;
  if (options.fragmovie) {
    // The picker ranks the highlights, but the video follows match order.
    return getPlayerHighlights(match, steamId, startSecondsBeforeEvent, endSecondsAfterEvent)
      .filter((highlight) => rounds.includes(highlight.roundNumber))
      .sort((a, b) => a.roundNumber - b.roundNumber);
  }

  return match.rounds
    .filter((round) => rounds.length === 0 || rounds.includes(round.number))
    .map((round) => {
      const playerDeath = match.kills.find((kill) => {
        return kill.roundNumber === round.number && kill.victimSteamId === steamId;
      });
      return {
        startTick: round.freezetimeEndTick - match.tickrate * startSecondsBeforeEvent,
        endTick: (playerDeath?.tick ?? round.endTick) + match.tickrate * endSecondsAfterEvent,
      };
    });
}

export function buildPlayersRoundsSequences(options: Options) {
  const { match, steamIds, settings, firstSequenceNumber, voiceSteamIds } = options;
  const sequences: Sequence[] = [];
  const playersOptions = buildPlayersOptions({
    players: match.players,
    highlightedSteamIds: steamIds,
    voiceSteamIds,
    playerVoicesEnabled: settings.playerVoicesEnabled,
  });
  for (const steamId of steamIds) {
    for (const { startTick, endTick } of getRoundRanges(options, steamId)) {
      sequences.push(
        buildPlayerSequence({
          steamId,
          startTick,
          endTick,
          settings,
          playersOptions,
          number: firstSequenceNumber + sequences.length,
        }),
      );
    }
  }

  return sequences;
}

type PlayerSequenceOptions = Pick<Sequence, 'number' | 'startTick' | 'endTick' | 'playersOptions'> & {
  settings: Options['settings'];
  steamId: string;
};

export function buildPlayerSequence({
  steamId,
  number,
  startTick,
  endTick,
  settings,
  playersOptions,
}: PlayerSequenceOptions): Sequence {
  return {
    number,
    startTick,
    endTick,
    showOnlyDeathNotices: settings.showOnlyDeathNotices,
    deathNoticesDuration: settings.deathNoticesDuration,
    showXRay: settings.showXRay,
    showAssists: settings.showAssists,
    recordAudio: settings.recordAudio,
    playerVoicesEnabled: playersOptions.some((options) => options.isVoiceEnabled),
    playersOptions,
    playerCameras: [
      {
        tick: startTick,
        playerSteamId: steamId,
        playerName: playersOptions.find((player) => player.steamId === steamId)?.playerName ?? '',
      },
    ],
    cameras: [],
  };
}
