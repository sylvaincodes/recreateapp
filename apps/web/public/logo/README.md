# Recreate brand assets (v1)

Mark: a bold rounded "R" in the accent colour on the near-black tile (#07080B).
Default accent used here: #B8F53C (placeholder). To rebrand, change ACCENT in the generator and re-export, or find-and-replace the hex in the SVG files and re-export the PNGs.

## Files
| File | Use |
|---|---|
| favicon.svg | Browser tab icon (modern browsers). R is slightly enlarged to stay legible at 16px. |
| favicon.ico | Fallback (16, 32, 48 px) |
| apple-touch-icon.png | 180x180, full-bleed (iOS rounds the corners itself) |
| icon-192.png, icon-512.png | Web app manifest icons |
| icon-maskable-512.png | Manifest icon with the R inside the "safe zone" (Android adaptive icons) |
| logo-mark.svg | Rounded tile logo, for general use |
| logo-r-only.svg | Transparent R only, for the navbar on dark surfaces. Pair with the text "Recreate" in your display font |

## Placement in apps/web (Next.js App Router)
- src/app/favicon.ico            <- favicon.ico
- src/app/icon.svg               <- favicon.svg
- src/app/apple-icon.png         <- apple-touch-icon.png
- public/icons/icon-192.png, icon-512.png, icon-maskable-512.png  <- manifest icons
- public/brand/logo-r-only.svg   <- navbar logo
Set theme-color to #07080B in the viewport metadata, and reference the three icons in the manifest
(maskable one with purpose "maskable").

## Notes
- No wordmark SVG is shipped: text in SVG depends on fonts. Render "Recreate" as HTML text next to the mark.
- Check the final accent colour against your UI accent token before launch.
