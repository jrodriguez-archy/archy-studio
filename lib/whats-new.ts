// What's new: each Studio version's news in plain words, for the team (the Docs page "What's new";
// the version in the account menu links there). CHANGELOG.md keeps the details. When a version is published,
// add its entry here, newest first.

export type Release = { version: string; date: string; title: string; notes: string[] };

export const RELEASES: Release[] = [
  // Draft, not published yet: the date is set on the day it goes out.
  {
    version: '2.0.0', date: '2026-12-09', title: 'Studio 2.0: 28 new templates, and the mascot or illustration picked for each piece',
    notes: [
      '28 new templates for ads: feature launches, stats, comparisons, pricing, testimonials, case studies, tips, checklists, hiring, milestones, holidays, referrals and more. Most come in several designs and themes; Claude picks the one that suits your content.',
      'Designs with a mascot or drawing now choose it for each piece. In Canvas, select it under Images and choose Change: you see only what fits that spot, on its own background.',
      'An illustration library in the Archy style: scenes, stickers and wide scenes, searchable by subject. On dark backgrounds they use a version with white hair.',
      'Night Out Scene replaces Night Out Scorecard: a scene of the evening’s activity, drawn wide on Square and tall on OG.',
      'Explorations work the same way: each mascot or illustration Claude placed can be changed in Canvas.',
      'When a scene has no wide or tall version for its spot, Make a version shows how many AI images it uses first. Once made, it is there for everyone.',
      'Photos crop on the person in every format, and the Archy logo over a photo takes the colour that photo needs.',
      'Lower daily AI limits per person: 15 generated images, 30 for explorations and illustrations (Docs › Assets has them all). When you reach one, Studio and Claude tell you which, and when you can make more.',
    ],
  },
  {
    version: '1.22.1', date: '2026-11-03', title: 'Connecting when Connect is greyed out',
    notes: [
      'Docs → Connect Claude explains what to do when the Connect button is greyed out, or when /mcp opens the Connectors page.',
      'The easiest way to connect: a Local session in the Code tab. Send a message first, then /mcp.',
      'When Claude cannot connect to Studio, it gives you these steps itself.',
    ],
  },
  {
    version: '1.22.0', date: '2026-10-28', title: 'Every design delivered, and explorations that learn',
    notes: [
      'Nothing holds a design back: copy that runs long is set a little smaller and delivered, with a shorter version offered, and a detail nobody gave shows as a visible [placeholder].',
      'Explorations learn from Design’s reviews, and a reference you made in another tool is rebuilt in the brand.',
      'Claude points out when a figure differs between the formats of a set.',
      'When Claude cannot see the Studio tools, it gives you the sign-in steps right away.',
    ],
  },
  {
    version: '1.21.1', date: '2026-10-20', title: 'Night Out Scorecard Stories, refreshed',
    notes: [
      'The Night Out Scorecard Stories has the latest design: the bowling pins are smaller and sit higher.',
      'Its headline can now run to three lines.',
    ],
  },
  {
    version: '1.21.0', date: '2026-10-15', title: 'Safer, steadier, and Canvas on tablets',
    notes: [
      'Canvas never loses an edit: what you type stays on its own format, two tabs or Claude editing at the same time are merged, and leaving the page keeps your last change.',
      'Canvas works on a tablet: the properties come up from the bottom, and two fingers move and zoom the canvas.',
      'Designs in a personal project (Only me) are now only yours.',
      'When someone leaves the team, their designs, projects and images pass to the admin who removes them.',
      'Claude edits the design you have open in Canvas right now, asks for every photo a design needs, and answers faster.',
      'Several security fixes, including how Claude connects to Studio.',
    ],
  },
  {
    version: '1.20.6', date: '2026-10-10', title: 'Update and reinstall the plugin',
    notes: [
      'Docs → Connect Claude now shows how to update the plugin in Claude, and how to have it update on its own.',
      'If the plugin shows as installed but is not enabled, remove it and install it again: the steps are in the same page.',
    ],
  },
  {
    version: '1.20.5', date: '2026-10-10', title: 'Explorations keep the whole brief',
    notes: [
      'Claude puts everything the brief asks for in each format (a feature strip, a tagline, a CTA); if a change would look better, it proposes it instead of leaving something out.',
      'Copy that touches a detail of the photo, like teeth, gets a shade behind it so it always reads.',
    ],
  },
  {
    version: '1.20.4', date: '2026-10-10', title: 'Clear file names',
    notes: [
      'Downloaded files are named after the project, the design, the format and its size, like hinman-2026-meet-archy-post-1080x1350.png. The ZIP too.',
    ],
  },
  {
    version: '1.20.3', date: '2026-10-10', title: 'Resize the side panels',
    notes: [
      'Drag the edge of the sidebar, or of a design’s details panel, to make it a little wider or narrower. Double-click the edge to put it back.',
    ],
  },
  {
    version: '1.20.2', date: '2026-10-10', title: 'Edit explorations in Canvas',
    notes: [
      'In Canvas, an exploration’s headline, texts and photo can be edited like a template’s: change the copy, size or colour, or replace the photo.',
      'On a phone, the preview of a design no longer looks doubled.',
      'Large copy can sit on a plain colour area of an image without a shade behind it.',
    ],
  },
  {
    version: '1.20.1', date: '2026-10-10', title: 'Better explorations',
    notes: [
      'Claude can make a studio shot of an object (a giant prop, a product) without people or a room added.',
      'Copy can sit on a calm, dark part of an image, like the inside of an open mouth, without a shade behind it.',
      'A retry after a refused exploration stays with the same design in the gallery.',
    ],
  },
  {
    version: '1.20.0', date: '2026-10-10', title: 'What’s new and Update',
    notes: [
      'Your Studio version is in the account menu; it opens this page.',
      'When a new version is out while Studio is open, Update appears in the sidebar: one click and you are on it.',
    ],
  },
  {
    version: '1.19.0', date: '2026-10-09', title: 'Explorations',
    notes: [
      'When no template fits, Claude designs a new piece in the brand: the real logo, fonts and colours, pixel gradients, the product and the mascot.',
      'Studio checks every exploration against the brand before saving it: logo, type, contrast, text on photos.',
      'Claude can make editorial photos for an exploration, or apply Pixel Tone to a photo.',
      'Explorations show as Exploration in the gallery, with a filter, and open in Canvas like any design.',
      'Like one? Propose it as a template from its menu.',
      'Templates: “Not in the catalog?” with a brief to copy.',
    ],
  },
  {
    version: '1.18.0', date: '2026-10-09', title: 'Framing and lasting photo links',
    notes: [
      'Claude can frame each photo as it renders: closer, centred on the subject, or with the scene painted around it.',
      'Photos given as links are kept in Assets, so designs keep working when the link expires.',
      'Download links from Claude also come as a File link Claude can save.',
    ],
  },
  {
    version: '1.17.0', date: '2026-10-09', title: 'Scale photos in their frame',
    notes: [
      'Canvas: a photo’s handles scale the photo inside its frame (hold ⌥ to resize the frame).',
      'Generate content around: AI paints the rest of the scene when a photo is smaller than its frame.',
      'Big photos from a phone or a camera upload without trouble (1.17.1).',
    ],
  },
  {
    version: '1.16.0', date: '2026-10-09', title: 'Bigger headlines, never stuck on photos',
    notes: [
      'Headlines are as big as their room allows.',
      'Missing photos never stop a design: Studio uses placeholders close to the brief and Claude asks for the real ones.',
      'Download links from Claude last as long as the design.',
      'Assets: Copy ID, to use an image with Claude.',
    ],
  },
];

export const releaseId = (version: string) => `v${version.replace(/\./g, '-')}`;
