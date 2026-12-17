One identity, unlimited editorial possibilities: consistency without repetition, creativity without losing identity. Navy leads, gold creates emphasis, white gives content space. Design for understanding — read the material's purpose, audience and hierarchy before choosing any visual treatment.

Three levels govern every decision. **Strict:** the official logo, the palette, the two type families, content integrity. **Controlled flexibility:** composition, title scale, spacing, rounded shapes, icons, tables, motion. **Free:** subject-specific imagery, narrative rhythm, information design.

## Logo

- Use the files in `assets/Logos/` exactly as they are: `ig-logo-blue.png` on `white` and the light tints, `ig-logo-white.png` on `deep-navy`, `navy` and dark imagery.
- Never redraw, stretch, recolor, add effects to, or put the logo on an opaque white tile. Its gold gradient stays as drawn.
- Place it upper left. Upper centre is the alternative on a cover. Never mirror the logo position for RTL — it stays physically left in Arabic.
- On a web page: the logo once on the cover or hero, then once in the fixed header. Do not repeat it inside sections.
- Co-branded cover: IG left, partner right, a thin vertical `gold` divider between them, the partner's official artwork untouched.
- If a needed variant does not exist (a vector, a mark-only version, a favicon), ask for it. Do not fabricate one.

## Color

- Interior ground is `white`. Text, headings and structure are `navy`. `gold` is selective emphasis. `deep-navy` is the ground of covers, hero scenes and dark highlight bands.
- Small text on `white` is always `navy` — never `gold` (2.4:1). `gold` text is for a 24px+ emphasised word on `deep-navy` or `navy`.
- Primary action: `gold` fill with `deep-navy` text. Secondary: `navy` fill with `white` text.
- The tints (`navy-tint-04`, `navy-tint-08`, `navy-tint-15`, `navy-tint-70`, `gold-tint-12`, `on-dark-muted`) are derived from the four official colours. Derive more the same way when needed; do not add Light Gold or Light Grey as independent colours, and no arbitrary pink or unrelated hues.
- The gold gradient belongs to the logo. It is also allowed on decorative accents and a cover's hero title — nowhere else, and never with invented stops. Headings, numbers, charts and tables stay solid.
- `danger` and `success` are functional, not brand. Always pair them with an icon and words.
- Photography and official partner logos keep their natural colours. Extra colours may encode real categories inside one infographic; that is a local exception, not a palette.
- Check contrast over every image and in every language. Use a localized scrim behind text on a photo, not blanket darkening.

## Typography

- English and other Latin text: **Montserrat** (`font-latin`). Arabic: **Graphology** (`font-arabic`). Both stacks fall through to the other family, so Latin acronyms inside Arabic set in Montserrat automatically.
- Role weights differ by script. Montserrat: cover and H1 Black 900, H2/H3 Bold 700, key numbers ExtraBold 800, table labels SemiBold 600, emphasis Medium 500, body Regular 400. Graphology: all headings and key numbers Bold 700, table labels and emphasis Medium 500, body Regular 400.
- Use the styles: `cover-title`, `h1`, `h2`, `h3`, `stat`, `body`, `emphasis`, `table-header`, `table-body`, `caption`, and their Arabic twins prefixed `ar-`.
- Line spacing: 1.4× for English body, 1.6× for Arabic body.
- The sizes are the agreed A4 scale (36 / 26 / 18 / 14 / 11 / 10 / 9 pt, statistics 32 pt) converted to px. On screen, type is responsive: scale headings to the viewport, keep the hierarchy, and never shrink body text to make it fit — reflow or add space instead.
- Never synthesize a weight or silently substitute a font. Poppins (EN) and Cairo (AR) are fallbacks only with explicit approval for the job. Graphology Light, SemiBold and ExtraBold ship in `fonts/` but are not default role weights.
- No letter-spacing on Arabic. Natural RTL shaping only.

## Language and direction

- Design for any language and direction. Equal font size is not equal visual weight: balance width, height, density and line spacing between scripts.
- Facing bilingual content: English left, Arabic right, equivalent hierarchy levels aligned.
- Inside RTL text, isolate LTR runs — acronyms, URLs, numbers, units (`<bdi>` or `dir="ltr"`). Use Western digits (0–9) in both English and Arabic.
- Long paragraphs follow the natural reading direction. Centre only short stacked labels and values.
- Two languages: a compact switch with abbreviated labels (EN · AR), active state in `gold`; control positions do not move when the language changes. One language: no switch.
- Never auto-translate missing source content.

