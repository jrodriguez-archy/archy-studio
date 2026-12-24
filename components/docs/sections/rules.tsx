import Link from 'next/link';
import { H2, H3, Rows, Ui } from '../ui';

const FAQ: [string, React.ReactNode][] = [
  ['Can Claude use a photo I attach in the chat?', <>Not directly: Studio cannot read chat attachments. Claude gives you a <Link key="l" href="/docs/photos-logos#photo-links">photo link</Link> to upload it in a click.</>],
  ['Why is my text smaller than usual?', <>The copy was longer than the design holds at its normal size, so Studio set it a little smaller instead of holding the design back. Claude offers a shorter version that keeps the normal size. <Link key="l" href="/docs/make-designs#fit">More</Link></>],
  ['Can I get just one format?', 'Yes: ask for it (“just the Story”). The event page cover is offered separately.'],
  ['Can I change the template’s fixed text or layout?', 'The fixed text and the layout are the template’s. You change the content (and, in Canvas, colors, sizes, positions and the mascot or illustration, within the brand). For something new, ask the design team.'],
  ['How do I change a design?', <>Ask Claude in the chat (“make the headline shorter”), or open it in Canvas. <Link key="l" href="/docs/make-designs#change">More</Link></>],
  ['How do I continue a design another day?', <>Ask Claude for it by what it says (“the booth post for Hinman”), or use <Ui key="u">New version with Claude</Ui> in the set’s menu.</>],
  ['Where are my files?', <>In your library: <Ui key="d">Designs</Ui> › Mine, with your Docs and decks under Docs &amp; links. Download a set as a ZIP or each format as a PNG.</>],
  ['Who sees my designs?', <>Only you, until you share them (<Ui key="s">Share with team</Ui> in their menu, or ask Claude). Filing a design in a team project shares it too. <Link key="l" href="/docs/gallery#sharing">More</Link></>],
  ['Can Claude make a Google Doc or a deck?', <>Yes, in the brand and in your own Drive; Studio reaches your Drive from the moment you sign in with Google. <Link key="l" href="/docs/documents">Docs, decks and documents</Link></>],
  ['Where do I get the logo?', <>In <Ui key="b">Brand</Ui>, in the sidebar: every version of the logo, the colors, the mascot and more, in SVG, PNG or JPG. <Link key="l" href="/docs/brand-kit">Brand files</Link></>],
  ['Can I get an illustration the library does not have?', <>Ask Claude to draw one in Archy’s illustration style. <Link key="l" href="/docs/mascot-illustrations#new">More</Link></>],
  ['What if no template fits?', <>Claude offers the closest one adapted, or an <Link key="e" href="/docs/explorations">exploration</Link>: a new design in the brand. Or ask for one directly (“explore…”).</>],
];

export function Rules({ doc }: { doc: boolean }) {
  return (
    <>
      <H2 id="rules">The rules</H2>
      <ul>
        <li><strong>US English</strong> on every design, whatever language you write in.</li>
        <li><strong>Facts come from you.</strong> Claude never invents a name, title, date, number or quote; it asks.</li>
        <li><strong>Real photos of people:</strong> a specific person is always their own photo, never made up, never someone else’s. Scenes with people who are no one in particular can be made (Archy Style).</li>
        <li><strong>Inside the brand:</strong> brand colors, the template’s type and layout. The brand logo is never redrawn or recolored.</li>
        <li><strong>Nothing held back:</strong> essential content is always there. A fact nobody gave shows as a visible [placeholder] to fill; copy that runs long is set a little smaller, never cut.</li>
        <li><strong>The brand’s calls:</strong> Sky is never a ground; the logo always has its own air; headlines run big; text on a photo sits on a scrim.</li>
        {doc && <li><strong>Brands never mix:</strong> no Archy template, image or project on a DOC piece, or the other way round.</li>}
      </ul>

      <H2 id="faq">Questions</H2>
      <div className="space-y-4">
        {FAQ.map(([q, a]) => (
          <div key={q}>
            <H3>{q}</H3>
            <p>{a}</p>
          </div>
        ))}
      </div>

      <H2 id="trouble">Troubleshooting</H2>
      <Rows rows={[
        ['Claude says Studio is not signed in', <span key="a">Type /mcp in Claude and sign in again. <Link href="/docs/connect-claude#signed-out">Steps</Link></span>],
        ['The plugin is not enabled, or its tools are missing', <span key="r">Remove the plugin and install it again. <Link href="/docs/connect-claude#reinstall">Steps</Link></span>],
        ['Claude does not see the tools', 'Start a new conversation; check the plugin is installed and enabled.'],
        ['The first design is slow', 'The first render after a quiet while takes a little longer. The next ones are quick.'],
        ['I cannot find a design', doc ? 'Ask Claude for it by what it says, or check the brand (Archy or DOC) at the bottom of the sidebar, Mine vs Shared, and Archive.' : 'Ask Claude for it by what it says, or check Mine vs Shared, and Archive.'],
        ['Claude asks me to connect Google', 'Studio’s access to your Drive was removed. Open the link Claude gives, choose your Archy Google account and allow it, then ask again. Studio only touches the files it creates.'],
        ['Claude says I reached a daily limit', <span key="l">Each AI limit counts the last 24 hours; Claude says when the next one frees up. <Link href="/docs/assets#limits">The limits</Link></span>],
        ['A teammate cannot open my design', 'It is private until you share it: Share with team in its menu.'],
        ['I cannot move or archive a design', 'Only the person who made it, the project owner or an admin can.'],
        ['An image will not upload', 'Use PNG, JPG, WebP or SVG. Large photos are made smaller as they upload; an SVG must be under 4 MB.'],
      ]} />

      <H2 id="account">Your account</H2>
      <p>
        Sign in with <Ui>Continue with Google</Ui> and your Archy Google account: there is no password to remember. The first time, you
        join on your own and allow Studio to put the Docs and decks you make in your Google Drive. In <Ui>Account</Ui> (the menu with your
        name, at the bottom of the sidebar) you can change your name.
      </p>
    </>
  );
}
