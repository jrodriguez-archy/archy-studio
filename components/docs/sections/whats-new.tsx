import { RELEASES, releaseId } from '@/lib/whats-new';
import { H2, H3 } from '../ui';

const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

export function WhatsNew() {
  return (
    <>
      <p>
        What changed in Studio, newest first. Your version is in the account menu; when a new one is out while Studio is open,
        <strong> Update</strong> appears in the sidebar.
      </p>
      {RELEASES.map((r) => (
        <section key={r.version}>
          <H2 id={releaseId(r.version)}>{r.version} · {r.title}</H2>
          <p className="text-foreground/50">{day(r.date)}</p>
          {r.video && <video src={r.video.src} poster={r.video.poster} controls playsInline preload="none" className="my-4 aspect-video w-full rounded-lg bg-foreground/[0.04]" />}
          {r.intro && <p>{r.intro}</p>}
          {r.notes.length > 0 && <ul>{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          {r.groups?.map((g) => (
            <div key={g.title}>
              <H3>{g.title}</H3>
              <ul>{g.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