## Content

- The content is the source of truth; the designer owns presentation, not facts. Keep every fact, qualifier, unit, disclaimer and link.
- Never invent claims, rankings, affiliations, statistics or marketing copy. Functional navigation labels are fine.
- Keep the distinctions between accreditation, membership, recognition and partnership, and between *eligible to apply* and *admitted*.
- Do not rewrite, summarize, translate, correct or remove substantive content without approval. Flag errors with a proposed correction.

## Layout, spacing and shape

- Spacing steps come from the print rhythm: `space-1` after an H2, `space-2` between paragraphs and between cards, `space-3` card padding, `space-4` after an H1, `space-5` between sections, `space-6` the page margin.
- Use hierarchy, whitespace, line breaks and thin dividers before containers. One shared panel for related points; separate cards only when the items are independent.
- Vary compositions from section to section. Avoid a page of identical card grids.
- Corners are rounded and related: `radius-sm` inputs and small tiles, `radius-md` cards and tables, `radius-lg` large panels, `radius-pill` buttons and capsules.
- Thin rules: 1px `navy-tint-15` for structure, 1–2px `gold` for emphasis and the header/footer rules.
- No exaggerated shadows. Separate surfaces with a tint or a thin rule.

## Tables and data

- Build real tables with real text. Default treatment: a `navy` label column with `white` text, values on `white`, thin `navy-tint-15` rules, rounded outer corners (`radius-md`). Alternating `navy-tint-08` rows and a restrained `gold` header are alternatives. No gradients in cells.
- Short stacked bilingual facts may be centred. Restructure a wide table rather than rotating or shrinking it.
- Charts are flat 2D with truthful scales, a zero baseline for bars, and visible values, units and labels. Build them from supplied numbers only. A conceptual wheel is not a pie chart.
- Key numbers use `stat` in a solid colour, each with its label and unit.

## Iconography

- Filled, single-colour vector icons are preferred; outline or limited duotone are valid when a set calls for it. Keep optical size, stroke and style consistent within a group.
- Icons take `navy` on light grounds, `white` or `gold` on dark.
- No emoji. No exaggerated shadows.
- No official icon set is supplied in this system. Choose one coherent set per job and keep it throughout.

## Imagery

- Premium, cinematic corporate photography tied to the subject; tasteful abstract visuals and realistic 3D are also valid. Natural colours.
- Covers are full-bleed, `deep-navy`-led, movie-poster compositions with one strong focal point — never a small banner or an arbitrary crop.
- Fix a contrast-protected safe text zone before placing text over an image. Keep that zone physically stable across languages at each breakpoint; only alignment and wrapping change inside it.
- Do not repeat images, distort them, crop meaningful detail or use irrelevant stock.

## Digital

- A web page is its own art direction, not an export of print pages. Mobile is the primary experience: compact sections, no horizontal scroll, no tiny type.
- Open with a full-bleed viewport cover with an integrated call to action.
- Fixed header after the cover: logo physically left, page name centre, language control right. It never auto-hides and must not cover anchor targets. Keep the full meaning of the name; wrap to two lines before abbreviating.
- Section navigation is a small semi-transparent vertical capsule on the right edge: up, a `gold` grid icon that opens the contents panel, down. Icons only. The contents panel opens from the right on `deep-navy` with the active section in `gold`.
- A thin `gold` progress line sits fixed at the bottom and shows real scroll position — no percentage, text or icon.
- Buttons are rounded with fast, restrained `gold` feedback.
- Motion is intentional and varied: subtle staged reveals for text, cinematic transitions for the cover and scene changes, scroll-linked sequences where order is real. No cartoon bounce, no forced waits, no seams or white flashes between scenes. Respect reduced-motion; content must work without motion or JavaScript.
- No videos, no autoplay audio, no dark-mode toggle, no forced scroll.
- Touch-friendly targets, visible keyboard focus, meaningful alt text, no hover-only essentials.
- Deliver one standalone HTML file that works offline; embed permitted fonts and assets.

## Print

- A4 portrait only, 20 mm margins (`space-6`). Header: small logo left over a `gold` rule. Footer: report name left, website with a globe icon right, over a `gold` rule. No page numbers.
- White interior by default; dark highlight pages are allowed. Add pages rather than squeezing text.

## Before delivery

Ask: is it immediately recognizable as Innovation Gate, does it communicate the material clearly, does it feel premium and pleasantly varied, and is it intuitive for the intended audience? If not, revise.
