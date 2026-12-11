import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, StrictMode, useState } from 'react';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';
import type { FilterOperations } from '~/shared/filter-operations';
import { getAllSlots, getSlot } from '~/test-utils/data-slots';
import type { FilterOperatorTypes } from '~/types/filters';
// biome-ignore lint/suspicious/noShadowRestrictedNames: legitimate export name
import { DataView } from '../data-view';
import styles from '../data-view.module.css';
import type {
  DataViewField,
  DataViewListColumn,
  DataViewQuery,
  ViewSpec
} from '../data-view.types';
import { useDataView as useDataViewForTest } from '../hooks/useDataView';

// Drivable IntersectionObserver mock. Tests grab the most recent observer
// instance via `getLastObserver()` and call its `trigger` to simulate the
// sentinel entering the viewport.
type IOInstance = {
  observe: (el: Element) => void;
  unobserve: (el: Element) => void;
  disconnect: () => void;
  trigger: (isIntersecting: boolean) => void;
  observed: Element[];
};

let ioInstances: IOInstance[] = [];

beforeAll(() => {
  global.IntersectionObserver = vi.fn().mockImplementation(function (
    this: IOInstance,
    cb: IntersectionObserverCallback
  ) {
    const observed: Element[] = [];
    this.observed = observed;
    this.observe = (el: Element) => {
      observed.push(el);
    };
    this.unobserve = (el: Element) => {
      const i = observed.indexOf(el);
      if (i >= 0) observed.splice(i, 1);
    };
    this.disconnect = () => {
      observed.length = 0;
    };
    this.trigger = (isIntersecting: boolean) => {
      const entries = observed.map(
        el =>
          ({
            isIntersecting,
            target: el
          }) as unknown as IntersectionObserverEntry
      );
      cb(entries, this as unknown as IntersectionObserver);
    };
    ioInstances.push(this);
  }) as unknown as typeof IntersectionObserver;
});

afterEach(() => {
  ioInstances = [];
});

function getLastObserver(): IOInstance | undefined {
  return ioInstances[ioInstances.length - 1];
}

interface TestData {
  id: number;
  name: string;
  email: string;
  status: 'active' | 'inactive';
}

const mockData: TestData[] = [
  { id: 1, name: 'John Doe', email: 'john@example.com', status: 'active' },
  { id: 2, name: 'Jane Smith', email: 'jane@example.com', status: 'inactive' },
  { id: 3, name: 'Bob Johnson', email: 'bob@example.com', status: 'active' }
];

const mockFields: DataViewField<TestData>[] = [
  {
    accessorKey: 'name',
    label: 'Name',
    sortable: true,
    filterable: true,
    filterType: 'string',
    hideable: true
  },
  {
    accessorKey: 'email',
    label: 'Email',
    sortable: true,
    filterable: true,
    filterType: 'string',
    hideable: true
  },
  {
    accessorKey: 'status',
    label: 'Status',
    sortable: true,
    filterable: true,
    filterType: 'string',
    hideable: true,
    groupable: true
  }
];

const mockColumns: DataViewListColumn<TestData>[] = [
  { accessorKey: 'name', cell: ({ getValue }) => getValue() as string },
  { accessorKey: 'email', cell: ({ getValue }) => getValue() as string },
  { accessorKey: 'status', cell: ({ getValue }) => getValue() as string }
];

const multiselectFields = mockFields.map(field =>
  field.accessorKey === 'status'
    ? {
        ...field,
        filterType: 'multiselect' as const,
        filterOptions: [
          { label: 'Active', value: 'active' },
          { label: 'Inactive', value: 'inactive' }
        ]
      }
    : field
);

const defaultSort = { name: 'name', order: 'asc' as const };

