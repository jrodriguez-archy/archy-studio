// What's new: Studio's news for the team (the Docs page "What's new"; the version in the account menu links
// there). Product news, not a log: only what matters to the people using Studio, benefit first, short.
// Small things are grouped into one line ("Small touches: …") or left out, and patch releases fold into
// their minor version's entry. CHANGELOG.md keeps the details. Newest first; Juan reads every entry
// before it is published.

/** A big release can open with an `intro` and group its news in `groups` (a heading each); a small one is
 *  a few `notes`. */
export type Release = { version: string; date: string; title: string; intro?: string; video?: { src: string; poster: string }; notes: string[]; groups?: { title: string; notes: string[] }[] };

// The 2.0 launch video: it opens once on the first visit with 2.0 (components/launch-video.tsx) and stays here.
export const LAUNCH_VIDEO = { src: '/launch/studio-2.mp4', poster: '/launch/studio-2.jpg' };

export const RELEASES: Release[] = [
  // Draft, not published yet: the date is set on the day it goes out.
  {
    version: '2.0.0', date: '2026-12-09', title: 'Studio 2.0: the Archy brand, everywhere you work',
    video: LAUNCH_VIDEO,
    intro: 'Our biggest update yet. Studio becomes your library, Claude makes Google Docs, decks and documents in the Archy brand, edits anything you ask from the chat, and your designs get 28 new templates, the 2D mascot, an illustration library and photos made for Archy.',
    notes: [],
    groups: [
      {
        title: 'Your library',
        notes: [
          'What you make starts private. Share a design, an image or a document with the team when it’s ready, from Studio or just by asking Claude.',
          'Docs & links: the Google Docs, Slides and PDFs you make with Claude live in your library, next to your designs.',
          'Ask Claude for any of your designs by what it says or shows (“the hygienist one from last week”) and pick up where you left off.',
        ],
      },
      {
        title: 'Sign in with Google',
        notes: [
          'Sign in with your Archy Google account: no password to remember, and anyone at Archy can join on their own.',
          'Your Google Drive is ready from the first sign-in: Docs and decks go straight into it, and Studio only touches the files it creates.',
        ],
      },
      {
        title: 'Brand files',
        notes: [
          'Everything Archy, ready to download: the logo, colors, type, the mascot in 2D and flat, illustrations, product pieces and backgrounds, as SVG, PNG or JPG in the size you need.',
        ],
      },
      {
        title: 'Docs, decks and documents in the brand',
        notes: [
          'Google Docs: Claude writes a branded Doc (cover, sections, tables, checklists) straight into your Google Drive, and checks every page before handing it over.',
          'Google Slides: Claude builds your deck from 77 Archy layouts, with your copy fitted, photos in place and an icon per topic, and checks every slide for text that runs over.',
          'Multi-page documents and one-pagers, delivered as a PDF with real, selectable text.',
          'The brand for anything else: Claude gets the logo, colors, type and styles for Docs, Slides or an artifact.',
          'Fix it in the same file: when you ask for changes, Claude updates the Doc or deck you already have, with the same link and sharing, and checks with you first if someone edited it by hand.',
          'Pictures that tell the story: the product as proof, illustrations for people, real photos and the mascot, chosen for each slide or section, sharp and framed. Docs get a new cover with a wide photo.',
          'Pages that feel finished: Docs and documents are balanced page by page, with no empty bottoms, page numbers filled in and links you can click in the PDF.',
        ],
      },
      {
        title: 'Edit by just asking',
        notes: [
          'Ask Claude to change any design right from the chat, without opening Canvas: copy, photos, colors or layout.',
          'Your words stay yours: Claude never rewrites your copy, it suggests changes on the side.',
          'Photo tools in the chat: remove a background, put the pixel grain behind a person, or turn a place into Pixel Tone.',
        ],
      },
      {
        title: 'Photos made for Archy',
        notes: [
          'Archy Style: realistic photos of practices and their teams in Archy’s own look, made for the exact frame of your design.',
          'Archy in the picture: Claude places the mascot into a real scene, right where he fits.',
          'People always stand out: when a design’s shade crosses a photo, the people come forward.',
          'Every format crops on the person, and placeholder photos follow your brief (a Before and After pair matches).',
          'The Archy logo over a photo always takes the color that photo needs.',
        ],
      },
      {
        title: '28 new templates',
        notes: [
          '28 new ad templates with 75 designs: feature launches, stats, comparisons, pricing, testimonials, case studies, tips, checklists, polls, hiring, milestones, holidays, referrals and more.',
          'Most come in several designs and themes, and Claude picks the one that fits your message.',
          'Icons chosen for your content, item by item.',
        ],
      },
      {
        title: 'The mascot, in 2D and in illustrations',
        notes: [
          'The 2D mascot: Archy rendered in 261 versions, with 19 poses, 7 faces and 7 camera angles, ready for every background.',
          'Choose the graphic of each piece: the flat mascot with his poses and agents, the 2D mascot, or an illustration. In Canvas, click Change and see only what fits that spot.',
          'An illustration library of 150 drawings in Archy’s illustration style (scenes, stickers and wide scenes), searchable by subject, with a white-hair version for dark backgrounds.',
          'New illustrations on request: when the library doesn’t have it, Claude draws one in the same style and checks it before you see it.',
          'Scenes adapt to their spot: make a wide or tall version with one click, and it’s there for everyone.',
        ],
      },
      {
        title: 'Sharper explorations',
        notes: [
          'Hierarchy first: headlines, sizes and spacing follow what the Design team teaches, and every piece is measured before it’s saved.',
          'Real product pieces: 55 elements from the product, like appointment cards, popovers, claims and message bubbles, plus a full-day schedule.',
          'The 2D mascot, illustrations, QR codes as a call to action, and photos that dissolve into blocks of color.',
          'Copy always properly capitalized.',
        ],
      },
      {
        title: 'Small touches',
        notes: [
          'Clear daily AI limits, with a heads-up when you reach one; long designs keep working and arrive on their own.',
        ],
      },
    ],
  },
  {
    version: '1.22', date: '2026-11-03', title: 'Every design, delivered',
    notes: [
      'Long copy never blocks a design: Studio sets it a little smaller and offers a shorter version.',
      'Explorations keep learning from the Design team’s reviews, and can rebuild a mock-up you made elsewhere in the Archy brand.',
      'Easier to connect Claude, with step-by-step help when something doesn’t work.',
    ],
  },
  {
    version: '1.21', date: '2026-10-20', title: 'Safer, steadier, and Canvas on tablets',
    notes: [
      'Canvas never loses your work, even with two tabs open or Claude editing at the same time.',
      'Edit on a tablet: properties slide up from the bottom, and two fingers move and zoom.',
      'More privacy and security: personal projects stay yours, and designs stay with the team when someone leaves.',
      'Claude edits the design you have open, and answers faster.',
    ],
  },
  {
    version: '1.20', date: '2026-10-10', title: 'Edit explorations, and always up to date',
    notes: [
      'Edit explorations in Canvas like any template: copy, sizes, colors and photos.',
      'Studio tells you when a new version is out: one click on Update and you’re on it.',
      'Explorations follow your brief more closely, with copy that always reads on photos.',
      'Small touches: clearer names for downloaded files, resizable side panels, and help keeping the plugin up to date.',
    ],
  },
  {
    version: '1.19', date: '2026-10-09', title: 'New designs when no template fits',
    notes: [
      'When no template fits, Claude designs a new piece in the brand: the real logo, fonts and colors, the product and the mascot.',
      'Every exploration is checked against the brand before it’s saved.',
      'Like one? Propose it as a template right from its menu.',
    ],
  },
  {
    version: '1.18', date: '2026-10-09', title: 'Photos, framed for you',
    notes: [
      'Claude frames each photo as it renders: closer, centered on the subject, or with the scene extended around it.',
      'Photos you share as links are kept, so your designs keep working when the link expires.',
    ],
  },
  {
    version: '1.17', date: '2026-10-09', title: 'Photos that fill their frame',
    notes: [
      'Scale a photo inside its frame in Canvas.',
      'Generate content around: AI paints the rest of the scene when a photo is too small for its frame.',
      'Big photos from phones and cameras upload without trouble.',
    ],
  },
  {
    version: '1.16', date: '2026-10-09', title: 'Bigger headlines, never stuck on photos',
    notes: [
      'Headlines grow to fill their room.',
      'Missing photos never hold a design back: Studio uses a placeholder close to your brief, and Claude asks for the real one.',
      'Small touches: download links last as long as the design, and any image’s ID can be copied to use it with Claude.',
    ],
  },
];

export const releaseId = (version: string) => `v${version.replace(/\./g, '-')}`;
