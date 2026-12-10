'use client';

import type { PublicConfig } from '@tacticians-arena/contracts';
import { useEffect, useState } from 'react';
import { api } from './api';

// One request per page load, shared by every component that asks; a failed one is retried next time.
let loading: Promise<PublicConfig | null> | null = null;

/** GET /v1/config: public server settings. Null until loaded or if the API is down. */
export function usePublicConfig(): PublicConfig | null {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  useEffect(() => {
    loading ??= api<PublicConfig>('GET', '/config').then((res) => {
      if (!res.ok) loading = null;
      return res.ok ? res.data : null;
    });
    void loading.then(setConfig);
  }, []);
  return config;
}
