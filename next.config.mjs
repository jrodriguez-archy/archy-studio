import { readFileSync } from 'node:fs';

// Studio's version: the plugin's, raised with each release (the sidebar shows it).
const version = JSON.parse(readFileSync(new URL('./plugins/archy-studio/.claude-plugin/plugin.json', import.meta.url), 'utf8')).version;

// Template HTML, assets, fonts, the asset library and the fit engine are read from disk at runtime.
const renderFiles = [
  './templates/**/*', './fonts/**/*', './library/**/*', './scripts/fit.js', './scripts/edits.js', './scripts/components.js',
  './brand-kit/**/*', './scripts/explore-check.js',
  './node_modules/@sparticuz/chromium/bin/**', './node_modules/playwright-core/**',
  // pdf.js drawn inside Chromium (lib/renderer.ts pdfContactSheet): the page sheets of a Google Doc or deck.
  './node_modules/pdfjs-dist/build/pdf.min.mjs', './node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
];
// Routes that render with Chromium (Canvas export and save go through /api/canvas).
const rendering = ['/api/render', '/mcp', '/api/preview-render/[template]/[format]', '/api/canvas'];
// Canvas pages prepare the fill (manifests, configs, rules, the library list); images come through /api/template-files.
const canvasPages = ['/canvas/[id]', '/canvas/new', '/canvas', '/api/canvas/live', '/api/template-files/[...path]'];
// Explorations are composed from the brand kit's tokens and logo (its textures come through /api/template-files).
const canvasFiles = ['./templates/**/*', './library/**/*', './scripts/fit.js', './scripts/edits.js', './scripts/components.js', './brand-kit/*/*.{css,svg,md,json}', './brand-kit/*/mascot/*.svg'];
const notNeeded = ['./templates/*/reference/**', './templates/*/source/**'];
// Pages that only list templates and designs read manifests and configs, never template images.
const listing = ['/', '/archive', '/projects/[id]', '/templates', '/templates/[id]', '/admin', '/admin/review', '/account', '/install',
  '/api/preview/[template]/[format]', '/api/file/[id]', '/api/sets/[id]/zip', '/api/uploads', '/api/icons'];
const noImages = [...notNeeded, './templates/*/assets/**', './templates/*/*.{png,jpg,jpeg,webp,svg}', './library/**'];

/** @type {import('next').NextConfig} */
export default {
  agentRules: false,
  devIndicators: { position: 'bottom-right' },
  // Chromium and Playwright stay as runtime node_modules, not bundled.
  serverExternalPackages: ['@sparticuz/chromium', 'playwright-core', 'sharp', 'pdfjs-dist'],
  outputFileTracingIncludes: {
    ...Object.fromEntries(rendering.map((r) => [r, renderFiles])),
    '/api/preview/[template]/[format]': ['./templates/*/manifest.json', './scripts/fit.js', './scripts/edits.js'],
    // The Canvas editor reads the asset library list and every template's files (fill plan, editor context).
    ...Object.fromEntries(canvasPages.map((r) => [r, canvasFiles])),
    // Brand › Logo draws every file from the master logo.
    '/api/brand/logo': ['./brand-kit/archy/logo.svg', './brand-kit/doc/lockup.svg'], '/api/brand/logos': ['./brand-kit/archy/logo.svg', './brand-kit/doc/lockup.svg'],
    // Brand › Mascot draws him with his agents' objects; Backgrounds are the kit's pixel textures.
    '/api/brand/mascot': ['./brand-kit/archy/mascot/*.svg'], '/brand': ['./brand-kit/archy/mascot2d.json', './brand-kit/archy/illustrations.json', './brand-kit/archy/product.json'], '/api/brand/file': ['./brand-kit/archy/textures/*.png', './brand-kit/archy/illustrations.json', './brand-kit/archy/product/**/*.webp'],
  },
  // Paper references and sources are for designers, never read by the app: no function carries them.
  outputFileTracingExcludes: { '**': notNeeded, ...Object.fromEntries(listing.map((r) => [r, noImages])) },
  experimental: { optimizePackageImports: ['@hugeicons/core-free-icons'] },
  // The deploy's id, so Canvas asks for this deploy's template pages and page scripts (never a cached
  // copy from the one before), and an open Studio knows when a newer deploy is out.
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 10) ?? 'dev', NEXT_PUBLIC_VERSION: version },
  // Template files change only with a deploy. Pages and scripts are asked for with the deploy's id, so a
  // few minutes of browser cache never shows an old one; template images briefly too; fonts for a day.
  async headers() {
    // Sign-in and the MCP consent never show inside another site's frame.
    const unframed = [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }, { key: 'X-Frame-Options', value: 'DENY' }];
    return [
      { source: '/login', headers: unframed },
      { source: '/oauth/:path*', headers: unframed },
      { source: '/api/template-files/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=600' }] },
      { source: '/api/template-files/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }] },
      // Template images are named by their content (Paper's ids), and library images rarely change: a day,
      // then revalidated in the background, so reopening Canvas does not download them again.
      { source: '/api/template-files/templates/:t/assets/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
      { source: '/api/template-files/library/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' }] },
    ];
  },
};
