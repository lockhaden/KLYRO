'use client';

import type { RiotStatusResponse } from '@tacticians-arena/contracts';
import { useEffect, useState } from 'react';
import { Warning } from '@/components/tournament-ui';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/tournaments';

/** Warns admins on /organize when Riot rejected the API key (dev keys expire daily). */
export function AdminRiotStatus() {
  const [status, setStatus] = useState<RiotStatusResponse | null>(null);
  useEffect(() => {
    const load = () =>
      void api<RiotStatusResponse>('GET', '/admin/riot-status').then((res) => {
        if (res.ok) setStatus(res.data);
      });
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, []);

  if (status?.state !== 'rejected') return null;
  return (
    <Warning>
      Riot rejected the API key{status.at ? ` (${formatDateTime(status.at)})` : ''}. Automatic
      result imports and Riot ID icon checks are off until it is fixed. Development keys expire
      every 24 hours: get a new one at developer.riotgames.com, set RIOT_API_KEY and restart the
      API. Meanwhile, enter results by hand.
    </Warning>
  );
}
