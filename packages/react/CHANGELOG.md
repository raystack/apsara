# @raystack/apsara

## Unreleased

### Base UI 1.9.0

Apsara uses `@base-ui/react` 1.9.0 and `@base-ui/utils` 0.5.0.

#### Changes

- A disabled `Accordion` or `Collapsible` trigger has the native
  `disabled` attribute. It is dimmed and left out of the Tab order.
- In `Menu`, `ContextMenu` and `Menubar`, pressing the trigger of an open
  submenu with touch or the keyboard closes it, and a submenu closes when
  focus moves back to its trigger through its focus guard.
- The `ScrollArea` viewport has no `role="presentation"`.
- `Checkbox`, `Radio` and `Switch` take their accessible name from
  `aria-label` when they also have an associated label.
- A `Dialog`, `AlertDialog` or `Drawer` opened from code through a
  handle is not linked to a trigger that did not open it.

### Build

Vite 8 and TypeScript 7 build the package. The runtime exports are the
same. An app that uses a bundler and does not select Apsara class names
needs no change.

#### Changes

- CSS Module class names changed (BREAKING). A name such as
  `tabs-module_root__U-19e` is now `_root_1l052_1`, and it changes when
  the component's CSS changes. `style.css` is about 9% smaller (gzip).
  Select parts with `data-slot`, for example
  `[data-slot="select-content"]`, not with `[class*="select-module_content"]`.

- `package.json` sets `"type": "module"`. The `import` condition resolves
  to the `.js` ES modules and `.d.ts` types, and `require` resolves to the
  `.cjs` modules and `.d.cts` types.
- With `moduleResolution: node`, `@raystack/apsara/icons` and
  `@raystack/apsara/hooks` resolve to their own types, not to the root
  types.
- `sideEffects` lists `*.css`, so a bundler keeps
  `import '@raystack/apsara/style.css'`.
- The package no longer ships declarations for tests and Figma files, or
  declaration maps.
- The types of compound components, for example `Tabs` and `Tabs.List`,
  have no `displayName`. TypeScript 7 does not write it for functions that
  are not exported. The components still set it at runtime.
- `normalize.css` is the source file, not a minified copy.
- `style.css` leaves out the `-moz-` and `-o-` prefixes that no supported
  browser needs.
- The `DataView` list header and group anchor show their edge when
  content scrolls under them. The minifier
  used to move `animation-timeline` before the `animation` shorthand,
  which reset it. The animation now uses longhands, so a minifier in an
  app's build cannot reorder it either.

### Icons — lucide replaces @radix-ui/react-icons (BREAKING)

