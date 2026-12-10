import { Admin } from './admin';
import { Assets } from './assets';
import { BrandKit } from './brand-kit';
import { Brands } from './brands';
import { Canvas } from './canvas';
import { ConnectClaude } from './connect-claude';
import { Documents } from './documents';
import { Explorations } from './explorations';
import { Gallery } from './gallery';
import { MakeDesigns } from './make-designs';
import { MascotIllustrations } from './mascot-illustrations';
import { Overview } from './overview';
import { PhotosLogos } from './photos-logos';
import { Rules } from './rules';
import { Templates } from './templates';
import { WhatsNew } from './whats-new';

// Each Docs section's content, by slug (lib/docs.ts has their titles and headings).
export const SECTIONS: Record<string, (p: { doc: boolean }) => React.ReactNode> = {
  '': Overview, 'connect-claude': ConnectClaude, 'make-designs': MakeDesigns, documents: Documents, 'photos-logos': PhotosLogos, gallery: Gallery,
  templates: Templates, explorations: Explorations, 'mascot-illustrations': MascotIllustrations, canvas: Canvas, assets: Assets, 'brand-kit': BrandKit, brands: Brands, rules: Rules, admin: Admin, 'whats-new': WhatsNew,
};
