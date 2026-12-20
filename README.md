# Signora AI website

## Run locally

Requires Node.js 24 or newer and npm. Run `npm.cmd ci` then `npm.cmd start` on Windows, or `npm ci` then `npm start` elsewhere. Open http://localhost:3000. Set `PORT` to use another port. The app uses the existing Node HTTP server and server-rendered HTML; GSAP is served locally from the installed dependency.

`npm run build` and `npm run lint` run JavaScript syntax checks (there is no compilation step). `npm test` runs the Playwright suite using installed Microsoft Edge. Change `channel` in playwright.config.cjs to `chrome` if needed. The suite starts a server on port 39872. To test an already-running server, set `SORA_TEST_URL` to its URL.

## SORA scroll hero

The homepage uses the supplied desktop and mobile image sequences with a single responsive canvas, pinned GSAP ScrollTrigger, five synchronized text chapters and progressive frame decoding. The poster renders in the initial HTML. Reduced-motion and JavaScript-free visitors retain a static opening and working navigation. See [SCROLL_SEQUENCE.md](SCROLL_SEQUENCE.md) for configuration, memory limits and deployment details.

Keep the `signora_sora_desktop/desktop` and `signora_sora_mobile/mobile` folders alongside server.js. The server exposes only matching WebP frame paths, not the rest of the workspace. Public poster and manifest live in `public/animations/sora/`.

## Remaining site work outside the hero

The contact form uses Resend. Follow [Contact delivery setup](CONTACT_EMAIL.md) for secrets, sender verification, persistent storage and live checks. Missing email configuration returns HTTP 503. Final legal text, the canonical domain and verified accessibility assets remain needed. Most product simulations and the broader SEO configuration are still prototype work. No deployment was performed.

## Six-screen brand experience and SORA playground
The homepage now follows the supplied six-screen direction: the existing fullscreen scroll hero, Services, Solutions, SORA, About and Contact. Shared server-rendered sections live in site-content.cjs and are reused on /services, /solutions, /industries, /sora, /about and /contact. Product detail pages carry the same art direction. Global fonts and editorial layouts are in public/brand.css.

The SORA playground uses your supplied GLBs through Three.js. It downloads no model until the visitor activates it. Optimized mode selects sora-mobile.glb on phones and sora-desktop.glb on larger screens; Studio detail selects sora-master.glb. Keep all three files beside server.js for deployment. Rotation, zoom, reset and built-in expressions work with mouse or keyboard. Reduced motion uses a static expression pose. Model requests, GPU resources, listeners and render loops are disposed on teardown. Scene lighting and ceramic roughness are tuned at runtime; the source GLBs remain unchanged.

Supporting images are stored in public/images. Their provenance and the exact built-in image-generation prompts are documented in ASSET_PROVENANCE.md. These scenes illustrate the brand and use cases; they are not claimed deployments or office photographs.

## Deploy to Vercel

Use the repository root and Node.js 24 or newer. Vercel runs npm ci, lint and the asset builder with --public to materialize URLs in its public directory. Local npm run build stages a separate dist directory for verification. Leave dashboard overrides off. The build copies the assets listed in assets.cjs, including poster aliases, fonts, models and browser modules. It expands frame paths from the manifests and preserves sparse mobile numbering. Missing sources fail the build. Static files take precedence over the catch-all rewrite to api/index.js for HTML and API requests. Keep the generated directory out of Git.

Set `SITE_URL` to the canonical production origin (for example, `https://www.example.com`) so canonical links and the sitemap use the public domain. Vercel's `VERCEL_URL` is used as a fallback for preview deployments.

The current contact queue uses SQLite and an in-process polling worker, which require persistent storage and a continuously running process. Vercel Functions have ephemeral filesystems and can be suspended between requests, so contact submissions remain unavailable (HTTP 503) there until the queue is migrated to durable managed storage and a persistent worker. Do not configure email credentials with the expectation that this existing SQLite queue will work on Vercel.