Apsara names every icon with a stable key that does not name a library —
`SearchIcon`, `SortAscendingIcon`, `ClearIcon` — and draws it with lucide.
The package exports the 31 icons its own components use, and `createIcon`
is public, so an app builds any other icon the same way. See the
[upgrade guide](https://apsara.raystack.io/docs/upgrading)
and [Icons](https://apsara.raystack.io/docs/theme/icons).

#### Breaking changes

- **`lucide-react` is a new peer dependency**, range `>=0.500.0 <2.0.0`,
  so both the 0.x and 1.x lines satisfy it. Install it. Note that lucide
  dropped its brand icons in 1.0, so a name like `Github` no longer
  exists there — none of Apsara's 31 keys draw one.
- **`@radix-ui/react-icons` is no longer a dependency.** If your own code
  imports from it, keep it in your own `dependencies`.
- **`@raystack/apsara/icons` exports icon components, not raw SVG
  assets.** Twelve names are gone: `BellIcon`, `BellSlashIcon`,
  `BuildingsFilledIcon`, `CheckCircleFilledIcon`, `CoinIcon`,
  `CoinColoredIcon`, `CrossCircleFilledIcon`, `OrganizationIcon`,
  `ResetIcon`, `ShoppingBagFilledIcon`, `SidebarIcon` and
  `TriangleRightIcon`. Import the glyph from `lucide-react` instead, and
  wrap it with `createIcon` if you want it replaceable. `CoPilotIcon` and
  `FilterIcon` keep their names but draw lucide `Sparkles` and
  `ListFilter` rather than the in-house solid SVGs.
- **Icons render at 16×16** with `strokeWidth={1.5}`, where the radix
  icons were intrinsically 15×15. A call site that sets a CSS class or an
  explicit `width`/`height` is unaffected. `1.5` is 1 rendered pixel: the
  prop counts units of lucide's 24-unit viewBox, so the stroke on screen
  is `strokeWidth × width / 24`.
- **Some icons inside Apsara's components draw a different shape.** The
  `Sidebar` collapse control and the submenu marker become chevrons
  (lucide has no solid caret); `ChatPanel` expand and minimize become the
  matched `ExpandIcon` / `ShrinkIcon` pair; the `PromptInput` stop button
  goes from solid to stroke; the `DataTable` and `DataView` sort controls
  change glyph; the `ChatPanel` bubble goes from a solid sparkle pair to a
  stroked `Sparkles`; and `DatePicker` gains day marks inside its calendar
  glyph.
- **Icon replacements must be registered from a client component.** An
  override map is an object of functions, and a function cannot cross the
  boundary from a React Server Component, so a `<Theme>` that sits
  directly in a server layout must move into a `providers.tsx` marked
  `'use client'`.

#### New features

- **31 icons**, from `@raystack/apsara` and from
  `@raystack/apsara/icons` — all drawn by lucide, from 30 drawings
  (`ClearIcon` and `ErrorIcon` share one). These are the icons Apsara's
  own components draw: the keys you cannot reach from your own call
  sites. Prefer the subpath
  when you want icons without the component library — it reaches no
  component module, so one icon costs one icon even in CJS, where the
  root barrel eagerly requires every component.
- **`<Theme icons={{ components, props }}>`** replaces the icons inside
  Apsara's components. `components` swaps a drawing by key, `props`
  applies to every icon built with `createIcon`. Both maps are partial,
  the props at the call site still win, and a nested `<Theme>` layers on
  the one above it key by key.
- **`createIcon(key, Default)` is public.** Wrap any component with it
  and it gets the same base props, the same `data-icon`, and the same
  replaceability as Apsara's own icons.
- **`data-icon="<Key>"`** on every icon, so CSS can style one icon
  without a re-render and a test can select it.
- **New public types**: `IconName` (the union of the 31 keys, so a typo
  in an override map is a type error), `IconOptions`, `IconOverrides`,
  `IconComponent`, `IconProps`, `IconProviderProps`, and `IconProvider`
  itself.

### Date filters: DataView and DataTable compare whole days (BREAKING)

DataView, DataTable and FilterChip read, compare and format dates
through date-fns instead of dayjs. A date filter compares whole days,
and a date that is missing or does not exist no longer stands in for
another day. `dayjs` stays a dependency, because `Calendar`,
`DatePicker` and `RangePicker` still import it.

#### Breaking changes

- **A date filter's `stringValue` is a day key.** It is `'2026-08-15'`,
  not `'2026-08-14T18:30:00.000Z'`. The old value was local midnight as
  a UTC instant, so a backend that read the date part got the previous
  day for any viewer east of UTC. `value` passes through unchanged. If
  your backend parses `stringValue`, check it: a date-only string is
  valid ISO 8601, but a parser that expects a timestamp may read it
  differently.
- **A date filter with no value is dropped.** dayjs read a missing
  (`undefined`) value as today, so the filter matched today's rows.
- **A date filter restored from `query` filters by its date.** It lost
  its type when the query was loaded, so the date comparison got no
  date, and dayjs read that as today.
- **A date filter holding a `YYYY-MM-DD` day that does not exist is
  dropped.** dayjs rolled `2026-02-30` over to 2 March and filtered on
  that. Other forms, such as `2026/02/30` or `02/30/2026`, still roll
  over, as with dayjs.
- **A row whose date is missing matches only `neq`.** dayjs read it as
  today, so the row matched `eq`, `lte` and `gte` on a filter day of
  today, `lt` and `lte` on a later filter day, and `gt` and `gte` on an
  earlier one.
- **A row holding a numeric string or a boolean matches only `neq`.**
  dayjs read `'1786752000000'` as the year 1792 and `true` as 1970, and
  compared those. A timeline row holding one is not drawn.
- **A row holding a `YYYY-MM-DD` day that does not exist matches only
  `neq`.** dayjs rolled it to a real date and compared that, so `2026-02-30` matched
  `lt` and `lte` against a filter day after 2 March, and `2026-13-01`
  matched `gt` and `gte` against a filter day before 1 January 2027. A
  timeline row holding one is not drawn.
- **A row holding a `T` time after a slashed, unpadded or partial date
  matches only `neq`.** dayjs read `'2026/1/1T10:30'`, `'2026-1-5T10'`
  and `'2026t10'`. date-fns and `new Date` do not. A timeline row
  holding one is not drawn.
- **`neq` still matches a row with a missing or unreadable date.**
- **A row holding a dayjs or moment object is still read**, as its
  timestamp. The timeline now draws such a row, and a date FilterChip
  shows such a value. Before, both left it out.

Saved filters and URL parameters that hold an ISO timestamp are still
read, as the day the instant falls on in the viewer's zone. There is no
migration: the next query a stored filter produces carries a day key.

### FilterChip: the date control is CalendarPreview (BREAKING)

A date FilterChip renders `CalendarPreview` instead of `DatePicker`, so
the date filters in DataView and DataTable do too. No component inside
Apsara renders `Calendar`, `DatePicker` or `RangePicker` now.

#### Breaking changes

- **`calendarProps` takes CalendarPreview props.** `FilterChipCalendarProps`
  is `formatValue`, `timeZone`, `minDate`, `maxDate`, `isDateUnavailable`,
  `yearRange`, `defaultMonth` and `today`, plus `slotProps.input`,
  `slotProps.popover`, `showCalendarIcon` and `onErrorChange`.
  `formatValue(date, timeZone)` takes the date and returns its label.
  `slotProps.input` takes `CalendarPreview.Input` props, which have no
  `value` or `defaultValue`. `onErrorChange` still reports
  `'Invalid date'`, and its error no longer clears when the popup closes,
  only when the typed text is valid or empty, or a date is committed. `dateFormat`, `slotProps.calendar`, `inputProps`,
  the nested `calendarProps` and `popoverProps` are gone. Replace `dateFormat` with
  `formatValue`, move calendar options such as `disabled` days to
  `minDate`, `maxDate` or `isDateUnavailable`, and move `inputProps` and
  `popoverProps` to `slotProps.input` and `slotProps.popover`.
  DataTable's `filterProps.calendar` has the same type.
- **A date filter can be cleared.** Clicking the selected day or emptying
  the input clears it, and `onValueChange` receives `''`.

### Menu and ContextMenu: search uses Base UI menu filtering (BREAKING)

Menu, ContextMenu and Menubar search use Base UI's `Menu.FilterProvider`,
`Menu.Input`, `Menu.List` and `Menu.Empty`. Base UI marks this API as
preview. Slots are unchanged. See the
[upgrade guide](https://apsara.raystack.io/docs/upgrading).

#### Breaking changes

- In search mode the trigger has `aria-haspopup="dialog"`, the popup is a
  `dialog`, the input is a `searchbox` labelled by `searchPlaceholder`
  (or "Search" when `searchPlaceholder` is empty), and the list is a
  `menu`. Items keep their menu roles (`menuitem`, `menuitemcheckbox`,
  `menuitemradio`) instead of `option`. App tests that query
  `role="option"` or expect `aria-haspopup="menu"` need updating.
- An item matches by its rendered text, including text in `leadingIcon`
  and `trailingIcon`, or by its `label` when set. Its `value` no longer
  matches. Matching ignores case, accents and punctuation.
- `value` on `Item`, `CheckboxItem`, `LinkItem` and `SubmenuTrigger` (and
  their ContextMenu parts) has no effect and is deprecated. Use `label`.
- `MenuProps` no longer has `inputRef`, `contentRef` and
  `isInitialRender`. The menu never read them. Remove them where you pass
  them.

#### Other changes

- Group labels stay visible while their group has matches.
- ArrowLeft in a submenu's search input moves the text cursor instead of
  closing the submenu.
- Escape in the root input closes the whole menu, even when a submenu is
  open on hover.
- `eventDetails.cancel()` in `onOpenChange` keeps an uncontrolled Menu or
  ContextMenu open.
- A searchable menu opened by hover focuses its search input when the
  mouse moves over the popup. In a Menubar, keys typed on the trigger
  before that do not reach the input.

### DataView: the root renders an element (BREAKING)

`DataView` renders a `div` with `data-slot="data-view"` around its parts.
It is a flex column that fills the height of its parent, so the renderer
takes the height that the toolbar leaves. A `DataView.List` or
`DataView.Timeline` in a parent with a fixed height no longer overflows it
by the height of the toolbar. See the
[upgrade guide](https://apsara.raystack.io/docs/upgrading).

#### Breaking changes

- The toolbar, the renderers and the state parts are children of the root,
  not of your element. CSS selectors and tests that expect them as direct
  children, such as `container.firstChild`, need updating.
- Each child of the root is a flex item in a column. Inline content placed
  directly in `DataView`, such as chips that `DataView.Custom` returns,
  stacks and fills the width, and vertical margins between children do not
  collapse.

#### Other changes

- `DataView` takes `div` props. `className`, `style`, `ref`, `render` and
  HTML attributes go to the root.

### DataView: filters with no value (BREAKING)

A DataView filter has no value when its value is `''`, `null`,
`undefined`, an empty array, or a multiselect value that is not an
array. Such a filter filters no rows and is left out of the query that
`onQueryChange` receives.

#### Breaking changes

- **A select filter on `''` is no longer sent.** Client mode already
  ignored it. To filter on empty cells, give the option the value
  `EmptyFilterValue`.
- **A multiselect with `dataType` `number` or `boolean` sends
  `stringValue`.** It joins its options with commas, as a string
  multiselect does. Before, it sent the array as `numberValue` or
  `boolValue`. `value` is unchanged.
- **A multiselect value that is not an array is not sent.** The chip
  shows it as no option picked. Before, it was sent and hid every row
  in client mode.

#### Other changes

- Unpicking the last option of a multiselect filter keeps every row.
  Before, the list went empty and the query sent `in []`.

## 0.49.0

### Calendar / DatePicker / RangePicker improvements (PR #819)

A coordinated overhaul of the three calendar surfaces — `Calendar`,
`DatePicker`, `RangePicker` — that had drifted apart on behavior,
defaults, and exposed API. 18 P0/P1 bugs fixed, a new `slotProps`
API added, and the three legacy prop names (`inputProps`,
`inputsProps`, `calendarProps`, `popoverProps`) marked
`@deprecated` for a one-release window.

#### New features

- **`slotProps` API** on both pickers — consolidates the per-slot
  configuration into a single, consistent prop shape:
  - `DatePicker`: `slotProps={{ input?, calendar?, popover? }}`
  - `RangePicker`: `slotProps={{ startInput?, endInput?, calendar?, popover? }}`
  - Legacy `inputProps`/`inputsProps`/`calendarProps`/`popoverProps`
    still work; when both are set, `slotProps` wins.
- **`DatePicker.defaultValue`** added — pair with controlled `value`
  for the standard React controlled/uncontrolled pattern.
- **Unselected initial state** on `DatePicker` — omitting both
  `value` and `defaultValue` now starts the picker empty; the
  "Select date" placeholder is honored. `onSelect` stays typed
  `(date: Date) => void` and only fires with a defined date.
- **Public types** — `CalendarProps`, `CalendarPropsExtended`, and
  `DateRange` re-exported from `@raystack/apsara`.

#### Bug fixes

- **DatePicker `TypeError` on every keystroke** (P0 hotfix) —
  `dayjs.extend(isSameOrAfter)` and `isSameOrBefore` were missing;
  bounds checks threw on each input.
- **Future dates no longer silently rejected** — the hardcoded
  `isSameOrBefore(dayjs())` ceiling is gone; bounds come from
  `calendarProps.startMonth` / `endMonth`.
- **`value` prop is reactive** on both pickers — form resets, preset
  buttons, and URL-driven changes now propagate to the input.
- **Month navigation no longer mutates selection** on `DatePicker` —
  visible month tracked separately from selected date.
- **`calendarProps` overrides respected** on both pickers — type
  widened to `Omit<PropsBase, 'mode'> & CalendarPropsExtended`.
- **Strict format parsing** for typed input on `DatePicker` —
  single digits no longer commit "Jan 5 2001"-style V8 fallbacks.
- **`calendarProps.defaultMonth` honored** on every open.
- **`Calendar.mode` no longer forced** away from consumer overrides.
- **Popover machinery extracted** into shared `usePickerPopover`
  hook — RangePicker gains the year/month dropdown carve-out plus
  outside-click handling.
- **RangePicker: `{today, today}` default removed** — uncontrolled
  picker now correctly shows the placeholder until the first
  interaction.
- **RangePicker state machine rewritten** — branches on actual
  `from`/`to` state (A/B1/B2/C) rather than which input is active;
  resolves cases where the machine got stuck.
- **RangePicker controlled-mode wasted renders** eliminated —
  `setInternalValue` skipped when `value` is set.
- **RangePicker `onSelect` typing** corrected to `{from?, to?}` —
  matches the runtime `DateRange` shape.
- **Calendar tz-aware `dateKey`** for `tooltipMessages` / `dateInfo`
  lookups — UTC-day grids in non-UTC browsers no longer miss
  messages keyed at UTC midnight.
- **Calendar `onDropdownOpen` re-fire** fixed — ref-based mirror so
  the effect depends only on `open`; parent callback identity churn
  no longer re-fires.
- **`disabled` on input now also gates the popover** on both pickers
  — the trailing calendar icon renders as a sibling `<div>` to the
  `<input>`, so its clicks bubbled to `Popover.Trigger` and opened
  the calendar even when the input was `disabled`. RangePicker
  treats either input disabled as fully disabled (partial-disable
  would let the shared range state machine rewrite the "disabled"
  side through the grid; constrain via `calendarProps` for
  fix-one-side use cases).
- **`dateInfo` icons render correctly when their day is selected** —
  the `.dayInfo svg { fill: emphasis }` rule was overriding
  `fill="none"` on stroke-based icons (lucide) and filling the
  outline paths solid. `color` alone now carries the selected style
  via `currentColor` for both stroke- and fill-based icon libraries.
- **FilterChip date column no longer crashes** — the stricter
  `DatePicker` `value?: Date` contract above surfaced a latent bug:
  `FilterChip` seeded its value with `''` and forwarded that string
  straight to the picker, so the new controlled-sync effect's
  `valueProp?.getTime()` threw `TypeError`. `FilterChip` now parses
  string and epoch-number values into a `Date` (unparseable values
  start the field unselected) and uses the new `slotProps.input` API
  instead of the deprecated `inputProps`.
- **FilterChip `calendarProps`** — mirrors the existing `selectProps`
  pattern: forwards arbitrary props (e.g. `dateFormat`, `timeZone`,
  `slotProps.calendar`) to the underlying `DatePicker` for
  `columnType="date"`. `value`/`onSelect`/`defaultValue`/`children`
  remain owned by `FilterChip`. The standalone `dateFormat` prop is
  removed — pass `calendarProps={{ dateFormat: '…' }}` instead.
  `DataTable` / `DataView` columns gain a parallel `filterProps.calendar`
  slot alongside `filterProps.select`. The supporting types —
  `FilterChipProps`, `FilterChipCalendarProps`, `FilterChipValue`,
  `DatePickerProps`, `DatePickerSlotProps` — are exported from the
  package root.
- **`DatePicker` / `RangePicker` `dateFormat` default is now
  `"DD MMM YYYY"`** (previously `"DD/MM/YYYY"`). Text-based months
  (e.g. "27 May 2026") avoid the DD/MM vs MM/DD ambiguity that
  showed up in mixed-locale screenshots. Consumers who relied on
  the slash default must pass `dateFormat="DD/MM/YYYY"` explicitly.
  `FilterChip`'s `columnType="date"` inherits the new default
  directly — its prior internal override is removed.

#### Code-review and audit follow-ups

- `usePickerPopover`: document mouseup listener cleaned up on unmount.
- `usePickerPopover`: `handleInputBlur` closes immediately when the
  first blur moves focus outside (keyboard-Tab path).
- `usePickerPopover`: `onOpenChange` now lets explicit close requests
  (Escape, trigger toggle) through; only redundant re-opens are
  suppressed.
- `DatePicker.closePicker`: emits the committed `Date` directly
  instead of round-tripping through `dayjs(formattedString).toDate()`
  (which could mis-parse non-ISO formats like `DD/MM/YYYY`).
- Picker trigger always renders as `<div>` with `nativeButton={false}`
  to avoid Base UI's button-nesting warning when consumers pass a
  button element.
- RangePicker `computedDefaultMonth`: short-circuits when
  `currentMonth` is undefined (was passing `dayjs(undefined)` → "now"
  and falsely matching `endMonth`).
- RangePicker controlled-clear `value.from` sync now unpins the
  calendar on parent reset.

#### Deprecations (one-release window)

- `DatePicker.inputProps` → `slotProps.input`
- `DatePicker.calendarProps` → `slotProps.calendar`
- `DatePicker.popoverProps` → `slotProps.popover`
- `RangePicker.inputsProps` → `slotProps.startInput` / `slotProps.endInput`
- `RangePicker.calendarProps` → `slotProps.calendar`
- `RangePicker.popoverProps` → `slotProps.popover`

All marked `@deprecated` via JSDoc; IDEs surface the replacement.
Old props still work — `slotProps` wins when both are set.

#### Docs

- Calendar docs page split into **Layout & appearance**
  (Basic / Loading / Dropdowns / Footer) and **Behavior & data**
  (Tooltips / Disabled / Timezone / Controlled Month) demo blocks.
- `RangePicker` and `DatePicker` prose rewritten to describe actual
  behavior (state machine, typed input commit semantics).
- `CalendarProps` surface fully documented (previously only a
  subset).
- Migration notes for deprecated `fromYear` / `toYear` /
  `fromMonth` / `toMonth` / `fromDate` / `toDate` props folded into
  the docs for `startMonth` / `endMonth` / `hidden`.
- Showcase demos migrated to `slotProps`.
- New **Disabled** and **Disabled Dates** tabs on both picker
  demos. The RangePicker **Disabled** demo includes an inline
  comment explaining the any-disabled gating rule and points at
  `calendarProps` for partial-lock use cases.

#### Tests

47 new tests across 4 new files:
- `date-picker.test.tsx` (31 tests) — slotProps, defaultValue,
  unselected state, single-fire onSelect, strict parsing, bounds,
  month navigation, calendarProps surface, disabled-state gating.
- `date-picker.runtime.test.tsx` (4 tests) — mount/unmount loops
  with `captionLayout='dropdown'`.
- `range-picker.test.tsx` (19 tests) — slotProps, state machine
  (A/B1/B2/C), value→currentMonth sync, calendarProps surface,
  disabled-state gating (both-disabled and partial-disabled paths).
- `range-picker.runtime.test.tsx` (2 tests) — mount/unmount loops.

Plus regression tests added to the existing `calendar.test.tsx`
for the tz-aware `dateKey` fix.

#### Internal

- New shared hook `use-picker-popover.ts` — encapsulates open/close
  state, outside-click listener, and the year/month dropdown
  carve-out.
- `dayjs` bumped to `^1.11.20` (was `^1.11.11`) for the strict-parse
  + tz plugins.

### FilterChip & filter toolbar fixes (PR #821)

#### Fixes

- **FilterChip values truncate instead of clipping** — the value
  input hugs its content (`field-sizing: content`, `width: auto`
  fallback), caps at 200px, and under toolbar resize pressure shrinks
  with a visible ellipsis and intact side padding (previously the
  wrapper clipped the input, hiding both). An empty value keeps a
  50px clickable floor — the whole visible value area now focuses the
  input.
- **Applied filter chips wrap to the panel** — `DataTable`'s
  `.filterContainer` and `DataView`'s filters row fill the toolbar,
  wrap, and let chips shrink instead of overflowing in a single row.
- **DataTable: adding a `select` filter with no `filterOptions` no
  longer crashes** (`options[0].value` → `options[0]?.value`, parity
  with DataView).
- **DataTable: `multiselect` filters preselect the first option**
  (matching `select`; `[]` when there are no options) instead of
  falling through to `''` — the chip's multi-`Select` expects an
  array value.
- **DataTable: `classNames.addFilter` is now applied** to the default
  add-filter triggers (it was accepted and silently dropped).
- **FilterChip: removed a dead `selectColumn` class reference** left
  behind by #810; the chip's `border-radius` + `overflow: clip`
  already rounds the select trigger.

## 0.11.3

### Patch Changes

- 18254e1: export select scroll buttons

## 0.11.2

### Patch Changes

- 8eaeaec: fix: select options font color

## 0.11.1

### Patch Changes

- 9057c8c: fix: show more than 10 columns in table.

## 0.11.0

### Minor Changes

- 1375394: fix: table style