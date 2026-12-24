import { z } from 'zod';

// What a requester's Claude sends to make_google_slides: which Deck Master layouts, in order, and the
// words and photos for each one's slots. Slot names and how long each may run come from the layout
// guide (get_brand_pack, google_slides). Nothing here sets a font, size or colour.

export const slideInput = z.object({
  layout: z.string().min(2).max(60).describe('A Deck Master layout name ("Cover", "Metrics 3-up", "Comparison Table").'),
  text: z.record(z.string(), z.string().max(1200)).describe('Slot name → its words. A slot with lines in two colours (a two-tone headline) takes its lines separated by a newline. A text slot left out is removed from the slide.'),
  icons: z.record(z.string(), z.string().max(60)).optional().describe('Icon slot name (the layout guide\'s icons) → an icon from Archy\'s set, Hugeicons Stroke Rounded, by its name ("calendar-03", "database-01", "rocket-01", "user-group"), chosen for that item\'s topic. An icon slot left out keeps the master\'s icon.'),
  photos: z.record(z.string(), z.string().min(6)).optional().describe('Image slot name → the picture for it: an https link to a JPG or PNG, an Assets image (asset:<id>, also what archy_photo and generate_image give), illustration:<id> or illustration:asset:<id>, mascot:<face>[/<pose>] (the flat Archy, whole body), mascot-2d:<figure or pose=…,facing=…>, product:<screen>[/<crop>] or element:<id> (product screens and pieces, get_brand_kit). A photo fills its frame; art (an illustration, Archy, a screen) keeps its whole shape on the slide\'s ground, in the version made for it (never an illustration on a Royal slide). An image slot left out keeps its placeholder.'),
});
export type SlideInput = z.infer<typeof slideInput>;

export const deckInput = z.object({
  title: z.string().trim().min(1).max(120).describe('The deck\'s name in Drive.'),
  slides: z.array(slideInput).min(1).max(40),
});
export type DeckInput = z.infer<typeof deckInput>;