describe('DataView', () => {
  describe('Basic Rendering', () => {
    it('renders a table renderer with role="table"', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      expect(screen.getByRole('table')).toBeInTheDocument();
    });

    it('renders a list renderer with role="list"', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List variant='list' columns={mockColumns} />
        </DataView>
      );
      expect(screen.getByRole('list')).toBeInTheDocument();
    });

    it('wraps its parts in a root element that takes div props', () => {
      const ref = createRef<HTMLDivElement>();
      const { container } = render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          ref={ref}
          className='custom'
          aria-label='People'
        >
          <DataView.Toolbar />
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const root = getSlot(container, 'data-view');
      expect(root).toBe(container.firstElementChild);
      expect(root).toBe(ref.current);
      expect(root).toHaveClass(styles.root, 'custom');
      expect(root).toHaveAttribute('aria-label', 'People');
      expect(root).toContainElement(getSlot(container, 'data-view-toolbar'));
      expect(root).toContainElement(getSlot(container, 'data-view-list'));
    });

    it('provides context to children via useDataView', () => {
      const Probe = () => <div data-testid='probe' />;
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <Probe />
        </DataView>
      );
      expect(screen.getByTestId('probe')).toBeInTheDocument();
    });

    it('throws if useDataView is used outside provider', () => {
      const Probe = () => {
        useDataViewForTest();
        return null;
      };
      const spy = vi.spyOn(console, 'error').mockImplementation(vi.fn());
      expect(() => render(<Probe />)).toThrow(/useDataView/);
      spy.mockRestore();
    });
  });

  describe('Data Display', () => {
    it('renders row values', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.getByText('jane@example.com')).toBeInTheDocument();
    });

    it('renders headers when variant="table"', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      expect(
        screen.getByRole('columnheader', { name: 'Name' })
      ).toBeInTheDocument();
    });

    it('omits headers when variant="list"', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List variant='list' columns={mockColumns} />
        </DataView>
      );
      expect(screen.queryByRole('columnheader')).not.toBeInTheDocument();
    });

    it('list renderer emits listitem rows', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List variant='list' columns={mockColumns} />
        </DataView>
      );
      expect(screen.getAllByRole('listitem')).toHaveLength(mockData.length);
    });
  });

  describe('Row Click', () => {
    it('fires onRowClick with the row data', async () => {
      const user = userEvent.setup();
      const onRowClick = vi.fn();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          onRowClick={onRowClick}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      await user.click(screen.getByText('John Doe'));
      expect(onRowClick).toHaveBeenCalledWith(mockData[0]);
    });

    it('exposes clickable rows as focusable rows', () => {
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          onRowClick={vi.fn()}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      // Clickable rows keep role="row" (so cells stay associated) and become
      // keyboard-focusable via tabIndex.
      const row = screen.getByText('John Doe').closest('[role="row"]');
      expect(row).not.toBeNull();
      expect(row).toHaveAttribute('tabindex', '0');
      (row as HTMLElement).focus();
      expect(row).toHaveFocus();
    });

    it('activates the row with Enter and Space', async () => {
      const user = userEvent.setup();
      const onRowClick = vi.fn();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          onRowClick={onRowClick}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const row = screen
        .getByText('John Doe')
        .closest('[role="row"]') as HTMLElement;
      row.focus();

      await user.keyboard('{Enter}');
      expect(onRowClick).toHaveBeenCalledWith(mockData[0]);

      await user.keyboard(' ');
      expect(onRowClick).toHaveBeenCalledTimes(2);
    });

    it('keeps rows inert without onRowClick', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const cell = screen.getByText('John Doe');
      // The structural role stays; there is no button and no tab stop.
      expect(cell.closest('[role="button"]')).toBeNull();
      const row = cell.closest('[role="row"]');
      expect(row).not.toBeNull();
      expect(row).not.toHaveAttribute('tabindex');
    });
  });

  describe('Zero / Empty State', () => {
    it('renders ZeroState sibling when no data and no active query', () => {
      render(
        <DataView data={[]} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List variant='table' columns={mockColumns} />
          <DataView.ZeroState>
            <div data-testid='zero'>Nothing here yet</div>
          </DataView.ZeroState>
          <DataView.EmptyState>
            <div data-testid='empty'>No matches</div>
          </DataView.EmptyState>
        </DataView>
      );
      expect(screen.getByTestId('zero')).toBeInTheDocument();
      expect(screen.queryByTestId('empty')).not.toBeInTheDocument();
    });

    it('renders EmptyState sibling when filters yield no rows', () => {
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          defaultQuery={{
            filters: [{ name: 'name', operator: 'eq', value: 'NonExistent' }]
          }}
        >
          <DataView.List variant='table' columns={mockColumns} />
          <DataView.ZeroState>
            <div data-testid='zero'>Nothing here yet</div>
          </DataView.ZeroState>
          <DataView.EmptyState>
            <div data-testid='empty'>No matches</div>
          </DataView.EmptyState>
        </DataView>
      );
      expect(screen.getByTestId('empty')).toBeInTheDocument();
      expect(screen.queryByTestId('zero')).not.toBeInTheDocument();
    });

    it('renders nothing in renderer when !hasData (sibling takes over)', () => {
      render(
        <DataView data={[]} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });

  describe('Toolbar', () => {
    it('renders nothing in pure zero state', () => {
      const { container } = render(
        <DataView data={[]} fields={mockFields} defaultSort={defaultSort}>
          <DataView.Toolbar>
            <DataView.Search data-testid='search' />
          </DataView.Toolbar>
        </DataView>
      );
      expect(getSlot(container, 'data-view')).toBeEmptyDOMElement();
    });

    it('renders children when data exists', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.Toolbar>
            <DataView.Search />
            <DataView.Filters />
          </DataView.Toolbar>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      // Search input
      expect(screen.getByRole('searchbox')).toBeInTheDocument();
      // Filter button
      expect(
        screen.getByRole('button', { name: /filter/i })
      ).toBeInTheDocument();
    });

    it('does not offer select or multiselect fields without filterOptions', async () => {
      const user = userEvent.setup();
      const fields: DataViewField<TestData>[] = [
        { accessorKey: 'name', label: 'Name', filterable: true },
        {
          accessorKey: 'status',
          label: 'Status',
          filterable: true,
          filterType: 'select',
          filterOptions: [{ label: 'Active', value: 'active' }]
        },
        {
          accessorKey: 'email',
          label: 'Email',
          filterable: true,
          filterType: 'select',
          filterOptions: []
        },
        {
          accessorKey: 'id',
          label: 'Id',
          filterable: true,
          filterType: 'multiselect'
        }
      ];
      render(
        <DataView data={mockData} fields={fields} defaultSort={defaultSort}>
          <DataView.Filters
            trigger={({ availableFilters }) => (
              <button type='button'>
                {availableFilters.map(f => f.label).join(',')}
              </button>
            )}
          />
        </DataView>
      );
      const trigger = screen.getByRole('button');
      expect(trigger).toHaveTextContent(/^Name,Status$/);
      await user.click(trigger);
      await screen.findByRole('menuitem', { name: 'Status' });
      expect(screen.getAllByRole('menuitem').map(i => i.textContent)).toEqual([
        'Name',
        'Status'
      ]);
    });

    it('disables the filter trigger while select options are loading', () => {
      render(
        <DataView
          data={mockData}
          fields={[
            {
              accessorKey: 'name',
              label: 'Name',
              filterable: true,
              filterType: 'select'
            }
          ]}
          defaultSort={defaultSort}
        >
          <DataView.Filters />
        </DataView>
      );
      expect(screen.getByRole('button', { name: /filter/i })).toBeDisabled();
    });

    it('search input updates the query', async () => {
      const user = userEvent.setup();
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.Toolbar>
            <DataView.Search />
          </DataView.Toolbar>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const search = screen.getByRole('searchbox') as HTMLInputElement;
      await user.type(search, 'jane');
      expect(search.value).toBe('jane');
      // John row should no longer appear (client-mode global filter)
      expect(screen.queryByText('John Doe')).not.toBeInTheDocument();
      expect(screen.getByText('Jane Smith')).toBeInTheDocument();
    });

    it('Filters forwards positioning props to the add-filter menu', async () => {
      const user = userEvent.setup();
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.Filters align='end' side='top' />
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      await user.click(screen.getByRole('button', { name: /filter/i }));
      const item = await screen.findByRole('menuitem', { name: 'Name' });
      const positioner = item.closest('[data-align]');
      expect(positioner).toHaveAttribute('data-align', 'end');
      expect(positioner).toHaveAttribute('data-side', 'top');
    });

    it('DisplayControls forwards positioning props to the popover', async () => {
      const user = userEvent.setup();
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.DisplayControls align='start' side='top' />
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      await user.click(screen.getByRole('button', { name: 'Display' }));
      const reset = await screen.findByText('Reset to default');
      const positioner = reset.closest('[data-align]');
      expect(positioner).toHaveAttribute('data-align', 'start');
      expect(positioner).toHaveAttribute('data-side', 'top');
    });

    describe('status region', () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('announces the filter summary 500ms after the search changes', () => {
        render(
          <DataView
            data={mockData}
            fields={mockFields}
            defaultSort={defaultSort}
          >
            <DataView.Toolbar>
              <DataView.Search />
            </DataView.Toolbar>
            <DataView.List variant='table' columns={mockColumns} />
          </DataView>
        );
        const status = screen.getByRole('status');

        fireEvent.change(screen.getByRole('searchbox'), {
          target: { value: 'jane' }
        });
        act(() => {
          vi.advanceTimersByTime(499);
        });
        expect(status).toBeEmptyDOMElement();

        act(() => {
          vi.advanceTimersByTime(1);
        });
        expect(status).toHaveTextContent('2 items hidden by filters');
      });

      it('announces that items might be hidden in server mode without totalRowCount', () => {
        render(
          <DataView
            data={mockData}
            fields={mockFields}
            defaultSort={defaultSort}
            mode='server'
            defaultQuery={{
              filters: [{ name: 'name', operator: 'neq', value: 'John Doe' }]
            }}
          >
            <DataView.List variant='table' columns={mockColumns} />
          </DataView>
        );
        act(() => {
          vi.advanceTimersByTime(500);
        });
        expect(screen.getByRole('status')).toHaveTextContent(
          'Some items might be hidden by filters'
        );
      });
    });

    it('names the icon-only add-filter and sort direction buttons', async () => {
      const user = userEvent.setup();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          defaultQuery={{
            filters: [{ name: 'name', operator: 'eq', value: 'x' }]
          }}
        >
          <DataView.Toolbar />
        </DataView>
      );
      expect(
        screen.getByRole('button', { name: 'Add filter' })
      ).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Display' }));
      await user.click(
        screen.getByRole('button', { name: 'Sort direction: ascending' })
      );
      expect(
        screen.getByRole('button', { name: 'Sort direction: descending' })
      ).toBeInTheDocument();
    });
  });

  describe('Restored filter chips', () => {
    it('shows the operator the query carries', async () => {
      const { container } = render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          query={{
            filters: [{ name: 'name', operator: 'neq', value: 'John Doe' }]
          }}
        >
          <DataView.Toolbar>
            <DataView.Filters />
          </DataView.Toolbar>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      await act(() => new Promise(r => setTimeout(r, 0)));

      expect(getSlot(container, 'filter-chip-operation')).toHaveTextContent(
        'is not'
      );
    });
  });

  describe('Array fields', () => {
    type Ticket = { id: number; title: string; labels: string[] };
    const tickets: Ticket[] = [
      { id: 1, title: 'Crash on save', labels: ['bug', 'urgent'] },
      { id: 2, title: 'Dark mode', labels: ['feature'] },
      { id: 3, title: 'Fix typo', labels: [] }
    ];
    const ticketFields: DataViewField<Ticket>[] = [
      { accessorKey: 'title', label: 'Title' },
      {
        accessorKey: 'labels',
        label: 'Labels',
        filterable: true,
        filterType: 'multiselect',
        filterOptions: [
          { label: 'Bug', value: 'bug' },
          { label: 'Urgent', value: 'urgent' },
          { label: 'Feature', value: 'feature' }
        ]
      }
    ];

    it.each([
      ['in', ['Crash on save']],
      ['notin', ['Dark mode', 'Fix typo']]
    ] as const)('filters on the items with %s', (operator, titles) => {
      render(
        <DataView
          data={tickets}
          fields={ticketFields}
          defaultSort={{ name: 'title', order: 'asc' }}
          defaultQuery={{
            filters: [{ name: 'labels', operator, value: ['urgent'] }]
          }}
        >
          <DataView.List
            columns={[
              {
                accessorKey: 'title',
                cell: ({ getValue }) => String(getValue())
              }
            ]}
          />
        </DataView>
      );
      const shown = tickets
        .map(ticket => ticket.title)
        .filter(title => screen.queryByText(title));
      expect(shown).toEqual(titles);
    });
  });

  describe('Multi-view', () => {
    const views: ViewSpec[] = [
      { value: 'table', label: 'Table' },
      { value: 'list', label: 'List' }
    ];

    it('renders only the active view', () => {
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          defaultView='table'
        >
          <DataView.List name='table' variant='table' columns={mockColumns} />
          <DataView.List name='list' variant='list' columns={mockColumns} />
        </DataView>
      );
      expect(screen.getByRole('table')).toBeInTheDocument();
      expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });

    it('switches when controlled `view` prop changes', () => {
      const { rerender } = render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          view='table'
        >
          <DataView.List name='table' variant='table' columns={mockColumns} />
          <DataView.List name='list' variant='list' columns={mockColumns} />
        </DataView>
      );
      expect(screen.getByRole('table')).toBeInTheDocument();

      rerender(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          view='list'
        >
          <DataView.List name='table' variant='table' columns={mockColumns} />
          <DataView.List name='list' variant='list' columns={mockColumns} />
        </DataView>
      );
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.getByRole('list')).toBeInTheDocument();
    });

    it('passes details to onViewChange', async () => {
      const user = userEvent.setup();
      const onViewChange = vi.fn();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          defaultView='table'
          onViewChange={onViewChange}
        >
          <DataView.DisplayControls />
          <DataView.List name='table' variant='table' columns={mockColumns} />
          <DataView.List name='list' variant='list' columns={mockColumns} />
        </DataView>
      );
      await user.click(screen.getByRole('button', { name: 'Display' }));
      await user.click(await screen.findByRole('tab', { name: 'List' }));
      expect(onViewChange).toHaveBeenCalledWith(
        'list',
        expect.objectContaining({ reason: 'none', event: expect.any(Event) })
      );
    });

    it('renderer with name not matching any views[].value renders nothing', () => {
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          defaultView='table'
        >
          <DataView.List name='ghost' variant='table' columns={mockColumns} />
        </DataView>
      );
      // ghost never matches activeView=table, no table rendered
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('preserves query state across view switches (filters, search)', () => {
      const { rerender } = render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          view='table'
          defaultQuery={{
            filters: [{ name: 'status', operator: 'eq', value: 'active' }]
          }}
        >
          <DataView.List name='table' variant='table' columns={mockColumns} />
          <DataView.List name='list' variant='list' columns={mockColumns} />
        </DataView>
      );
      // Two active rows visible in table
      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.queryByText('Jane Smith')).not.toBeInTheDocument();

      rerender(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          view='list'
          defaultQuery={{
            filters: [{ name: 'status', operator: 'eq', value: 'active' }]
          }}
        >
          <DataView.List name='table' variant='table' columns={mockColumns} />
          <DataView.List name='list' variant='list' columns={mockColumns} />
        </DataView>
      );
      // Filter still applied on list
      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.queryByText('Jane Smith')).not.toBeInTheDocument();
    });
  });

  describe('Per-view fields override', () => {
    it('hides a field in one view by overriding fields on the renderer', () => {
      const views: ViewSpec[] = [
        { value: 'table', label: 'Table' },
        { value: 'list', label: 'List' }
      ];
      // In `list` view, mark email as defaultHidden, so the column gates itself.
      const listFields = mockFields.map(f =>
        f.accessorKey === 'email' ? { ...f, defaultHidden: true } : f
      );

      const { rerender } = render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          view='table'
        >
          <DataView.List name='table' variant='table' columns={mockColumns} />
          <DataView.List
            name='list'
            variant='list'
            columns={mockColumns}
            fields={listFields}
          />
        </DataView>
      );
      // Email visible in table view (no override)
      expect(screen.getByText('john@example.com')).toBeInTheDocument();

      // Switching to list doesn't retroactively hide email because
      // columnVisibility is initialised from root fields. The override changes
      // metadata (filterable/hideable) seen by the toolbar but not the initial
      // global visibility map. This is the documented behaviour.
      rerender(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          view='list'
        >
          <DataView.List name='table' variant='table' columns={mockColumns} />
          <DataView.List
            name='list'
            variant='list'
            columns={mockColumns}
            fields={listFields}
          />
        </DataView>
      );
      expect(screen.getByRole('list')).toBeInTheDocument();
    });
  });

  describe('DisplayAccess', () => {
    it('renders children when accessorKey is visible', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.DisplayAccess accessorKey='name'>
            <span data-testid='gated'>visible</span>
          </DataView.DisplayAccess>
        </DataView>
      );
      expect(screen.getByTestId('gated')).toBeInTheDocument();
    });

    it('hides children when columnVisibility flag is false', async () => {
      const user = userEvent.setup();
      const Toggle = () => {
        const { setColumnVisibility } = useDataViewForTest();
        return (
          <button
            type='button'
            data-testid='toggle'
            onClick={() =>
              setColumnVisibility((prev: Record<string, boolean>) => ({
                ...prev,
                name: false
              }))
            }
          >
            toggle
          </button>
        );
      };
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <Toggle />
          <DataView.DisplayAccess accessorKey='name'>
            <span data-testid='gated'>visible</span>
          </DataView.DisplayAccess>
        </DataView>
      );
      expect(screen.getByTestId('gated')).toBeInTheDocument();
      await user.click(screen.getByTestId('toggle'));
      expect(screen.queryByTestId('gated')).not.toBeInTheDocument();
    });

    it('renders fallback when hidden', async () => {
      const user = userEvent.setup();
      const Toggle = () => {
        const { setColumnVisibility } = useDataViewForTest();
        return (
          <button
            type='button'
            data-testid='toggle'
            onClick={() =>
              setColumnVisibility((prev: Record<string, boolean>) => ({
                ...prev,
                email: false
              }))
            }
          >
            toggle
          </button>
        );
      };
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <Toggle />
          <DataView.DisplayAccess
            accessorKey='email'
            fallback={<span data-testid='fb'>hidden</span>}
          >
            <span data-testid='visible'>visible</span>
          </DataView.DisplayAccess>
        </DataView>
      );
      expect(screen.getByTestId('visible')).toBeInTheDocument();
      await user.click(screen.getByTestId('toggle'));
      expect(screen.getByTestId('fb')).toBeInTheDocument();
      expect(screen.queryByTestId('visible')).not.toBeInTheDocument();
    });

    it('defaults to visible for unknown accessor (typos do not break the render)', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.DisplayAccess accessorKey='nope'>
            <span data-testid='unknown'>still visible</span>
          </DataView.DisplayAccess>
        </DataView>
      );
      expect(screen.getByTestId('unknown')).toBeInTheDocument();
    });
  });

  describe('Custom renderer', () => {
    it('passes the full context to the render prop', () => {
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.Custom>
            {ctx => (
              <div data-testid='custom'>
                rows={ctx.data.length}; hasData={String(ctx.hasData)}
              </div>
            )}
          </DataView.Custom>
        </DataView>
      );
      expect(screen.getByTestId('custom')).toHaveTextContent(
        'rows=3; hasData=true'
      );
    });

    it('gates on name vs activeView', () => {
      const views: ViewSpec[] = [
        { value: 'table', label: 'Table' },
        { value: 'board', label: 'Board' }
      ];
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          views={views}
          defaultView='board'
        >
          <DataView.List name='table' variant='table' columns={mockColumns} />
          <DataView.Custom name='board'>
            {() => <div data-testid='board'>BOARD</div>}
          </DataView.Custom>
        </DataView>
      );
      expect(screen.getByTestId('board')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
  });

  describe('Filter clearing', () => {
    it('Clear Filters button resets filters', async () => {
      const user = userEvent.setup();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          defaultQuery={{
            filters: [{ name: 'name', operator: 'eq', value: 'NonExistent' }]
          }}
        >
          <DataView.List variant='table' columns={mockColumns} />
          <DataView.EmptyState>
            <div data-testid='empty'>no matches</div>
          </DataView.EmptyState>
          <DataView.ClearFilters />
        </DataView>
      );
      // In the empty state the List renders nothing; the sibling
      // DataView.ClearFilters surfaces the affordance.
      expect(screen.getByTestId('empty')).toBeInTheDocument();
      const clearButton = screen.getByText('Clear Filters');
      expect(clearButton).toBeInTheDocument();

      // Clearing exits the empty state and reveals the rows.
      await user.click(clearButton);
      expect(screen.queryByTestId('empty')).not.toBeInTheDocument();
      expect(screen.getByText('John Doe')).toBeInTheDocument();
    });

    it('renders the flat footer summary when rows are hidden by filters', () => {
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          mode='server'
          totalRowCount={10}
          defaultQuery={{
            filters: [{ name: 'name', operator: 'neq', value: 'John Doe' }]
          }}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      // List auto-renders DataViewClearFilters as the footer (data present).
      expect(screen.getByText('items hidden by filters')).toBeInTheDocument();
      expect(screen.getByText('Clear Filters')).toBeInTheDocument();
    });
  });

  describe('Grouping', () => {
    it('groups rows by accessor key', () => {
      const { container } = render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          defaultQuery={{ group_by: ['status'] }}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      // Two group headers (active, inactive), counted via class
      const groupHeaders = container.querySelectorAll(
        '[class*="listGroupHeader"]'
      );
      expect(groupHeaders.length).toBe(2);
    });

    it('applies groupByResolvers for non-accessor keys', () => {
      const dataWithDate: TestData[] = mockData;
      render(
        <DataView
          data={dataWithDate}
          fields={mockFields}
          defaultSort={defaultSort}
          defaultQuery={{ group_by: ['name_first_letter'] }}
          groupByResolvers={{
            name_first_letter: row => row.name.charAt(0).toUpperCase()
          }}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      // Buckets: J (John, Jane), B (Bob)
      expect(screen.getByText('J')).toBeInTheDocument();
      expect(screen.getByText('B')).toBeInTheDocument();
    });

    const renderGrouped = (query: DataViewQuery) =>
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          defaultQuery={{ group_by: ['status'], ...query }}
        >
          <DataView.List columns={[{ accessorKey: 'name' }]} />
        </DataView>
      );
    const textOf = (container: HTMLElement, slot: string) =>
      getAllSlots(container, slot).map(el => el.textContent);

    it('searches rows while grouped', () => {
      const { container } = renderGrouped({ search: 'jane' });
      expect(textOf(container, 'data-view-list-group-header')).toEqual([
        'inactive'
      ]);
      expect(textOf(container, 'data-view-list-row')).toEqual(['Jane Smith']);
    });

    it('drops a group whose rows do not match the search', () => {
      const { container } = render(
        <DataView
          data={[{ label: 'Plan', status: 'todo' }]}
          fields={[
            { accessorKey: 'label', label: 'Label' },
            {
              accessorKey: 'status',
              label: 'Status',
              groupable: true,
              groupLabelsMap: { todo: 'Backlog' }
            }
          ]}
          defaultSort={{ name: 'label', order: 'asc' }}
          defaultQuery={{ group_by: ['status'], search: 'backlog' }}
        >
          <DataView.List columns={[{ accessorKey: 'label' }]} />
        </DataView>
      );
      expect(getSlot(container, 'data-view-list-row')).toBeNull();
    });

    it('drops a group when a negative filter removes all its rows', () => {
      const { container } = renderGrouped({
        filters: [{ name: 'name', operator: 'neq', value: 'Jane Smith' }]
      });
      expect(textOf(container, 'data-view-list-group-header')).toEqual([
        'active'
      ]);
      expect(textOf(container, 'data-view-list-row')).toEqual([
        'Bob Johnson',
        'John Doe'
      ]);
    });

    it('selects all filtered rows while grouped', () => {
      let ctx: ReturnType<typeof useDataViewForTest<TestData>> | undefined;
      function Capture() {
        ctx = useDataViewForTest<TestData>();
        return null;
      }
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          getRowId={row => String(row.id)}
          defaultQuery={{
            group_by: ['status'],
            filters: [{ name: 'name', operator: 'neq', value: 'Jane Smith' }]
          }}
        >
          <Capture />
        </DataView>
      );
      act(() => ctx?.table.toggleAllRowsSelected(true));
      expect(Object.keys(ctx?.rowSelection ?? {}).sort()).toEqual(['1', '3']);
      expect(ctx?.table.getIsAllRowsSelected()).toBe(true);
    });
  });

  describe('Search and sort', () => {
    interface Task {
      title: string | number | null | undefined;
      note: string | null;
    }
    const taskFields: DataViewField<Task>[] = [
      { accessorKey: 'title', label: 'Title', sortable: true },
      { accessorKey: 'note', label: 'Note' }
    ];
    const renderTasks = (data: Task[], query?: DataViewQuery) => {
      const { container } = render(
        <DataView
          data={data}
          fields={taskFields}
          defaultSort={{ name: 'title', order: 'asc' }}
          defaultQuery={query}
        >
          <DataView.List columns={[{ accessorKey: 'title' }]} />
        </DataView>
      );
      return getAllSlots(container, 'data-view-list-row').map(
        row => row.textContent
      );
    };

    it('searches a field whose first row has no value', () => {
      const rows = renderTasks(
        [
          { title: 'Plan', note: null },
          { title: 'Ship', note: 'urgent' }
        ],
        { search: 'urgent' }
      );
      expect(rows).toEqual(['Ship']);
    });

    it('searches text without case or accents', () => {
      const decomposed = 'Rene\u0301e';
      const data = ['José', 'Jose', 'Joseph', 'Émile', decomposed, '𝐉𝐨𝐬𝐡'].map(
        title => ({ title, note: null })
      );
      const matches = ['José', 'Jose', 'Joseph'];
      expect(renderTasks(data, { search: 'jose' })).toEqual(matches);
      expect(renderTasks(data, { search: 'JOSÉ' })).toEqual(matches);
      expect(renderTasks(data, { search: 'Ｊｏｓｅ' })).toEqual(matches);
      expect(renderTasks(data, { search: 'emile' })).toEqual(['Émile']);
      expect(renderTasks(data, { search: 'renée' })).toEqual([decomposed]);
      expect(renderTasks(data, { search: 'josh' })).toEqual(['𝐉𝐨𝐬𝐡']);
    });

    it('keeps marks that are part of a letter when it searches', () => {
      const data = ['किताब', 'कमल', '각', '가'].map(title => ({
        title,
        note: null
      }));
      expect(renderTasks(data, { search: 'कि' })).toEqual(['किताब']);
      expect(renderTasks(data, { search: '가' })).toEqual(['가']);
    });

    it('sorts text without case and numbers inside text by value', () => {
      const rows = renderTasks([
        { title: 'Task 10', note: null },
        { title: 'task 2', note: null },
        { title: 'Task 1', note: null }
      ]);
      expect(rows).toEqual(['Task 1', 'task 2', 'Task 10']);
    });

    it('sorts number-like text by value', () => {
      const rows = renderTasks(
        ['-5', '-10', '1.5', '1.10', '2'].map(title => ({ title, note: null }))
      );
      expect(rows).toEqual(['-10', '-5', '1.10', '1.5', '2']);
    });

    it('sorts mixed numbers and text in one order for any input order', () => {
      const titles = [-10, -2, '-3', '-3x'];
      const expected = ['-10', '-3', '-2', '-3x'];
      for (const order of [titles, [...titles].reverse()]) {
        const rows = renderTasks(order.map(title => ({ title, note: null })));
        expect(rows).toEqual(expected);
      }
    });

    it('keeps null and undefined values together after the other values', () => {
      const rows = renderTasks(
        ['b', null, 'A', undefined].map(title => ({ title, note: null }))
      );
      expect(rows).toEqual(['A', 'b', '', '']);
    });

    it('renders a row with its own subRows field as a data row', () => {
      const { container } = render(
        <DataView
          data={[{ title: 'Parent', subRows: [{ title: 'Child' }] }]}
          fields={[{ accessorKey: 'title', label: 'Title' }]}
          defaultSort={{ name: 'title', order: 'asc' }}
        >
          <DataView.List columns={[{ accessorKey: 'title' }]} />
        </DataView>
      );
      expect(getSlot(container, 'data-view-list-row')).toHaveTextContent(
        'Parent'
      );
    });
  });

  describe('Row rendering', () => {
    interface CountedProps {
      defaultQuery?: DataViewQuery;
      data?: TestData[];
      onRowClick?: (row: TestData) => void;
    }
    const renderCounted = (initial: CountedProps = {}) => {
      const renders: Record<string, number> = {};
      const clicks: { position: number; index: number }[] = [];
      let ctx: ReturnType<typeof useDataViewForTest<TestData>> | undefined;
      function Capture() {
        ctx = useDataViewForTest<TestData>();
        return null;
      }
      const columns: DataViewListColumn<TestData>[] = [
        {
          accessorKey: 'select',
          cell: ({ row }) => (
            <input
              type='checkbox'
              aria-label={row.original.name}
              checked={row.getIsSelected()}
              onChange={event => row.toggleSelected(event.target.checked)}
            />
          )
        },
        {
          accessorKey: 'name',
          cell: ({ row }) => {
            renders[row.id] = (renders[row.id] ?? 0) + 1;
            return `${row.getDisplayIndex() + 1} ${row.original.name}`;
          }
        },
        {
          accessorKey: 'position',
          cell: ({ row }) => (
            <button
              type='button'
              aria-label={`Position of ${row.original.name}`}
              onClick={() =>
                clicks.push({
                  position: row.getDisplayIndex(),
                  index: row.index
                })
              }
            />
          )
        }
      ];
      const view = (props: CountedProps) => (
        <DataView
          data={props.data ?? mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          defaultQuery={props.defaultQuery}
          getRowId={row => String(row.id)}
          onRowClick={props.onRowClick}
        >
          <DataView.List columns={columns} />
          <Capture />
        </DataView>
      );
      const { container, rerender } = render(view(initial));
      const rowNames = () =>
        getAllSlots(container, 'data-view-list-row').map(
          row => row.textContent
        );
      return {
        renders,
        clicks,
        rowNames,
        getCtx: () => ctx,
        update: (props: CountedProps) => rerender(view(props))
      };
    };

    it('re-renders only the row whose selection changes', async () => {
      const user = userEvent.setup();
      const { renders } = renderCounted();
      await user.click(screen.getByRole('checkbox', { name: 'Jane Smith' }));
      expect(
        screen.getByRole('checkbox', { name: 'Jane Smith' })
      ).toBeChecked();
      expect(renders).toEqual({ '1': 1, '2': 2, '3': 1 });
    });

    it('re-renders only the rows that move when the sort changes during a search', () => {
      const { renders, rowNames, getCtx } = renderCounted({
        defaultQuery: { search: 'example' }
      });
      act(() =>
        getCtx()?.updateTableQuery(query => ({
          ...query,
          sort: [{ name: 'name', order: 'desc' }]
        }))
      );
      expect(rowNames()).toEqual([
        '1 John Doe',
        '2 Jane Smith',
        '3 Bob Johnson'
      ]);
      expect(renders).toEqual({ '1': 2, '2': 1, '3': 2 });
    });

    it('keeps the rows and their row objects when the search changes', async () => {
      const user = userEvent.setup();
      const { renders, clicks, getCtx } = renderCounted();
      act(() =>
        getCtx()?.updateTableQuery(query => ({ ...query, search: 'example' }))
      );
      expect(renders).toEqual({ '1': 1, '2': 1, '3': 1 });
      await user.click(
        screen.getByRole('button', { name: 'Position of Jane Smith' })
      );
      expect(clicks).toEqual([{ position: 1, index: 1 }]);
    });

    it('shows an item that changes in place in a new data array', () => {
      const data = mockData.map(item => ({ ...item }));
      const { rowNames, update } = renderCounted({ data });
      data[1].name = 'Jane Doe';
      update({ data: [...data] });
      expect(rowNames()).toEqual(['1 Bob Johnson', '2 Jane Doe', '3 John Doe']);
    });

    it('keeps the rows when the search changes in a grouped list', async () => {
      const user = userEvent.setup();
      const { renders, clicks, getCtx } = renderCounted({
        defaultQuery: { group_by: ['status'] }
      });
      act(() =>
        getCtx()?.updateTableQuery(query => ({ ...query, search: 'jo' }))
      );
      expect(screen.queryByText(/Jane Smith/)).not.toBeInTheDocument();
      expect(renders).toEqual({ '1': 1, '2': 1, '3': 1 });
      await user.click(
        screen.getByRole('button', { name: 'Position of John Doe' })
      );
      expect(clicks).toEqual([{ position: 2, index: 0 }]);
    });

    it('re-renders a row whose index in data changes', async () => {
      const user = userEvent.setup();
      const { clicks, update } = renderCounted();
      update({
        data: [
          {
            id: 4,
            name: 'Zoe Lee',
            email: 'zoe@example.com',
            status: 'active'
          },
          ...mockData
        ]
      });
      await user.click(
        screen.getByRole('button', { name: 'Position of Jane Smith' })
      );
      expect(clicks).toEqual([{ position: 1, index: 2 }]);
    });

    it('keeps the rows and calls the latest handler when an inline onRowClick changes', async () => {
      const user = userEvent.setup();
      const first = vi.fn();
      const latest = vi.fn();
      const { renders, update } = renderCounted({
        onRowClick: row => first(row)
      });
      update({ onRowClick: row => latest(row) });
      expect(renders).toEqual({ '1': 1, '2': 1, '3': 1 });
      await user.click(screen.getByText('2 Jane Smith'));
      expect(first).not.toHaveBeenCalled();
      expect(latest).toHaveBeenCalledWith(mockData[1]);
    });
  });

  describe('Wire-format translation', () => {
    it('calls onQueryChange in client mode on change, not on mount', async () => {
      const onQueryChange = vi.fn();
      const user = userEvent.setup();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          mode='client'
          onQueryChange={onQueryChange}
        >
          <DataView.Toolbar>
            <DataView.Search />
          </DataView.Toolbar>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      expect(onQueryChange).not.toHaveBeenCalled();
      await user.type(screen.getByRole('searchbox'), 'j');
      expect(onQueryChange).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'j' }),
        expect.objectContaining({ reason: 'none' })
      );
    });

    it('follows a controlled query without calling onQueryChange', () => {
      const onQueryChange = vi.fn();
      const renderWith = (search: string) => (
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          query={{ search }}
          onQueryChange={onQueryChange}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const { rerender } = render(renderWith('John'));
      expect(screen.queryByText('Jane Smith')).not.toBeInTheDocument();

      rerender(renderWith('Jane'));
      expect(screen.getByText('Jane Smith')).toBeInTheDocument();
      expect(screen.queryByText('John Doe')).not.toBeInTheDocument();
      expect(onQueryChange).not.toHaveBeenCalled();
    });

    it('keeps a new filter with no value when the controlled query is a JSON copy', async () => {
      const user = userEvent.setup();
      const fields: DataViewField<TestData>[] = [
        ...mockFields,
        {
          accessorKey: 'created',
          label: 'Created',
          filterable: true,
          filterType: 'date'
        }
      ];
      function Controlled() {
        const [query, setQuery] = useState<DataViewQuery>({});
        return (
          <DataView
            data={mockData}
            fields={fields}
            defaultSort={defaultSort}
            query={query}
            onQueryChange={next => setQuery(JSON.parse(JSON.stringify(next)))}
          >
            <DataView.Filters />
          </DataView>
        );
      }
      render(<Controlled />);
      await user.click(screen.getByRole('button', { name: /filter/i }));
      await user.click(await screen.findByRole('menuitem', { name: 'Name' }));
      await user.click(screen.getByRole('button', { name: 'Add filter' }));
      await user.click(
        await screen.findByRole('menuitem', { name: 'Created' })
      );

      expect(
        document.querySelectorAll('[data-slot="filter-chip"]')
      ).toHaveLength(2);
    });

    it('keeps every row while a multiselect filter has no option picked', async () => {
      const user = userEvent.setup();
      const onQueryChange = vi.fn();
      render(
        <DataView
          data={mockData}
          fields={multiselectFields}
          defaultSort={defaultSort}
          onQueryChange={onQueryChange}
        >
          <DataView.Filters />
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const toggleActive = async () => {
        const option = await screen.findByRole('option', { name: 'Active' });
        fireEvent.pointerDown(option);
        fireEvent.click(option);
        await act(async () => {
          await new Promise(resolve => setTimeout(resolve, 0));
        });
      };

      await user.click(screen.getByRole('button', { name: /filter/i }));
      await user.click(await screen.findByRole('menuitem', { name: 'Status' }));
      expect(screen.getByText('Jane Smith')).toBeInTheDocument();
      expect(onQueryChange).not.toHaveBeenCalled();

      fireEvent.click(getSlot(document.body, 'filter-chip-value') as Element);
      await toggleActive();
      expect(screen.queryByText('Jane Smith')).not.toBeInTheDocument();

      await toggleActive();
      expect(screen.getByText('Jane Smith')).toBeInTheDocument();
      expect(onQueryChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: [] }),
        expect.anything()
      );
    });

    it('leaves a multiselect value that is not an array out of the server query', () => {
      const onQueryChange = vi.fn();
      render(
        <DataView
          data={mockData}
          fields={multiselectFields}
          defaultSort={defaultSort}
          mode='server'
          defaultQuery={{
            filters: [{ name: 'status', operator: 'in', value: 'active' }]
          }}
          onQueryChange={onQueryChange}
        >
          <DataView.Filters />
        </DataView>
      );
      expect(getSlot(document.body, 'filter-chip')).toBeInTheDocument();
      expect(onQueryChange).toHaveBeenCalledWith(
        expect.objectContaining({ filters: [] }),
        expect.anything()
      );
    });

    it('calls onQueryChange in server mode after query change', async () => {
      const onQueryChange = vi.fn();
      const user = userEvent.setup();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          mode='server'
          onQueryChange={onQueryChange}
        >
          <DataView.Toolbar>
            <DataView.Search />
          </DataView.Toolbar>
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      await user.type(screen.getByRole('searchbox'), 'a');
      expect(onQueryChange).toHaveBeenCalled();
      const calls = onQueryChange.mock.calls;
      const lastCall = calls[calls.length - 1]?.[0];
      expect(lastCall?.search).toBe('a');
    });

    it('calls onQueryChange once on mount in server mode under StrictMode', () => {
      const onQueryChange = vi.fn();
      render(
        <StrictMode>
          <DataView
            data={mockData}
            fields={mockFields}
            defaultSort={defaultSort}
            mode='server'
            onQueryChange={onQueryChange}
          >
            <DataView.List variant='table' columns={mockColumns} />
          </DataView>
        </StrictMode>
      );
      expect(onQueryChange).toHaveBeenCalledTimes(1);
    });

    it('keeps the option type when a select filter value is picked', async () => {
      const onQueryChange = vi.fn();
      const user = userEvent.setup();
      render(
        <DataView
          data={mockData}
          fields={[
            {
              accessorKey: 'status',
              label: 'Status',
              filterable: true,
              filterType: 'select',
              dataType: 'boolean',
              filterOptions: [
                { label: 'Yes', value: true },
                { label: 'No', value: false }
              ]
            }
          ]}
          defaultSort={defaultSort}
          mode='server'
          onQueryChange={onQueryChange}
        >
          <DataView.Filters />
        </DataView>
      );
      await user.click(screen.getByRole('button', { name: /filter/i }));
      await user.click(await screen.findByRole('menuitem', { name: 'Status' }));
      fireEvent.click(
        document.querySelector('[data-slot="filter-chip-value"]') as Element
      );
      await act(async () => {
        await new Promise(r => setTimeout(r, 0));
      });
      await user.click(screen.getByRole('option', { name: 'No' }));

      const calls = onQueryChange.mock.calls;
      expect(calls[calls.length - 1]?.[0].filters).toEqual([
        { name: 'status', operator: 'eq', value: false, boolValue: false }
      ]);
    });
  });

  describe('Loading state', () => {
    it('renders skeleton rows when loading is true (non-virtualized)', () => {
      const { container } = render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          loading
          loadingRowCount={4}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const loaderRows = container.querySelectorAll('[aria-busy="true"]');
      expect(loaderRows.length).toBe(4);
    });

    it('renders skeleton rows when loading is true (virtualized)', () => {
      const { container } = render(
        <div style={{ height: 300 }}>
          <DataView
            data={mockData}
            fields={mockFields}
            defaultSort={defaultSort}
            loading
            loadingRowCount={5}
          >
            <DataView.List variant='table' columns={mockColumns} virtualized />
          </DataView>
        </div>
      );
      const loaderRows = container.querySelectorAll('[aria-busy="true"]');
      expect(loaderRows.length).toBe(5);
    });

    it('renders skeleton rows on initial load even with no data (non-virtualized)', () => {
      const { container } = render(
        <DataView
          data={[]}
          fields={mockFields}
          defaultSort={defaultSort}
          loading
          loadingRowCount={3}
        >
          <DataView.List variant='table' columns={mockColumns} />
          <DataView.ZeroState>
            <div data-testid='zero'>zero</div>
          </DataView.ZeroState>
        </DataView>
      );
      // ZeroState must NOT render while loading is in flight.
      expect(screen.queryByTestId('zero')).not.toBeInTheDocument();
      const loaderRows = container.querySelectorAll('[aria-busy="true"]');
      expect(loaderRows.length).toBe(3);
    });

    it('renders skeleton rows on initial load even with no data (virtualized)', () => {
      const { container } = render(
        <div style={{ height: 300 }}>
          <DataView
            data={[]}
            fields={mockFields}
            defaultSort={defaultSort}
            loading
            loadingRowCount={3}
          >
            <DataView.List variant='table' columns={mockColumns} virtualized />
          </DataView>
        </div>
      );
      const loaderRows = container.querySelectorAll('[aria-busy="true"]');
      expect(loaderRows.length).toBe(3);
    });

    it('skeleton row count respects loadingRowCount prop', () => {
      const { container, rerender } = render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          loading
          loadingRowCount={2}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      expect(container.querySelectorAll('[aria-busy="true"]').length).toBe(2);

      rerender(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          loading
          loadingRowCount={7}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      expect(container.querySelectorAll('[aria-busy="true"]').length).toBe(7);
    });
  });

  describe('Infinite scroll (sentinel-based)', () => {
    it('triggers onLoadMore when sentinel intersects (non-virtualized)', () => {
      const onLoadMore = vi.fn();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          mode='server'
          onLoadMore={onLoadMore}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const observer = getLastObserver();
      expect(observer).toBeDefined();
      act(() => observer?.trigger(true));
      expect(onLoadMore).toHaveBeenCalledTimes(1);
    });

    it('triggers onLoadMore when sentinel intersects (virtualized)', () => {
      const onLoadMore = vi.fn();
      render(
        <div style={{ height: 300 }}>
          <DataView
            data={mockData}
            fields={mockFields}
            defaultSort={defaultSort}
            mode='server'
            onLoadMore={onLoadMore}
          >
            <DataView.List variant='table' columns={mockColumns} virtualized />
          </DataView>
        </div>
      );
      const observer = getLastObserver();
      expect(observer).toBeDefined();
      act(() => observer?.trigger(true));
      expect(onLoadMore).toHaveBeenCalledTimes(1);
    });

    it('does not trigger onLoadMore while loading is true', () => {
      const onLoadMore = vi.fn();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          mode='server'
          loading
          onLoadMore={onLoadMore}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const observer = getLastObserver();
      act(() => observer?.trigger(true));
      expect(onLoadMore).not.toHaveBeenCalled();
    });

    it('does not trigger onLoadMore in client mode', () => {
      const onLoadMore = vi.fn();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          mode='client'
          onLoadMore={onLoadMore}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      // No observer is attached in client mode.
      const observer = getLastObserver();
      if (observer) {
        act(() => observer.trigger(true));
      }
      expect(onLoadMore).not.toHaveBeenCalled();
    });

    it('ignores non-intersecting sentinel entries', () => {
      const onLoadMore = vi.fn();
      render(
        <DataView
          data={mockData}
          fields={mockFields}
          defaultSort={defaultSort}
          mode='server'
          onLoadMore={onLoadMore}
        >
          <DataView.List variant='table' columns={mockColumns} />
        </DataView>
      );
      const observer = getLastObserver();
      act(() => observer?.trigger(false));
      expect(onLoadMore).not.toHaveBeenCalled();
    });
  });

  describe('Virtualization', () => {
    it('accepts estimatedRowHeight as the initial size hint', () => {
      // Smoke test: render with virtualized + estimatedRowHeight and verify
      // the listGrid mounts. The exact pixel math is exercised by
      // @tanstack/react-virtual; we only confirm the prop is honoured.
      const { container } = render(
        <div style={{ height: 300 }}>
          <DataView
            data={mockData}
            fields={mockFields}
            defaultSort={defaultSort}
          >
            <DataView.List
              variant='table'
              columns={mockColumns}
              virtualized
              estimatedRowHeight={88}
            />
          </DataView>
        </div>
      );
      expect(container.querySelector('[role="table"]')).toBeInTheDocument();
    });

    it('renders the sticky group anchor when virtualized + grouped + sticky', () => {
      const { container } = render(
        <div style={{ height: 300 }}>
          <DataView
            data={mockData}
            fields={mockFields}
            defaultSort={defaultSort}
            defaultQuery={{ group_by: ['status'] }}
          >
            <DataView.List
              variant='table'
              columns={mockColumns}
              virtualized
              stickyGroupHeader
            />
          </DataView>
        </div>
      );
      // Anchor is a single dedicated element distinct from the natural group
      // header rows; it carries `aria-hidden` since its content is duplicated
      // by the natural header underneath.
      const anchor = container.querySelector(
        '[class*="listGroupAnchor"][aria-hidden="true"]'
      );
      expect(anchor).not.toBeNull();
    });

    it('does not render the sticky anchor when not grouped', () => {
      const { container } = render(
        <div style={{ height: 300 }}>
          <DataView
            data={mockData}
            fields={mockFields}
            defaultSort={defaultSort}
          >
            <DataView.List
              variant='table'
              columns={mockColumns}
              virtualized
              stickyGroupHeader
            />
          </DataView>
        </div>
      );
      expect(container.querySelector('[class*="listGroupAnchor"]')).toBeNull();
    });

    it('listGrid carries the gridTemplateColumns derived from column widths', () => {
      const widthedColumns: DataViewListColumn<TestData>[] = [
        { accessorKey: 'name', width: '200px' },
        { accessorKey: 'email', width: '1fr' },
        { accessorKey: 'status', width: 'auto' }
      ];
      const { container } = render(
        <div style={{ height: 300 }}>
          <DataView
            data={mockData}
            fields={mockFields}
            defaultSort={defaultSort}
          >
            <DataView.List
              variant='table'
              columns={widthedColumns}
              virtualized
              estimatedRowHeight={40}
            />
          </DataView>
        </div>
      );
      const grid = container.querySelector('[role="table"]') as HTMLElement;
      // gridTemplateColumns is set inline on .listGrid in both modes; virtual
      // rows re-declare it inline so columns stay aligned even when items are
      // absolutely positioned (out of the subgrid flow).
      expect(grid?.style.gridTemplateColumns).toBe('200px 1fr auto');
    });
  });

  describe('Unmanaged display columns', () => {
    // Selection / row-action / drag-handle columns aren't declared as fields
    // (no filter/sort/group/visibility semantics), so they're presentation only.
    // Such accessors must still render via their column spec.
    it('renders header + cells for a column whose accessor is absent from fields', async () => {
      const user = userEvent.setup();
      const onSelect = vi.fn();
      const selectionColumn: DataViewListColumn<TestData> = {
        accessorKey: 'select',
        width: '40px',
        header: () => <span data-testid='sel-header'>SEL</span>,
        cell: ({ row }) => (
          <button
            data-testid={`sel-cell-${(row.original as TestData).id}`}
            onClick={() => onSelect((row.original as TestData).id)}
          >
            x
          </button>
        )
      };
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List
            variant='table'
            columns={[selectionColumn, ...mockColumns]}
          />
        </DataView>
      );
      expect(screen.getByTestId('sel-header')).toBeInTheDocument();
      expect(screen.getByTestId('sel-cell-1')).toBeInTheDocument();
      expect(screen.getByTestId('sel-cell-2')).toBeInTheDocument();
      expect(screen.getByTestId('sel-cell-3')).toBeInTheDocument();
      await user.click(screen.getByTestId('sel-cell-2'));
      expect(onSelect).toHaveBeenCalledWith(2);
    });

    it('exposes table + row to unmanaged column render fns', () => {
      let receivedTable: unknown = null;
      let receivedRowOriginal: unknown = null;
      const selectionColumn: DataViewListColumn<TestData> = {
        accessorKey: 'select',
        header: ({ table }) => {
          receivedTable = table;
          return <span data-testid='sel-header' />;
        },
        cell: ({ row }) => {
          if (receivedRowOriginal === null) receivedRowOriginal = row.original;
          return <span data-testid='sel-cell' />;
        }
      };
      render(
        <DataView data={mockData} fields={mockFields} defaultSort={defaultSort}>
          <DataView.List
            variant='table'
            columns={[selectionColumn, ...mockColumns]}
          />
        </DataView>
      );
      expect(receivedTable).not.toBeNull();
      // First row after default ascending name sort is "Bob Johnson" (id=3).
      expect(receivedRowOriginal).toMatchObject({ id: 3 });
    });
  });

  describe('Restored date filters', () => {
    type Dated = { id: string; when?: string };
    const dated: Dated[] = [
      { id: 'd14', when: '2026-08-14' },
      { id: 'd15', when: '2026-08-15' },
      { id: 'd16', when: '2026-08-16' },
      { id: 'dNone' }
    ];
    const datedFields: DataViewField<Dated>[] = [
      { accessorKey: 'id', label: 'ID', filterable: true },
      {
        accessorKey: 'when',
        label: 'When',
        filterable: true,
        filterType: 'date'
      }
    ];

    const renderRestored = (
      filters: NonNullable<DataViewQuery['filters']>,
      mode: 'client' | 'server' = 'client',
      onQueryChange?: (query: DataViewQuery) => void
    ) =>
      render(
        <DataView
          data={dated}
          fields={datedFields}
          defaultSort={{ name: 'id', order: 'asc' }}
          mode={mode}
          defaultQuery={{ filters }}
          onQueryChange={onQueryChange}
        >
          <DataView.Custom>
            {ctx => (
              <output data-testid='rows'>
                {ctx.table
                  .getRowModel()
                  .rows.map(row => (row.original as Dated).id)
                  .join(',')}
              </output>
            )}
          </DataView.Custom>
        </DataView>
      );

    it('filters rows by a restored date filter', () => {
      renderRestored([{ name: 'when', operator: 'eq', value: '2026-08-15' }]);
      expect(screen.getByTestId('rows')).toHaveTextContent('d15');
    });

    it('emits a restored date filter as a day key', () => {
      const onQueryChange = vi.fn();
      renderRestored(
        [{ name: 'when', operator: 'eq', value: new Date(2026, 7, 15) }],
        'server',
        onQueryChange
      );
      const last = onQueryChange.mock.calls[
        onQueryChange.mock.calls.length - 1
      ]?.[0] as DataViewQuery;
      expect(last.filters?.[0]?.stringValue).toBe('2026-08-15');
    });

    it('leaves a restored string filter as it was sent', () => {
      const onQueryChange = vi.fn();
      renderRestored(
        [{ name: 'id', operator: 'eq', value: 'd15' }],
        'server',
        onQueryChange
      );
      const last = onQueryChange.mock.calls[
        onQueryChange.mock.calls.length - 1
      ]?.[0] as DataViewQuery;
      expect(last.filters?.[0]).toEqual({
        name: 'id',
        operator: 'eq',
        value: 'd15',
        stringValue: 'd15'
      });
    });
  });
});

