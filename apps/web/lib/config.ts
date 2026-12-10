'use client';

import type { PublicConfig } from '@tacticians-arena/contracts';
import { useEffect, useState } from 'react';
import { api } from './api';

/** GET /v1/config: public server settings. Null until loaded or if the API is down. */
export function usePublicConfig(): PublicConfig | null {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  useEffect(() => {
    void api<PublicConfig>('GET', '/config').then((res) => {
      if (res.ok) setConfig(res.data);
    });
  }, []);
  return config;
}
