import Link from 'next/link';
import { Briefs, Callout, H2, Rows, Ui } from '../ui';

export function Documents() {
  return (
    <>
      <p>
        Claude makes more than social designs: Google Docs, Google Slides decks and PDF documents in the Archy brand, from the same
        conversation. Ask in your own words; Claude writes the content, Studio lays it out with the brand’s own masters and checks every
        page before you get it.
      </p>

      <H2 id="google">Your Google Drive</H2>
      <p>
        Signing in to Studio with your Archy Google account also lets it put Docs and decks straight into <strong>your own Google
        Drive</strong>. If you ever remove that access, Claude gives you a link to connect again.
      </p>
      <Callout kind="note">
        Studio can only see and change the files it creates for you, nothing else in your Drive. To remove its access, go to your
        Google Account › Security › Third-party apps.
      </Callout>

      <H2 id="google-docs">Google Docs</H2>
      <p>For a demo recap, a proposal, a guide, a plan or a report. For example (click to copy):</p>
      <Briefs items={['Make a Google Doc recapping today’s demo with Lakeside Family Dental: they want online booking and text reminders, start date March 1, Dr. Patel is the contact.']} />
      <ul>
        <li>The Doc is built from the <strong>Archy Doc master</strong>: a cover, sections, tables, callouts, stats, quotes and real checklists, in the brand’s type and colors.</li>
        <li>Studio checks the pages Google lays out (a blank page, a heading alone at the bottom, a line spilled onto its own page) and fixes them before handing it over.</li>
        <li>Need changes? Ask for them: Claude makes the new version and the old one goes to your Drive’s trash, so you never end up with two.</li>
      </ul>

      <H2 id="google-slides">Google Slides</H2>
      <p>For a client deck, a proposal, an internal update. For example (click to copy):</p>
      <Briefs items={['Build a 6-slide deck for Lakeside Family Dental: the problem, how Archy helps, three results from similar practices, pricing and next steps.']} />
      <ul>
        <li>Claude picks a layout for each slide from the <strong>Archy Deck Master</strong> (77 layouts) by what the slide says.</li>
        <li>Studio fits your copy to each layout, removes what the slide does not use, adds an icon per topic and places your photos (send them as links).</li>
        <li>Every slide is checked for text that runs over. Changes work like Docs: the new version replaces the old one.</li>
      </ul>

      <H2 id="pdf">PDF documents</H2>
      <p>
        One-pagers, follow-ups, short reports, guides and 16:9 slides drawn by Studio as designs: they appear in your library like any
        design, with <strong>one PDF of the whole document</strong> with real, selectable text. To fix one page, ask for that page only.
      </p>

      <H2 id="anything">The brand for anything else</H2>
      <p>
        Making something with your own tools (an email, a web page, an artifact in Claude)? Ask Claude to use the Archy brand: it gets the
        logo files, colors, type and styles for that medium. To download the files yourself, see <Link href="/docs/brand-kit">Brand files</Link>.
      </p>

      <H2 id="words">Your words and facts</H2>
      <Rows rows={[
        ['Your copy', 'Goes in as you wrote it. Claude suggests changes on the side; it never rewrites your words.'],
        ['Copy you ask for', 'A sentence per topic, a headline: Claude writes it from your brief and tells you which parts it wrote.'],
        ['Facts', 'Figures, prices, dates and names come from you. One nobody gave shows as a [placeholder] to fill, never invented.'],
      ]} />

      <H2 id="library">In your library</H2>
      <p>
        Every Doc, deck and document is kept in <Ui>Designs</Ui>, under <Ui>Docs &amp; links</Ui>, private until you share it. You can
        also ask Claude to keep there something made elsewhere (“save this deck to my Studio library”).{' '}
        <Link href="/docs/gallery">Your library and sharing</Link>
      </p>
    </>
  );
}
