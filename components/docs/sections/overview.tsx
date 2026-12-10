import Link from 'next/link';
import { Callout, H2, Shot, Ui } from '../ui';

export function Overview({ doc }: { doc: boolean }) {
  return (
    <>
      <H2 id="what">What Studio does</H2>
      <p>
        Archy Studio is where the Archy brand works for you. You say what you need (“we have booth #1211 at the Chicago Midwinter
        Meeting, February 18 to 20”), and Claude makes it with Studio from <strong>approved templates</strong> made by the design team: the
        right layout, the brand’s colors and type, your copy fitted to the space, in every format you need (Post, Square, Stories, link
        preview and event page cover).
      </p>
      <p>
        Beyond social designs, Claude makes <strong>Google Docs, Google Slides decks and PDF documents</strong> in the brand, photos in
        Archy’s own style, and illustrations; and <Ui>Brand</Ui> has every logo, color, mascot and illustration ready to download.
      </p>
      <p>
        Everything you make is kept in <strong>your library</strong> (<Ui>Designs</Ui>), private until you share it with the team. From
        there you download it, file it in a project, or open it in <strong>Canvas</strong> to adjust it by hand.
      </p>
      <Shot src="/docs/gallery.webp" alt="Your library in Studio" caption="Your library: one card per brief, with all its formats stacked." />

      <H2 id="ways">Ways to work</H2>
      <ul>
        <li><strong>Ask Claude.</strong> The fastest way. Connect Archy Studio to Claude once, then ask in your own words, in any conversation: a design, a change to one (“make the headline shorter”), a Google Doc or a deck. <Link href="/docs/make-designs">How to brief Claude</Link> · <Link href="/docs/documents">Docs, decks and documents</Link></li>
        <li><strong>Start from a template.</strong> Browse <Ui>Templates</Ui>, pick one and open it in Canvas with <Ui>Start in Canvas</Ui>, or copy its prompt for Claude. <Link href="/docs/templates">Templates</Link></li>
        <li><strong>Edit in Canvas.</strong> Open any design to change copy, swap photos or the mascot, recolor, resize parts or add formats; Claude can work on it with you, live. <Link href="/docs/canvas">Canvas</Link></li>
        <li><strong>Download brand files.</strong> The logo, colors, type, mascot, illustrations and product pieces, for anything you make outside Studio. <Link href="/docs/brand-kit">Brand files</Link></li>
      </ul>

      <p>
        When no template fits, Claude can <strong>explore</strong>: a new design in the Archy brand, checked by Studio and labelled
        Exploration in your library. <Link href="/docs/explorations">Explorations</Link>
      </p>

      {doc && (
        <>
          <H2 id="brands">Archy and DOC</H2>
          <p>
            Studio works for two brands: <strong>Archy</strong> (the default) and <strong>DOC</strong>, the Dental Ownership Collective. Each
            has its own templates, images, gallery and projects, and they never mix. Switch brand at the bottom of the sidebar.{' '}
            <Link href="/docs/brands">Archy and DOC</Link>
          </p>
        </>
      )}

      <H2 id="start">Start here</H2>
      <ol className="list-decimal space-y-1.5 pl-5 marker:text-foreground/40">
        <li><Link href="/docs/connect-claude">Connect Claude</Link> (two minutes, once).</li>
        <li>Ask for your first design: <Link href="/docs/make-designs#examples">copy an example brief</Link>.</li>
        <li>Find it in your library (<Ui>Designs</Ui>), download it, share it, or open it in Canvas.</li>
      </ol>
      <Callout>
        In a hurry? Every page here has a search: press <strong>⌘K</strong> (Ctrl K on Windows) and type what you are looking for.
      </Callout>
    </>
  );
}
