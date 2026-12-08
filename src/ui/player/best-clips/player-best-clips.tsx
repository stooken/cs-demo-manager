import React, { useEffect, useState } from 'react';
import { Plural, Trans } from '@lingui/react/macro';
import { compareClips, type BestClip } from 'csdm/common/video/sequences/get-best-clips';
import { RendererClientMessageName } from 'csdm/server/messages/renderer-client-message-name';
import { useWebSocketClient } from 'csdm/ui/hooks/use-web-socket-client';
import { Button } from 'csdm/ui/components/buttons/button';
import { Checkbox } from 'csdm/ui/components/inputs/checkbox';
import { Select } from 'csdm/ui/components/inputs/select';
import { useShowToast } from 'csdm/ui/components/toasts/use-show-toast';
import { Message } from 'csdm/ui/components/message';
import { usePlayer } from '../use-player';
import { ClipCard } from './clip-card';

function clipId(clip: BestClip) {
  return `${clip.checksum}-${clip.roundNumber}`;
}

function loadBookmarks(key: string): string[] {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function PlayerBestClips() {
  const { steamId } = usePlayer();
  return <ClipList key={steamId} />;
}

function ClipList() {
  const { matches, steamId } = usePlayer();
  const client = useWebSocketClient();
  const showToast = useShowToast();
  const [clips, setClips] = useState<BestClip[]>([]);
  const [processed, setProcessed] = useState(0);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [sort, setSort] = useState('score');
  const [limit, setLimit] = useState(24);
  const [savedOnly, setSavedOnly] = useState(false);
  const key = `best-clips-${steamId}`;
  const [bookmarks, setBookmarks] = useState(() => loadBookmarks(key));

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setProcessed(0);
      setClips([]);
      setFailed(false);
      try {
        // Only scan the matches included by the player's current filters. Stop between batches on navigation.
        const batchSize = 50;
        for (let offset = 0; offset < matches.length; offset += batchSize) {
          const checksums = matches.slice(offset, offset + batchSize).map((match) => match.checksum);
          const batch = await client.send({
            name: RendererClientMessageName.FetchPlayerBestClips,
            payload: { steamId, checksums },
          });
          if (cancelled) {
            return;
          }
          setClips((previous) => [...previous, ...batch]);
          setProcessed(offset + checksums.length);
        }
      } catch {
        if (!cancelled) {
          setFailed(true);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [client, steamId, matches, retry]);

  const toggleBookmark = (id: string) => {
    const next = bookmarks.includes(id) ? bookmarks.filter((item) => item !== id) : [...bookmarks, id];
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
      setBookmarks(next);
    } catch {
      showToast({ type: 'error', content: <Trans>Could not save bookmarks on this device.</Trans> });
    }
  };

  const byMatch = new Map(matches.map((match) => [match.checksum, match]));
  const saved = new Set(bookmarks);
  const results = clips.flatMap((clip) => {
    const match = byMatch.get(clip.checksum);
    return match && (!savedOnly || saved.has(clipId(clip))) ? [{ clip, match }] : [];
  });
  results.sort((a, b) => {
    const date = b.match.date.localeCompare(a.match.date);
    const rating = compareClips(a.clip, b.clip);
    return sort === 'score' ? rating || date : date || a.match.checksum.localeCompare(b.match.checksum) || rating;
  });

  const count = matches.length;
  const loading = !failed && processed < count;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-12 p-16">
      <div className="flex flex-wrap items-center justify-between gap-12">
        <div>
          <h2 className="text-subtitle">
            <Plural value={results.length} one="# clip" other="# clips" />
          </h2>
          <p className="text-gray-600">
            {loading ? (
              <Trans>
                Checking {processed} of {count} matches…
              </Trans>
            ) : (
              <Trans>Up to three rounds per match. Saved clips are bookmarked on this device.</Trans>
            )}
          </p>
        </div>
        <div className="flex items-center gap-16">
          <Checkbox
            label={<Trans>Saved only</Trans>}
            isChecked={savedOnly}
            onChange={(event) => setSavedOnly(event.target.checked)}
          />
          <Select
            value={sort}
            onChange={setSort}
            options={[
              { value: 'score', label: <Trans>Highest rated</Trans> },
              { value: 'date', label: <Trans>Newest matches</Trans> },
            ]}
          />
        </div>
      </div>
      {failed && (
        <div className="flex items-center gap-8">
          <Trans>Some matches could not be checked.</Trans>
          <Button onClick={() => setRetry(retry + 1)}>
            <Trans>Retry</Trans>
          </Button>
        </div>
      )}
      {!loading && !failed && results.length === 0 && (
        <Message
          message={
            savedOnly ? (
              <Trans>No saved clips match these filters.</Trans>
            ) : (
              <Trans>No enemy kills found in these matches.</Trans>
            )
          }
        />
      )}
      <div key={sort + savedOnly} className="flex min-h-0 flex-col gap-8 overflow-y-auto">
        {results.slice(0, limit).map(({ clip, match }) => {
          const id = clipId(clip);
          return (
            <ClipCard
              key={id}
              clip={clip}
              match={match}
              steamId={steamId}
              saved={saved.has(id)}
              onSave={() => toggleBookmark(id)}
            />
          );
        })}
        {results.length > limit && (
          <div className="self-center">
            <Button onClick={() => setLimit(limit + 24)}>
              <Trans>Show more clips</Trans>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
