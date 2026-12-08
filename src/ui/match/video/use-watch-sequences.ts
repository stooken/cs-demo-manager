import { useVideoSettings } from 'csdm/ui/settings/video/use-video-settings';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import type { WatchVideoSequencesPayload } from 'csdm/common/types/video';
import { isErrorCode } from 'csdm/common/is-error-code';
import { ErrorCode } from 'csdm/common/error-code';
import { getPlaybackErrorMessageFromErrorCode } from 'csdm/ui/shared/get-playback-error-from-error-code';
import { useShowToast } from 'csdm/ui/components/toasts/use-show-toast';

import type { Match } from 'csdm/common/types/match';
import type { Sequence } from 'csdm/common/types/sequence';

type PlaybackMatch = Pick<Match, 'checksum' | 'game' | 'tickrate' | 'demoFilePath' | 'mapName'>;

export function useWatchSequences() {
  const showToast = useShowToast();
  const { settings } = useVideoSettings();
  const client = useWebSocketClient();

  return async (match: PlaybackMatch, sequences: Sequence[]) => {
    try {
      const payload: WatchVideoSequencesPayload = {
        ...settings,
        checksum: match.checksum,
        game: match.game,
        tickrate: match.tickrate,
        demoPath: match.demoFilePath,
        mapName: match.mapName,
        sequences,
      };
      await client.send({
        name: RendererClientMessageName.WatchVideoSequences,
        payload,
      });
    } catch (error) {
      const errorCode = isErrorCode(error) ? error : ErrorCode.UnknownError;
      const message = getPlaybackErrorMessageFromErrorCode(errorCode, match.game);
      showToast({
        type: 'error',
        content: message,
      });
    }
  };
}
