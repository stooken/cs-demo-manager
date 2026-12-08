import React, { useState } from 'react';
import { Plural, Trans } from '@lingui/react/macro';
import { useNavigate } from 'react-router';
import type { BestClip } from 'csdm/common/video/sequences/get-best-clips';
import type { MatchTable } from 'csdm/common/types/match-table';
import { buildPlayersOptions } from 'csdm/common/video/sequences/build-players-options';
import { buildPlayerSequence } from 'csdm/common/video/sequences/build-players-rounds-sequences';
import { getNextSequenceNumber } from 'csdm/common/video/sequences/get-next-sequence-number';
import { Button, ButtonVariant } from 'csdm/ui/components/buttons/button';
import { useFormatDate } from 'csdm/ui/hooks/use-format-date';
import { useUpdateDemoLocation } from 'csdm/ui/hooks/use-update-demo-location';
import { useShowToast } from 'csdm/ui/components/toasts/use-show-toast';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { useWatchSequences } from 'csdm/ui/match/video/use-watch-sequences';
import { addSequence } from 'csdm/ui/match/video/sequences/sequences-actions';
import { useSequencesByDemoFilePath } from 'csdm/ui/match/video/sequences/use-sequences-by-demo-file-path';
import { useVideoSettings } from 'csdm/ui/settings/video/use-video-settings';
import { useLocale } from 'csdm/ui/settings/ui/use-locale';
import { buildMatchVideoPath } from 'csdm/ui/routes-paths';
import { getTimeElapsedBetweenTicks } from 'csdm/ui/match/get-time-elapsed-between-ticks';

type Props = {
  clip: BestClip;
  steamId: string;
  match: MatchTable;
  saved: boolean;
  onSave: () => void;
};

function Rating({ score }: { score: number }) {
  if (score >= 85) {
    return <Trans>Exceptional</Trans>;
  }
  if (score >= 65) {
    return <Trans>Great</Trans>;
  }
  if (score >= 45) {
    return <Trans>Strong</Trans>;
  }
  return <Trans>Highlight</Trans>;
}

export function ClipCard({ clip, steamId, match, saved, onSave }: Props) {
  const { roundNumber, startTick, endTick, kills, headshots, shots, clutch, score, points } = clip;
  const { kills: killPoints, pace, efficiency, headshots: headshotPoints, clutch: clutchPoints } = points;
  const { checksum, tickrate, mapName } = match;
  const formatDate = useFormatDate();
  const locale = useLocale();
  const span = clip.span.toLocaleString(locale, { maximumFractionDigits: 2 });
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const watch = useWatchSequences();
  const updateLocation = useUpdateDemoLocation();
  const showToast = useShowToast();
  const { settings } = useVideoSettings();
  const byPath = useSequencesByDemoFilePath();
  const [busy, setBusy] = useState(false);
  const [path, setPath] = useState(match.demoFilePath);
  const existing = byPath[path] ?? [];
  const added = existing.some(
    (sequence) =>
      sequence.startTick === startTick &&
      sequence.endTick === endTick &&
      sequence.playerCameras[0]?.playerSteamId === steamId,
  );

  const open = async (preview: boolean) => {
    setBusy(true);
    try {
      let demoFilePath = path;
      if (!(await window.csdm.pathExists(path))) {
        const newPath = await updateLocation(checksum);
        if (!newPath) {
          return;
        }
        setPath(newPath);
        demoFilePath = newPath;
      }
      const playersOptions = buildPlayersOptions({
        players: match.players,
        highlightedSteamIds: [steamId],
        voiceSteamIds: undefined,
        playerVoicesEnabled: settings.playerVoicesEnabled,
      });
      const sequence = buildPlayerSequence({
        steamId,
        startTick,
        endTick,
        settings,
        playersOptions,
        number: preview ? 1 : getNextSequenceNumber(byPath[demoFilePath] ?? []),
      });
      if (preview) {
        await watch({ ...match, demoFilePath }, [sequence]);
      } else {
        if (!added || demoFilePath !== path) {
          dispatch(addSequence({ demoFilePath, sequence }));
        }
        await navigate(buildMatchVideoPath(checksum));
      }
    } catch {
      showToast({ type: 'error', content: <Trans>Could not open the clip. Check the demo location.</Trans> });
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="flex flex-wrap items-center gap-16 rounded-8 border border-gray-300 bg-gray-75 p-16">
      <div className="flex w-168 flex-none flex-col items-center gap-4 border-r border-gray-300 pr-16">
        <div className="text-title text-blue-700 tabular-nums">
          {score}
          <span className="text-body text-gray-600">
            <Trans>/100</Trans>
          </span>
        </div>
        <div className="text-body-strong">
          <Rating score={score} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-12">
          <span className="text-body-strong">
            {mapName} · <Trans>Round {roundNumber}</Trans>
          </span>
          <span className="text-caption text-gray-600">
            {formatDate(match.date)} · {getTimeElapsedBetweenTicks({ startTick, endTick, tickrate })}
          </span>
        </div>
        <div className="flex flex-wrap gap-x-12">
          <span className="text-body-strong">
            {kills > 1 ? (
              <Trans>
                {kills} kills in {span}s
              </Trans>
            ) : (
              <Trans>1 kill</Trans>
            )}
          </span>
          {shots !== null && (
            <span>
              <Plural value={shots} one="# shot" other="# shots" />
            </span>
          )}
          {headshots > 0 && (
            <span>
              <Plural value={headshots} one="# headshot" other="# headshots" />
            </span>
          )}
          {clutch > 0 && (
            <span className="text-green-700">
              <Trans>Won 1v{clutch}</Trans>
            </span>
          )}
        </div>
        <details className="text-caption text-gray-600">
          <summary className="w-fit cursor-pointer hover:text-gray-900">
            <Trans>Why this score?</Trans>
          </summary>
          <div className="mt-4 flex flex-wrap gap-x-12">
            <span>
              <Trans>Kills +{killPoints}</Trans>
            </span>
            <span>
              <Trans>Pace +{pace}</Trans>
            </span>
            <span>
              <Trans>Headshots +{headshotPoints}</Trans>
            </span>
            <span>
              <Trans>Clutch +{clutchPoints}</Trans>
            </span>
            <span>
              {shots === null ? <Trans>Shot count unavailable</Trans> : <Trans>Shot efficiency +{efficiency}</Trans>}
            </span>
          </div>
          <p>
            <Trans>
              Pace measures time between kills. Shots count from the start of the clip through the last kill. Scores cap
              at 100.
            </Trans>
          </p>
        </details>
      </div>
      <div className="flex flex-wrap items-center gap-8">
        <Button onClick={onSave}>{saved ? <Trans>Unsave</Trans> : <Trans>Save</Trans>}</Button>
        <Button isDisabled={busy} onClick={() => open(true)}>
          <Trans>Watch</Trans>
        </Button>
        <Button isDisabled={busy} variant={ButtonVariant.Primary} onClick={() => open(false)}>
          {added ? <Trans>Open video</Trans> : <Trans>Add to video</Trans>}
        </Button>
      </div>
    </article>
  );
}
