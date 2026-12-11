import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { getSlot } from '~/test-utils/data-slots';
import { Theme } from '../../theme';
import { SCALINGS } from '../../theme/settings';

// biome-ignore lint/suspicious/noShadowRestrictedNames: legitimate export name
import { DataView } from '../data-view';
import type {
  DataViewField,
  DataViewQuery,
  DataViewTimelineProps,
  InternalFilter,
  TimelineActions
} from '../data-view.types';
import { useDataView } from '../hooks/useDataView';
import {
  buildAxis,
  createTimeScale,
  TIMELINE_DEFAULT_UNIT_WIDTH,
  toTimestamp
} from '../utils/time-scale';

beforeAll(() => {
  // jsdom doesn't implement ResizeObserver, and the timeline observes its scroll
  // container when viewport tracking is enabled.
  // biome-ignore lint/suspicious/noExplicitAny: jsdom lacks ResizeObserver
  (global as any).ResizeObserver =
    // biome-ignore lint/suspicious/noExplicitAny: jsdom lacks ResizeObserver
    (global as any).ResizeObserver ||
    vi.fn().mockImplementation(() => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn()
    }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

/* ─────────────────────────── utils: time scale ───────────────────────── */

describe('toTimestamp', () => {
  it('accepts Date, epoch ms, and parseable strings', () => {
    const date = new Date('2025-01-05T00:00:00');
    expect(toTimestamp(date)).toBe(date.getTime());
    expect(toTimestamp(1736035200000)).toBe(1736035200000);
    expect(toTimestamp('2025-01-05')).toBe(new Date(2025, 0, 5).getTime());
  });

  it('reads an object with a numeric valueOf as its epoch', () => {
    const date = new Date('2025-01-05T00:00:00');
    expect(toTimestamp({ valueOf: () => date.getTime() })).toBe(date.getTime());
  });

  it('returns null for missing or invalid values', () => {
    expect(toTimestamp(null)).toBeNull();
    expect(toTimestamp(undefined)).toBeNull();
    expect(toTimestamp('not-a-date')).toBeNull();
    expect(toTimestamp(new Date('invalid'))).toBeNull();
    expect(toTimestamp(Number.NaN)).toBeNull();
    expect(toTimestamp({})).toBeNull();
  });
});

describe('createTimeScale', () => {
  it('snaps the domain to unit boundaries with padding', () => {
    const ts = createTimeScale({
      minTime: new Date(2025, 0, 5, 10, 30).getTime(),
      maxTime: new Date(2025, 0, 20, 18, 0).getTime(),
      scale: 'day',
      unitWidth: 20,
      padUnits: 2
    });
    expect(ts.t0).toBe(new Date(2025, 0, 3).getTime());
    // startOf(max) + (pad + 1) days.
    expect(ts.t1).toBe(new Date(2025, 0, 23).getTime());
  });

  it('extends the domain end to reach minWidth, in whole units', () => {
    // Jan 1 → Feb 1 = 31 days × 20px = 620px; filling to 1000px needs 50 days.
    const ts = createTimeScale({
      minTime: new Date(2025, 0, 1).getTime(),
      maxTime: new Date(2025, 0, 31).getTime(),
      scale: 'day',
      unitWidth: 20,
      padUnits: 0,
      minWidth: 1000
    });
    expect(ts.t0).toBe(new Date(2025, 0, 1).getTime());
    expect(ts.t1).toBe(new Date(2025, 1, 20).getTime());
    expect(ts.totalWidth).toBe(1000);
  });

  it('never shrinks a domain already wider than minWidth', () => {
    const ts = createTimeScale({
      minTime: new Date(2025, 0, 1).getTime(),
      maxTime: new Date(2025, 0, 31).getTime(),
      scale: 'day',
      unitWidth: 20,
      padUnits: 0,
      minWidth: 100
    });
    expect(ts.t1).toBe(new Date(2025, 1, 1).getTime());
    expect(ts.totalWidth).toBe(620);
  });

  it('reaches minWidth on calendar scales with uneven unit lengths', () => {
    // Months render at (actual ms × pxPerMs), not exactly unitWidth, so the
    // fill must land at or past minWidth despite short months.
    const ts = createTimeScale({
      minTime: new Date(2025, 0, 15).getTime(),
      maxTime: new Date(2025, 1, 15).getTime(),
      scale: 'month',
      unitWidth: 96,
      padUnits: 0,
      minWidth: 500
    });
    expect(ts.totalWidth).toBeGreaterThanOrEqual(500);
    // Still snapped to a month boundary.
    expect(new Date(ts.t1).getDate()).toBe(1);
  });

  it('maps time to px linearly and inverts with timeAt', () => {
    const ts = createTimeScale({
      minTime: new Date(2025, 0, 1).getTime(),
      maxTime: new Date(2025, 0, 31).getTime(),
      scale: 'day',
      unitWidth: 20,
      padUnits: 0
    });
    expect(ts.x(ts.t0)).toBe(0);
    expect(ts.x(new Date(2025, 0, 5).getTime())).toBe(80);
    const time = new Date(2025, 0, 11).getTime();
    expect(ts.timeAt(ts.x(time))).toBe(time);
    // Domain = Jan 1 → Feb 1 = 31 days.
    expect(ts.totalWidth).toBe(31 * 20);
  });

  it('clamps a zero or negative unitWidth to 1px instead of hanging', () => {
    // 0 → pxPerMs 0 (NaN geometry); negative → inverted scale whose
    // viewport-fill loop never terminates. Both clamp to a 1px unit.
    const zero = createTimeScale({
      minTime: new Date(2025, 0, 1).getTime(),
      maxTime: new Date(2025, 0, 31).getTime(),
      scale: 'day',
      unitWidth: 0,
      padUnits: 0,
      minWidth: 500
    });
    expect(Number.isFinite(zero.totalWidth)).toBe(true);
    expect(zero.totalWidth).toBeGreaterThanOrEqual(500);
    const negative = createTimeScale({
      minTime: new Date(2025, 0, 1).getTime(),
      maxTime: new Date(2025, 0, 31).getTime(),
      scale: 'day',
      unitWidth: -20,
      padUnits: 0,
      minWidth: 500
    });
    expect(negative.pxPerMs).toBeGreaterThan(0);
    expect(Number.isFinite(negative.totalWidth)).toBe(true);
    expect(negative.totalWidth).toBeGreaterThanOrEqual(500);
  });
});

describe('buildAxis', () => {
  const januaryScale = createTimeScale({
    minTime: new Date(2025, 0, 1).getTime(),
    maxTime: new Date(2025, 0, 31).getTime(),
    scale: 'day',
    unitWidth: 20,
    padUnits: 0
  });

  it('emits one tick per unit across the domain', () => {
    const { ticks } = buildAxis(januaryScale, 'day', 20);
    // Jan 1 … Feb 1 inclusive.
    expect(ticks).toHaveLength(32);
    expect(ticks[0].label).toBe('1');
    expect(ticks[0].x).toBe(0);
    expect(ticks[4].x).toBe(80);
  });

  it('thins tick labels below the minimum label spacing', () => {
    // 20px per tick < 28px minimum → every 2nd label.
    const thinned = buildAxis(januaryScale, 'day', 20).ticks;
    expect(thinned[0].showLabel).toBe(true);
    expect(thinned[1].showLabel).toBe(false);
    expect(thinned[2].showLabel).toBe(true);
    // 40px per tick → all labels show.
    const roomy = buildAxis(
      createTimeScale({
        minTime: new Date(2025, 0, 1).getTime(),
        maxTime: new Date(2025, 0, 31).getTime(),
        scale: 'day',
        unitWidth: 40,
        padUnits: 0
      }),
      'day',
      40
    ).ticks;
    expect(roomy.every(t => t.showLabel)).toBe(true);
  });

  it('labels at exact multiples of the label spacing despite float error', () => {
    // The call site divides by scaling: 29.4 / 1.05 = 27.999999999999996.
    expect(
      buildAxis(januaryScale, 'day', 29.4 / 1.05).ticks.every(t => t.showLabel)
    ).toBe(true);
    const half = buildAxis(januaryScale, 'day', 14.7 / 1.05).ticks;
    expect(half.map(t => t.showLabel).slice(0, 4)).toEqual([
      true,
      false,
      true,
      false
    ]);
  });

  it('keeps the default label spacing at every scaling', () => {
    for (const s of SCALINGS) {
      const scaling = Number(s);
      const every = (['day', 'week', 'month', 'quarter'] as const).map(
        scale => {
          const unitWidth = TIMELINE_DEFAULT_UNIT_WIDTH[scale] * scaling;
          const scaleForUnit = createTimeScale({
            minTime: new Date(2025, 0, 1).getTime(),
            maxTime: new Date(2027, 0, 1).getTime(),
            scale,
            unitWidth,
            padUnits: 0
          });
          const { ticks } = buildAxis(scaleForUnit, scale, unitWidth / scaling);
          return ticks.findIndex((t, i) => i > 0 && t.showLabel);
        }
      );
      expect(every).toEqual([2, 1, 1, 1]);
    }
  });

  it('labels every Nth unit when labelEvery is passed', () => {
    const roomyScale = createTimeScale({
      minTime: new Date(2025, 0, 1).getTime(),
      maxTime: new Date(2025, 0, 31).getTime(),
      scale: 'day',
      unitWidth: 40,
      padUnits: 0
    });
    // 40px fits every label; the override thins to every 2nd anyway.
    const { ticks } = buildAxis(roomyScale, 'day', 40, 2);
    expect(ticks.map(t => t.showLabel).slice(0, 4)).toEqual([
      true,
      false,
      true,
      false
    ]);
    expect(ticks[0].index).toBe(0);
    expect(ticks[3].index).toBe(3);
  });

  it('collision floor wins over a too-dense labelEvery', () => {
    // 10px per tick → auto floor is every 3rd; asking for every 2nd degrades.
    const dense = createTimeScale({
      minTime: new Date(2025, 0, 1).getTime(),
      maxTime: new Date(2025, 0, 31).getTime(),
      scale: 'day',
      unitWidth: 10,
      padUnits: 0
    });
    const { ticks } = buildAxis(dense, 'day', 10, 2);
    expect(ticks[0].showLabel).toBe(true);
    expect(ticks[1].showLabel).toBe(false);
    expect(ticks[2].showLabel).toBe(false);
    expect(ticks[3].showLabel).toBe(true);
  });

  it('emits month bands over day ticks, with the year on the first band', () => {
    const wide = createTimeScale({
      minTime: new Date(2025, 0, 10).getTime(),
      maxTime: new Date(2025, 1, 20).getTime(),
      scale: 'day',
      unitWidth: 20,
      padUnits: 0
    });
    const { bands } = buildAxis(wide, 'day', 20);
    expect(bands.map(b => b.label)).toEqual(['Jan 2025', 'Feb']);
  });

  it('emits year bands over month ticks', () => {
    const yearly = createTimeScale({
      minTime: new Date(2024, 10, 1).getTime(),
      maxTime: new Date(2025, 2, 1).getTime(),
      scale: 'month',
      unitWidth: 96,
      padUnits: 0
    });
    const { bands, ticks } = buildAxis(yearly, 'month', 96);
    expect(bands.map(b => b.label)).toEqual(['2024', '2025']);
    expect(ticks[0].label).toBe('Nov');
  });

  it('builds quarter ticks and year bands', () => {
    const quarterly = createTimeScale({
      minTime: new Date(2024, 10, 15).getTime(),
      maxTime: new Date(2025, 4, 10).getTime(),
      scale: 'quarter',
      unitWidth: 140,
      padUnits: 0
    });
    // Nov 15 snaps back to Q4's start; May 10 is in Q2, +1 unit → Jul 1.
    expect(quarterly.t0).toBe(new Date(2024, 9, 1).getTime());
    expect(quarterly.t1).toBe(new Date(2025, 6, 1).getTime());
    const { ticks, bands } = buildAxis(quarterly, 'quarter', 140);
    expect(ticks.map(t => t.label)).toEqual(['Q4', 'Q1', 'Q2', 'Q3']);
    expect(ticks[0].x).toBe(0);
    expect(bands.map(b => b.label)).toEqual(['2024', '2025']);
  });

  it('builds week ticks snapped to week starts, with month bands', () => {
    const weekly = createTimeScale({
      minTime: new Date(2025, 0, 5).getTime(), // a Sunday (the week start)
      maxTime: new Date(2025, 0, 20).getTime(),
      scale: 'week',
      unitWidth: 56,
      padUnits: 0
    });
    const { ticks, bands } = buildAxis(weekly, 'week', 56);
    expect(ticks.map(t => t.label)).toEqual(['5', '12', '19', '26']);
    expect(bands.map(b => b.label)).toEqual(['Jan 2025']);
  });
});

/* ─────────────────────────── renderer ────────────────────────── */

type Order = {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  team?: string;
  // one-per-sort-value reads whatever the sorted field holds.
  priority?: unknown;
  rank?: number;
  meta?: { rank: number };
};

const fields: DataViewField<Order>[] = [
  { accessorKey: 'title', label: 'Title', sortable: true }
];

// x at unitWidth 20 over a Jan 2025 domain: Jan 5 → 80px, Jan 12 → 220px, …
const orders: Order[] = [
  { id: 'o1', title: 'Alpha', start: '2025-01-05', end: '2025-01-10' },
  { id: 'o2', title: 'Beta', start: '2025-01-12', end: '2025-01-15' },
  { id: 'o3', title: 'Gamma', start: '2025-01-06', end: '2025-01-09' }
];

/** Applies a filter through the same context path as the Filters toolbar. */
function ApplyFilterButton({ filters }: { filters: InternalFilter[] }) {
  const { updateTableQuery } = useDataView();
  return (
    <button
      type='button'
      data-testid='apply-filter'
      onClick={() => updateTableQuery(prev => ({ ...prev, filters }))}
    >
      apply
    </button>
  );
}

function renderTimeline(
  props: Partial<DataViewTimelineProps<Order>> = {},
  data: Order[] = orders,
  root: {
    fields?: DataViewField<Order>[];
    sort?: { name: string; order: 'asc' | 'desc' };
    query?: DataViewQuery;
  } = {}
) {
  return render(
    <DataView<Order>
      data={data}
      fields={root.fields ?? fields}
      mode='client'
      defaultSort={root.sort ?? { name: 'title', order: 'asc' }}
      defaultQuery={root.query}
      getRowId={(row: Order) => row.id}
    >
      <DataView.Timeline<Order>
        startField='start'
        endField='end'
        range={['2025-01-01', '2025-01-31']}
        scale='day'
        unitWidth={20}
        today={false}
        defaultScrollTo='start'
        renderCard={(row, context) => (
          <div
            data-testid={`card-${row.original.id}`}
            data-collapsed={String(context.collapsed)}
            data-lane={context.laneIndex}
            data-point={String(context.end === null)}
          >
            {row.original.title}
          </div>
        )}
        {...props}
      />
    </DataView>
  );
}

describe('DataView.Timeline', () => {
  it('positions cards from the time scale (left = start, width = span)', () => {
    renderTimeline();
    const wrapper = screen.getByTestId('card-o1').parentElement!;
    // Jan 5 = 4 days after Jan 1 → 4 × 20px; Jan 5 → Jan 10 = 5 days → 100px.
    expect(wrapper.style.left).toBe('80px');
    expect(wrapper.style.width).toBe('100px');
    expect(wrapper).toHaveAttribute('role', 'listitem');
  });

  it('packs overlapping cards into separate lanes and reuses free lanes', () => {
    renderTimeline();
    // o1 [80..180] and o3 [100..180] overlap → different lanes.
    expect(screen.getByTestId('card-o1').dataset.lane).toBe('0');
    expect(screen.getByTestId('card-o3').dataset.lane).toBe('1');
    // o2 starts at 220 ≥ o1's end + gap → back onto lane 0.
    expect(screen.getByTestId('card-o2').dataset.lane).toBe('0');
  });

  it('exposes the scroll region as a focusable, labelled region', () => {
    renderTimeline();
    const region = screen.getByRole('region', { name: 'Timeline' });
    // Focusable so keyboard users can scroll the pane with arrow keys,
    // drag-to-pan is pointer-only.
    expect(region.tabIndex).toBe(0);
  });

  it('lets the consumer override the region label via aria-label', () => {
    renderTimeline({ 'aria-label': 'Order schedule' });
    expect(
      screen.getByRole('region', { name: 'Order schedule' })
    ).toBeInTheDocument();
  });

  it('stacks lanes from estimatedRowHeight while cards are unmeasured', () => {
    renderTimeline();
    // jsdom reports offsetHeight 0 → the estimate (66) drives lane tops:
    // lane 0 at laneGap 16, lane 1 at 16 + 66 + 16.
    expect(screen.getByTestId('card-o1').parentElement!.style.top).toBe('16px');
    expect(screen.getByTestId('card-o3').parentElement!.style.top).toBe('98px');
    // Height is content-driven, and the wrapper never hard-sizes the card.
    expect(screen.getByTestId('card-o1').parentElement!.style.height).toBe('');
  });

  it('re-stacks lanes to the tallest measured card height', () => {
    // Cards auto-measure after paint (List semantics). Simulate layout by
    // reporting 90px for card wrappers.
    const spy = vi
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.getAttribute('role') === 'listitem' ? 90 : 0;
      });
    renderTimeline();
    // Lane 0 measured at 90px → lane 1 starts at 16 + 90 + 16.
    expect(screen.getByTestId('card-o1').parentElement!.style.top).toBe('16px');
    expect(screen.getByTestId('card-o3').parentElement!.style.top).toBe(
      '122px'
    );
    spy.mockRestore();
  });

  it('gives every row its own lane with lanePacking="one-per-row"', () => {
    renderTimeline({ lanePacking: 'one-per-row' });
    const lanes = ['o1', 'o2', 'o3'].map(
      id => screen.getByTestId(`card-${id}`).dataset.lane
    );
    expect(new Set(lanes).size).toBe(3);
  });

  it('flags spans narrower than minCardWidth as collapsed', () => {
    renderTimeline(undefined, [
      { id: 'wide', title: 'Wide', start: '2025-01-05', end: '2025-01-10' },
      { id: 'tiny', title: 'Tiny', start: '2025-01-12', end: '2025-01-14' }
    ]);
    // 5 days × 20px = 100px ≥ 60 → not collapsed.
    expect(screen.getByTestId('card-wide').dataset.collapsed).toBe('false');
    // 2 days × 20px = 40px < 60 → collapsed.
    expect(screen.getByTestId('card-tiny').dataset.collapsed).toBe('true');
  });

  it('renders point markers with intrinsic width when endField is omitted', () => {
    renderTimeline({ endField: undefined }, [
      { id: 'p1', title: 'Point', start: '2025-01-05', end: null }
    ]);
    const card = screen.getByTestId('card-p1');
    expect(card.dataset.point).toBe('true');
    expect(card.parentElement!.style.width).toBe('');
    expect(card.parentElement!.style.left).toBe('80px');
  });

  it('culls rows entirely outside an explicit range, keeps overlapping ones', () => {
    renderTimeline(undefined, [
      { id: 'in', title: 'Inside', start: '2025-01-05', end: '2025-01-10' },
      // Crosses the range end (Jan 31) → kept, clipped visually by the canvas.
      { id: 'edge', title: 'Edge', start: '2025-01-30', end: '2025-02-05' },
      // Entirely past the range end → dropped (no lane, no card).
      { id: 'after', title: 'After', start: '2025-02-10', end: '2025-02-15' },
      // Entirely before the range start → dropped.
      { id: 'before', title: 'Before', start: '2024-12-01', end: '2024-12-20' }
    ]);
    expect(screen.getByTestId('card-in')).toBeInTheDocument();
    expect(screen.getByTestId('card-edge')).toBeInTheDocument();
    expect(screen.queryByTestId('card-after')).not.toBeInTheDocument();
    expect(screen.queryByTestId('card-before')).not.toBeInTheDocument();
  });

  it('skips rows with a missing start value and warns in dev', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    renderTimeline(undefined, [
      { id: 'ok', title: 'Ok', start: '2025-01-05', end: '2025-01-10' },
      { id: 'bad', title: 'Bad', start: null, end: '2025-01-10' }
    ]);
    expect(screen.getByTestId('card-ok')).toBeInTheDocument();
    expect(screen.queryByTestId('card-bad')).toBeNull();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Skipped 1 row(s)')
    );
  });

  it('renders the today line badge and custom markers on the axis', () => {
    renderTimeline({
      today: '2025-01-17',
      markers: [
        { date: '2025-01-25' },
        { date: '2025-01-28', label: 'Launch', color: 'danger' }
      ]
    });
    expect(screen.getByText('17 Jan')).toBeInTheDocument();
    expect(screen.getByText('25 Jan')).toBeInTheDocument();
    expect(screen.getByText('Launch')).toBeInTheDocument();
  });

  it('renders axis bands and tick labels', () => {
    renderTimeline();
    expect(screen.getByText('Jan 2025')).toBeInTheDocument();
    // unitWidth 20 thins labels to every other day (odd days from Jan 1).
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('fires onRowClick with the row data when a card is clicked', async () => {
    const onRowClick = vi.fn();
    const user = userEvent.setup();
    render(
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        getRowId={(row: Order) => row.id}
        onRowClick={onRowClick}
      >
        <DataView.Timeline<Order>
          startField='start'
          endField='end'
          range={['2025-01-01', '2025-01-31']}
          today={false}
          defaultScrollTo='start'
          renderCard={row => (
            <div data-testid={`card-${row.original.id}`}>
              {row.original.title}
            </div>
          )}
        />
      </DataView>
    );
    await user.click(screen.getByTestId('card-o1'));
    expect(onRowClick).toHaveBeenCalledWith(orders[0]);
  });

  it('re-renders a card when its selection changes', async () => {
    const user = userEvent.setup();
    renderTimeline({
      renderCard: row => (
        <input
          type='checkbox'
          aria-label={row.original.title}
          checked={row.getIsSelected()}
          onChange={event => row.toggleSelected(event.target.checked)}
        />
      )
    });
    await user.click(screen.getByRole('checkbox', { name: 'Alpha' }));
    expect(screen.getByRole('checkbox', { name: 'Alpha' })).toBeChecked();
  });

  it('gates itself on the active view when `name` is set', () => {
    const views = [
      { value: 'gantt', label: 'Timeline' },
      { value: 'other', label: 'Other' }
    ];
    const { unmount } = render(
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        views={views}
        defaultView='other'
      >
        <DataView.Timeline<Order>
          name='gantt'
          startField='start'
          endField='end'
          today={false}
          renderCard={row => <div data-testid={`card-${row.original.id}`} />}
        />
      </DataView>
    );
    expect(screen.queryByTestId('card-o1')).toBeNull();
    unmount();

    render(
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        views={views}
        defaultView='gantt'
      >
        <DataView.Timeline<Order>
          name='gantt'
          startField='start'
          endField='end'
          today={false}
          renderCard={row => <div data-testid={`card-${row.original.id}`} />}
        />
      </DataView>
    );
    expect(screen.getByTestId('card-o1')).toBeInTheDocument();
  });

  it('thins gridlines with gridlineInterval while the cursor snaps to every unit', async () => {
    const { container } = renderTimeline({
      gridlineInterval: 2,
      classNames: { gridline: 'test-gridline' }
    });
    // 32 ticks (Jan 1 … Feb 1); every 2nd from the domain start → 16 lines.
    expect(container.getElementsByClassName('test-gridline')).toHaveLength(16);

    // Jan 6 (index 5) has no gridline, but the hover cursor still snaps to it.
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    await act(async () => {
      fireEvent.mouseMove(root, { clientX: 100 });
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    expect(screen.getByText('6 Jan')).toBeInTheDocument();
  });

  it('extends the domain so the grid fills a container wider than the data span', () => {
    // jsdom's clientWidth is 0 by default, so pretend the scroll container is
    // 1000px wide. The explicit range renders 620px, so the domain end
    // extends Feb 1 → Feb 20 and ticks run Jan 1 … Feb 20 = 51 gridlines.
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1000);
    const { container } = renderTimeline({
      classNames: { gridline: 'test-gridline' }
    });
    expect(container.getElementsByClassName('test-gridline')).toHaveLength(51);
    const canvas = container.querySelector('[role="list"]') as HTMLElement;
    expect(canvas.style.width).toBe('1000px');
  });

  it('renders nothing when there is no data and not loading', () => {
    const { container } = renderTimeline(undefined, []);
    expect(container.querySelector('[role="list"]')).toBeNull();
  });

  it('shows a cursor line snapped to the hovered sub-interval with a date badge', async () => {
    const { container } = renderTimeline();
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    // jsdom rects are all-zero and scrollLeft is 0, so canvasX = clientX.
    // x=100 at 20px/day from Jan 1 → snapped to Jan 6.
    await act(async () => {
      fireEvent.mouseMove(root, { clientX: 100 });
      await new Promise(resolve => setTimeout(resolve, 30)); // flush rAF
    });
    expect(screen.getByText('6 Jan')).toBeInTheDocument();

    await act(async () => {
      fireEvent.mouseLeave(root);
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    expect(screen.queryByText('6 Jan')).toBeNull();
  });

  it.each([
    ['month', 96, 'Jan 2025'],
    ['quarter', 140, 'Q1 2025']
  ] as const)('labels the cursor badge with the %s and year', async (scale, unitWidth, label) => {
    const { container } = renderTimeline({ scale, unitWidth });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    expect(screen.queryByText(label)).toBeNull();
    await act(async () => {
      fireEvent.mouseMove(root, { clientX: 10 });
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('does not track the cursor when hideCursorLine is set', async () => {
    const { container } = renderTimeline({ hideCursorLine: true });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    await act(async () => {
      fireEvent.mouseMove(root, { clientX: 100 });
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    expect(screen.queryByText('6 Jan')).toBeNull();
  });

  it('pans both axes when the background is dragged', async () => {
    const { container } = renderTimeline();
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    fireEvent.pointerDown(root, {
      pointerType: 'mouse',
      button: 0,
      pointerId: 1,
      clientX: 300,
      clientY: 100
    });
    // Pointer moves 50px left / 20px up → content scrolls 50px right / 20px down.
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 250, clientY: 80 });
    expect(root.scrollLeft).toBe(50);
    expect(root.scrollTop).toBe(20);
    expect(root.dataset.dragging).toBe('true');

    // Hold still past the stale window, then release, with no glide.
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    fireEvent.pointerUp(root, { pointerId: 1 });
    expect(root.dataset.dragging).toBeUndefined();
    // Released, so further movement no longer pans.
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 100, clientY: 0 });
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50));
    });
    expect(root.scrollLeft).toBe(50);
  });

  it('glides with momentum after a fling release', async () => {
    const { container } = renderTimeline();
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    fireEvent.pointerDown(root, {
      pointerType: 'mouse',
      button: 0,
      pointerId: 1,
      clientX: 300,
      clientY: 100
    });
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 250, clientY: 100 });
    // Release mid-motion: the pan keeps scrolling and decays.
    fireEvent.pointerUp(root, { pointerId: 1 });
    expect(root.scrollLeft).toBe(50);
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
    });
    const glided = root.scrollLeft;
    expect(glided).toBeGreaterThan(50);

    // Wheel input cancels the glide.
    fireEvent.wheel(root);
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 50));
    });
    expect(root.scrollLeft).toBe(glided);
  });

  it('does not start a pan from a card or from touch pointers', () => {
    const { container } = renderTimeline();
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    // Press on a card (row-click territory), so no pan.
    fireEvent.pointerDown(screen.getByTestId('card-o1'), {
      pointerType: 'mouse',
      button: 0,
      pointerId: 1,
      clientX: 300,
      clientY: 100
    });
    fireEvent.pointerMove(root, { pointerId: 1, clientX: 200, clientY: 100 });
    expect(root.scrollLeft).toBe(0);

    // Touch pans natively, so the drag handler must not hijack it.
    fireEvent.pointerDown(root, {
      pointerType: 'touch',
      button: 0,
      pointerId: 2,
      clientX: 300,
      clientY: 100
    });
    fireEvent.pointerMove(root, { pointerId: 2, clientX: 200, clientY: 100 });
    expect(root.scrollLeft).toBe(0);
  });

  it('keeps the left-edge time anchored when the domain is extended', async () => {
    const { container, rerender } = render(
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        getRowId={(row: Order) => row.id}
      >
        <DataView.Timeline<Order>
          startField='start'
          endField='end'
          range={['2025-01-01', '2025-01-31']}
          scale='day'
          unitWidth={20}
          today={false}
          defaultScrollTo='start'
          renderCard={row => <div>{row.original.title}</div>}
        />
      </DataView>
    );
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    // Viewport's left edge sits at Jan 11 (200px / 20px-per-day from Jan 1).
    root.scrollLeft = 200;

    // Extend the range a month to the left, so t0 moves to Dec 1.
    rerender(
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        getRowId={(row: Order) => row.id}
      >
        <DataView.Timeline<Order>
          startField='start'
          endField='end'
          range={['2024-12-01', '2025-01-31']}
          scale='day'
          unitWidth={20}
          today={false}
          defaultScrollTo='start'
          renderCard={row => <div>{row.original.title}</div>}
        />
      </DataView>
    );
    // Dec 1 → Jan 11 = 41 days × 20px: the same time stays at the left edge.
    expect(root.scrollLeft).toBe(820);
  });

  it('fires onVisibleRangeChange with the visible time window', async () => {
    const onVisibleRangeChange = vi.fn();
    renderTimeline({ onVisibleRangeChange });
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(onVisibleRangeChange).toHaveBeenCalled();
    const calls = onVisibleRangeChange.mock.calls;
    const [from, to] = calls[calls.length - 1][0];
    expect(from).toBeInstanceOf(Date);
    expect(to).toBeInstanceOf(Date);
    // jsdom viewport is 0-wide at scrollLeft 0 → both edges sit at t0 (Jan 1).
    expect(from.getTime()).toBe(new Date(2025, 0, 1).getTime());
  });

  it('does not re-fire onVisibleRangeChange when the window is unchanged', async () => {
    const onVisibleRangeChange = vi.fn();
    // Fresh `markers` array each render → domain/timeScale identity churn
    // without any change to the actual window.
    const makeUI = () => (
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        getRowId={(row: Order) => row.id}
      >
        <DataView.Timeline<Order>
          startField='start'
          endField='end'
          range={['2025-01-01', '2025-01-31']}
          scale='day'
          unitWidth={20}
          today={false}
          defaultScrollTo='start'
          markers={[{ date: '2025-01-20' }]}
          onVisibleRangeChange={onVisibleRangeChange}
          renderCard={row => <div>{row.original.title}</div>}
        />
      </DataView>
    );
    const { container, rerender } = render(makeUI());
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    const callsAfterMount = onVisibleRangeChange.mock.calls.length;
    expect(callsAfterMount).toBeGreaterThan(0);

    rerender(makeUI());
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    expect(onVisibleRangeChange.mock.calls.length).toBe(callsAfterMount);

    // An actual scroll still fires with the new window.
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    root.scrollLeft = 100;
    await act(async () => {
      fireEvent.scroll(root);
      await new Promise(resolve => setTimeout(resolve, 30)); // flush rAF
    });
    expect(onVisibleRangeChange.mock.calls.length).toBe(callsAfterMount + 1);
    const calls = onVisibleRangeChange.mock.calls;
    const [from] = calls[calls.length - 1][0];
    expect(from.getTime()).toBe(new Date(2025, 0, 6).getTime());

    // Sub-pixel drift (scroll anchoring's float round-trip, device-pixel
    // quantization of scrollLeft) is noise, not a scroll, so no re-fire.
    root.scrollLeft = 100.4;
    await act(async () => {
      fireEvent.scroll(root);
      await new Promise(resolve => setTimeout(resolve, 30)); // flush rAF
    });
    expect(onVisibleRangeChange.mock.calls.length).toBe(callsAfterMount + 1);

    // A whole-pixel move is a real scroll again.
    root.scrollLeft = 101;
    await act(async () => {
      fireEvent.scroll(root);
      await new Promise(resolve => setTimeout(resolve, 30)); // flush rAF
    });
    expect(onVisibleRangeChange.mock.calls.length).toBe(callsAfterMount + 2);
  });

  it('scrolls the earliest match into view when a filter leaves the viewport empty', () => {
    const { container } = render(
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        getRowId={(row: Order) => row.id}
      >
        <DataView.Timeline<Order>
          startField='start'
          endField='end'
          range={['2025-01-01', '2025-01-31']}
          scale='day'
          unitWidth={20}
          today={false}
          defaultScrollTo='start'
          renderCard={row => <div>{row.original.title}</div>}
        />
        <ApplyFilterButton
          filters={[{ name: 'title', operator: 'eq', value: 'Beta' }]}
        />
      </DataView>
    );
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    // Parked far past every card (jsdom viewport is 0-wide).
    root.scrollLeft = 500;
    fireEvent.click(screen.getByTestId('apply-filter'));
    // Beta = Jan 12 → 11 days × 20px = 220, landing 24px (the edge inset)
    // inside the viewport's left edge.
    expect(root.scrollLeft).toBe(196);
  });

  it('does not move the view when a filter match is already visible', () => {
    const { container } = render(
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        getRowId={(row: Order) => row.id}
      >
        <DataView.Timeline<Order>
          startField='start'
          endField='end'
          range={['2025-01-01', '2025-01-31']}
          scale='day'
          unitWidth={20}
          today={false}
          defaultScrollTo='start'
          renderCard={row => <div>{row.original.title}</div>}
        />
        <ApplyFilterButton
          filters={[{ name: 'title', operator: 'eq', value: 'Alpha' }]}
        />
      </DataView>
    );
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    // Alpha spans x 80–180; a viewport at 100 already shows it.
    root.scrollLeft = 100;
    fireEvent.click(screen.getByTestId('apply-filter'));
    expect(root.scrollLeft).toBe(100);
  });

  it('keeps the scroll position on filter change when scrollToResults is false', () => {
    const { container } = render(
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        getRowId={(row: Order) => row.id}
      >
        <DataView.Timeline<Order>
          startField='start'
          endField='end'
          range={['2025-01-01', '2025-01-31']}
          scale='day'
          unitWidth={20}
          today={false}
          defaultScrollTo='start'
          scrollToResults={false}
          renderCard={row => <div>{row.original.title}</div>}
        />
        <ApplyFilterButton
          filters={[{ name: 'title', operator: 'eq', value: 'Beta' }]}
        />
      </DataView>
    );
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    root.scrollLeft = 500;
    fireEvent.click(screen.getByTestId('apply-filter'));
    expect(root.scrollLeft).toBe(500);
  });

  it('restores the scroll position when a gated view is re-activated', () => {
    const views = [
      { value: 'gantt', label: 'Timeline' },
      { value: 'other', label: 'Other' }
    ];
    const makeUI = (view: string) => (
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        getRowId={(row: Order) => row.id}
        views={views}
        view={view}
      >
        <DataView.Timeline<Order>
          name='gantt'
          startField='start'
          endField='end'
          range={['2025-01-01', '2025-01-31']}
          scale='day'
          unitWidth={20}
          today={false}
          defaultScrollTo='start'
          renderCard={row => <div data-testid={`card-${row.original.id}`} />}
        />
      </DataView>
    );
    const { container, rerender } = render(makeUI('gantt'));
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    // User scrolls to Jan 11 (200px), then switches away and back.
    root.scrollLeft = 200;
    fireEvent.scroll(root);
    rerender(makeUI('other'));
    expect(screen.queryByTestId('card-o1')).toBeNull();

    rerender(makeUI('gantt'));
    // The DOM is recreated at scroll 0, so the stashed position must come back
    // instead of stranding the user at the domain start.
    const newRoot = getSlot(container, 'data-view-timeline') as HTMLElement;
    expect(screen.getByTestId('card-o1')).toBeInTheDocument();
    expect(newRoot.scrollLeft).toBe(200);
  });

  it('packs point markers using estimatedPointWidth', () => {
    const points: Order[] = [
      { id: 'p1', title: 'P1', start: '2025-01-05', end: null }, // x = 80
      { id: 'p2', title: 'P2', start: '2025-01-08', end: null } // x = 140
    ];
    // Default estimate (120px): p1 occupies [80, 200] → p2 at 140 overlaps
    // → separate lanes, even though the old 24px floor would have packed them.
    renderTimeline({ endField: undefined }, points);
    expect(screen.getByTestId('card-p1').dataset.lane).not.toBe(
      screen.getByTestId('card-p2').dataset.lane
    );
  });

  it('shares a lane when estimatedPointWidth says the points fit', () => {
    const points: Order[] = [
      { id: 'p1', title: 'P1', start: '2025-01-05', end: null },
      { id: 'p2', title: 'P2', start: '2025-01-08', end: null }
    ];
    // 40px estimate + 8px lane gap ≤ 60px separation → same lane.
    renderTimeline({ endField: undefined, estimatedPointWidth: 40 }, points);
    expect(screen.getByTestId('card-p1').dataset.lane).toBe(
      screen.getByTestId('card-p2').dataset.lane
    );
  });

  it('culls cards outside the overscanned viewport when virtualized', () => {
    // jsdom viewport: left 0, width 0 → overscan 400 → cull window [-400, 400].
    renderTimeline({ virtualized: true }, [
      { id: 'near', title: 'Near', start: '2025-01-05', end: '2025-01-10' }, // x = 80
      { id: 'far', title: 'Far', start: '2025-01-27', end: '2025-01-30' } // x = 520
    ]);
    expect(screen.getByTestId('card-near')).toBeInTheDocument();
    expect(screen.queryByTestId('card-far')).toBeNull();
  });

  it('does not re-render cards on hover-cursor updates (memoized wrapper)', async () => {
    const renderSpy = vi.fn();
    const { container } = renderTimeline({
      renderCard: row => {
        renderSpy(row.original.id);
        return (
          <div data-testid={`card-${row.original.id}`}>
            {row.original.title}
          </div>
        );
      }
    });
    const callsAfterMount = renderSpy.mock.calls.length;
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    await act(async () => {
      fireEvent.mouseMove(root, { clientX: 100 });
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    // The cursor badge proves a root re-render happened…
    expect(screen.getByText('6 Jan')).toBeInTheDocument();
    // …but no card interior re-rendered.
    expect(renderSpy.mock.calls.length).toBe(callsAfterMount);
  });
});

