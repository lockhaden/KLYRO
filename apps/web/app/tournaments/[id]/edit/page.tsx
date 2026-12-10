'use client';

import { useParams } from 'next/navigation';
import { TournamentForm } from '@/components/tournament-form';
import { useTournament } from '@/lib/tournaments';

export default function EditTournamentPage() {
  const { id } = useParams<{ id: string }>();
  const { data, missing } = useTournament(id);
  const started = data && !['DRAFT', 'REGISTRATION', 'CHECK_IN'].includes(data.status);
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
      <div>
        <a href={`/tournaments/${id}`} className="text-sm text-muted hover:text-foreground">
          ← Back to the tournament
        </a>
        <h1 className="text-3xl font-semibold">Edit {data?.name ?? 'tournament'}</h1>
      </div>
      {missing && <p className="text-muted">Tournament not found.</p>}
      {data && !data.viewer.canManage && (
        <p className="text-muted">Only admins can edit tournaments.</p>
      )}
      {data && data.viewer.canManage && started && (
        <p className="text-muted">This tournament has started and can no longer be edited.</p>
      )}
      {data && data.viewer.canManage && !started && <TournamentForm existing={data} />}
      {!data && !missing && <p className="text-muted">Loading…</p>}
    </main>
  );
}
