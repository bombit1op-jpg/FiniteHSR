# Interface review — FiniteHSR

Date: 2026-12-09
Method: `better-interface` with `better-accessibility`, `-layout`, `-writing`, `-typography`, `-colors`, `-ui`, `-motion`.
Scope: app shell, `team` route, `simulation` route, character/cone/party/enemy pickers.
Stack: vanilla TypeScript + hand-written `src/style.css`, single dark theme, no design tokens, no framework.

All findings below are applied in the same change. Rendered states (live focus walk, 320px, 200% zoom, screen reader, slowed motion) remain **Not verified**; there was no browser runtime in this session.

| # | Severity | Domain | Location | Fix |
|---|---|---|---|---|
| 1 | HIGH | Accessibility | `style.css` `.lvlInput` | `.lvlInput:focus-visible` restores the 2px focus ring (inset, because the wrapper clips) |
| 2 | HIGH | Accessibility | `index.html` status bar, `src/ui/shell.ts` | `role="status" aria-live="polite"` on `#statusBar`; errors reach it |
| 3 | HIGH | Accessibility | `style.css` truncating rules, `pickers.ts`, `enemyPicker.ts`, `partyPanel.ts`, `simulationPanel.ts` | `title` with the full value on every truncated name (`simSlotName`, `coneName`, `partyPickName`, `partyPickCharacterName`, `pickConeName`, `enemyPickName`) |
| 4 | HIGH | Motion | `pickers.ts`, `enemyPicker.ts`, `style.css` | `prefers-reduced-motion` disables `.animate__animated`; motion no longer escapes the guard |
| 5 | HIGH | Writing | `shell.ts`, `simulationPanel.ts` | Errors state a recovery step; the raw exception goes to `console.error` |
| 6 | HIGH | Writing | `partyPanel.ts` | Deleting a party asks for confirmation and names the lost build |
| 7 | MEDIUM | Accessibility | `partyPanel.ts`, `pickers.ts`, `simulationPanel.ts` | `aria-label` with the action on every glyph button (`✎ + 🗑 ✕ ×`, level steppers, close, wave/group removal) |
| 8 | MEDIUM | Accessibility | `pickers.ts` | Overlay is `role="dialog" aria-modal="true"` with the title as its name; focus moves to close and returns on dismiss |
| 9 | MEDIUM | Accessibility | `style.css` | `scroll-padding-block-start: 56px` for the sticky topbar |
| 10 | MEDIUM | Layout | `style.css` | `calc(100vw - 24px)` → `calc(100% - 24px)` in three picker widths |
| 11 | MEDIUM | UI | `style.css` | All 45 hover rules gated behind `@media (hover: hover)` |
| 12 | MEDIUM | UI | `style.css` | Radii normalized to 4/8/12/999/50% (64 declarations) |
| 13 | MEDIUM | Typography | `style.css` | 239 px font sizes converted to `rem`; body shorthand included |
| 14 | MEDIUM | UI | `style.css`, `pickers.ts` | `overscroll-behavior: contain` on every scrolling surface, including the picker body |
| 15 | MEDIUM | Writing | `pickers.ts`, `enemyPicker.ts`, `partyPanel.ts` | Empty states read "Ничего не найдено — измените фильтр"; `aria-label`s are Russian (`Следы`, `Техника`, `Стартовая энергия`) |
| +1 | LOW | Motion | `style.css` | `transition: all` replaced with named properties (7 rules) |

## Verification

- `npx tsc --noEmit` — clean.
- `npm run build` — vite build passes.
- `npm test -- ui` — 357 cases, 0 unexpected; `tests/ui/party.ts` now looks up the Russian `aria-label`.
- `npm test` — full suite.

Colors: all measured active text pairs pass (body 14.25:1, nav 5.07:1, status 7.74:1, primary 11.72:1, disabled fails but is exempt as inactive). No color change was needed.
