import React, { useState } from 'react';
import { Trans } from '@lingui/react/macro';
import { Button } from 'csdm/ui/components/buttons/button';
import type { SelectOption } from 'csdm/ui/components/inputs/select';
import { Select } from 'csdm/ui/components/inputs/select';
import { useCurrentMatch } from '../use-current-match';
import {
  generatePlayersDeathsSequences,
  generatePlayersKillsSequences,
  generatePlayersRoundsSequences,
  playerSequencesOptionsChanged,
} from './sequences/sequences-actions';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from 'csdm/ui/dialogs/dialog';
import { CancelButton } from 'csdm/ui/components/buttons/cancel-button';
import { useDialog } from 'csdm/ui/components/dialogs/use-dialog';
import { useDispatch } from 'csdm/ui/store/use-dispatch';
import { PlayerSequenceEvent } from 'csdm/common/types/player-sequence-event';
import { WeaponsFilter } from 'csdm/ui/components/dropdown-filter/weapons-filter';
import { uniqueArray } from 'csdm/common/array/unique-array';
import type { Match } from 'csdm/common/types/match';
import { ExclamationTriangleIcon } from 'csdm/ui/icons/exclamation-triangle-icon';
import type { WeaponName } from 'csdm/common/types/counter-strike';
import { Perspective } from 'csdm/common/types/perspective';
import { assertNever } from 'csdm/common/assert-never';
import { useVideoSettings } from 'csdm/ui/settings/video/use-video-settings';
import { SecondsInput } from 'csdm/ui/components/inputs/seconds-input';
import { ConfirmButton } from 'csdm/ui/components/buttons/confirm-button';
import { PlayersSelect } from 'csdm/ui/components/inputs/select/players-select';
import { RoundsSelect } from 'csdm/ui/components/inputs/select/rounds-select';
import { Checkbox } from 'csdm/ui/components/inputs/checkbox';
import { useVideoState } from './use-video-state';
import { Game } from 'csdm/common/types/counter-strike';
import { PlayerVoicesCheckbox } from './player-voices-checkbox';
import { getPlayerHighlights } from 'csdm/common/video/sequences/get-player-highlights';
import type { PlayerSequencesOptions } from './sequences/player-sequences-options-reducer';
import { FragmovieRounds } from './fragmovie-rounds';

type SequenceEvent = PlayerSequencesOptions['event'];

function getVisibleWeapons(event: SequenceEvent, steamIds: string[], match: Match) {
  if (steamIds.length === 0 || event === 'fragmovie' || event === PlayerSequenceEvent.Rounds) {
    return [];
  }

  const key = event === PlayerSequenceEvent.Kills ? 'killerSteamId' : 'victimSteamId';

  return uniqueArray(
    match.kills
      .filter((kill) => {
        return steamIds.includes(kill[key]);
      })
      .map((kill) => kill.weaponName),
  );
}

