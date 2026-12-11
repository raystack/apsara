# Upgrading

How to migrate from Apsara v1 to v2.

> For AI agents and LLMs, use the markdown version of this page at
> [/docs/upgrading.mdx](https://apsara.raystack.io/docs/upgrading.mdx).

## Manual Steps

> The minimum React version is 19 and the minimum Node.js version is 22.

### Update Packages

Update `@raystack/apsara` and install `lucide-react` 0.500 or later, which is
now a peer dependency.

```bash
pnpm add @raystack/apsara@latest lucide-react
```

Apsara no longer installs `@radix-ui/react-icons`, `dayjs` or
`@tanstack/table-core`. If your app imports any of them, add them to your own
dependencies.

The `@raystack/apsara/v1` entry point has been removed. Import from
`@raystack/apsara` instead.

**Before**

```ts
import { Button } from '@raystack/apsara/v1';
```

**After**

```ts
import { Button } from '@raystack/apsara';
```

> Apsara now uses `@base-ui/react` 1.9, `@tanstack/react-table` 9 and
> `react-day-picker` 10. If your app installs one of them too, match the
> version.

### Update Theme

`ThemeProvider` has been replaced by `Theme`. Settings move into
`defaultValue`, and the user's choice is stored only when you pass
`persistKey`.

**Before**

```tsx
<ThemeProvider
  defaultTheme="system"
  storageKey="theme"
  accentColor="orange"
  grayColor="mauve"
  onThemeChange={(theme, resolved) => track(resolved)}
>
  <App />
</ThemeProvider>
```

**After**

```tsx
<Theme
  persistKey="theme"
  defaultValue={{ appearance: "system", accentColor: "orange", grayColor: "mauve" }}
  onValueChange={(value, changed) => {
    if (changed.appearance) track(value.appearance);
  }}
>
  <App />
</Theme>
```

**Prop Changes:**

- `ThemeProvider` → `Theme`
- `ThemeProviderProps` → `ThemeProps`
- `defaultTheme` → `defaultValue.appearance`
- `forcedTheme` → `value.appearance`
- `accentColor`, `grayColor` → `defaultValue.accentColor`, `defaultValue.grayColor`
- `storageKey` → `persistKey`
- `onThemeChange(theme, resolved)` → `onValueChange(value, changed)`
- `enableSystem` → `appearance: "system"`
- `style="modern"` → removed (the default radius matches it)
- `style="traditional"` → `defaultValue={{ radius: "large" }}`, with your own `--rs-font-title` and `--rs-font-body`
- `enableColorScheme`, `themes`, `attribute`, `value` (name map) → removed

**useTheme Changes:**

- `theme` → `value.appearance`
- `setTheme("dark")` → `setValue({ appearance: "dark" })`
- `resolvedTheme` → `resolved.appearance`
- `systemTheme` → `systemAppearance`
- `accentColor` → `value.accentColor`
- `grayColor` → `resolved.grayColor`
- `useTheme({ storageKey })` → `useTheme().root`
- `themes`, `forcedTheme`, `style`, `scopes` → removed

> `value.appearance` can be `"system"`. To read the appearance on screen, use
> `useTheme().resolved.appearance`.

**Behavior Changes:**

- `Theme` renders a `div` with the class `rs-theme`, and puts the tokens,
  `data-theme`, `data-accent-color` and `data-gray-color` on it. `<html>` no
  longer gets these attributes, and `data-style` is gone.
- The root `Theme` paints the background and sets `min-height: 100dvh`. Pass
  `hasBackground={false}` to turn this off, or `render` to use your own
  element.
- A nested `Theme` always renders a `div`.
- The default gray is now `auto`, which gives slate with the indigo accent.
  Pass `defaultValue={{ grayColor: "gray" }}` to keep the v1 look.
- The value that v1 stored is ignored, so each user starts from
  `defaultValue` once.
- `useTheme` throws outside a `Theme`.
- `ThemeSwitcher` renders a button named "Switch to dark theme" or "Switch to
  light theme". `size` sets the button size, and the icon stays 16px.
- The `theme-scope` slot is now `theme`.
- `<html>` no longer needs `suppressHydrationWarning`.

### Update Styles

All `--rs-*` tokens now live on the `Theme` element, so an override on
`:root` doesn't reach the content inside it.

- Move token overrides, and custom properties built from `--rs-*` values,
  from `:root` to `.rs-theme`.
- Replace `html[data-theme="dark"]` with `.rs-theme[data-theme="dark"]`. In
  JavaScript, read `useTheme().resolved.appearance` instead of
  `document.documentElement.dataset.theme`.
- The `Theme` element sets `font-family` and `color`, so values set on `body`
  don't reach the content inside it. Set `--rs-font-body` on `.rs-theme`
  instead.
- `body` sets `font-synthesis: none`, and `style.css` loads Inter only at
  weights 400 and 500. Bold text renders at 500 and italic text renders
  upright. Load the weights and styles that you use.
- In a portal that you render yourself, spread `useThemeInjection()` on the
  portalled element. Apsara's own popups already do this.

```tsx
const theme = useThemeInjection();

return createPortal(
  <div {...theme} className={cx(theme?.className, styles.popup)}>
    {children}
  </div>,
  document.body
);
```

CSS Module class names now look like `_root_1l052_1` and change between
builds. Select parts with `data-slot` instead.

**Before**

```css
[class*="tabs-module_list"] {
  gap: 4px;
}
```

**After**

```css
[data-slot="tabs-list"] {
  gap: 4px;
}
```

`normalize.css` now ships from the package root. The
`@raystack/apsara/normalize.css` import still works, but an `@import` of
`dist/normalize.css` doesn't. It also resets headings, links, tables, images
and `textarea` resize, and it now holds the `button` background reset that
used to be in `style.css`.

`normalize.css` also makes `img`, `svg`, `video`, `canvas`, `audio`, `iframe`,
`embed` and `object` block elements, and limits `img` and `video` to
`max-width: 100%` with `height: auto`. An icon inside text moves to its own
line. Put it in a flex container, or set `display: inline-block` on it.

**Token Changes:**

- `--rs-font-lora`, `--rs-font-josefin-sans` → removed (load the font and set `--rs-font-title` or `--rs-font-body`)
- `--rs-scrollbar-size-default` → `--rs-scrollbar-thumb-rest`
- `--rs-scrollbar-size-hover` → `--rs-scrollbar-size`
- `--rs-line-height-mini` → 14px (was 16px)
- `--rs-line-height-t1` → 28px (was 24px)
- Letter spacing tokens use `em`, with new values.
- The global `h1`, `h2` and `h3` rules use the `t4`, `t3` and `t2` line heights.
- `@keyframes dissolve-hide` → removed

## Removed Features

### DataTable

`DataTable` has been removed in favor of `DataView`. Use `DataView.List` with
`variant="table"`.

**Component Changes:**

- `DataTable` → `DataView`
- `DataTable.Toolbar`, `Search`, `Filters`, `DisplayControls` → `DataView.Toolbar`, `Search`, `Filters`, `DisplayControls`
- `DataTable.Content` → `DataView.List variant="table"`
- `DataTable.VirtualizedContent` → `DataView.List virtualized`
- `useDataTable` → `useDataView` (`columns` → `fields`)
- `DataTableColumnDef` → `DataViewField` and `DataViewListColumn`
- `DataTableQuery`, `DataTableSort` → `DataViewQuery`, `DataViewSort`

**Prop Changes:**

- `columns` → `fields` on `DataView`, and `columns` on `DataView.List`
- `query` → `defaultQuery` (`query` is now controlled)
- `isLoading` → `loading`
- `onTableQueryChange(query)` → `onQueryChange(query, details)` (also fires in client mode)
- `stickyGroupHeader` → moved to `DataView.List`
- `emptyState`, `zeroState` → `<DataView.EmptyState>`, `<DataView.ZeroState>`
- `rowHeight` → `estimatedRowHeight`
- `groupHeaderHeight`, `overscan`, `loadMoreOffset` → removed
- `DataTable.Content` `classNames` → `data-slot` selectors: `root` → `data-view-list`, `table` → `data-view-list-grid`, `header` → `data-view-list-header`, `body` → `data-view-list-body` and `row` → `data-view-list-row`
- `DataTable.DisplayControls` `classNames` → removed
- `defaultSort` is now required.

**Column Changes:**

A column definition is split into a field, which holds the data, filter and
sort settings, and a list column, which renders it.

- `accessorKey` → set on both
- `header` (string) → `field.label`
- `cell` → `column.cell`
- `enableColumnFilter`, `enableSorting`, `enableHiding`, `enableGrouping` → `filterable`, `sortable`, `hideable`, `groupable` on the field
- `icon` → `field.leadingIcon`
- `filterProps.select` → `field.filterProps.select`
- `classNames`, `styles` → `column.classNames`, `column.styles` (set `column.width`, which defaults to `1fr`)
- `filterType`, `dataType`, `filterOptions`, `defaultFilterValue`, `defaultHidden`, `showGroupCount`, `groupCountMap`, `groupLabelsMap` → same names on the field

**Before**

```tsx
const columns: DataTableColumnDef<User, unknown>[] = [
  {
    accessorKey: 'name',
    header: 'Name',
    enableSorting: true,
    enableColumnFilter: true,
    filterType: 'string',
    cell: ({ row }) => row.original.name
  }
];

<DataTable
  data={users}
  columns={columns}
  mode="server"
  isLoading={loading}
  query={initial}
  defaultSort={sort}
  onTableQueryChange={fetchUsers}
>
  <DataTable.Toolbar />
  <DataTable.Search />
  <DataTable.Content emptyState={<EmptyState heading="No users" />} />
</DataTable>
```

**After**

```tsx
const fields: DataViewField<User>[] = [
  { accessorKey: 'name', label: 'Name', sortable: true, filterable: true, filterType: 'string' }
];

const columns: DataViewListColumn<User>[] = [
  { accessorKey: 'name', cell: ({ row }) => row.original.name, width: '240px' }
];

<DataView
  data={users}
  fields={fields}
  mode="server"
  loading={loading}
  defaultQuery={initial}
  defaultSort={sort}
  onQueryChange={query => fetchUsers(query)}
>
  <DataView.Toolbar />
  <DataView.Search />
  <DataView.List variant="table" columns={columns} />
  <DataView.EmptyState>
    <EmptyState heading="No users" />
  </DataView.EmptyState>
</DataView>
```

> `DataView` has no `filterProps.calendar`, no default "No Data" message, no
> `data-state="selected"` on rows, and no TanStack column options such as
> `accessorFn`, `sortingFn` or `size`. `DataView.List` renders `div` elements
> with table roles instead of a `<table>`.

See [DataView](#dataview) for the other changes.

### DatePicker and RangePicker

`DatePicker` and `RangePicker` have been removed in favor of the `Calendar`
compound component, which handles single dates and ranges. `DateRange`,
`DatePickerProps`, `DatePickerSlotProps` and `CalendarPropsExtended` have
been removed too. Use `CalendarDateRange` and `CalendarProps` instead.

**DatePicker Prop Changes:**

- `onSelect(date)` → `onValueChange(date, details)` (receives `null` when cleared)
- `value`, `defaultValue` → same names, typed `Date | null`
- `dateFormat` → `formatValue(value, scale, timeZone)`
- `slotProps.input`, `inputProps` → props on `Calendar.Input`
- `slotProps.popover`, `popoverProps` → props on `Calendar.Content`
- `slotProps.calendar`, `calendarProps` → `minDate`, `maxDate`, `isDateUnavailable`, `defaultMonth` and `yearRange` on `Calendar`, and grid props on `Calendar.Grid`
- `showCalendarIcon={false}` → `<Calendar.Input trailingIcon={null} />`
- `inputProps.disabled` → `disabled` on `Calendar`
- `onErrorChange` → `onValidityChange` on `Calendar.Input` (receives `{ valid, reason, message }`)
- `children` → children of `Calendar.Trigger` (read the value with `useCalendar()`)

**Before**

```tsx
<DatePicker value={date} onSelect={setDate} showCalendarIcon={false} />
```

**After**

```tsx
const [date, setDate] = useState<Date | null>(null);
const [open, setOpen] = useState(false);

<Calendar
  value={date}
  onValueChange={next => {
    setDate(next);
    if (next) setOpen(false);
  }}
  open={open}
  onOpenChange={setOpen}
>
  <Calendar.Trigger>
    <Calendar.Input size="small" trailingIcon={null} />
  </Calendar.Trigger>
  <Calendar.Content side="top">
    <Calendar.Days />
  </Calendar.Content>
</Calendar>
```

**RangePicker Prop Changes:**

- `RangePicker` → `<Calendar selection="range">`
- `value`, `defaultValue` → typed `CalendarDateRange | null` (`from` and `to` are both required)
- `onSelect(range)` → `onValueChange(range, details)` (fires once both dates are set)
- `slotProps.startInput`, `inputsProps.startDate` → `<Calendar.Input field="start">`
- `slotProps.endInput`, `inputsProps.endDate` → `<Calendar.Input field="end">`
- `pickerGroupClassName` → your own wrapper inside `Calendar.Trigger`
- `footer` → `<Calendar.Footer>`
- `dateFormat`, `slotProps.calendar`, `calendarProps`, `slotProps.popover`, `popoverProps` → same as for `DatePicker`
- `showCalendarIcon={false}` → `trailingIcon={null}` on each `Calendar.Input`
- `children({ startDate, endDate })` → children of `Calendar.Trigger` (read the value with `useCalendar()`)
- Two months → one month (pass `numberOfMonths={2}` to `Calendar.Days`)

**Before**

```tsx
<RangePicker value={range} onSelect={setRange} footer="Dates are inclusive" />
```

**After**

```tsx
const [range, setRange] = useState<CalendarDateRange | null>(null);
const [open, setOpen] = useState(false);

<Calendar
  selection="range"
  value={range}
  onValueChange={next => {
    setRange(next);
    if (next) setOpen(false);
  }}
  open={open}
  onOpenChange={setOpen}
>
  <Calendar.Trigger>
    <Flex align="center" gap={3}>
      <Calendar.Input field="start" size="small" />
      <Calendar.Input field="end" size="small" />
    </Flex>
  </Calendar.Trigger>
  <Calendar.Content side="top">
    <Calendar.Days numberOfMonths={2} />
    <Calendar.Footer>Dates are inclusive</Calendar.Footer>
  </Calendar.Content>
</Calendar>
```

**Behavior Changes:**

- The popup stays open after a pick. Control `open` and close it in
  `onValueChange`, as shown above.
- The popup opens below the input. Pass `side="top"` to `Calendar.Content` to
  keep the v1 position.
- `Calendar.Input` defaults to `size="medium"`. v1 used `small`.
- Clicking the selected day, or clearing the input, calls `onValueChange`
  with `null`. Set `clearable={false}` to prevent this.
- Use `null` for an empty controlled value. `undefined` on the first render
  makes the calendar uncontrolled.
- The range inputs accept typing.
- Typed dates are read as `D/M/YYYY`, `D MMM YYYY` or `YYYY-MM-DD`.
  `formatValue` only changes the label, so `MM/DD/YYYY` input is read with
  the day and month swapped.
- `minDate` and `maxDate` limit which days can be picked. They don't limit
  month navigation.
- The default error message is `'Invalid input'`. For `out-of-order`, it is
  `'Start date cannot be after the end date'` or
  `'End date cannot be before the start date'`. Pass `errorMessages` to
  `Calendar.Input` to change them.
- Dates are formatted and compared in `timeZone`. v1 formatted them in the
  browser time zone.
- `Calendar` accepts `div` props, so a leftover `onSelect` still compiles, but
  it never fires on a pick.

### Command.Shortcut

`Command.Shortcut` has been removed in favor of `Kbd`.

**Before**

```tsx
<Command.Item trailingIcon={<Command.Shortcut>⌘ K</Command.Shortcut>}>
  Search
</Command.Item>
```

**After**

```tsx
<Command.Item
  trailingIcon={
    <Kbd.Group variant="ghost">
      <Kbd>⌘</Kbd>
      <Kbd>K</Kbd>
    </Kbd.Group>
  }
>
  Search
</Command.Item>
```

The `command-shortcut` and `command-shortcut-key` slots are now `kbd` and
`kbd-group`.

### Icons

Apsara draws its icons with lucide instead of `@radix-ui/react-icons`. These
icons have been removed from `@raystack/apsara/icons`. Import the lucide icon
instead:

- `BellIcon` → `Bell`
- `BellSlashIcon` → `BellOff`
- `BuildingsFilledIcon`, `OrganizationIcon` → `Building2`
- `CheckCircleFilledIcon` → `CircleCheck`
- `CoinIcon`, `CoinColoredIcon` → `Coins`
- `CrossCircleFilledIcon` → `CircleX`
- `ResetIcon` → `RotateCcw`
- `ShoppingBagFilledIcon` → `ShoppingBag`
- `SidebarIcon` → `PanelLeftIcon` (from `@raystack/apsara/icons`)
- `SortAscendingIcon` → `ArrowUpNarrowWide`
- `TableIcon` → `Table`
- `TriangleRightIcon` → `ChevronRightIcon` (from `@raystack/apsara/icons`)

`SortAscendingIcon` and `TableIcon` are no longer `IconOverrides` keys either.

Wrap a lucide icon with `createIcon` to give it the same size and stroke as
Apsara's icons:

```tsx
import { createIcon } from '@raystack/apsara/icons';
import { Bell } from 'lucide-react';

export const BellIcon = createIcon('BellIcon', Bell);
```

> Apsara icons render at 16px with `strokeWidth={1.5}`. Radix icons were
> 15px. To change every icon, use
> `<Theme icons={{ props: { width: 20, height: 20 } }}>`.

**Icon Changes Inside Components:**

- `Sidebar` collapse: `ViewVerticalIcon` → `PanelLeftIcon`
- `Sidebar` group toggle and `Menu` submenu marker: solid triangle → chevron
- `ChatPanel` expand and minimize: `SizeIcon`, `MinusIcon` → `ExpandIcon`, `ShrinkIcon`
- `ChatPanel` bubble: `ChatBubbleIcon` or a solid sparkle → `CoPilotIcon` (lucide `Sparkles`)
- `FilterIcon`: solid funnel → lucide `ListFilter`
- `DataView` sort and display controls → `SortDescendingIcon`, `DisplayIcon`
- `PromptInput` stop: solid square → stroked square
- `Calendar.Input`: radix `CalendarIcon` → lucide `CalendarDays`
- `Search` clear and `Toast` error: radix `CrossCircledIcon` → lucide `CircleX`

To bring back the radix icons, add `@radix-ui/react-icons` to your
dependencies and pass them to `Theme`. Keys that are not in the map keep the
lucide icon.

```tsx
'use client';

import {
  ArrowDownIcon, ArrowUpIcon, CalendarIcon, CheckCircledIcon, CheckIcon,
  ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CopyIcon, Cross1Icon,
  CrossCircledIcon, DotsHorizontalIcon, ExclamationTriangleIcon, FileTextIcon,
  InfoCircledIcon, MagnifyingGlassIcon, MinusIcon, MixerHorizontalIcon,
  MoonIcon, PlusIcon, SizeIcon, StopIcon, SunIcon, TextAlignBottomIcon
} from '@radix-ui/react-icons';
import { Theme, type IconOverrides } from '@raystack/apsara';

const radixIcons: IconOverrides = {
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClearIcon: CrossCircledIcon,
  CopyIcon,
  DisplayIcon: MixerHorizontalIcon,
  EllipsisIcon: DotsHorizontalIcon,
  ErrorIcon: CrossCircledIcon,
  ExpandIcon: SizeIcon,
  FileTextIcon,
  InfoIcon: InfoCircledIcon,
  MinusIcon,
  MoonIcon,
  PlusIcon,
  SearchIcon: MagnifyingGlassIcon,
  ShrinkIcon: MinusIcon,
  SortDescendingIcon: TextAlignBottomIcon,
  StopIcon,
  SuccessIcon: CheckCircledIcon,
  SunIcon,
  WarningIcon: ExclamationTriangleIcon,
  XIcon: Cross1Icon
};

export function Providers({ children }: { children: React.ReactNode }) {
  return <Theme icons={{ components: radixIcons }}>{children}</Theme>;
}
```

> Icon overrides are functions, and functions can't be passed from a Server
> Component. Put `<Theme icons>` in a file marked `'use client'`.

### Hooks

`useIsomorphicLayoutEffect` has been removed from `@raystack/apsara/hooks`.
Use `useLayoutEffect` from React instead.

## Prop Changes

### Boolean Props

Boolean props that hide a part now start with `hide`, and props that turn off
a behavior start with `disable`. Each one defaults to `false`.

- `showCloseButton={false}` → `hideCloseButton` (`Dialog.Content`, `Drawer.Content`)
- `showNestedAnimation={false}` → `disableNestedAnimation` (`Dialog.Content`, `AlertDialog.Content`)
- `showGroupHeaders={false}` → `hideGroupHeaders` (`DataView.List`, `DataView.Timeline`)
- `showGridlines={false}` → `hideGridlines` (`DataView.Timeline`)
- `showCursorLine={false}` → `hideCursorLine` (`DataView.Timeline`)
- `enableAnimation={false}` → `disableAnimation` (`Skeleton`)
- `hideCollapsedItemTooltip` → `hideItemTooltips` (`Sidebar`, also hides tooltips on cut-off labels)
- `isLoading` → `loading` (`DataView`)
- `resetIcon={false}` → `resetTimeout={Infinity}` (`CopyButton`)

**Before**

```tsx
<Dialog.Content showCloseButton={false} showNestedAnimation={false} />
```

**After**

```tsx
<Dialog.Content hideCloseButton disableNestedAnimation />
```

### Color Prop

`color` now sets the intent of a component, and `variant` only sets its
visual style.

- `Badge`: `variant` → `color`, and `warning` → `attention`
- `Indicator`: `variant` → `color`, and `warning` → `attention`
- `Callout`: `type` → `color`, `grey` → `neutral`, `alert` → `danger`, and `normal` → `primary`
- `AnnouncementBar`: `variant` → `color`, `normal` → `neutral`, and `error` → `danger`
- `Text`, `Link`, `CodeBlock.Label`, `Tour.Progress`: `variant` → `color`
- `Spinner`: `color="default"` → `color="inherit"`
- `DataView.Timeline` markers: `variant` → `color`, and `default` → `neutral`

**Before**

```tsx
<Badge variant="warning">Pending</Badge>
<Callout type="alert" variant="outline">Payment failed</Callout>
<Text variant="secondary">Updated 2 hours ago</Text>
```

**After**

```tsx
<Badge color="attention">Pending</Badge>
<Callout color="danger" variant="outline">Payment failed</Callout>
<Text color="secondary">Updated 2 hours ago</Text>
```

> `Badge`, `Callout`, `Indicator`, `Link` and `Text` no longer pass the HTML
> `color` attribute to the DOM. A wrapper that spreads HTML attributes into
> them must omit `color`, for example
> `Omit<HTMLAttributes<HTMLElement>, 'color'>`.

### Icon Props

Icons before and after the content now use `leadingIcon` and
`trailingIcon`.

- `icon` → `leadingIcon` (`Badge`, `Callout`, `SidePanel.Header`, `DataView` fields)
- `icon`, `trailing` → `leadingIcon`, `trailingIcon` (`PromptInput.Mentions` items)

**Before**

```tsx
<Badge icon={<StarIcon />}>New</Badge>
<Callout icon={null}>Saved</Callout>
```

**After**

```tsx
<Badge leadingIcon={<StarIcon />}>New</Badge>
<Callout leadingIcon={null}>Saved</Callout>
```

**Slot Changes:**

- `announcement-bar-icon` → `announcement-bar-leading-icon`
- `badge-icon` → `badge-leading-icon`
- `callout-icon` → `callout-leading-icon`
- `chat-jump-button-icon` → `chat-jump-button-leading-icon`
- `combobox-item-icon` → `combobox-item-leading-icon`
- `select-item-icon` → `select-item-leading-icon`
- `select-value-icon` → `select-value-leading-icon`
- `tabs-tab-icon` → `tabs-tab-leading-icon`

### Size Prop

Sizes now use one scale: `micro`, `mini`, `small`, `medium` and `large`. The
32px control size is `medium` everywhere. The pixel sizes don't change,
except for `Separator`.

- `Button`: `normal` → `medium`
- `Input`, `TextArea`, `Search`, `Combobox.Input`, `Command.Input`, `ColorPicker.Input`: `large` → `medium`
- `Checkbox`, `Radio`, `Radio.Group`, `Switch`: `large` → `medium`
- `Badge`: `micro` → `mini`, and `regular` → `medium`
- `Tabs`: `small` → `mini`, `medium` → `small`, and `large` → `medium`
- `Chip`: `small` → `mini`, and `large` → `small`
- `Separator`, `FloatingActions.Separator`: `size` → `variant`, `half` → `middle`, and `small` → `middle` (`middle` spans the full length minus a margin at each end, so the line is longer)

> `Tabs` and `Chip` still accept `small`, and `Tabs` still accepts `medium`,
> but both now render one step larger. Rename every `size` on them in one
> pass, so that no value is renamed twice.

### Variant Prop

- `Input`, `TextArea`, `Search`, `Combobox.Input`, `ColorPicker.Input`: `default` → `outline`, and `borderless` → `text`
- `FilterChip`: `default` → `outline`
- `Chip`: `filled` → `solid`
- `EmptyState`: `empty1` → `compact`, and `empty2` → `page`

### Layout Props

`Headline` and `Container` take `start` and `end` for `align`, which follow
the text direction. `Grid` takes `align` and `justify`, as `Flex` does.

- `Headline`, `Container`: `align="left"` → `align="start"`, and `align="right"` → `align="end"`
- `Grid`: `alignItems` → `align`, and `justifyContent` → `justify`
- `Grid` `justify` and `alignContent`: `space-between` → `between`, `space-around` → `around`, and `space-evenly` → `evenly`

**Before**

```tsx
<Headline align="left">Title</Headline>
<Grid alignItems="center" justifyContent="space-between" />
```

**After**

```tsx
<Headline align="start">Title</Headline>
<Grid align="center" justify="between" />
```

### Controlled Props

Props that hold state are now controlled from the first render. To set only
the first value, use the `default` prop.

- `DataView`: `query` → `defaultQuery`
- `FilterChip`: `value` → `defaultValue`
- `Select`: `searchValue` → `inputValue`, and `defaultSearchValue` → `defaultInputValue`

**Before**

```tsx
<DataView query={{ group_by: ["team"] }} />
<FilterChip label="Status" value="active" />
```

**After**

```tsx
<DataView defaultQuery={{ group_by: ["team"] }} />
<FilterChip label="Status" defaultValue="active" />
```

> A controlled prop that is `undefined` on the first render leaves the
> component uncontrolled, and later values are ignored. Pass a value from the
> first render, such as `false` for `open` or `''` for `inputValue`. This also
> applies to `ColorPicker` `value` and `mode`, `CodeBlock` `value` and
> `collapsed`, `Command` `value`, `Menu` and `ContextMenu` `open` and
> `inputValue`, `Sidebar` and `Sidebar.Group` `open`, and `DataView` `view`.

### Change Callbacks

Change callbacks now receive a second argument: Base UI's `eventDetails`, or
a `details` object with `reason` and `event`.

- `TextArea`: `onValueChange(value, event)` → `onValueChange(value, eventDetails)` (the native event is `eventDetails.event`)
- `ColorPicker`: `onValueChange(value, mode)` → `onValueChange(value, details)` (the mode is `details.mode`)
- `FilterChip`: `onValueChange(value, operation)` → `onValueChange(value, details)` (the operation is `details.operation`)
- `Select`: `onSearch(value)` → `onInputValueChange(value, eventDetails)`
- `DataView`: `onTableQueryChange(query)` → `onQueryChange(query, details)`
- `Tour`: `onStepChange(index, step)` → `onStepIndexChange(index, details)` (the step is `details.step`)

**Before**

```tsx
<ColorPicker onValueChange={(value, mode) => save(value, mode)} />
<Tour steps={steps} onStepChange={(index, step) => track(step.id)} />
```

**After**

```tsx
<ColorPicker onValueChange={(value, details) => save(value, details.mode)} />
<Tour steps={steps} onStepIndexChange={(index, details) => track(details.step.id)} />
```

These callbacks also get the second argument. Code that reads only the value
keeps working.

- `eventDetails`: `Accordion` `onValueChange`, `Select` `onValueChange` and `onOpenChange`, `Combobox` `onValueChange` and `onInputValueChange`, `Menu` and `ContextMenu` `onInputValueChange`, `Sidebar.Group` and `Reasoning` `onOpenChange`
- `details`: `Sidebar` `onOpenChange`, `CodeBlock` `onCollapseChange`, `ChatPanel` `onModeChange`, `DataView` `onViewChange`, `FilterChip` `onOperationChange`, `PromptInput.Mentions` `onOpenChange`

## Component Changes

### Accordion

- Arrow keys no longer move focus between triggers. Use Tab instead.
- The root no longer has the `region` role.
- A disabled trigger has the native `disabled` attribute, and Tab skips it.

### Amount

- Numbers use tabular digits by default. Pass `tabularNums={false}` to turn
  this off.
- With `hideDecimals`, a value between -1 and 0 shows `$0` instead of `-$0`.

### Avatar

- `disabled` → removed (set the opacity in your CSS)
- `getAvatarColor` uses a new hash, so most names get a different color. Store
  the color if it must not change.
- `Avatar` has no default `radius` and follows the theme radius. Pass
  `radius="full"` for a circle.

### Breadcrumb

- `Breadcrumb.Item current` → `Breadcrumb.Item active`
- `data-current="true"` → `data-active="true"`

### Button

- A `loading` button ignores clicks and sets `aria-disabled="true"`. It stays
  focusable. To let users cancel, render a separate button.

### Calendar

The old `Calendar` passed react-day-picker props through. The new `Calendar`
is a compound component with its own props. See
[Calendar](https://apsara.raystack.io/docs/components/calendar).

- `mode="single"` → removed (single is the default)
- `mode="range"` → `selection="range"`
- `mode="multiple"` → removed
- `selected`, `onSelect` → `value`, `onValueChange`
- `required` → `clearable={false}`
- `startMonth`, `endMonth` → `minDate`, `maxDate` (use `yearRange` for the year list)
- `disabled` (date matcher) → `isDateUnavailable(date)` (`disabled` now disables the whole calendar)
- `numberOfMonths` → `Calendar.Days numberOfMonths`
- `captionLayout="dropdown"` → `<Calendar.Caption dropdown />`
- `showOutsideDays`, `weekStartsOn`, `showWeekNumber`, `fixedWeeks`, `modifiers`, `components`, `showTooltip` → moved to `Calendar.Grid`
- `tooltipMessages`, `dateInfo` → moved to `Calendar.Grid` (functions only)
- `loadingData` → `Calendar.Grid loading`
- `footer` → `<Calendar.Footer>`
- `classNames`, `locale`, `formatters`, `labels`, `hideNavigation`, `onDropdownOpen` → removed

**Before**

```tsx
<Calendar mode="single" selected={date} onSelect={setDate} numberOfMonths={2} />
```

**After**

```tsx
<Calendar value={date} onValueChange={setDate}>
  <Calendar.Days numberOfMonths={2} />
</Calendar>
```

**Behavior Changes:**

- A `Calendar` with no children renders nothing. Add `<Calendar.Days />`.
- `Calendar.Grid` hides the days outside the month and always shows 6 weeks.
  Set `showOutsideDays` and `fixedWeeks={false}` to change this.
- Range inputs use `data-field` instead of `data-range-field`.
- Style the parts with `data-slot`. The `date-picker-*`, `range-picker-*`,
  `calendar-nav-*`, `calendar-grid-*`, `calendar-month-grid` and
  `calendar-dropdown*` slots have been removed.

### Callout

- `className` and `style` now apply to the inner `callout` element, inside
  the new `callout-transition` and `callout-transition-body` wrappers. Put
  layout styles on your own wrapper.
- A callout that dismisses itself unmounts 200ms after the click.

### Checkbox, Radio, Switch

- The `Checkbox` and `Radio` indicators stay mounted, with `data-unchecked`
  when unchecked. A custom indicator `render` also runs when unchecked.
- When a control has both a label and `aria-label`, `aria-label` sets its
  name.

### Chip

`isDismissible` and `onDismiss` have been removed in favor of `Chip.Remove`.

**Before**

```tsx
<Chip isDismissible onDismiss={handleRemove}>Tag</Chip>
```

**After**

```tsx
<Chip>
  Tag
  <Chip.Remove onClick={handleRemove} />
</Chip>
```

- `chip-dismiss`, `chip-dismiss-icon` slots → `chip-remove`, `chip-remove-icon`
- A `trailingIcon` now shows next to the remove button.
- A chip with `onClick` and no `Chip.Remove` renders a `<button>` instead of a
  `<span role="status">`.

### CodeBlock

- `maxLines` shows exactly that many lines. v1 showed one more line under the
  collapse button.

### Collapsible

- A disabled trigger has the native `disabled` attribute, and Tab skips it.

### ColorPicker

- `ColorPicker.Input` `value`, `defaultValue` → removed (the input shows the picker value)
- `ColorPicker.Input` accepts typing. Pass `readOnly` to keep it read-only.
- `ColorPicker.Area` is now a slider in the Tab order.

### Combobox

- `Combobox.Label` inside a group → `Combobox.GroupLabel` (`Combobox.Label` now labels the input)
- `combobox-label` slot on the group heading → `combobox-group-label`
- `Combobox.Content` shows "No results" when nothing matches. Remove your own
  empty message, or use `<Combobox.Empty>` to change the text.
- In `multiple` mode, chips show the item label instead of the value.
- `input-chip`, `chip-dismiss` slots → `combobox-chip`, `combobox-chip-remove`

### Command

- `Command.Shortcut` → `Kbd` (see [Command.Shortcut](#commandshortcut))
- `Command.DialogContent width={640}` → `style={{ width: 640 }}` or a `className`
- `Command.DialogContent overlay` → removed (no backdrop renders)
- On close, focus returns to the element that had focus before the dialog
  opened.
- `Command.Empty` shows only when the list is empty, and must be inside
  `Command`.
- Arrow keys now reach `disabled` items.

### CopyButton

- `CopyButton` renders a hidden `<span role="status">` (`copy-button-status`)
  next to the button, and the button has `aria-label="Copy"`.

### DataView

`DataView` now renders a root `div` (`data-slot="data-view"`). It is a flex
column that fills the height of its parent.

- Update selectors and tests that expect the toolbar or the renderers as
  direct children of your element. Query by `data-slot` instead.
- Wrap inline content that you place directly in `DataView`.
- Move layout styles such as `gap` to `DataView` with `className` or `style`.
- `DataView.Search width` → removed (it fills its parent)
- `DataView.List` rows re-render only when `data`, their selection or their
  position changes. Cells that read other table state, such as
  `column.getIsSorted()`, don't update. Read that state in a component that
  calls `useDataView()`.

**TanStack Table 9:**

- `useDataView().table` has only column visibility, column filters, global
  filter, sorting, expanding and row selection. Use `table.state` instead of
  `table.getState()`.
- Pass the row type to `useDataView<User>()`. Without it, rows are typed
  `RowData`, and `row.original.name` doesn't compile.
- `DataViewProps`, `DataViewListProps`, `DataViewTimelineProps`,
  `DataViewCustomProps` and `useDataView` require the row type to be an
  object. Add `T extends object` to your own generic wrappers.
- Type `cell` with `DataViewCellContext` and `header` with
  `DataViewHeaderContext` instead of the TanStack 8 types. Their `table` has
  no `state`.
- Filter `value` and `defaultFilterValue` are typed `DataViewFilterValue`
  instead of `any`.

**Filter Changes:**

- New text filters start on `contains`, and send `ilike` with `%text%`.
- Filters with no value (`''`, `null`, `undefined` or `[]`) are ignored and
  left out of the query. Use `EmptyFilterValue` to filter empty cells.
- Multiselect filters on numbers or booleans send `stringValue`, joined by
  commas.
- Select filters send the option value with its own type (`5`, not `"5"`).
- Number filters accept only numbers.
- Select fields without `filterOptions` are hidden from the add-filter menu.
- In client mode, a filter on an array field compares each item.

**Date Filter Changes:**

- `stringValue` is a day key such as `'2026-08-15'`, instead of a UTC
  timestamp. `value` doesn't change. Check backends that parse
  `stringValue`.
- Saved filters with an old timestamp still load.
- Filters with no date, or with a day that doesn't exist such as
  `2026-02-30`, are dropped.
- Rows with a missing or unreadable date match only `neq`, and the timeline
  doesn't draw them. Store dates as ISO 8601.
- A date filter can be cleared. The chip stays, and the filter is left out of
  the query.

**Other Changes:**

- `onQueryChange` also fires in client mode.
- Client sort compares numbers, then dates, then text without case. Empty
  values sort last.
- Rows with their own `subRows` field render flat.
- Clickable rows can take focus, and Enter or Space calls `onRowClick`.
- `DataView` renders a hidden live region with `role="status"`.

### DataView.Timeline

- `renderCard` receives a `DataViewRow` instead of a TanStack 8 `Row`.
- A `markers` array without a type keeps `variant` without an error. Type it
  as `TimelineMarker[]`. The marker line uses `data-color` instead of
  `data-variant`.
- With `virtualized`, each lane is `estimatedRowHeight` tall, and taller cards
  overflow.

### Drawer

`side` has been removed from `Drawer.Content`. Set it on `Drawer` instead.

**Before**

```tsx
<Drawer side="left">
  <Drawer.Content side="left">...</Drawer.Content>
</Drawer>
```

**After**

```tsx
<Drawer side="left">
  <Drawer.Content>...</Drawer.Content>
</Drawer>
```

> If only `Drawer.Content` had `side`, the drawer now opens from the right.

### FilterChip

`calendarProps` now takes `Calendar` props.

- `calendarProps.dateFormat` → `calendarProps.formatValue(date, timeZone)`
- `calendarProps.slotProps.calendar` → `minDate`, `maxDate`, `isDateUnavailable`, `defaultMonth`, `yearRange`
- `calendarProps.inputProps` → `calendarProps.slotProps.input`
- `calendarProps.popoverProps` → `calendarProps.slotProps.popover`
- `calendarProps.onErrorChange` → `calendarProps.slotProps.input.onValidityChange`

**Before**

```tsx
<FilterChip
  columnType="date"
  calendarProps={{
    dateFormat: "YYYY-MM-DD",
    slotProps: { calendar: { disabled: { after: new Date() } } }
  }}
/>
```

**After**

```tsx
<FilterChip
  columnType="date"
  calendarProps={{
    formatValue: (date, timeZone) => date.toLocaleDateString("en-CA", { timeZone }),
    maxDate: new Date()
  }}
/>
```

- `FilterChipValue` now includes `boolean` and mixed arrays.
- Text chips start on `contains`, number chips accept only numbers, and select
  chips keep the type of the option value.
- With `columnType="number"`, `onValueChange` sends a number. Partial input
  (`''`, `-`, `.` or `-.`) still arrives as a string.
- Clearing a date calls `onValueChange` with `''`.

### Headline

- `Headline` no longer sets `width: 100%`. Add it with a `className` where
  you need it.

### IconButton

- Event handlers receive Base UI events. Pass handlers through instead of
  calling them with a React event.

### Indicator

- The default `aria-label` is `"Indicator"`.

### Input

Items in `chips` are now `Chip` props or `Chip` elements, and `label` is now
`children`.

**Before**

```tsx
<Input chips={[{ label: 'Tag', onRemove: handleRemove }]} />
```

**After**

```tsx
<Input
  chips={[
    <Chip key="tag">
      Tag
      <Chip.Remove onClick={handleRemove} />
    </Chip>
  ]}
/>
```

> A disabled input disables the chips that you pass as props. Pass `disabled`
> to chip elements yourself.

### Menu, ContextMenu, Menubar

Search now uses Base UI's menu filtering.

- `inputRef`, `contentRef`, `isInitialRender` → removed
- `value` on `Item`, `CheckboxItem`, `LinkItem`, `SubmenuTrigger` → `label` (`RadioItem` keeps `value`)

**Before**

```tsx
<Menu.Item value="link">Share</Menu.Item>
```

**After**

```tsx
<Menu.Item label="Share link">Share</Menu.Item>
```

- Items match on their text, or on `label`, and ignore case, accents and
  punctuation.
- Items in a searchable menu keep their `menuitem` roles instead of `option`.
  The trigger has `aria-haspopup="dialog"`, and the input is a `searchbox`.
- Closing the menu with search text calls `onInputValueChange` with `''` and
  the reason `popup-close`.
- Group labels stay visible while their group has matches.
- `Menu.EmptyState` shows only when nothing matches.
- Tapping the trigger of an open submenu on a touch screen closes it.

### Message

- `Message.Bubble` renders a `<p>`. Don't put lists or code blocks inside it.

### OTPField

- `sanitizeValue` → `normalizeValue` (also runs on `value` and `defaultValue`)

### PromptInput

- `onSubmit(value, event)` → `onSubmit(message, event)` (the text is `message.text`)
- The editor textbox no longer has `aria-expanded`.

### ScrollArea

- The visible bar is the thumb's `::before`. Style it instead of the thumb
  background.
- The viewport no longer has `role="presentation"`.

### Search

- `width` → removed (place `Search` in a parent with a width)
- Escape clears the text, then blurs the input. Inside a `Dialog` or
  `Popover`, the first Escape clears the text instead of closing the parent.
  Pass `clearOnEscape={false} blurOnEscape={false}` to keep the v1 behavior.
- The clear button clears the input even without `onClear`, and `onClear`
  receives the event.
- Clearing with the button or Escape calls `onChange` with an empty value
  before `onClear`. Don't repeat the same work in both handlers.
- The input role is `searchbox`.

### Select

- `Select.Label` inside a group → `Select.GroupLabel` (`Select.Label` now labels the field)
- `select-label` slot on the group heading → `select-group-label`
- Position props such as `alignOffset`, `collisionPadding` and `sticky` on
  `Select.Content` now work.

### Sidebar

- `collapsible={false}` → `collapsible="none"`
- `collapsible` → `collapsible="icon"` (the default)
- `tooltipMessage` → `collapseTooltip`
- `position` → `side` (`position` still works but is deprecated)
- `useSidebar().position` → `useSidebar().side`
- `data-position` → `data-side`
- `data-collapse-disabled` → `data-collapse-mode="none"`
- `aria-expanded` moved from the `<aside>` to the toggle button.
- `Sidebar.Header` no longer has `role="banner"`. `Sidebar.Main` is a `list`,
  and `Sidebar.Group` is a `listitem`.
- Item labels stay in the DOM when the sidebar is collapsed, hidden with CSS.
- Elements with `data-collapse-hidden` are hidden with `max-width: 0` and
  `opacity: 0` instead of `display: none`, so they keep their height. To
  remove them from the layout, add
  `[data-slot="sidebar"][data-closed] [data-collapse-hidden] { display: none; }`.
- `Sidebar.Item` leaves out `data-active` and `aria-disabled` when they are
  false.

### Skeleton

- `borderRadius` → `radius` (`none`, `small`, `medium`, `large` or `full`)

> For a value outside the scale, use `style={{ borderRadius }}`.

### Slider

- `label` → `thumbLabel`
- `slider-label` slot on the thumb → `slider-thumb-label` (`slider-label` now marks `Slider.Label`)

### Table

- `Table.Row` has a background, which overrides a single-class background on
  `Table.Cell`.
- Rows with `data-state="selected"` get the accent background.
- `Table.SectionHeader` merges your `className` instead of replacing it.

### Toast

- `toastManager.update(id, { leadingIcon: undefined })` resets the icon to
  the default for the toast type.

## Visual Changes

These changes need no code change. Check them in your app and update
screenshot tests.

- `Drawer` floats, with a shadow and rounded corners.
- `Accordion` trigger text is smaller.
- `Image` and `Avatar` fade in when they load.
- `Link` shows an underline on hover instead of dimming.
- `Meter` and `Progress` fill with `transform: scaleX`, so a width on the
  indicator has no effect.
- `Tooltip` text uses the `mini` size.
- Popups share one shadow and a hairline border.
