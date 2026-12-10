import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FeedbackLink } from '@/components/feedback-link';
import { SiteHeader } from '@/components/site-header';
import './globals.css';

const LEGAL_SITE = 'https://lockhaden.github.io/tacticians-arena-site';

export const metadata: Metadata = {
  title: 'Tacticians Arena',
  description: 'Compete Beyond Ranked. Tournaments and leagues for League of Legends and TFT.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        {/* Riot requires this notice on every product that uses its API or assets. */}
        <footer className="border-t border-border px-6 py-6 text-xs text-muted">
          <div className="mx-auto flex max-w-5xl flex-col gap-2">
            <p>
              Tacticians Arena isn&apos;t endorsed by Riot Games and doesn&apos;t reflect the views
              or opinions of Riot Games or anyone officially involved in producing or managing Riot
              Games properties. Riot Games, and all associated properties are trademarks or
              registered trademarks of Riot Games, Inc.
            </p>
            <p>
              <a className="hover:text-foreground" href={`${LEGAL_SITE}/privacy.html`}>
                Privacy policy
              </a>
              {' · '}
              <a className="hover:text-foreground" href={`${LEGAL_SITE}/terms.html`}>
                Terms of use
              </a>
              {' · '}
              <span>{process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev'}</span>
              <FeedbackLink />
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
