'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { seenLaunchVideoAction } from '@/app/(app)/onboarding-actions';
import { HugeiconsIcon } from '@hugeicons/react';
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { LAUNCH_VIDEO } from '@/lib/whats-new';

// The Studio 2.0 launch video, once: it opens on the first visit with 2.0 and, once closed, stays in
// What's new. ?preview=video opens it again without remembering it.
export function LaunchVideo({ show }: { show: boolean }) {
  const [open, setOpen] = useState(show);
  const [preview, setPreview] = useState(false);
  const [, start] = useTransition();
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('preview') === 'video') { setPreview(true); setOpen(true); }
  }, []);

  // Play with sound when the browser lets it; otherwise muted (the controls turn the sound on).
  const play = useCallback((el: HTMLVideoElement | null) => {
    video.current = el;
    if (!el) return;
    el.play().catch(() => { el.muted = true; el.play().catch(() => {}); });
  }, []);

  const close = (next: boolean) => {
    if (next) return;
    setOpen(false);
    video.current?.pause();
    if (!preview) start(() => seenLaunchVideoAction());
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent showCloseButton={false} className="gap-0 overflow-hidden p-0 sm:max-w-[880px]">
        <DialogTitle className="sr-only">Introducing Studio 2.0</DialogTitle>
        <video ref={play} src={LAUNCH_VIDEO.src} poster={LAUNCH_VIDEO.poster} controls playsInline className="aspect-video w-full bg-[#E6F4FF]" />
        {/* Over the video: a white disc so it reads on any frame. */}
        <DialogClose aria-label="Close" className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full bg-white/90 text-foreground/70 shadow-sm hover:bg-white hover:text-foreground">
          <HugeiconsIcon icon={Cancel01Icon} className="size-4" />
        </DialogClose>
        <p className="px-4 py-3 text-[13px] text-foreground/50">
          Watch it again anytime in <Link href="/docs/whats-new" onClick={() => close(false)} className="text-foreground/75 underline underline-offset-2 hover:text-foreground">What’s new</Link>.
        </p>
      </DialogContent>
    </Dialog>
  );
}
