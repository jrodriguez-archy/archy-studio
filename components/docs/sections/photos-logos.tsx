import Link from 'next/link';
import { Callout, H2, Rows, Shot, Step, Steps, Ui } from '../ui';

export function PhotosLogos({ doc }: { doc: boolean }) {
  return (
    <>
      <H2 id="people">Photos of people</H2>
      <p>
        A <strong>specific person</strong> (a team member, a speaker, a customer) is always <strong>their real photo</strong>: Studio never
        makes up a real person and never uses someone else’s photo. For templates where the person stands on the background (like AE
        Spotlight), a <strong>cutout</strong> (a PNG without background) works best; Studio can remove the background for you.
      </p>
      <p>For a scene with people who are not anyone in particular (a front desk, a hygienist with a patient), Claude can make one: see Archy Style below.</p>

      <H2 id="placeholders">Placeholder photos</H2>
      <p>A missing photo never holds a design back. Claude makes the design with a stand-in and tells you which photos to send:</p>
      <Rows rows={[
        ['A person', 'A neutral silhouette, until the real photo comes.'],
        ['A scene your brief describes', 'Made with AI from your words and composed for the design, so faces land where every format shows them clean. A Before and After pair is made as a pair.'],
        ['A city or venue', 'A photo close to the brief, found for you (or a neutral image).'],
        ...(doc ? [['A DOC staged photo', 'A neutral grey ground: that photo is the idea of the ad, so it is shot or sourced for it, never a stock stand-in.'] as [React.ReactNode, React.ReactNode]] : []),
      ]} />

      <H2 id="photo-links">Send photos with a photo link</H2>
      <p>
        Claude cannot read photos you attach in the chat. When it needs photos, it gives you a <strong>photo link</strong> instead: a
        small Studio page with one place for each photo, named (“Jordan Ellis”, “Sam Rivera”).
      </p>
      <Steps>
        <Step>Open the link (it works for an hour) and drop each photo, or choose it from your computer or phone. Large phone photos are made smaller for you.</Step>
        <Step>Each photo is saved to Assets with its name, in the design’s brand, and cut out when the template needs it.</Step>
        <Step>Go back to Claude and say it is done. Claude picks up the photos and makes the design again, in the same set.</Step>
      </Steps>
      <Shot src="/docs/photo-link.webp" alt="A photo link page" caption="A photo link: one place per photo." width={1440} height={900} />

      <H2 id="from-assets">Use a photo from Assets</H2>
      <p>
        Photos the team already uploaded are in <Link href="/docs/assets">Assets</Link>. Tell Claude the name (“Sarah’s photo is in
        Assets”) and it finds it, or copy the image’s ID with <Ui>Copy ID</Ui> and paste it in your brief.
      </p>

      <H2 id="links">Photos as links</H2>
      <p>You can also give Claude a public <strong>https link</strong> to a photo. For a person, a link to a cutout PNG.</p>

      <H2 id="archy-style">Archy Style: photos made for Archy</H2>
      <p>
        Ask Claude for a photo and it makes one in <strong>Archy’s own photo style</strong>: candid, real neighborhood practices and the
        people in them, never stock-looking. “A relieved office manager in a tidy storeroom”, “a receptionist helping an older patient
        at the front desk”.
      </p>
      <ul>
        <li>Made for your design: Studio measures the design first, so faces sit where every format shows them clean, never under the headline or the logo.</li>
        <li>About a minute. It is saved in your Assets, private until you share it.</li>
        <li>People vary in age, skin and hair by themselves; office roles wear office clothes, scrubs only for hygienists and assistants.</li>
      </ul>

      <H2 id="archy-in-photo">Archy in the photo</H2>
      <p>
        Claude can place Archy, the mascot, into a real scene: “Archy at the front desk, the receptionist smiling at him”. Studio makes
        the photo with a free spot for him, then places him at real size with the photo’s light and shadow, on a surface or floating near
        the people, never over hands, screens or faces. It takes a few minutes; Claude tells you when it is ready.
      </p>

      <H2 id="photo-tools">Photo tools in the chat</H2>
      <p>Ask Claude, or use the image’s menu in <Link href="/docs/assets#effects">Assets</Link>. Each one makes a new image; the original stays.</p>
      <Rows rows={[
        ['Remove the background', '“Cut out Sarah’s photo”: the person alone on transparency, ready for a template.'],
        ['Pixels behind', 'The person as photographed, the place behind them turned into Archy’s pixel grain.'],
        ['Pixel Tone', 'The whole photo as the pixel grain: for a place or a texture, not a person.'],
      ]} />

      <H2 id="framing">How photos are framed</H2>
      <ul>
        <li>Every format crops on the person: a square photo in a tall Story keeps the face whole and centered, never cut at the edge.</li>
        <li>When a design’s shade crosses a photo, the people come forward so the shade darkens the room, not them.</li>
        <li>The Archy logo over a photo takes the color that photo needs: Royal on light photos, white on dark ones.</li>
      </ul>

      <H2 id="logos">Partner and sponsor logos</H2>
      <p>
        Give partner and sponsor logos as a link (PNG or SVG). Studio sets them in the design’s color at a size balanced with the brand
        logo. In Canvas, a logo has a <Ui>Mono</Ui> / <Ui>Color</Ui> switch to show its own colors instead.
      </p>
      <Callout kind="note">You can always swap a photo or logo later in Canvas: select it and choose <Ui>Upload</Ui> or <Ui>Assets</Ui>.</Callout>
    </>
  );
}
