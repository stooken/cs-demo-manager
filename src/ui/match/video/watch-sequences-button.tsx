import React from 'react';
import { Trans } from '@lingui/react/macro';
import { Button } from 'csdm/ui/components/buttons/button';
import { useCurrentMatchSequences } from './sequences/use-current-match-sequences';
import { useCurrentMatch } from '../use-current-match';
import { useWatchSequences } from './use-watch-sequences';

export function WatchSequencesButton() {
  const match = useCurrentMatch();
  const sequences = useCurrentMatchSequences();
  const watchSequences = useWatchSequences();
  const onClick = () => watchSequences(match, sequences);
  const isDisabled = sequences.length === 0;

  return (
    <Button onClick={onClick} isDisabled={isDisabled}>
      <Trans context="Button">Watch sequences</Trans>
    </Button>
  );
}
