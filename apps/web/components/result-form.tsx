'use client';

import { TFT_LOBBY_SEATS } from '@tacticians-arena/contracts/constants';
import {
  type ErrorResponse,
  type LobbyView,
  type TournamentDetail,
  type TournamentEntrant,
  type TournamentGameView,
} from '@tacticians-arena/contracts';
import { useState, type FormEvent } from 'react';
import { Button, FormError } from '@/components/form';
import { api } from '@/lib/api';
import { ordinal } from '@/lib/tournaments';

/** Placements for one lobby: a select per player, 1st to 8th or no-show. */
export function ResultForm({
  t,
  game,
  lobby,
  names,
  onDone,
  onCancel,
  compact = false,
}: {
  t: TournamentDetail;
  game: TournamentGameView;
  lobby: LobbyView;
  names: Map<string, TournamentEntrant>;
  onDone: () => void;
  onCancel?: () => void;
  /** Hides the how-to note, for screens that show it once for many lobbies. */
  compact?: boolean;
}) {
  const initial = Object.fromEntries(
    lobby.entrants.map((id) => {
      const p = lobby.result?.placements.find((x) => x.entrantId === id);
      return [id, p?.noShow ? 'noshow' : p?.placement ? String(p.placement) : ''];
    }),
  );
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ErrorResponse | null>(null);

  const used = Object.values(values).filter((v) => v && v !== 'noshow');
  const duplicates = new Set(used.filter((v, i) => used.indexOf(v) !== i));
  const missing = lobby.entrants.filter((id) => !values[id]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    const res = await api(
      'PUT',
      `/tournaments/${t.id}/games/${game.sequence}/lobbies/${lobby.index}/result`,
      {
        placements: lobby.entrants.map((entrantId) =>
          values[entrantId] === 'noshow'
            ? { entrantId, noShow: true }
            : { entrantId, placement: Number(values[entrantId]) },
        ),
      },
    );
    setPending(false);
    if (res.ok) onDone();
    else setError(res.error);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      {!compact && (
        <p className="text-xs text-muted">
          Enter the in-game placement Riot shows, 1 to 8. Fillers are skipped automatically, so gaps
          are fine. Players who did not play are no-shows and count as last.
        </p>
      )}
      {lobby.entrants.map((id) => (
        <label key={id} className="flex items-center justify-between gap-3 text-sm">
          <span>
            <span className="font-medium">{names.get(id)?.username}</span>{' '}
            <span className="text-muted">{names.get(id)?.riotId}</span>
          </span>
          <select
            value={values[id]}
            onChange={(e) => setValues({ ...values, [id]: e.target.value })}
            className={`rounded-md border bg-background px-2 py-1 ${
              duplicates.has(values[id] ?? '') ? 'border-warning' : 'border-border'
            }`}
          >
            <option value="">–</option>
            {Array.from({ length: TFT_LOBBY_SEATS }, (_, i) => (
              <option key={i} value={String(i + 1)}>
                {ordinal(i + 1)}
              </option>
            ))}
            <option value="noshow">No-show</option>
          </select>
        </label>
      ))}
      {duplicates.size > 0 && (
        <p className="text-sm text-warning">Two players have the same placement.</p>
      )}
      <FormError error={error} />
      <div className="flex gap-3">
        <Button pending={pending} disabled={pending || missing.length > 0 || duplicates.size > 0}>
          Save results
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
