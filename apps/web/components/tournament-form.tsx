'use client';

import {
  DEFAULT_POINTS_TABLE,
  RIOT_PLATFORMS,
  TFT_LOBBY_SEATS,
  COMMON_TIME_ZONES,
  EVENT_TIME_ZONE,
  utcToZonedTime,
  zoneCity,
  zoneOffsetMs,
  zonedTimeToUtc,
} from '@tacticians-arena/contracts/constants';
import {
  type CreateTournamentRequest,
  type ErrorResponse,
  type PointsStageConfig,
  type RiotPlatform,
  type TournamentConfig,
  type TournamentDetail,
} from '@tacticians-arena/contracts';
import { EngineError, planTop4Cut } from '@tacticians-arena/engine';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button, FormError } from '@/components/form';
import { api } from '@/lib/api';
import { ordinal } from '@/lib/tournaments';

type Stage = {
  games: string;
  advance: string;
  carryOverPoints: boolean;
  reseed: PointsStageConfig['reseed'];
};

const inputClass =
  'rounded-md border border-border bg-background px-3 py-2 text-base outline-none focus:border-primary';

/** 19:00 a week from now, in the zone: the community's usual start. */
function defaultStart(zone: string): string {
  return `${utcToZonedTime(new Date(Date.now() + 7 * 24 * 3600_000).toISOString(), zone).slice(0, 10)}T19:00`;
}

/** "19:00 Sofia = 12:00 your time (New York)", or null when it would say nothing new. */
function startHint(local: string, zone: string, viewerZone: string | null): string | null {
  const utc = zonedTimeToUtc(local, zone);
  if (!utc || !viewerZone) return null;
  const theirs = utcToZonedTime(utc, viewerZone);
  if (zoneOffsetMs(zone, Date.parse(utc)) === zoneOffsetMs(viewerZone, Date.parse(utc))) {
    return 'Players see it in their own time zone.';
  }
  const day = theirs.slice(0, 10) === local.slice(0, 10) ? '' : ` on ${theirs.slice(5, 10)}`;
  return `${local.slice(11)} ${zoneCity(zone)} = ${theirs.slice(11)}${day} your time (${zoneCity(viewerZone)}). Players see it in their own time zone.`;
}

function initialStages(config?: TournamentConfig): Stage[] {
  if (config?.format === 'POINTS') {
    return config.stages.map((s) => ({
      games: String(s.games),
      advance: s.advance === undefined ? '' : String(s.advance),
      carryOverPoints: s.carryOverPoints,
      reseed: s.reseed,
    }));
  }
  return [
    { games: '3', advance: '8', carryOverPoints: true, reseed: 'snake' },
    { games: '3', advance: '', carryOverPoints: false, reseed: 'none' },
  ];
}

