// Sign in (Studio 2.0): Archy Google accounts only. The first time, the person joins by themselves and
// Studio gets the Drive files it creates (Docs and Slides), all in one consent.
import { buttonVariants } from '@/components/ui/button';

export function LoginForm({ next, google, googleError = '' }: { next: string; google: boolean; googleError?: string }) {
  return (
    <div className="space-y-3 text-[13px]">
      {google ? (
        <a href={`/auth/google?next=${encodeURIComponent(next)}`} className={buttonVariants({ size: 'lg', className: 'w-full gap-2' })}>
          <span className="grid size-5 place-items-center rounded-full bg-white"><GoogleMark /></span>
          Continue with Google
        </a>
      ) : (
        <p className="text-muted-foreground">Sign-in is not set up yet.</p>
      )}
      {googleError && <p className="text-destructive">{googleError}</p>}
      <p className="text-center text-[12px] text-muted-foreground">Use your @archy.com account.</p>
    </div>
  );
}

// Google's "G", in its own colours (the sign-in button's mark).
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-3" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.4 5.7c4.3-4 6.9-9.9 6.9-17.2z" />
      <path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}
