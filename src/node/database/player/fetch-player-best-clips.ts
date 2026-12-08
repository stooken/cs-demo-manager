import { db } from 'csdm/node/database/database';
import { WeaponName } from 'csdm/common/types/counter-strike';
import { getBestClips } from 'csdm/common/video/sequences/get-best-clips';

export async function fetchPlayerBestClips(steamId: string, checksums: string[]) {
  if (checksums.length === 0) {
    return [];
  }

  const [kills, shots] = await Promise.all([
    db
      .selectFrom('kills as k')
      .innerJoin('rounds as r', (join) =>
        join.onRef('r.match_checksum', '=', 'k.match_checksum').onRef('r.number', '=', 'k.round_number'),
      )
      .innerJoin('demos as d', 'd.checksum', 'k.match_checksum')
      .leftJoin('clutches as c', (join) =>
        join
          .onRef('c.match_checksum', '=', 'k.match_checksum')
          .onRef('c.round_number', '=', 'k.round_number')
          .on('c.clutcher_steam_id', '=', steamId)
          .on('c.won', '=', true),
      )
      .select([
        'k.match_checksum as checksum',
        'k.round_number as roundNumber',
        'k.tick',
        'k.is_headshot as headshot',
        'k.weapon_type as weaponType',
        'c.opponent_count as clutch',
        'r.start_tick as roundStart',
        'r.end_tick as roundEnd',
        'r.end_officially_tick as officialEnd',
        'd.tickrate',
        'd.tick_count as tickCount',
      ])
      .where('k.match_checksum', 'in', checksums)
      .where('k.killer_steam_id', '=', steamId)
      .where('k.victim_steam_id', '!=', steamId)
      .whereRef('k.killer_side', '!=', 'k.victim_side')
      .execute(),
    db
      .selectFrom('shots')
      .select(['match_checksum as checksum', 'round_number as roundNumber', 'tick'])
      .where('match_checksum', 'in', checksums)
      .where('player_steam_id', '=', steamId)
      .where('weapon_name', 'not in', [
        WeaponName.Knife,
        WeaponName.Flashbang,
        WeaponName.Molotov,
        WeaponName.Incendiary,
        WeaponName.HEGrenade,
        WeaponName.Smoke,
        WeaponName.Decoy,
        WeaponName.Bomb,
        WeaponName.Unknown,
        WeaponName.World,
      ])
      .execute(),
  ]);

  const shotsByMatch = Map.groupBy(shots, (shot) => shot.checksum);
  return [...Map.groupBy(kills, (kill) => kill.checksum)].flatMap(([checksum, events]) => {
    const { tickrate, tickCount } = events[0];
    return getBestClips(checksum, tickrate, tickCount, events, shotsByMatch.get(checksum) ?? []);
  });
}
