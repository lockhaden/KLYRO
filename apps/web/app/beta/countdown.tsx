'use client';

import { useEffect, useState } from 'react';

/** Days, hours, minutes and seconds left until `target`; "Live now" once it passes. */
export function Countdown({ target }: { target: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = now === null ? null : Math.max(0, new Date(target).getTime() - now);
  if (left === 0) {
    return <p className="font-display text-3xl font-bold text-secondary uppercase">Live now</p>;
  }
  const parts: Array<[string, number | null]> = [
    ['Days', left === null ? null : Math.floor(left / 86_400_000)],
    ['Hours', left === null ? null : Math.floor(left / 3_600_000) % 24],
    ['Minutes', left === null ? null : Math.floor(left / 60_000) % 60],
    ['Seconds', left === null ? null : Math.floor(left / 1000) % 60],
  ];
  return (
    <div className="flex gap-2 sm:gap-3" role="timer" aria-label="Time until beta night">
      {parts.map(([label, value]) => (
        <div
          key={label}
          className="panel clip-corner-sm flex w-[4.5rem] flex-col items-center gap-1 py-3 sm:w-24"
        >
          <span className="font-mono text-3xl font-semibold tabular-nums sm:text-4xl">
            {value === null ? '--' : String(value).padStart(2, '0')}
          </span>
          <span className="label !text-[10px]">{label}</span>
        </div>
      ))}
    </div>
  );
}

/** The beta start in the visitor's own time zone, with the zone named. The server renders `fallback`. */
export function LocalTime({ iso, fallback }: { iso: string; fallback: string }) {
  const [text, setText] = useState(fallback);
  useEffect(() => {
    setText(
      new Date(iso).toLocaleString(undefined, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      }),
    );
  }, [iso]);
  return <>{text}</>;
}