/* ────────────────── characterisation: rendered geometry ──────────────────
   Behaviour the virtualization work must leave alone. The existing suite
   already pins card x/width, lane tops, group section stacking, and the
   horizontal cull window; these cover what it doesn't. */

describe('DataView.Timeline (characterisation)', () => {
  const cardIds = () =>
    Array.from(document.querySelectorAll('[data-testid^="card-"]')).map(
      card => card.getAttribute('data-testid')?.replace('card-', '') ?? ''
    );

  it('renders cards in chronological DOM order, not row-model order', () => {
    // Row model is sorted by title (o1, o2, o3); the canvas emits by x. DOM
    // order is invisible on an absolutely-positioned canvas but is the order a
    // screen reader walks the `role="list"`.
    renderTimeline();
    expect(cardIds()).toEqual(['o1', 'o3', 'o2']); // x = 80, 100, 220
  });

  it('keeps chronological DOM order under one-per-row packing', () => {
    // Lanes follow row-model order here, so DOM order and lane order disagree
    // Worth pinning separately from the packed case above.
    renderTimeline({ lanePacking: 'one-per-row' });
    expect(cardIds()).toEqual(['o1', 'o3', 'o2']);
    expect(screen.getByTestId('card-o2').dataset.lane).toBe('1');
    expect(screen.getByTestId('card-o3').dataset.lane).toBe('2');
  });

  it('falls back to the overscan floor with no measurable viewport', () => {
    // jsdom reports a zero-size client box, as does SSR. Overscan collapses to
    // its 200px floor, so the window is [-200, 200] horizontally and unbounded
    // vertically: o2 at x=220 falls outside, o1 and o3 don't.
    renderTimeline({ virtualized: true });
    expect(cardIds()).toEqual(['o1', 'o3']);
  });

  it('ignores measured card heights when virtualized', () => {
    // The one behaviour vertical culling deliberately moved. Unvirtualized,
    // this same setup re-stacks lane 1 to 122px on the measured 90px height
    // (see "re-stacks lanes to the tallest measured card height"). Virtualized,
    // a culled card never mounts and so never measures, so honouring
    // measurements would resize lanes under the user mid-scroll, so lanes hold
    // the estimate instead, putting lane 1 back at 16 + 66 + 16.
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
      function (this: HTMLElement) {
        return this.getAttribute('role') === 'listitem' ? 90 : 0;
      }
    );
    renderTimeline({ virtualized: true });
    expect(screen.getByTestId('card-o1').parentElement!.style.top).toBe('16px');
    expect(screen.getByTestId('card-o3').parentElement!.style.top).toBe('98px');
  });

  it('keeps lane and canvas geometry stable across a re-render', () => {
    const { rerender } = renderTimeline();
    const before = ['o1', 'o2', 'o3'].map(
      id => screen.getByTestId(`card-${id}`).parentElement!.style.top
    );
    rerender(
      <DataView<Order>
        data={orders}
        fields={fields}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        getRowId={(row: Order) => row.id}
      >
        <DataView.Timeline<Order>
          startField='start'
          endField='end'
          range={['2025-01-01', '2025-01-31']}
          scale='day'
          unitWidth={20}
          today={false}
          defaultScrollTo='start'
          renderCard={row => (
            <div data-testid={`card-${row.original.id}`}>
              {row.original.title}
            </div>
          )}
        />
      </DataView>
    );
    const after = ['o1', 'o2', 'o3'].map(
      id => screen.getByTestId(`card-${id}`).parentElement!.style.top
    );
    expect(after).toEqual(before);
  });
});

