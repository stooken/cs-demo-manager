import React from 'react';
import { Plural, Trans } from '@lingui/react/macro';
import type { PlayerHighlight } from 'csdm/common/video/sequences/get-player-highlights';
import { FilterSelection } from 'csdm/ui/components/dropdown-filter/filter-selection';
import { Checkbox } from 'csdm/ui/components/inputs/checkbox';
import { getTimeElapsedBetweenTicks } from 'csdm/ui/match/get-time-elapsed-between-ticks';

type Props = {
  highlights: PlayerHighlight[];
  tickrate: number;
  selectedRounds: number[];
  onChange: (rounds: number[]) => void;
};

export function FragmovieRounds({ highlights, tickrate, selectedRounds, onChange }: Props) {
  if (highlights.length === 0) {
    return (
      <p>
        <Trans>No enemy kills found for this player.</Trans>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-y-8">
      <div className="flex items-baseline justify-between">
        <p>
          <Trans>Highlights, best first</Trans>
        </p>
        <FilterSelection
          onSelectAllClick={() => onChange(highlights.map((highlight) => highlight.roundNumber))}
          onDeselectAllClick={() => onChange([])}
        />
      </div>
      <div className="flex max-h-168 flex-col gap-y-4 overflow-y-auto rounded-4 border border-gray-300 p-8">
        {highlights.map(({ roundNumber, killCount, headshotCount, clutchOpponents, startTick, endTick }) => (
          <div key={roundNumber} className="flex flex-none items-center justify-between gap-x-8">
            <Checkbox
              isChecked={selectedRounds.includes(roundNumber)}
              onChange={(event) => {
                onChange(
                  event.target.checked
                    ? [...selectedRounds, roundNumber]
                    : selectedRounds.filter((number) => number !== roundNumber),
                );
              }}
              label={
                <span className="flex flex-wrap items-baseline gap-x-12">
                  <span className="text-body-strong">
                    <Trans>Round {roundNumber}</Trans>
                  </span>
                  <span>
                    <Plural value={killCount} one="# kill" other="# kills" />
                  </span>
                  {clutchOpponents > 0 && (
                    <span className="text-green-700">
                      <Trans>Won 1v{clutchOpponents}</Trans>
                    </span>
                  )}
                  {headshotCount > 0 && (
                    <span className="text-gray-600">
                      <Plural value={headshotCount} one="# headshot" other="# headshots" />
                    </span>
                  )}
                </span>
              }
            />
            <span className="text-caption text-gray-600 tabular-nums">
              {getTimeElapsedBetweenTicks({ startTick, endTick, tickrate })}
            </span>
          </div>
        ))}
      </div>
      <p className="text-caption text-gray-600">
        <Trans>Clips follow match order. Won clutches play to the end of the round.</Trans>
      </p>
    </div>
  );
}
