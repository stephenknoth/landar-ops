# Lándar brand assets

The interface follows the black-and-white typography and outdoor imagery of the [current Alpenglow Trail Co. website](https://www.thealpenglowtrailco.com/), with warm stone surfaces, dark forest navigation, and restrained ember accents for Lándar. Theme colors are centralized in `../index.ts`.

- `mountain-mark.svg` is a vector rendition of the mountain reference supplied with this redesign request, used for navigation and sign-in. Replace this file with the approved master vector when available.
- `favicon.svg` uses the same mountain path, centered on a square, light background so it remains visible on light and dark browser tabs. Keep its mountain path in sync with `mountain-mark.svg`. Vite fingerprints the asset URL on each change so browsers request the updated icon.
- `basecamp.jpg` is the existing website's [basecamp photograph](https://images.squarespace-cdn.com/content/v1/683275bc52663f7b534707c0/1f14a115-0df3-4edc-8055-6b7ae41433d1/IMG_8740.JPG?format=1000w), copied locally without modification.
- `host-grotesk-800.woff2` is the website's existing [heading webfont](https://file.squarespace-cdn.com/content/v2/namespaces/fonts/libraries/683275bc52663f7b534707c0/assets/295057b7-6c2b-4f9f-be9c-c5c629e4cff6/font.woff2).
- `zilla-slab-400.woff2` and `zilla-slab-700.woff2` are the website's existing [regular](https://file.squarespace-cdn.com/content/v2/namespaces/fonts/libraries/sqsp/assets/e70e8a4b-b9c2-4461-a0c7-ff6ef62a6ec0/latin.woff2) and [bold](https://file.squarespace-cdn.com/content/v2/namespaces/fonts/libraries/sqsp/assets/63e3e5e3-0537-4994-8eff-b46dd6d135d9/latin.woff2) accent webfonts.

Fonts are registered through the browser FontFace API in `../fonts.ts`; layout and component styling use Mantine. All assets are bundled by Vite and served locally, so signing in does not request assets from Squarespace or a third-party font host. The operational tables and form fields use a readable system sans-serif, with the website's fonts used for headings and brand accents.