function SelectPlayerDialog() {
  const dispatch = useDispatch();
  const match = useCurrentMatch();
  const { settings } = useVideoSettings();
  const { playerSequencesOptionsByDemoFilePath } = useVideoState();
  const { hideDialog } = useDialog();
  const options: SelectOption[] = match.players.map((player) => {
    return {
      value: player.steamId,
      label: player.name,
    };
  });
  const eventOptions: SelectOption<SequenceEvent>[] = [
    {
      value: PlayerSequenceEvent.Kills,
      label: <Trans context="Select option">Kill</Trans>,
    },
    {
      value: PlayerSequenceEvent.Deaths,
      label: <Trans context="Select option">Death</Trans>,
    },
    {
      value: PlayerSequenceEvent.Rounds,
      label: <Trans context="Select option">Round</Trans>,
    },
    {
      value: 'fragmovie',
      label: <Trans context="Select option">Fragmovie</Trans>,
    },
  ];
  const lastOptions = playerSequencesOptionsByDemoFilePath[match.demoFilePath];
  const [selectedSteamIds, setSelectedSteamIds] = useState(
    lastOptions?.steamIds ?? (options.length > 0 ? [options[0].value] : []),
  );
  const [selectedEvent, setSelectedEvent] = useState<SequenceEvent>(lastOptions?.event ?? PlayerSequenceEvent.Kills);
  const isFragmovie = selectedEvent === 'fragmovie';
  const [selectedRounds, setSelectedRounds] = useState<number[]>(
    lastOptions?.event === 'fragmovie' ? [] : (lastOptions?.rounds ?? []),
  );
  const [highlightRounds, setHighlightRounds] = useState<number[] | undefined>(
    lastOptions?.event === 'fragmovie' ? lastOptions.rounds : undefined,
  );
  const visibleWeapons = getVisibleWeapons(selectedEvent, selectedSteamIds, match);
  const [selectedWeapons, setSelectedWeapons] = useState<WeaponName[]>(lastOptions?.weapons ?? visibleWeapons);
  const [perspective, setPerspective] = useState<Perspective>(lastOptions?.perspective ?? Perspective.Player);
  const [startSecondsBeforeEvent, setStartSecondsBeforeEvent] = useState(lastOptions?.startSecondsBeforeEvent ?? 2);
  const [endSecondsAfterEvent, setEndSecondsAfterEvent] = useState(lastOptions?.endSecondsAfterEvent ?? 2);
  const [preserveExistingSequences, setPreserveExistingSequences] = useState(
    lastOptions?.preserveExistingSequences ?? false,
  );
  const allSteamIds = match.players.map((player) => player.steamId);
  const [voiceSteamIds, setVoiceSteamIds] = useState<string[]>(
    lastOptions?.voiceSteamIds ?? (settings.playerVoicesEnabled ? allSteamIds : []),
  );
  const highlights =
    isFragmovie && selectedSteamIds.length > 0
      ? getPlayerHighlights(match, selectedSteamIds[0], startSecondsBeforeEvent, endSecondsAfterEvent)
      : [];
  const rounds = isFragmovie
    ? highlights
        .filter(({ roundNumber }, index) => highlightRounds?.includes(roundNumber) ?? index === 0)
        .map(({ roundNumber }) => roundNumber)
    : selectedRounds;
  const canConfirm = selectedSteamIds.length > 0 && (!isFragmovie || rounds.length > 0);

  const onConfirm = () => {
    if (!canConfirm) {
      return;
    }

    dispatch(
      playerSequencesOptionsChanged({
        demoFilePath: match.demoFilePath,
        options: {
          event: selectedEvent,
          steamIds: selectedSteamIds,
          rounds,
          perspective,
          weapons: selectedWeapons,
          startSecondsBeforeEvent,
          endSecondsAfterEvent,
          preserveExistingSequences,
          voiceSteamIds,
        },
      }),
    );

    switch (selectedEvent) {
      case PlayerSequenceEvent.Deaths:
        dispatch(
          generatePlayersDeathsSequences({
            match,
            perspective,
            steamIds: selectedSteamIds,
            rounds,
            weapons: selectedWeapons,
            settings,
            startSecondsBeforeEvent,
            endSecondsAfterEvent,
            preserveExistingSequences,
            voiceSteamIds,
          }),
        );
        break;
      case PlayerSequenceEvent.Kills:
        dispatch(
          generatePlayersKillsSequences({
            match,
            perspective,
            steamIds: selectedSteamIds,
            rounds,
            weapons: selectedWeapons,
            settings,
            startSecondsBeforeEvent,
            endSecondsAfterEvent,
            preserveExistingSequences,
            voiceSteamIds,
          }),
        );
        break;
      case 'fragmovie':
      case PlayerSequenceEvent.Rounds:
        dispatch(
          generatePlayersRoundsSequences({
            match,
            fragmovie: isFragmovie,
            steamIds: selectedSteamIds,
            rounds,
            settings,
            startSecondsBeforeEvent,
            endSecondsAfterEvent,
            preserveExistingSequences,
            voiceSteamIds,
          }),
        );
        break;
      default:
        return assertNever(selectedEvent, `Unknown player sequence event: ${selectedEvent as string}`);
    }

    hideDialog();
  };

  const preserveExistingSequencesCheckbox = (
    <Checkbox
      label={<Trans context="Checkbox label">Preserve existing sequences</Trans>}
      isChecked={preserveExistingSequences}
      onChange={(event) => {
        setPreserveExistingSequences(event.target.checked);
      }}
    />
  );

  // Per player voice selection is only possible with CS2.
  const playerVoicesSelect =
    match.game === Game.CSGO ? (
      <PlayerVoicesCheckbox
        defaultChecked={voiceSteamIds.length > 0}
        onChange={(isChecked) => {
          setVoiceSteamIds(isChecked ? allSteamIds : []);
        }}
      />
    ) : (
      <PlayersSelect
        label={<Trans context="Players filter category">Player voices</Trans>}
        players={match.players}
        selectedSteamIds={voiceSteamIds}
        onChange={setVoiceSteamIds}
      />
    );

  const renderSelectedEventOptions = () => {
    if (isFragmovie || selectedEvent === PlayerSequenceEvent.Rounds) {
      return (
        <>
          <div className={isFragmovie ? 'grid grid-cols-2 gap-x-12' : 'flex flex-col gap-y-12'}>
            <SecondsInput
              key="round-start-delay"
              label={
                isFragmovie ? (
                  <Trans context="Input label">Seconds before the first kill</Trans>
                ) : (
                  <Trans context="Input label">Seconds before the round starts to start the sequence</Trans>
                )
              }
              defaultValue={startSecondsBeforeEvent}
              onChange={setStartSecondsBeforeEvent}
            />
            <SecondsInput
              key="round-end-delay"
              label={
                isFragmovie ? (
                  <Trans context="Input label">Seconds after the last kill or win</Trans>
                ) : (
                  <Trans context="Input label">
                    Seconds after the round ends or the player dies to stop the sequence
                  </Trans>
                )
              }
              defaultValue={endSecondsAfterEvent}
              onChange={setEndSecondsAfterEvent}
            />
          </div>
          {preserveExistingSequencesCheckbox}
        </>
      );
    }

    return (
      <>
        <div className="flex flex-col gap-y-8">
          <Select
            label={<Trans context="Select label">POV</Trans>}
            options={[
              {
                value: Perspective.Player,
                label: <Trans context="Select option">Player</Trans>,
              },
              {
                value: Perspective.Enemy,
                label: <Trans context="Select option">Enemy</Trans>,
              },
            ]}
            value={perspective}
            onChange={setPerspective}
          />
        </div>

        <SecondsInput
          label={<Trans context="Input label">Seconds before each kill to start the sequence</Trans>}
          defaultValue={startSecondsBeforeEvent}
          onChange={setStartSecondsBeforeEvent}
        />
        <SecondsInput
          label={<Trans context="Input label">Seconds after each kill to stop the sequence</Trans>}
          defaultValue={endSecondsAfterEvent}
          onChange={setEndSecondsAfterEvent}
        />

        {visibleWeapons.length > 0 ? (
          <WeaponsFilter
            weapons={visibleWeapons}
            selectedWeapons={selectedWeapons}
            hasActiveFilter={selectedWeapons.length > 0 && selectedWeapons.length !== visibleWeapons.length}
            onChange={(weapons) => {
              setSelectedWeapons(weapons);
            }}
          />
        ) : (
          <p>
            <Trans>No action found for this player</Trans>
          </p>
        )}

        {preserveExistingSequencesCheckbox}

        <div className="flex items-center gap-x-8">
          <ExclamationTriangleIcon className="size-20 text-orange-700" />
          <p className="text-caption">
            <Trans>
              If 2 actions occurred less than 10 seconds apart or 2 actions are less than 2 seconds apart, a single
              sequence will be generated.
            </Trans>
          </p>
        </div>
      </>
    );
  };

  return (
    <Dialog onEnterPressed={onConfirm}>
      <DialogHeader>
        <DialogTitle>
          <Trans context="Dialog title">Generate player's sequences</Trans>
        </DialogTitle>
      </DialogHeader>
      <DialogContent>
        <div className="flex w-[512px] flex-col gap-y-12">
          <div className="flex flex-col gap-y-8">
            <Select
              label={<Trans context="Select label">Event</Trans>}
              options={eventOptions}
              value={selectedEvent}
              onChange={(event) => {
                setSelectedEvent(event);
                if (event === 'fragmovie') {
                  setSelectedSteamIds(
                    selectedSteamIds.length > 0 ? selectedSteamIds.slice(0, 1) : allSteamIds.slice(0, 1),
                  );
                  setHighlightRounds(undefined);
                  setPreserveExistingSequences(true);
                }
                const selectedWeapons = getVisibleWeapons(event, selectedSteamIds, match);
                setSelectedWeapons(selectedWeapons);
              }}
            />
          </div>
          {isFragmovie ? (
            <>
              <div className="flex flex-col gap-y-8">
                <Select
                  label={<Trans context="Select label">Player</Trans>}
                  options={options}
                  value={selectedSteamIds[0]}
                  onChange={(steamId) => {
                    setSelectedSteamIds([steamId]);
                    setHighlightRounds(undefined);
                  }}
                />
              </div>
              <FragmovieRounds
                key={selectedSteamIds[0]}
                highlights={highlights}
                tickrate={match.tickrate}
                selectedRounds={rounds}
                onChange={setHighlightRounds}
              />
            </>
          ) : (
            <>
              <PlayersSelect
                players={match.players}
                selectedSteamIds={selectedSteamIds}
                onChange={(steamIds: string[]) => {
                  setSelectedSteamIds(steamIds);
                  const selectedWeapons = getVisibleWeapons(selectedEvent, steamIds, match);
                  setSelectedWeapons(selectedWeapons);
                }}
              />
              <RoundsSelect rounds={match.rounds} selectedRoundNumbers={selectedRounds} onChange={setSelectedRounds} />
            </>
          )}
          {playerVoicesSelect}
          {renderSelectedEventOptions()}
        </div>
      </DialogContent>
      <DialogFooter>
        <ConfirmButton onClick={onConfirm} isDisabled={!canConfirm} />
        <CancelButton onClick={hideDialog} />
      </DialogFooter>
    </Dialog>
  );
}

export function GeneratePlayerSequencesButton() {
  const { showDialog } = useDialog();

  const onClick = () => {
    showDialog(<SelectPlayerDialog />);
  };

  return (
    <Button onClick={onClick}>
      <Trans context="Button">Generate player's sequences</Trans>
    </Button>
  );
}