export function TournamentForm({ existing }: { existing?: TournamentDetail }) {
  const config = existing?.config;
  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [platform, setPlatform] = useState<RiotPlatform>(existing?.platform ?? 'EUW1');
  const [zone, setZone] = useState(EVENT_TIME_ZONE);
  const [startsAt, setStartsAt] = useState(() =>
    existing ? utcToZonedTime(existing.startsAt, EVENT_TIME_ZONE) : defaultStart(EVENT_TIME_ZONE),
  );
  // The organizer's own zone, known only in the browser.
  const [viewerZone, setViewerZone] = useState<string | null>(null);
  useEffect(() => setViewerZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  const zones =
    viewerZone && !COMMON_TIME_ZONES.includes(viewerZone)
      ? [...COMMON_TIME_ZONES, viewerZone]
      : COMMON_TIME_ZONES;
  const [maxPlayers, setMaxPlayers] = useState(String(existing?.maxPlayers ?? 64));
  const [requireConfirmed, setRequireConfirmed] = useState(
    existing?.requireConfirmedRiotId ?? true,
  );
  const [format, setFormat] = useState<TournamentConfig['format']>(config?.format ?? 'TOP4_CUT');
  const [assignment, setAssignment] = useState<'snake' | 'random'>(
    config?.format === 'TOP4_CUT' ? config.assignment : 'snake',
  );
  const [points, setPoints] = useState<string[]>(
    (config?.format === 'POINTS' ? config.pointsByPlacement : DEFAULT_POINTS_TABLE).map(String),
  );
  const [stages, setStages] = useState<Stage[]>(initialStages(config));
  const [initialAssignment, setInitialAssignment] = useState<'snake' | 'random'>(
    config?.format === 'POINTS' ? config.initialAssignment : 'snake',
  );
  const [finalTiebreak, setFinalTiebreak] = useState<'shared' | 'random'>(
    config?.format === 'POINTS' ? config.finalTiebreak : 'shared',
  );
  const [error, setError] = useState<ErrorResponse | null>(null);
  const [pending, setPending] = useState(false);

  function buildConfig(): TournamentConfig {
    if (format === 'TOP4_CUT') return { format, assignment };
    return {
      format,
      pointsByPlacement: points.map((p) => Number(p)),
      stages: stages.map((s, i) => ({
        games: Number(s.games),
        ...(i < stages.length - 1 ? { advance: Number(s.advance) } : {}),
        carryOverPoints: s.carryOverPoints,
        reseed: s.reseed,
      })),
      initialAssignment,
      finalTiebreak,
    };
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body: CreateTournamentRequest = {
      name,
      description: description.trim() ? description : null,
      platform,
      startsAt: zonedTimeToUtc(startsAt, zone) ?? '',
      maxPlayers: Number(maxPlayers),
      requireConfirmedRiotId: requireConfirmed,
      config: buildConfig(),
    };
    setPending(true);
    const res = existing
      ? await api('PATCH', `/tournaments/${existing.id}`, body)
      : await api<{ id: string }>('POST', '/tournaments', body);
    setPending(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const id = existing?.id ?? (res.data as { id: string }).id;
    window.location.assign(`/tournaments/${id}`);
  }

  const errors = (key: string) => error?.fieldErrors?.[key];
  const configErrors = Object.entries(error?.fieldErrors ?? {}).filter(([k]) =>
    k.startsWith('config.'),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <fieldset className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
        <legend className="px-1 text-lg font-semibold">Event</legend>
        <Labeled label="Name" errors={errors('name')}>
          <input
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="Friday Night Cup"
          />
        </Labeled>
        <Labeled
          label="Description"
          hint="Rules, prizes, Discord link. Optional."
          errors={errors('description')}
        >
          <textarea
            className={`${inputClass} min-h-24`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
          />
        </Labeled>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled
            label="Starts"
            hint={startHint(startsAt, zone, viewerZone) ?? undefined}
            errors={errors('startsAt')}
          >
            <input
              type="datetime-local"
              className={inputClass}
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
            />
          </Labeled>
          <Labeled label="Time zone of the start time">
            <select className={inputClass} value={zone} onChange={(e) => setZone(e.target.value)}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {zoneCity(z)}
                  {z === viewerZone ? ' (your time zone)' : ''}
                </option>
              ))}
            </select>
          </Labeled>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label="Server" errors={errors('platform')}>
            <select
              className={inputClass}
              value={platform}
              onChange={(e) => setPlatform(e.target.value as RiotPlatform)}
            >
              {RIOT_PLATFORMS.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Labeled>
          <Labeled label="Player limit" errors={errors('maxPlayers')}>
            <input
              type="number"
              min={2}
              max={512}
              className={inputClass}
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(e.target.value)}
            />
          </Labeled>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={requireConfirmed}
            onChange={(e) => setRequireConfirmed(e.target.checked)}
          />
          <span>
            Require a confirmed Riot ID
            <span className="block text-muted">
              Players confirm their Riot ID on their profile before they can register. Turning this
              on later does not remove players who already registered.
            </span>
          </span>
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
        <legend className="px-1 text-lg font-semibold">Format</legend>
        {existing && existing.registeredCount > 0 && (
          <p className="text-sm text-warning">
            Players have already registered. Tell them if you change the format.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <FormatChoice
            selected={format === 'TOP4_CUT'}
            onSelect={() => setFormat('TOP4_CUT')}
            title="Top 4 cut"
            text="Direct elimination. The top 4 of every lobby advance, lobbies re-form, until a final lobby of 8."
          />
          <FormatChoice
            selected={format === 'POINTS'}
            onSelect={() => setFormat('POINTS')}
            title="Points"
            text="Points per placement over several games, with cuts between stages and a final lobby."
          />
        </div>

        {format === 'TOP4_CUT' ? (
          <>
            <Labeled
              label="Lobbies each round"
              hint="Snake keeps lobbies balanced by seed or results."
            >
              <select
                className={inputClass}
                value={assignment}
                onChange={(e) => setAssignment(e.target.value as 'snake' | 'random')}
              >
                <option value="snake">Snake (balanced)</option>
                <option value="random">Random</option>
              </select>
            </Labeled>
            <Top4Preview players={Number(maxPlayers)} />
          </>
        ) : (
          <PointsFields
            points={points}
            setPoints={setPoints}
            stages={stages}
            setStages={setStages}
            initialAssignment={initialAssignment}
            setInitialAssignment={setInitialAssignment}
            finalTiebreak={finalTiebreak}
            setFinalTiebreak={setFinalTiebreak}
          />
        )}
        {configErrors.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm text-warning">
            {configErrors.flatMap(([k, msgs]) => msgs.map((m) => <li key={k + m}>{m}</li>))}
          </ul>
        )}
      </fieldset>

      <FormError error={error} />
      {error?.code === 'validation_failed' && (
        <p className="text-sm text-warning">Some fields need fixing.</p>
      )}
      <div className="flex gap-3">
        <Button pending={pending}>{existing ? 'Save changes' : 'Create draft'}</Button>
        <a
          href={existing ? `/tournaments/${existing.id}` : '/tournaments'}
          className="rounded-md border border-border px-4 py-2 font-medium hover:border-primary"
        >
          Cancel
        </a>
      </div>
    </form>
  );
}

function Labeled({
  label,
  hint,
  errors,
  children,
}: {
  label: string;
  hint?: string;
  errors?: string[];
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && !errors && <span className="text-muted">{hint}</span>}
      {errors?.map((m) => (
        <span key={m} className="text-warning">
          {m}
        </span>
      ))}
    </label>
  );
}

