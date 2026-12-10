import { LogoMark } from '@/components/brand';

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col items-center gap-6 px-6 py-24 text-center">
      <LogoMark className="size-14" />
      <p className="eyebrow">Error 404</p>
      <h1 className="text-5xl font-bold">
        Out of <span className="text-gradient">bounds</span>
      </h1>
      <p className="text-muted">This page does not exist, or it has moved.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <a href="/" className="btn-primary">
          Back home
        </a>
        <a href="/tournaments" className="btn-secondary">
          Browse tournaments
        </a>
      </div>
    </main>
  );
}