/* ─────────────────── characterisation: axis chrome ───────────────────────
   Counts of the non-card furniture: tick labels, month bands, marker badges
   and lines, group slots. Cards and gridlines already cull; the rest is what
   Phase 2 changes, so these pin where it stands first, unvirtualized, where
   nothing may move, and virtualized, where it should. */

describe('DataView.Timeline chrome (characterisation)', () => {
  const countSlot = (container: HTMLElement, slot: string) =>
    container.querySelectorAll(`[data-slot="data-view-timeline-${slot}"]`)
      .length;

  /** A year-long domain: 7280px of canvas against a 600px pane. */
  const yearProps = {
    range: ['2025-01-01', '2025-12-31'] as [string, string],
    markers: [
      { date: '2025-02-14' },
      { date: '2025-06-30', label: 'Mid' },
      { date: '2025-11-05', label: 'Launch' }
    ]
  };

  it('renders chrome for the whole domain when not virtualized', () => {
    stubPane();
    const { container } = renderTimeline(yearProps);
    expect({
      tickLabels: countSlot(container, 'axis-tick'),
      monthBands: countSlot(container, 'axis-band'),
      markerBadges: countSlot(container, 'axis-marker'),
      markerLines: countSlot(container, 'marker'),
      gridlines: countSlot(container, 'gridline')
    }).toMatchInlineSnapshot(`
      {
        "gridlines": 366,
        "markerBadges": 3,
        "markerLines": 3,
        "monthBands": 12,
        "tickLabels": 183,
      }
    `);
  });

  it('culls chrome to the visible window when virtualized', () => {
    // Was the full domain on every count but gridlines (183 tick labels, 12
    // bands, 3 markers) regardless of how narrow the window onto it was.
    stubPane();
    const { container } = renderTimeline({ ...yearProps, virtualized: true });
    expect({
      tickLabels: countSlot(container, 'axis-tick'),
      monthBands: countSlot(container, 'axis-band'),
      markerBadges: countSlot(container, 'axis-marker'),
      markerLines: countSlot(container, 'marker'),
      gridlines: countSlot(container, 'gridline')
    }).toMatchInlineSnapshot(`
      {
        "gridlines": 46,
        "markerBadges": 1,
        "markerLines": 1,
        "monthBands": 2,
        "tickLabels": 23,
      }
    `);
    // Window [-600, 1200] spans Jan-Mar, so only the February marker is in it.
    expect(screen.queryByText('Launch')).toBeNull();
  });

  it('keeps the band straddling the left edge of the window', async () => {
    // Bands tile the domain, so the one under the viewport's left edge starts
    // before the cull bound. Dropping it would strand the sticky month label
    // that is supposed to ride the left edge while its band spans the view.
    stubPane();
    const { container } = renderTimeline({ ...yearProps, virtualized: true });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    await act(async () => {
      root.scrollLeft = 2000; // mid-April, 240px into the month's band
      fireEvent.scroll(root);
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    const labels = Array.from(
      container.querySelectorAll('[data-slot="data-view-timeline-axis-band"]')
    ).map(band => band.textContent);
    expect(labels[0]).toBe('Mar');
    expect(labels).toContain('Apr');
  });

  it('renders a slot per group section when virtualized', () => {
    stubPane();
    const { container } = renderGrouped({ virtualized: true });
    expect(countSlot(container, 'group-slot')).toMatchInlineSnapshot(`2`);
  });

  it('drops group slots scrolled out of the window', async () => {
    stubPane();
    const { container } = renderGrouped({ virtualized: true });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    await act(async () => {
      root.scrollTop = 450;
      fireEvent.scroll(root);
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    // Eng's section ends at 218, above the window [250, 850]; Design's spans
    // 218-354, inside it. Every group's slot used to stay mounted, however far
    // off-screen the section was.
    expect(countSlot(container, 'group-slot')).toMatchInlineSnapshot(`1`);
    expect(screen.getByText('Design')).toBeInTheDocument();
    expect(screen.queryByText('Eng')).toBeNull();
  });
});

/* ──────────────────────────── virtualization ─────────────────────────────
   `virtualized` culls on both axes. Vertical culling needs a pane height and
   jsdom does no layout, so these stub the scroll container's client box, with
   the deliberate exception of the last test, covering the unmeasured fallback.
   Lane pitch under virtualization is fixed: estimatedRowHeight (66) + laneGap
   (16) = 82, lane 0 starting at 16. */

/**
 * Give the scroll pane a viewport; everything else keeps jsdom's zeroes.
 * jsdom does no layout, so culling has no window without this.
 */
function stubPane({ width = 600, height = 200 } = {}) {
  const paneOnly = (el: HTMLElement, value: number) =>
    el.dataset.slot === 'data-view-timeline' ? value : 0;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return paneOnly(this, width);
    }
  );
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(
    function (this: HTMLElement) {
      return paneOnly(this, height);
    }
  );
}

describe('DataView.Timeline virtualization', () => {
  /** One lane per row, every card at the same x, which isolates vertical culling. */
  const stackedOrders: Order[] = Array.from({ length: 12 }, (_, i) => ({
    id: `r${String(i + 1).padStart(2, '0')}`,
    title: String(i + 1).padStart(2, '0'),
    start: '2025-01-05',
    end: '2025-01-10'
  }));

  const renderedIds = () =>
    Array.from(document.querySelectorAll('[data-testid^="card-r"]')).map(
      card => card.getAttribute('data-testid')?.replace('card-', '') ?? ''
    );

  it('renders only the lanes the vertical window covers', () => {
    stubPane();
    renderTimeline(
      { virtualized: true, lanePacking: 'one-per-row' },
      stackedOrders
    );
    // Overscan is half the 200px pane, floored at 200 → window [-200, 400],
    // covering lanes 0-4 (lane 5's top is 426). Without vertical culling all
    // 12 mount, and 10k rows would mount 10k.
    expect(renderedIds()).toEqual(['r01', 'r02', 'r03', 'r04', 'r05']);
  });

  it('swaps in lower lanes as the pane scrolls down', async () => {
    stubPane();
    const { container } = renderTimeline(
      { virtualized: true, lanePacking: 'one-per-row' },
      stackedOrders
    );
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    await act(async () => {
      root.scrollTop = 500;
      fireEvent.scroll(root);
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    // Window [300, 900] → lanes 3-10. The lanes above scroll out of the top as
    // the ones past the initial cut-off mount.
    expect(renderedIds()).toEqual([
      'r04',
      'r05',
      'r06',
      'r07',
      'r08',
      'r09',
      'r10',
      'r11'
    ]);
  });

  it('culls vertically through group sections too', async () => {
    stubPane();
    const { container } = renderGrouped({ virtualized: true });
    // Eng's two lanes (tops 54, 136) and Design's one (272) all start inside
    // the initial window.
    expect(screen.getByTestId('card-a1')).toBeInTheDocument();
    expect(screen.getByTestId('card-b1')).toBeInTheDocument();

    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    await act(async () => {
      root.scrollTop = 450;
      fireEvent.scroll(root);
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    // Window [250, 850]: Eng's lanes end at 120 and 202, above it; Design's
    // spans 272-338, inside. Bands break the uniform pitch, so this exercises
    // the searched path, not the arithmetic one.
    expect(screen.queryByTestId('card-a1')).toBeNull();
    expect(screen.queryByTestId('card-a2')).toBeNull();
    expect(screen.getByTestId('card-b1')).toBeInTheDocument();
  });

  it('keeps a card whose span reaches the window from off-screen left', async () => {
    stubPane();
    const { container } = renderTimeline(
      { virtualized: true, range: ['2025-01-01', '2025-12-31'] },
      [
        // Both start at x = 2000, left of the window below; only the first is
        // wide enough to reach into it.
        { id: 'wide', title: 'Wide', start: '2025-04-11', end: '2025-05-11' },
        {
          id: 'narrow',
          title: 'Narrow',
          start: '2025-04-11',
          end: '2025-04-12'
        }
      ]
    );
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    await act(async () => {
      root.scrollLeft = 2400;
      fireEvent.scroll(root);
      await new Promise(resolve => setTimeout(resolve, 30));
    });
    // Window [2100, 3300]. Culling searches by x, which is ordered, while
    // width isn't, so each lane widens its left bound by its own widest card
    // and then re-checks the right edge exactly.
    expect(screen.getByTestId('card-wide')).toBeInTheDocument(); // 2000 → 2600
    expect(screen.queryByTestId('card-narrow')).toBeNull(); // 2000 → 2020
  });

  it('skips vertical culling when the pane reports no height', () => {
    // No stub: jsdom leaves clientHeight 0, as does SSR. A zero height would
    // otherwise cull to a sliver of lanes, and horizontal culling carries on.
    renderTimeline(
      { virtualized: true, lanePacking: 'one-per-row' },
      stackedOrders
    );
    expect(renderedIds()).toHaveLength(12);
  });
});

/* ───────────────────────────── ordering contract ─────────────────────────
   Sort can't move a card horizontally (x is locked to time), so it only shows
   up where vertical order is free: `lanePacking="one-per-row"`. `auto` packing
   stays purely chronological, and these two tests are the regression guard. */

describe('DataView.Timeline ordering', () => {
  const laneOf = (id: string) =>
    screen.getByTestId(`card-${id}`).dataset.lane as string;
  const topOf = (id: string) =>
    screen.getByTestId(`card-${id}`).parentElement!.style.top;

  it('follows the active sort with lanePacking="one-per-row"', () => {
    // Titles Alpha (o1), Beta (o2), Gamma (o3) → descending puts Gamma first.
    const { unmount } = renderTimeline({ lanePacking: 'one-per-row' }, orders, {
      sort: { name: 'title', order: 'desc' }
    });
    expect([laneOf('o3'), laneOf('o2'), laneOf('o1')]).toEqual(['0', '1', '2']);
    unmount();

    renderTimeline({ lanePacking: 'one-per-row' }, orders, {
      sort: { name: 'title', order: 'asc' }
    });
    expect([laneOf('o1'), laneOf('o2'), laneOf('o3')]).toEqual(['0', '1', '2']);
  });

  it('leaves the packed layout untouched when the sort changes', () => {
    const { unmount } = renderTimeline(undefined, orders, {
      sort: { name: 'title', order: 'asc' }
    });
    const ascending = ['o1', 'o2', 'o3'].map(id => [laneOf(id), topOf(id)]);
    unmount();

    renderTimeline(undefined, orders, {
      sort: { name: 'title', order: 'desc' }
    });
    const descending = ['o1', 'o2', 'o3'].map(id => [laneOf(id), topOf(id)]);
    expect(descending).toEqual(ascending);
  });
});

/* ────────────────────────── grouping (swim lanes) ───────────────────────
   Grouped geometry over the same Jan 2025 domain. Cards are unmeasured in
   jsdom, so every lane is estimatedRowHeight (66) tall with laneGap 16 and a
   34px band (List's group-header box) per section:

     Eng     band  0 →  34 | lane 0 top  50 | lane 1 top 132 | section ends 214
     Design  band 214 → 248 | lane 0 top 264                 | canvas ends 346 */

const groupedFields: DataViewField<Order>[] = [
  { accessorKey: 'title', label: 'Title', sortable: true },
  { accessorKey: 'team', label: 'Team', groupable: true, showGroupCount: true }
];

const groupedOrders: Order[] = [
  // Eng: a1 [80..180] and a2 [100..180] overlap → two lanes.
  {
    id: 'a1',
    title: 'A1',
    team: 'Eng',
    start: '2025-01-05',
    end: '2025-01-10'
  },
  {
    id: 'a2',
    title: 'A2',
    team: 'Eng',
    start: '2025-01-06',
    end: '2025-01-09'
  },
  // Design: b1 sits at the same x as a1 but packs in its own section → lane 0.
  {
    id: 'b1',
    title: 'B1',
    team: 'Design',
    start: '2025-01-05',
    end: '2025-01-10'
  }
];

function renderGrouped(
  props: Partial<DataViewTimelineProps<Order>> = {},
  data: Order[] = groupedOrders
) {
  return renderTimeline(
    { classNames: { groupHeader: 'band' }, ...props },
    data,
    {
      fields: groupedFields,
      query: { group_by: ['team'] }
    }
  );
}

const bands = (container: HTMLElement) =>
  Array.from(container.getElementsByClassName('band'));

describe('DataView.Timeline grouping', () => {
  it('renders one band per group, in row-model order, with label and count', () => {
    const { container } = renderGrouped();
    // First-occurrence order from `groupData`, the same order List renders.
    expect(bands(container).map(band => band.textContent)).toEqual([
      'Eng2',
      'Design1'
    ]);
  });

  it('omits the count badge when the field does not opt in', () => {
    const { container } = renderTimeline(
      { classNames: { groupHeader: 'band' } },
      groupedOrders,
      {
        fields: [
          { accessorKey: 'title', label: 'Title', sortable: true },
          { accessorKey: 'team', label: 'Team', groupable: true }
        ],
        query: { group_by: ['team'] }
      }
    );
    expect(bands(container).map(band => band.textContent)).toEqual([
      'Eng',
      'Design'
    ]);
  });

  it('packs each section independently and stacks sections vertically', () => {
    renderGrouped();
    // Lane indices reported to renderCard are section-relative.
    expect(screen.getByTestId('card-a1').dataset.lane).toBe('0');
    expect(screen.getByTestId('card-a2').dataset.lane).toBe('1');
    expect(screen.getByTestId('card-b1').dataset.lane).toBe('0');
    // …but the tops are global: Design's lane 0 sits below Eng's lanes.
    expect(screen.getByTestId('card-a1').parentElement!.style.top).toBe('50px');
    expect(screen.getByTestId('card-a2').parentElement!.style.top).toBe(
      '132px'
    );
    expect(screen.getByTestId('card-b1').parentElement!.style.top).toBe(
      '264px'
    );
  });

  it('gives each band a slot spanning its whole section, contiguously', () => {
    const { container } = renderGrouped();
    // Contiguous slots are what makes a pinned band get pushed out by the
    // next one exactly as that section arrives (CSS sticky, no JS).
    const slots = Array.from(
      container.querySelectorAll<HTMLElement>('[class*="timelineGroupSlot"]')
    ).map(slot => [slot.style.top, slot.style.height]);
    expect(slots).toEqual([
      ['0px', '214px'],
      ['214px', '132px']
    ]);
    const canvas = container.querySelector('[role="list"]') as HTMLElement;
    expect(canvas.style.height).toBe('346px');
  });

  it('keeps a card in its own section when it starts under another group', () => {
    renderGrouped();
    // Same x as a1 (80px), which proves packing never leaks across sections.
    expect(screen.getByTestId('card-b1').parentElement!.style.left).toBe(
      '80px'
    );
    expect(screen.getByTestId('card-a1').parentElement!.style.left).toBe(
      '80px'
    );
  });

  it('hides the bands but keeps the sections with hideGroupHeaders', () => {
    const { container } = renderGrouped({ hideGroupHeaders: true });
    expect(bands(container)).toHaveLength(0);
    expect(container.querySelector('[class*="timelineGroupSlot"]')).toBeNull();
    // Rows stay grouped (List semantics): the 34px bands are gone, so every
    // section shifts up, but Design's lane still starts after Eng's two.
    expect(screen.getByTestId('card-a1').parentElement!.style.top).toBe('16px');
    expect(screen.getByTestId('card-a2').parentElement!.style.top).toBe('98px');
    expect(screen.getByTestId('card-b1').parentElement!.style.top).toBe(
      '196px'
    );
  });

  it('drops a group whose cards are all outside the domain', () => {
    const { container } = renderGrouped({}, [
      ...groupedOrders,
      // Entirely past the range end → the whole Ops section disappears.
      {
        id: 'c1',
        title: 'C1',
        team: 'Ops',
        start: '2025-03-01',
        end: '2025-03-05'
      }
    ]);
    expect(bands(container).map(band => band.textContent)).toEqual([
      'Eng2',
      'Design1'
    ]);
    expect(screen.queryByTestId('card-c1')).toBeNull();
  });

  it('counts the whole group in the badge even when cards are culled', () => {
    const { container } = renderGrouped({}, [
      ...groupedOrders,
      // A third Eng row outside the range: culled from the canvas, but the
      // badge still reports `GroupedData.count`, the same as List.
      {
        id: 'a3',
        title: 'A3',
        team: 'Eng',
        start: '2025-03-01',
        end: '2025-03-05'
      }
    ]);
    expect(bands(container)[0].textContent).toBe('Eng3');
    expect(screen.queryByTestId('card-a3')).toBeNull();
    expect(screen.getByTestId('card-a1')).toBeInTheDocument();
  });

  it('renders no band layer when grouping is off', () => {
    const { container } = renderTimeline({
      classNames: { groupHeader: 'band' }
    });
    expect(bands(container)).toHaveLength(0);
    expect(container.querySelector('[class*="timelineGroupLayer"]')).toBeNull();
    // Degenerate single-section geometry is the ungrouped layout, unchanged.
    expect(screen.getByTestId('card-o1').parentElement!.style.top).toBe('16px');
  });

  it('applies one-per-row packing within each section', () => {
    renderGrouped({ lanePacking: 'one-per-row' });
    expect(screen.getByTestId('card-a1').dataset.lane).toBe('0');
    expect(screen.getByTestId('card-a2').dataset.lane).toBe('1');
    // Design's single row restarts at lane 0 rather than continuing to 2.
    expect(screen.getByTestId('card-b1').dataset.lane).toBe('0');
  });

  it('drops a whole section when its rows are filtered out', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DataView<Order>
        data={groupedOrders}
        fields={[
          { accessorKey: 'title', label: 'Title', sortable: true },
          {
            accessorKey: 'team',
            label: 'Team',
            groupable: true,
            showGroupCount: true,
            filterable: true,
            filterType: 'select'
          }
        ]}
        mode='client'
        defaultSort={{ name: 'title', order: 'asc' }}
        defaultQuery={{ group_by: ['team'] }}
        getRowId={(row: Order) => row.id}
      >
        <ApplyFilterButton
          filters={[
            { name: 'team', operator: 'eq', value: 'Design', _type: 'select' }
          ]}
        />
        <DataView.Timeline<Order>
          startField='start'
          endField='end'
          range={['2025-01-01', '2025-01-31']}
          scale='day'
          unitWidth={20}
          today={false}
          defaultScrollTo='start'
          classNames={{ groupHeader: 'band' }}
          renderCard={row => (
            <div data-testid={`card-${row.original.id}`}>
              {row.original.title}
            </div>
          )}
        />
      </DataView>
    );
    expect(bands(container)).toHaveLength(2);
    await user.click(screen.getByTestId('apply-filter'));
    // Only the matching group survives, and it moves to the top of the canvas.
    expect(bands(container).map(band => band.textContent)).toEqual(['Design1']);
    expect(screen.queryByTestId('card-a1')).toBeNull();
    expect(screen.getByTestId('card-b1').parentElement!.style.top).toBe('50px');
  });
});

/* ─────────────────────── actionsRef (imperative handle) ─────────────────
   Domain: explicit range Jan 1 → Jan 31 2025, day scale, 20px/unit.
   t0 = Jan 1, t1 = Feb 1, totalWidth = 620px. jsdom clientWidth is 0, so
   'center' collapses to the target's own x, while 'start'/'end' offset by
   the 24px edge inset (clamped at the domain edges). */

describe('DataView.Timeline actionsRef', () => {
  const makeActionsRef = () => ({ current: null as TimelineActions | null });

  it('scrolls to a date, aligned to the viewport edge requested', () => {
    const actionsRef = makeActionsRef();
    const { container } = renderTimeline({ actionsRef });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    expect(actionsRef.current).not.toBeNull();
    // Jan 11 = 10 days after Jan 1 → 10 × 20px, minus the 24px edge inset.
    actionsRef.current!.scrollTo('2025-01-11', {
      align: 'start',
      behavior: 'auto'
    });
    expect(root.scrollLeft).toBe(176);
  });

  it("resolves 'start' and 'end' to the domain edges", () => {
    const actionsRef = makeActionsRef();
    const { container } = renderTimeline({ actionsRef });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    actionsRef.current!.scrollTo('end', { behavior: 'auto' });
    expect(root.scrollLeft).toBe(620);
    actionsRef.current!.scrollTo('start', { behavior: 'auto' });
    expect(root.scrollLeft).toBe(0);
  });

  it('clamps out-of-domain dates to the nearest domain edge', () => {
    const actionsRef = makeActionsRef();
    const { container } = renderTimeline({ actionsRef });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    // Clamped to t1 (x 620), then the 24px edge inset applies.
    actionsRef.current!.scrollTo('2030-06-01', {
      align: 'start',
      behavior: 'auto'
    });
    expect(root.scrollLeft).toBe(596);
    // Clamped to t0 (x 0), so the inset yields to the scroll floor.
    actionsRef.current!.scrollTo('1999-01-01', {
      align: 'start',
      behavior: 'auto'
    });
    expect(root.scrollLeft).toBe(0);
  });

  it('defaults to smooth behavior via Element.scrollTo when available', () => {
    const actionsRef = makeActionsRef();
    const { container } = renderTimeline({ actionsRef });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    const scrollToSpy = vi.fn();
    // biome-ignore lint/suspicious/noExplicitAny: jsdom lacks Element.scrollTo
    (root as any).scrollTo = scrollToSpy;
    actionsRef.current!.scrollTo('2025-01-11', { align: 'start' });
    expect(scrollToSpy).toHaveBeenCalledWith({ left: 176, behavior: 'smooth' });
  });

  it('warns and no-ops on an invalid date', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    const actionsRef = makeActionsRef();
    const { container } = renderTimeline({ actionsRef });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    actionsRef.current!.scrollTo('not-a-date', { behavior: 'auto' });
    expect(root.scrollLeft).toBe(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('invalid date'));
  });

  it('reports the visible time window from the live scroll position', () => {
    const actionsRef = makeActionsRef();
    const { container } = renderTimeline({ actionsRef });
    const root = getSlot(container, 'data-view-timeline') as HTMLElement;
    root.scrollLeft = 200;
    const range = actionsRef.current!.getVisibleRange();
    expect(range).not.toBeNull();
    const [from, to] = range!;
    expect(from.getTime()).toBe(new Date(2025, 0, 11).getTime());
    // 0-wide jsdom viewport → both edges coincide.
    expect(to.getTime()).toBe(new Date(2025, 0, 11).getTime());
  });

  it('no-ops with a dev warning while hidden, and getVisibleRange is null', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    const actionsRef = makeActionsRef();
    renderTimeline({ actionsRef }, []); // no data + not loading → renders null
    expect(actionsRef.current).not.toBeNull();
    actionsRef.current!.scrollTo('today');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('not rendered'));
    expect(actionsRef.current!.getVisibleRange()).toBeNull();
  });
});

/* ─────────────────────── lanePacking="one-per-sort-value" ─────────────────────── */

/**
 * Lanes come from the field the view is *sorted* by: rows sharing a value share
 * a lane, and a value only claims a sub-lane where two of its own cards overlap
 * in time. The sort orders the lanes too, so the Ordering control moves them.
 * Rows with no usable value lane last.
 */
describe('DataView.Timeline sort-value lanes', () => {
  // Jan 5 → 80px, Jan 6 → 100px (overlaps Jan 5's span), Jan 12 → 220px (clear).
  // `rank` is the numeric ranking of `priority`, for sorts that need High before
  // Medium before Low, which alphabetically is impossible.
  const tasks: Order[] = [
    {
      id: 't1',
      title: 'A',
      priority: 'Low',
      rank: 3,
      start: '2025-01-05',
      end: '2025-01-10'
    },
    {
      id: 't2',
      title: 'B',
      priority: 'High',
      rank: 1,
      start: '2025-01-05',
      end: '2025-01-10'
    },
    {
      id: 't3',
      title: 'C',
      priority: 'High',
      rank: 1,
      start: '2025-01-12',
      end: '2025-01-15'
    },
    {
      id: 't4',
      title: 'D',
      priority: 'Medium',
      rank: 2,
      start: '2025-01-05',
      end: '2025-01-10'
    }
  ];

  const sortableFields: DataViewField<Order>[] = [
    { accessorKey: 'title', label: 'Title', sortable: true },
    { accessorKey: 'priority', label: 'Priority', sortable: true },
    { accessorKey: 'rank', label: 'Rank', sortable: true }
  ];

  const laneOf = (id: string) =>
    screen.getByTestId(`card-${id}`).dataset.lane as string;

  const renderSortValueLanes = (
    props: Partial<DataViewTimelineProps<Order>> = {},
    data: Order[] = tasks,
    root: {
      sort?: { name: string; order: 'asc' | 'desc' };
      fields?: DataViewField<Order>[];
      query?: DataViewQuery;
    } = {}
  ) =>
    renderTimeline({ lanePacking: 'one-per-sort-value', ...props }, data, {
      fields: root.fields ?? sortableFields,
      sort: root.sort ?? { name: 'priority', order: 'asc' },
      query: root.query
    });

  it('lanes by the sorted-by field, one lane per value', () => {
    renderSortValueLanes();
    // priority asc → High, Low, Medium (text order).
    expect(laneOf('t2')).toBe('0');
    expect(laneOf('t3')).toBe('0'); // same value as t2, no time overlap
    expect(laneOf('t1')).toBe('1');
    expect(laneOf('t4')).toBe('2');
  });

  it('reorders lanes when the sort direction flips', () => {
    renderSortValueLanes(undefined, tasks, {
      sort: { name: 'priority', order: 'desc' }
    });
    expect(laneOf('t4')).toBe('0');
    expect(laneOf('t1')).toBe('1');
    expect(laneOf('t2')).toBe('2');
  });

  it("lanes by a rank field for orders text sorting can't produce", () => {
    renderSortValueLanes(undefined, tasks, {
      sort: { name: 'rank', order: 'asc' }
    });
    // rank asc → High(1), Medium(2), Low(3).
    expect(laneOf('t2')).toBe('0');
    expect(laneOf('t3')).toBe('0');
    expect(laneOf('t4')).toBe('1');
    expect(laneOf('t1')).toBe('2');
  });

  it('relanes when the sort field changes', () => {
    // Sorting by title instead lanes by title, where every value is distinct, so one
    // lane per row, in title order.
    renderSortValueLanes(undefined, tasks, {
      sort: { name: 'title', order: 'asc' }
    });
    expect(['t1', 't2', 't3', 't4'].map(laneOf)).toEqual(['0', '1', '2', '3']);
  });

  it('adds a sub-lane only where one value overlaps itself', () => {
    renderSortValueLanes(undefined, [
      ...tasks,
      // Overlaps t2 [80..180] and shares its value → High takes a second lane.
      {
        id: 't5',
        title: 'E',
        priority: 'High',
        rank: 1,
        start: '2025-01-06',
        end: '2025-01-09'
      }
    ]);
    expect(laneOf('t2')).toBe('0');
    expect(laneOf('t5')).toBe('1');
    // Low sits below every lane High claimed.
    expect(laneOf('t1')).toBe('2');
  });

  it('lanes rows with no value last, whatever the sort puts first', () => {
    renderSortValueLanes(undefined, [
      {
        id: 'n1',
        title: 'N1',
        priority: null,
        rank: 0,
        start: '2025-01-05',
        end: '2025-01-10'
      },
      {
        id: 'n2',
        title: 'N2',
        rank: 0,
        start: '2025-01-12',
        end: '2025-01-15'
      },
      {
        id: 'n3',
        title: 'N3',
        priority: '',
        rank: 0,
        start: '2025-01-20',
        end: '2025-01-25'
      },
      ...tasks
    ]);
    expect(laneOf('t2')).toBe('0');
    expect(laneOf('t1')).toBe('1');
    expect(laneOf('t4')).toBe('2');
    // null, undefined and '' share the one trailing lane.
    expect(laneOf('n1')).toBe('3');
    expect(laneOf('n2')).toBe('3');
    expect(laneOf('n3')).toBe('3');
  });

  it('lanes non-primitive values last, with a dev warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    renderSortValueLanes(undefined, [
      {
        id: 'obj',
        title: 'Obj',
        priority: { id: 'High' },
        rank: 1,
        start: '2025-01-05',
        end: '2025-01-10'
      },
      {
        id: 'ok',
        title: 'Ok',
        priority: 'High',
        rank: 1,
        start: '2025-01-12',
        end: '2025-01-15'
      }
    ]);
    expect(laneOf('ok')).toBe('0');
    expect(laneOf('obj')).toBe('1');
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('non-primitive "priority" value')
    );
  });

  it('keys numeric values by their string form', () => {
    renderSortValueLanes(
      undefined,
      [
        {
          id: 'p1',
          title: 'P1',
          priority: 'x',
          rank: 1,
          start: '2025-01-05',
          end: '2025-01-10'
        },
        {
          id: 'p2',
          title: 'P2',
          priority: 'x',
          rank: 2,
          start: '2025-01-05',
          end: '2025-01-10'
        },
        {
          id: 'p3',
          title: 'P3',
          priority: 'x',
          rank: 1,
          start: '2025-01-12',
          end: '2025-01-15'
        }
      ],
      { sort: { name: 'rank', order: 'asc' } }
    );
    expect(laneOf('p1')).toBe('0');
    expect(laneOf('p3')).toBe('0');
    expect(laneOf('p2')).toBe('1');
  });

  it('stacks lanes at the fixed pitch like any other packing', () => {
    renderSortValueLanes(undefined, tasks, {
      sort: { name: 'rank', order: 'asc' }
    });
    // lane 0 at laneGap 16, lane 1 at 16 + 66 + 16, lane 2 at 16 + 2 × 82.
    expect(screen.getByTestId('card-t2').parentElement!.style.top).toBe('16px');
    expect(screen.getByTestId('card-t4').parentElement!.style.top).toBe('98px');
    expect(screen.getByTestId('card-t1').parentElement!.style.top).toBe(
      '180px'
    );
  });

  it('lanes per group section when group_by is active', () => {
    const grouped: Order[] = [
      {
        id: 'e1',
        title: 'E1',
        team: 'Eng',
        priority: 'High',
        rank: 1,
        start: '2025-01-05',
        end: '2025-01-10'
      },
      {
        id: 'e2',
        title: 'E2',
        team: 'Eng',
        priority: 'Low',
        rank: 3,
        start: '2025-01-12',
        end: '2025-01-15'
      },
      {
        id: 'd1',
        title: 'D1',
        team: 'Design',
        priority: 'Low',
        rank: 3,
        start: '2025-01-05',
        end: '2025-01-10'
      }
    ];
    renderSortValueLanes(undefined, grouped, {
      fields: [
        ...sortableFields,
        { accessorKey: 'team', label: 'Team', groupable: true }
      ],
      query: { group_by: ['team'] }
    });
    // Section-relative lanes: Design's only value starts back at lane 0, and a
    // value never spans sections.
    expect(laneOf('e1')).toBe('0');
    expect(laneOf('e2')).toBe('1');
    expect(laneOf('d1')).toBe('0');
  });

  it('degenerates to time packing when grouped by the sorted field', () => {
    const grouped: Order[] = [
      {
        id: 'h1',
        title: 'H1',
        priority: 'High',
        rank: 1,
        start: '2025-01-05',
        end: '2025-01-10'
      },
      {
        id: 'h2',
        title: 'H2',
        priority: 'High',
        rank: 1,
        start: '2025-01-12',
        end: '2025-01-15'
      },
      {
        id: 'l1',
        title: 'L1',
        priority: 'Low',
        rank: 3,
        start: '2025-01-05',
        end: '2025-01-10'
      }
    ];
    renderSortValueLanes(undefined, grouped, {
      fields: [
        { accessorKey: 'title', label: 'Title', sortable: true },
        {
          accessorKey: 'priority',
          label: 'Priority',
          sortable: true,
          groupable: true
        },
        { accessorKey: 'rank', label: 'Rank', sortable: true }
      ],
      query: { group_by: ['priority'] }
    });
    // Each section already holds one value → one lane per section.
    expect(laneOf('h1')).toBe('0');
    expect(laneOf('h2')).toBe('0');
    expect(laneOf('l1')).toBe('0');
  });

  it('lanes by a dotted accessorKey the way the sort reads it', () => {
    // TanStack treats a dotted key as a path, so the lane value has to come
    // through the row, since `original['meta.rank']` would be undefined for every
    // row and pile them all onto the no-value lane.
    renderSortValueLanes(
      undefined,
      [
        {
          id: 'd1',
          title: 'D1',
          meta: { rank: 3 },
          start: '2025-01-05',
          end: '2025-01-10'
        },
        {
          id: 'd2',
          title: 'D2',
          meta: { rank: 1 },
          start: '2025-01-05',
          end: '2025-01-10'
        },
        {
          id: 'd3',
          title: 'D3',
          meta: { rank: 2 },
          start: '2025-01-05',
          end: '2025-01-10'
        }
      ],
      {
        fields: [
          { accessorKey: 'title', label: 'Title', sortable: true },
          { accessorKey: 'meta.rank', label: 'Rank', sortable: true }
        ],
        sort: { name: 'meta.rank', order: 'asc' }
      }
    );
    expect(laneOf('d2')).toBe('0');
    expect(laneOf('d3')).toBe('1');
    expect(laneOf('d1')).toBe('2');
  });

  it('warns when the sort key matches no field', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(vi.fn());
    renderSortValueLanes(undefined, tasks, {
      sort: { name: 'nope', order: 'asc' }
    });
    // Nothing to read → one bucket for every row, which then sub-lanes on time
    // overlap alone (t1/t2/t4 all start Jan 5; t3 is clear of them). Visually
    // indistinguishable from `auto`, hence the warning.
    expect(['t1', 't2', 't4'].map(laneOf)).toEqual(['0', '1', '2']);
    expect(laneOf('t3')).toBe('0');
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('which matches no field')
    );
  });

  it('culls sort-value lanes when virtualized', () => {
    stubPane();
    const many: Order[] = Array.from({ length: 12 }, (_, i) => ({
      id: `v${String(i + 1).padStart(2, '0')}`,
      title: String(i + 1).padStart(2, '0'),
      priority: `p${String(i + 1).padStart(2, '0')}`,
      start: '2025-01-05',
      end: '2025-01-10'
    }));
    renderSortValueLanes({ virtualized: true }, many);
    // One lane per value at the fixed 82px pitch; the 200px pane plus overscan
    // reaches lane 4 (top 344px) and stops before lane 5 (426px).
    const rendered = Array.from(
      document.querySelectorAll('[data-testid^="card-v"]')
    ).map(card => (card as HTMLElement).dataset.testid);
    expect(rendered).toEqual([
      'card-v01',
      'card-v02',
      'card-v03',
      'card-v04',
      'card-v05'
    ]);
  });
});

