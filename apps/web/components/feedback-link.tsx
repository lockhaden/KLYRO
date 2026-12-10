'use client';

import { usePublicConfig } from '@/lib/config';

/** "Report a problem" in the footer, when the server has a FEEDBACK_URL. */
export function FeedbackLink() {
  const url = usePublicConfig()?.feedbackUrl;
  if (!url) return null;
  return (
    <>
      {' · '}
      <a className="hover:text-foreground" href={url} target="_blank" rel="noreferrer">
        Report a problem
      </a>
    </>
  );
}