describe('DataView field filter operations', () => {
  type Dated = { id: string; when?: string };

  const dated: Dated[] = [
    { id: 'd14', when: '2026-08-14' },
    { id: 'd15', when: '2026-08-15' },
    { id: 'd16', when: '2026-08-16' },
    { id: 'dNone' }
  ];

  const only =
    (...values: FilterOperatorTypes[]): FilterOperations =>
    defaults =>
      values.flatMap(value =>
        defaults.filter(operation => operation.value === value)
      );

  const datedFields = (
    filterOperations?: DataViewField<Dated>['filterOperations']
  ): DataViewField<Dated>[] => [
    { accessorKey: 'id', label: 'ID' },
    {
      accessorKey: 'when',
      label: 'When',
      filterable: true,
      filterType: 'date',
      filterOperations
    }
  ];

  const Rows = () => {
    const { table } = useDataViewForTest<Dated>();
    return (
      <output data-testid='rows'>
        {table
          .getRowModel()
          .rows.map(row => (row.original as Dated).id)
          .join(',')}
      </output>
    );
  };

  const addWhenFilter = async (
    fields: DataViewField<Dated>[],
    onQueryChange?: (query: DataViewQuery) => void
  ) => {
    const user = userEvent.setup();
    render(
      <DataView
        data={dated}
        fields={fields}
        defaultSort={{ name: 'id', order: 'asc' }}
        mode={onQueryChange ? 'server' : 'client'}
        onQueryChange={onQueryChange}
      >
        <DataView.Filters />
      </DataView>
    );
    await user.click(screen.getByRole('button', { name: /filter/i }));
    await user.click(await screen.findByRole('menuitem', { name: 'When' }));
  };

  const renderRestored = (
    fields: DataViewField<Dated>[],
    filters: NonNullable<DataViewQuery['filters']>,
    onQueryChange?: (query: DataViewQuery) => void
  ) =>
    render(
      <DataView
        data={dated}
        fields={fields}
        defaultSort={{ name: 'id', order: 'asc' }}
        mode={onQueryChange ? 'server' : 'client'}
        query={{ filters }}
        onQueryChange={onQueryChange}
      >
        <DataView.Filters />
        <Rows />
      </DataView>
    );

  const lastQuery = (onQueryChange: ReturnType<typeof vi.fn>) =>
    onQueryChange.mock.calls[
      onQueryChange.mock.calls.length - 1
    ]?.[0] as DataViewQuery;

  it('offers only the operations the field keeps', async () => {
    await addWhenFilter(datedFields(only('gte', 'lt')));

    const operation = document.querySelector(
      '[data-slot="filter-chip-operation"]'
    ) as Element;
    expect(operation).toHaveTextContent('is on or after');

    fireEvent.click(operation);
    await act(async () => {
      await new Promise(r => setTimeout(r, 0));
    });
    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual([
      'is on or after',
      'is before'
    ]);
  });

  it('adds a filter with the first operation the field offers', async () => {
    const onQueryChange = vi.fn();
    await addWhenFilter(datedFields(only('gte', 'lt')), onQueryChange);

    expect(lastQuery(onQueryChange).filters?.[0]?.operator).toBe('gte');
  });

  it('drops a restored filter whose operation the field does not offer', () => {
    renderRestored(datedFields(only('gte', 'lt')), [
      { name: 'when', operator: 'eq', value: '2026-08-15' }
    ]);

    expect(screen.getByTestId('rows').textContent).toBe('d14,d15,d16,dNone');
    expect(document.querySelector('[data-slot="filter-chip"]')).toBeNull();
  });

  it('keeps a restored filter on a field that sets no operations', () => {
    renderRestored(datedFields(), [
      { name: 'when', operator: 'eq', value: '2026-08-15' }
    ]);

    expect(screen.getByTestId('rows').textContent).toBe('d15');
    expect(document.querySelector('[data-slot="filter-chip"]')).not.toBeNull();
  });

  it('keeps an operation the filter type does not list', () => {
    const onQueryChange = vi.fn();
    render(
      <DataView
        data={dated}
        fields={[
          { accessorKey: 'id', label: 'ID' },
          {
            accessorKey: 'when',
            label: 'When',
            filterable: true,
            filterType: 'string'
          }
        ]}
        defaultSort={{ name: 'id', order: 'asc' }}
        mode='server'
        defaultQuery={{
          filters: [{ name: 'when', operator: 'gt', value: '2026-08-15' }]
        }}
        onQueryChange={onQueryChange}
      >
        <DataView.Filters />
      </DataView>
    );

    expect(lastQuery(onQueryChange).filters?.[0]?.operator).toBe('gt');
    expect(document.querySelector('[data-slot="filter-chip"]')).not.toBeNull();
  });
});
