import Link from 'next/link';
import { Callout, H2, Rows, Shot, Ui } from '../ui';

export function Gallery() {
  return (
    <>
      <H2 id="gallery">Your library</H2>
      <p>
        <Ui>Designs</Ui> is your library: every design you make, by Claude or in Canvas, plus the Google Docs, decks and PDFs Claude
        makes for you (under <Ui>Docs &amp; links</Ui>). New designs appear by themselves while Claude makes them.
      </p>
      <Rows rows={[
        [<Ui key="m">Mine</Ui>, 'What you made, private and shared.'],
        [<Ui key="s">Shared</Ui>, 'What the team has shared.'],
        [<Ui key="e">Everyone</Ui>, 'Admins only: every design, private ones included.'],
      ]} />
      <p>
        Filter by format with <Ui>Post</Ui>, <Ui>Story</Ui>, <Ui>OG</Ui> or <Ui>Cover</Ui>, and by origin with <Ui>Templates</Ui> or{' '}
        <Ui>Explorations</Ui>. Looking for an older one? Ask Claude: “find the booth post for Hinman” (see{' '}
        <Link href="/docs/make-designs#find">Find a design</Link>).
      </p>
      <p>
        One card is one <strong>set</strong>: everything made from one brief, its formats stacked behind the first one (“3 formats”).
        Under each card: its title, template, formats, who made it and when, and its project.
      </p>

      <H2 id="sharing">Private until you share</H2>
      <p>
        What you make starts <strong>private</strong>: only you see it (and the admins). When it is ready for the team, share it. That
        works the same for designs, images in Assets, and Docs &amp; links:
      </p>
      <Rows rows={[
        [<Ui key="s">Share with team</Ui>, 'In the menu of a set, an image or a doc. Or ask Claude: “share it with the team”.'],
        [<Ui key="p">Make private</Ui>, 'Takes it back. Only the person who made it (or an admin) can.'],
        ['Team projects', 'Filing a design in a team project shares it too.'],
      ]} />
      <Callout kind="note">Images made from another image (a cutout, a pixel effect, an extended photo) are private or shared like the original.</Callout>

      <H2 id="open-set">Open a set</H2>
      <p>Click a card to open the set. Switch formats in the strip under the image; move between sets with the arrow keys; close with <strong>Esc</strong>. The panel shows its formats and sizes, the template, the project, who made it, and the copy.</p>
      <Shot src="/docs/set-panel.webp" alt="A set open in the gallery" caption="An open set: formats, downloads and details." />
      <Callout kind="note">The address changes when a set is open: share that link with someone who can see the design (a shared one, or with an admin).</Callout>

      <H2 id="download">Download</H2>
      <Rows rows={[
        [<Ui key="a">Download all (N)</Ui>, 'Every format of the set in one ZIP.'],
        [<Ui key="b">Download</Ui>, 'The format you are looking at, as a PNG.'],
        [<Ui key="c">Download PDF</Ui>, 'Documents made of pages: the whole document as one PDF.'],
        ['Format rows', 'A download icon next to each format.'],
      ]} />
      <p>Every PNG is <strong>2x</strong> (a Post is 2160 × 2700 px), sharp on any screen. Hover a card to download straight from it.</p>

      <H2 id="set-menu">The set menu</H2>
      <p>Right-click a card, or use its <Ui>···</Ui> button:</p>
      <Rows rows={[
        [<Ui key="1">Edit in Canvas</Ui>, 'Opens the design, with its other formats beside it.'],
        [<Ui key="2">Download format</Ui>, 'One format, from a list with their sizes.'],
        [<Ui key="3">Move to project</Ui>, 'File it in a project, create a new one, or take it out.'],
        [<Ui key="4">Rename…</Ui>, 'Change the set’s title.'],
        [<Ui key="5">Share with team / Make private</Ui>, 'Who sees it (above).'],
        [<Ui key="6">New version with Claude</Ui>, 'Copies a prompt with the same template and brief, to paste in Claude.'],
        [<Ui key="7">Copy link</Ui>, 'A link that opens this set.'],
        [<Ui key="8">Copy set ID</Ui>, 'For Claude: “keep it in set …”.'],
        [<Ui key="9">Propose as template…</Ui>, 'Explorations only: suggest it to Design as a future template.'],
        [<Ui key="10">Archive</Ui>, 'Hides it from your library (you can undo, or restore it later).'],
      ]} />

      <H2 id="projects">Projects</H2>
      <p>
        Projects are folders for sets: a campaign, an event, a client. Create one with <Ui>+</Ui> next to Projects in the sidebar. A
        project is <strong>Team</strong> (everyone sees it and what is filed in it) or <strong>Only me</strong> (your personal folder,
        marked with a lock). The sidebar shows your projects and the team’s. Move sets in with <Ui>Move to project</Ui>, or ask Claude to
        save new designs there. Deleting a project keeps its designs.
      </p>

      <H2 id="archive">Archive</H2>
      <p>
        Archived sets leave your library and wait in <Ui>Archive</Ui>, where you can <Ui>Restore</Ui> them or{' '}
        <Ui>Delete permanently</Ui> (that cannot be undone). To act on several at once, click <Ui>Select</Ui> (or ⌘-click a card,
        Shift-click for a range) and use the bar at the bottom: <Ui>Restore</Ui> or <Ui>Delete…</Ui>.
      </p>
      <Shot src="/docs/archive-select.webp" alt="Selecting several archived sets" caption="Select several archived sets to restore or delete them together." />

      <H2 id="who">Who can change what</H2>
      <p>
        Anyone on the team can see, download and open what is shared. Moving, renaming, sharing, archiving, deleting and replacing a
        design is for the person who made it, the owner of its project, or an admin. Download links work for anyone who can see the
        design, until it is archived or deleted.
      </p>
    </>
  );
}
