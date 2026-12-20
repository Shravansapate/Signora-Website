# Brand imagery and SORA assets

The user supplied the six-screen visual reference, the original SORA character image, and three animated GLBs. The reference informed composition; it is not used as a flattened screenshot or clickable mockup.

## Supplied 3D models

- `sora-desktop.glb` (3.12 MB): selected on larger screens in the optimized playground.
- `sora-mobile.glb` (1.77 MB): selected on phones in the optimized playground.
- `sora-master.glb` (7.41 MB): loaded only when the visitor selects Studio detail.

The models are served from their existing files; they were not regenerated, rigged or modified. Their built-in Wave, Welcome, Thinking and Happy clips drive the expressions. These are character gestures, not Indian Sign Language. The fullscreen opening continues using the supplied desktop/mobile WebP sequences.

## Supporting still imagery

Built-in image generation created three supporting assets, optimized to local WebP files for the implemented layouts:

- `public/images/sora-editorial.webp`: character portrait in a warm courtyard; uses the supplied original character PNG as identity reference. Used only for editorial stills and the playground fallback.
- `public/images/solutions-panorama.webp`: one four-panel illustration of transport, education, pharmacy and warehouse settings. These are illustrative environments, not claimed customer sites.
- `public/images/contact-courtyard.webp`: an architectural courtyard used behind the contact invitation; not a claimed office address.

The interactive playground uses the actual supplied GLBs rather than the generated portrait. Prompts used with the built-in image-generation tool follow.

```json
[
  {
    "asset": "soraEditorial",
    "prompt": "Create one wide 16:9 premium architectural brand photograph/render for the Signora AI website. The supplied image is the exact SORA character identity reference: preserve ivory ceramic proportions, lime eyes, black visor, chest mark and mechanical details. Place SORA standing in the RIGHT HALF in a quiet sunlit warm limestone courtyard, upper body portrait, gazing gently upward to camera left. Fine olive tree leaf shadows on the cream walls, sophisticated soft photographic light, natural material texture, high-end architectural photography and realistic ceramic robot. LEFT HALF is mostly clean cream wall with very soft leaf shadow, useful negative space. No UI, no text, no letters or additional logos, no collage. The character must feel warm, thoughtful, premium. This is a website section background image, not a website screenshot.",
    "reference": [
      "Friendly Neon-Lime Humanoid Robot.png"
    ]
  },
  {
    "asset": "solutionsPanorama",
    "prompt": "Create ONE wide 2:1 cinematic editorial photographic panorama, four equal vertical photographic panels beside each other, with no gaps or borders, showing the four real worlds of Signora AI. Left to right: (1) modern Indian train platform with a train and dark electronic announcement sign, no legible writing, (2) warmly sunlit classroom interior with desks and trees outside, (3) refined contemporary pharmacy with medicine shelving and a small tasteful green pharmacy cross, (4) beautiful organised warehouse aisle with shelves and golden natural light. All four panels must have coherent sophisticated warm ivory, charcoal and subtle leaf-green color grading, realistic photographic detail, atmospheric daylight, quiet premium architecture. Front-on architectural editorial compositions, depth in each panel. No people, no robots, no UI, no text labels, no company logos. Full-bleed photographic artwork only, used as a single multi-panel website background.",
    "reference": null
  },
  {
    "asset": "contactCourtyard",
    "prompt": "Create a wide 16:9 photorealistic cinematic photograph of a premium minimalist concrete courtyard with a circular skylight opening overhead on the RIGHT HALF of the frame, a delicate mature olive tree rising through the circular opening, a low circular warm limestone bench beneath it, sunlight filtering through leaves onto stone walls, wonderful soft shadows, refined tactile concrete texture. LEFT HALF of frame has a dark shadowed quiet wall for website typography to be overlaid later. Warm ivory and obsidian palette with natural olive green leaves. Editorial architectural photography, sophisticated and grounded, beautiful real light. Wide landscape. No people, no robots, no UI, no words, no logos.",
    "reference": null
  }
]
```

## Our Story background

Generated with built-in ImageGen from the supplied Our Story screenshot, with all UI rendered separately in HTML. The original is retained outside the repository. Converted to public/images/sora-story.webp at 1672 x 941.

Edit the provided Signora AI Our Story screenshot into a clean full bleed cinematic background photograph asset, landscape 16:9. Remove ALL website interface, header, buttons, cards, icons and text completely and reconstruct the underlying background. Preserve very faithfully the same gorgeous friendly ivory ceramic SORA robot with two vivid lime pill eyes on glossy black visor, tilted head, folded arms, lime ear details, two lime diagonal strokes chest logo, waist to upper thighs, central composition. Head starts at 10% from top, robot centered at 51% horizontal and fills middle 35% of width. Maintain dark empty left and right thirds, golden sunlight on architectural curved archways, deep soft olive near-black shadows, delicate sunlit arc behind head, blurred plants corners, and subtle glowing lime rolling hill line at bottom behind robot as in reference. No border, no type, no overlays, no frame. High fidelity photoreal premium 3D product rendering.

## Our AI Services

The supplied Friendly Neon Robot in Golden Archways.png is used directly for the Services page and homepage section. The browser-ready copy at public/images/sora-services.webp preserves its original 1672 by 941 composition, encoded as WebP at quality 0.93. The headline, icons and service cards are HTML and SVG.

## Contact garden

ImageGen reconstructed the architectural background from the user's Glassmorphism Contact Form Hero.png reference. The original is retained outside the repository. The image is served as public/images/contact-garden.webp at 1881 x 836. The form, copy and controls are live HTML.

Create the clean background plate for the attached contact section, landscape panoramic 2.25:1. Remove ALL UI completely, including header, logo, all text, form, panel, buttons, icons, lines. Reconstruct just the photographic architectural scene behind it, matching the image exactly in composition, light, palette, warmth and scale. Quiet, bright, high-key architectural photography of an ivory limestone courtyard. Large expanse of luminous empty warm-white plaster wall on the left half, dappled sunlight near the middle, curved beige architectural soffit opening to the sunlit sky in upper right, bright yellow-green foliage of a delicate elegant olive tree occupying the entire right third from top to bottom. A rounded cream stone planter barely visible at lower right edge. Very pale empty left half for copy later. Natural contrast on right for a future glass overlay. Full bleed, no borders, absolutely no words, no typography, no logos, no decorative graphics, no furniture, no people.
