import { fetchPlayerBestClips } from 'csdm/node/database/player/fetch-player-best-clips';
import { handleError } from '../../handle-error';

export type FetchPlayerBestClipsPayload = { steamId: string; checksums: string[] };

export async function fetchPlayerBestClipsHandler({ steamId, checksums }: FetchPlayerBestClipsPayload) {
  try {
    return await fetchPlayerBestClips(steamId, checksums);
  } catch (error) {
    handleError(error, 'Error while loading best clips');
  }
}