describe('DataView.Timeline theme scaling', () => {
  const scaledOrders: Order[] = [
    ...orders,
    // 3 days: exactly minCardWidth at scaling 1.
    { id: 'o4', title: 'Delta', start: '2025-01-20', end: '2025-01-23' },
    // A quarter day: below the min render width.
    {
      id: 'o5',
      title: 'Echo',
      start: '2025-01-26T00:00:00',
      end: '2025-01-26T06:00:00'
    }
  ];

  function renderScaled(
    scaling: '1' | '1.05' | '1.1',
    props: Partial<DataViewTimelineProps<Order>> = {},
    data: Order[] = scaledOrders
  ) {
    return render(
      <Theme defaultValue={{ scaling }}>
        <DataView<Order>
          data={data}
          fields={fields}
          mode='client'
          defaultSort={{ name: 'title', order: 'asc' }}
          getRowId={(row: Order) => row.id}
        >
          <DataView.Timeline<Order>
            startField='start'
            endField='end'
            range={['2025-01-01', '2025-01-31']}
            today={false}
            defaultScrollTo='start'
            renderCard={(row, context) => (
              <div
                data-testid={`card-${row.original.id}`}
                data-collapsed={String(context.collapsed)}
                data-lane={context.laneIndex}
              />
            )}
            {...props}
          />
        </DataView>
      </Theme>
    );
  }

  const lefts = (container: HTMLElement, slot: string) =>
    Array.from(
      container.querySelectorAll<HTMLElement>(`[data-slot="${slot}"]`)
    ).map(el => Number.parseFloat(el.style.left));

  const labels = (container: HTMLElement) =>
    Array.from(
      container.querySelectorAll('[data-slot="data-view-timeline-axis-tick"]')
    ).map(el => el.textContent);

  const cardState = () =>
    scaledOrders.map(({ id }) => {
      const card = screen.getByTestId(`card-${id}`);
      return [card.dataset.collapsed, card.dataset.lane];
    });

  const renderWidth = (id: string) =>
    Number.parseFloat(
      screen.getByTestId(`card-${id}`).parentElement!.style.width
    );

  it('scales the default axis and keeps cards on the same grid', () => {
    const base = renderScaled('1');
    const baseTicks = lefts(base.container, 'data-view-timeline-axis-tick');
    const baseGrid = lefts(base.container, 'data-view-timeline-gridline');
    const baseLabels = labels(base.container);
    const baseCards = cardState();
    expect(renderWidth('o5')).toBe(24);
    base.unmount();

    const scaled = renderScaled('1.1');
    const ticks = lefts(scaled.container, 'data-view-timeline-axis-tick');
    const grid = lefts(scaled.container, 'data-view-timeline-gridline');
    expect(baseGrid.length).toBeGreaterThan(0);
    expect(ticks).toHaveLength(baseTicks.length);
    expect(grid).toHaveLength(baseGrid.length);
    ticks.forEach((x, i) => expect(x).toBeCloseTo(baseTicks[i] * 1.1));
    grid.forEach((x, i) => expect(x).toBeCloseTo(baseGrid[i] * 1.1));
    expect(labels(scaled.container)).toEqual(baseLabels);
    expect(cardState()).toEqual(baseCards);
    expect(screen.getByTestId('card-o4').dataset.collapsed).toBe('false');
    expect(renderWidth('o5')).toBeCloseTo(24 * 1.1);
  });

  it('uses an explicit unitWidth as passed and scales the label floor', () => {
    const base = renderScaled('1', { unitWidth: 14 });
    expect(
      lefts(base.container, 'data-view-timeline-gridline').slice(0, 3)
    ).toEqual([0, 14, 28]);
    // 28px floor over 14px units → every 2nd label.
    expect(lefts(base.container, 'data-view-timeline-axis-tick')[1]).toBe(28);
    base.unmount();

    const scaled = renderScaled('1.1', { unitWidth: 14 });
    expect(
      lefts(scaled.container, 'data-view-timeline-gridline').slice(0, 3)
    ).toEqual([0, 14, 28]);
    // 30.8px floor over 14px units → every 3rd label.
    expect(lefts(scaled.container, 'data-view-timeline-axis-tick')[1]).toBe(42);
  });

  it('labels every tick when unitWidth equals the scaled label floor', () => {
    const { container } = renderScaled('1.05', { unitWidth: 29.4 });
    expect(labels(container)).toHaveLength(32);
  });

  it('scales the gap between cards sharing a lane', () => {
    // At scaling 1, b starts 7.5px after a ends, under the 8px card gap.
    const nearlyTouching: Order[] = [
      {
        id: 'a',
        title: 'A',
        start: '2025-01-05T00:00:00',
        end: '2025-01-10T00:00:00'
      },
      {
        id: 'b',
        title: 'B',
        start: '2025-01-10T09:00:00',
        end: '2025-01-15T00:00:00'
      }
    ];
    const lanes = () =>
      ['a', 'b'].map(id => screen.getByTestId(`card-${id}`).dataset.lane);
    const base = renderScaled('1', {}, nearlyTouching);
    expect(lanes()).toEqual(['0', '1']);
    base.unmount();
    renderScaled('1.1', {}, nearlyTouching);
    expect(lanes()).toEqual(['0', '1']);
  });

  it('scales the edge inset of an edge-aligned scrollTo', () => {
    const actionsRef = { current: null as TimelineActions | null };
    const { container } = renderScaled('1.1', { actionsRef });
    const root = container.querySelector<HTMLElement>(
      '[data-slot="data-view-timeline"]'
    )!;
    actionsRef.current!.scrollTo('2025-01-20', {
      align: 'start',
      behavior: 'auto'
    });
    // Jan 20 = 19 days × 22px, minus the 24px inset × 1.1.
    expect(root.scrollLeft).toBeCloseTo(19 * 22 - 24 * 1.1);
  });

  it('scales the group header height with the theme', () => {
    const groupHeaderHeight = (scaling: '1' | '1.1') => {
      const { container, unmount } = render(
        <Theme defaultValue={{ scaling }}>
          <DataView<Order>
            data={groupedOrders}
            fields={groupedFields}
            mode='client'
            defaultSort={{ name: 'title', order: 'asc' }}
            defaultQuery={{ group_by: ['team'] }}
            getRowId={(row: Order) => row.id}
          >
            <DataView.Timeline<Order>
              startField='start'
              endField='end'
              range={['2025-01-01', '2025-01-31']}
              today={false}
              renderCard={row => <div>{row.original.title}</div>}
            />
          </DataView>
        </Theme>
      );
      const header = container.querySelector<HTMLElement>(
        '[data-slot="data-view-timeline-group-header"]'
      );
      const height = Number.parseFloat(header?.style.height ?? '');
      unmount();
      return height;
    };
    expect(groupHeaderHeight('1')).toBe(34);
    expect(groupHeaderHeight('1.1')).toBeCloseTo(37.4);
  });

  it('picks up scaling when a renderer mounts after a view switch', () => {
    const views = [
      { value: 'list', label: 'List' },
      { value: 'timeline', label: 'Timeline' }
    ];
    const renderViews = (view: string) => (
      <Theme defaultValue={{ scaling: '1.1' }}>
        <DataView<Order>
          data={orders}
          fields={fields}
          mode='client'
          defaultSort={{ name: 'title', order: 'asc' }}
          getRowId={(row: Order) => row.id}
          views={views}
          view={view}
          loading
          loadingRowCount={1}
        >
          <DataView.List<Order>
            name='list'
            variant='list'
            columns={[{ accessorKey: 'title' }]}
          />
          <DataView.Timeline<Order>
            name='timeline'
            startField='start'
            endField='end'
            range={['2025-01-01', '2025-01-31']}
            today={false}
            defaultScrollTo='start'
            renderCard={row => <div data-testid={`card-${row.original.id}`} />}
          />
        </DataView>
      </Theme>
    );

    const { container, rerender } = render(renderViews('timeline'));
    rerender(renderViews('list'));
    const loaderRow = container.querySelector<HTMLElement>(
      '[data-slot="data-view-list-loader-row"]'
    );
    expect(Number.parseFloat(loaderRow!.style.minHeight)).toBeCloseTo(56 * 1.1);

    rerender(renderViews('timeline'));
    // Jan 5 at 22px per day, and lane 0 sits one scaled lane gap down.
    const wrapper = screen.getByTestId('card-o1').parentElement!;
    expect(Number.parseFloat(wrapper.style.left)).toBeCloseTo(4 * 22);
    expect(Number.parseFloat(wrapper.style.top)).toBeCloseTo(16 * 1.1);
  });
});
