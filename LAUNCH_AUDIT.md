# Signora AI launch review

## Cleanup decisions recorded before edits

Checked the server allowlist, generated HTML, dynamic imports, CSS URLs, sequence patterns and manifests, tests, package scripts and available deployment notes. Git status reports no repository here. No version-control rollback was assumed.

- Remove the unused productRows constant in server.js and the legacy industry selector listener and duplicated data in public/app.js. No route consumes productRows or emits #industry or #industry-result. The live industry grid is server-rendered. The chat example still needs app.js.
- Remove obsolete prototype selectors in public/style.css for the CSS robot, original contact form, industry selector, rows and demo illustrations. Templates now render canvas, GLB, .conversation and .brand-* markup. Retain shared controls, demo, legal and fallback styles.
- Keep the original ZIPs (four distinct archives), source posters, GLBs (three distinct files), source artwork, older font sources and licenses, manual screenshots and prior test captures. They may be needed for regeneration or comparison. No separate industry video exists. No confidently disposable source files. Test output is ignored and regenerated separately.
- SHA-256 scan excluding dependencies found 290 duplicate Services frames and 288 duplicate Meet SORA frames out of 480 desktop images each. Existing starts maps already reference 190 and 192 distinct exposures, respectively. Corresponding mobile sets have no repeats. Hero has five desktop and one mobile repeated frames across 600 and 300 positions. Retain original indices and all source files. Two source posters also match the served WebP.
- Keep all direct dependencies. Manrope and Fraunces supply the two live font files, GSAP includes ScrollTrigger, Three.js provides the on-demand viewer, Playwright runs regression checks.
