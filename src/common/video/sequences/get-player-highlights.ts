import type { Match } from 'csdm/common/types/match';

export type PlayerHighlight = {
  roundNumber: number;
  killCount: number;
  headshotCount: number;
  clutchOpponents: number;
  killSpanTicks: number;
  startTick: number;
  endTick: number;
};

export function getPlayerHighlights(
  match: Match,
  steamId: string,
  startSecondsBeforeEvent: number,
  endSecondsAfterEvent: number,
) {
  const kills = match.kills.filter(
    (kill) => kill.killerSteamId === steamId && kill.victimSteamId !== steamId && kill.killerSide !== kill.victimSide,
  );
  const killsByRound = Map.groupBy(kills, (kill) => kill.roundNumber);
  const highlights: PlayerHighlight[] = [];
  const ticksBefore = Math.round(startSecondsBeforeEvent * match.tickrate);
  const ticksAfter = Math.round(endSecondsAfterEvent * match.tickrate);

  for (const round of match.rounds) {
    const roundKills = killsByRound.get(round.number);
    if (!roundKills) {
      continue;
    }

    const clutch = match.clutches.find(
      (clutch) => clutch.roundNumber === round.number && clutch.clutcherSteamId === steamId && clutch.won,
    );
    const ticks = roundKills.map((kill) => kill.tick);
    const firstKillTick = Math.min(...ticks);
    const lastKillTick = Math.max(...ticks);
    // Keep the outcome of a won clutch, even if it was decided after the final kill.
    const lastEventTick = clutch ? Math.max(lastKillTick, round.endTick) : lastKillTick;
    const roundStart = Math.max(1, round.startTick);
    const roundEnd = Math.min(match.tickCount, round.endOfficiallyTick);
    if (firstKillTick < roundStart || lastKillTick > roundEnd || roundEnd <= roundStart) {
      continue;
    }

    // A single kill with zero padding still needs a positive duration.
    const startTick = Math.min(roundEnd - 1, Math.max(roundStart, firstKillTick - ticksBefore));
    const endTick = Math.max(startTick + 1, Math.min(roundEnd, lastEventTick + ticksAfter));
    highlights.push({
      roundNumber: round.number,
      killCount: roundKills.length,
      headshotCount: roundKills.filter((kill) => kill.isHeadshot).length,
      clutchOpponents: clutch?.opponentCount ?? 0,
      killSpanTicks: lastKillTick - firstKillTick,
      startTick,
      endTick,
    });
  }

  return highlights.sort(
    (a, b) =>
      b.killCount - a.killCount ||
      b.clutchOpponents - a.clutchOpponents ||
      b.headshotCount - a.headshotCount ||
      a.killSpanTicks - b.killSpanTicks ||
      a.roundNumber - b.roundNumber,
  );
}