function FormatChoice({
  selected,
  onSelect,
  title,
  text,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  text: string;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex flex-col gap-1 rounded-md border p-4 text-left ${
        selected ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/60'
      }`}
    >
      <span className="font-semibold">{title}</span>
      <span className="text-sm text-muted">{text}</span>
    </button>
  );
}

function Top4Preview({ players }: { players: number }) {
  let plan: number[] | null = null;
  try {
    plan = Number.isInteger(players) && players >= 2 ? planTop4Cut(players) : null;
  } catch (e) {
    if (!(e instanceof EngineError)) throw e;
  }
  if (!plan) return null;
  return (
    <p className="text-sm text-muted">
      With a full field of {players}:{' '}
      {plan.map((n, i) => (i === plan.length - 1 ? `final ${n}` : n)).join(' → ')}. Fewer players
      means fewer rounds.
    </p>
  );
}

function PointsFields(props: {
  points: string[];
  setPoints: (p: string[]) => void;
  stages: Stage[];
  setStages: (s: Stage[]) => void;
  initialAssignment: 'snake' | 'random';
  setInitialAssignment: (v: 'snake' | 'random') => void;
  finalTiebreak: 'shared' | 'random';
  setFinalTiebreak: (v: 'shared' | 'random') => void;
}) {
  const { points, setPoints, stages, setStages } = props;
  const update = (i: number, patch: Partial<Stage>) =>
    setStages(stages.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">Points per placement</span>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {Array.from({ length: TFT_LOBBY_SEATS }, (_, i) => (
            <label key={i} className="flex flex-col gap-1 text-xs text-muted">
              {ordinal(i + 1)}
              <input
                type="number"
                min={0}
                className={inputClass}
                value={points[i] ?? ''}
                onChange={(e) => setPoints(points.map((p, j) => (j === i ? e.target.value : p)))}
              />
            </label>
          ))}
        </div>
        <span className="text-xs text-muted">
          A lower placement can never earn more than the one above it.
        </span>
      </div>

      <div className="flex flex-col gap-3">
        <span className="text-sm font-medium">Stages</span>
        {stages.map((s, i) => {
          const last = i === stages.length - 1;
          return (
            <div
              key={i}
              className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-[6rem_1fr_1fr_1.6fr_auto] sm:items-end"
            >
              <span className="self-center text-sm font-medium">
                Stage {i + 1}
                {last ? ' (final)' : ''}
              </span>
              <label className="flex flex-col gap-1 text-xs text-muted">
                Games
                <input
                  type="number"
                  min={1}
                  className={inputClass}
                  value={s.games}
                  onChange={(e) => update(i, { games: e.target.value })}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted">
                {last ? 'No cut after the last stage' : 'Players who advance'}
                <input
                  type="number"
                  min={2}
                  className={inputClass}
                  value={last ? '' : s.advance}
                  disabled={last}
                  onChange={(e) => update(i, { advance: e.target.value })}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted">
                Lobbies between games
                <select
                  className={inputClass}
                  value={s.reseed}
                  onChange={(e) => update(i, { reseed: e.target.value as Stage['reseed'] })}
                >
                  <option value="snake">Re-seed by standings</option>
                  <option value="random">Random</option>
                  <option value="none">Keep the same lobbies</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={s.carryOverPoints}
                  disabled={i === 0}
                  onChange={(e) => update(i, { carryOverPoints: e.target.checked })}
                />
                Carry points over
              </label>
            </div>
          );
        })}
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-md border border-border px-3 py-1.5 text-sm hover:border-primary"
            onClick={() =>
              setStages([
                ...stages.slice(0, -1),
                { ...(stages.at(-1) as Stage), advance: stages.at(-1)?.advance || '8' },
                { games: '3', advance: '', carryOverPoints: false, reseed: 'none' },
              ])
            }
          >
            Add a stage
          </button>
          {stages.length > 1 && (
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1.5 text-sm hover:border-primary"
              onClick={() => setStages(stages.slice(0, -1))}
            >
              Remove last stage
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">First game lobbies</span>
          <select
            className={inputClass}
            value={props.initialAssignment}
            onChange={(e) => props.setInitialAssignment(e.target.value as 'snake' | 'random')}
          >
            <option value="snake">Snake by seed</option>
            <option value="random">Random</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Ties after every tiebreaker</span>
          <select
            className={inputClass}
            value={props.finalTiebreak}
            onChange={(e) => props.setFinalTiebreak(e.target.value as 'shared' | 'random')}
          >
            <option value="shared">Share the rank</option>
            <option value="random">Random draw</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-muted">
        Tiebreakers: most 1st places, most top 4s, then better placements, then the most recent
        game. A tie on a cut line is always settled by a draw.
      </p>
    </>
  );
}
