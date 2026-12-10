'use client';

import type {
  ErrorResponse,
  ImportResultResponse,
  TournamentDetail,
  TournamentGameView,
} from '@tacticians-arena/contracts';
import { useState } from 'react';
import { FormError } from '@/components/form';
import { api } from '@/lib/api';

/** "Fetch from Riot": looks for the lobby's finished game in Riot match history. */
export function RiotImportButton({
  t,
  game,
  lobbyIndex,
  onImported,
}: {
  t: TournamentDetail;
  game: TournamentGameView;
  lobbyIndex: number;
  onImported: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<ErrorResponse | null>(null);

  async function fetchFromRiot() {
    setBusy(true);
    setMessage(null);
    setError(null);
    const res = await api<ImportResultResponse>(
      'POST',
      `/tournaments/${t.id}/games/${game.sequence}/lobbies/${lobbyIndex}/import`,
    );
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setMessage(res.data.message);
    if (res.data.imported) onImported();
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={fetchFromRiot}
        disabled={busy}
        className="self-start rounded-md border border-border px-3 py-1.5 text-sm hover:border-primary disabled:opacity-60"
      >
        {busy ? 'Asking Riot…' : 'Fetch from Riot'}
      </button>
      {message && <p className="text-xs text-muted">{message}</p>}
      <FormError error={error} />
    </div>
  );
}

/** Small note on a result that came from Riot. */
export function RiotSourceNote({ matchId }: { matchId: string | null }) {
  return (
    <p className="text-xs text-muted" title={matchId ?? undefined}>
      Imported from Riot{matchId ? ` (match ${matchId})` : ''}
    </p>
  );
}
