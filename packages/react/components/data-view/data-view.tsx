'use client';

import { mergeProps, useRender } from '@base-ui/react';
import { useControlled } from '@base-ui/utils/useControlled';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import {
  type ColumnVisibilityState,
  type RowData,
  type RowSelectionState,
  type TableOptions,
  type Updater,
  useTable
} from '@tanstack/react-table';
import { cx } from 'class-variance-authority';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createChangeDetails } from '~/shared/change-details';

import { DataViewClearFilters } from './components/clear-filters';
import { DataViewCustom } from './components/custom';
import { DisplayAccess } from './components/display-access';
import { DisplayControls } from './components/display-controls';
import { DataViewEmptyState } from './components/empty-state';
import { Filters } from './components/filters';
import { DataViewList } from './components/list';
import { DataViewSearch } from './components/search';
import { DataViewTimeline } from './components/timeline';
import { Toolbar } from './components/toolbar';
import { DataViewZeroState } from './components/zero-state';
import { DataViewContext } from './context';
import styles from './data-view.module.css';
import {
  DataViewContextType,
  DataViewField,
  DataViewProps,
  DataViewQuery,
  DataViewViewChangeDetails,
  defaultGroupOption,
  InternalQuery,
  TableQueryUpdateFn
} from './data-view.types';
import { type DataViewFeatures, dataViewFeatures } from './features';
import {
  hasActiveQuery as computeHasActiveQuery,
  createRowIdResolver,
  fieldsToColumnDefs,
  getDefaultTableQuery,
  getInitialColumnVisibility,
  groupData,
  hasQueryChanged,
  isGroupRowData,
  isSameQuery,
  searchFilterFn,
  toColumnFiltersState,
  toSortingState,
  transformToDataViewQuery
} from './utils';

function DataViewRoot<TData extends RowData>({
  data = [],
  fields,
  query,
  defaultQuery,
  mode = 'client',
  loading = false,
  totalRowCount,
  loadingRowCount = 3,
  defaultSort,
  children,
  onQueryChange,
  onLoadMore,
  onRowClick,
  onColumnVisibilityChange,
  onRowSelectionChange,
  getRowId,
  views,
  defaultView,
  view,
  onViewChange,
  groupByResolvers,
  className,
  render,
  ref,
  ...props
}: DataViewProps<TData>) {
  const defaultTableQuery = useMemo(
    () => getDefaultTableQuery(defaultSort, defaultQuery, fields),
    [defaultSort, defaultQuery, fields]
  );

  // Active view (controlled / uncontrolled).
  const [activeView, setActiveViewUnwrapped] = useControlled<
    string | undefined
  >({
    controlled: view,
    default: defaultView ?? views?.[0]?.value,
    name: 'DataView',
    state: 'view'
  });
  const setActiveView = useCallback(
    (
      next: string,
      details: DataViewViewChangeDetails = createChangeDetails('none')
    ) => {
      setActiveViewUnwrapped(next);
      onViewChange?.(next, details);
    },
    [onViewChange, setActiveViewUnwrapped]
  );

  // Per-view field overrides registered by mounted renderers.
  const [fieldsByView, setFieldsByView] = useState<
    Record<string, DataViewField<TData>[]>
  >({});

  const registerFieldsForView = useCallback(
    (name: string, override: DataViewField<TData>[]) => {
      setFieldsByView(prev => {
        if (prev[name] === override) return prev;
        return { ...prev, [name]: override };
      });
      return () => {
        setFieldsByView(prev => {
          if (!(name in prev)) return prev;
          const next = { ...prev };
          delete next[name];
          return next;
        });
      };
    },
    []
  );

  const effectiveFields = useMemo(() => {
    if (activeView && fieldsByView[activeView]) return fieldsByView[activeView];
    return fields;
  }, [activeView, fieldsByView, fields]);

  const initialColumnVisibility = useMemo(
    () => getInitialColumnVisibility(fields),
    [fields]
  );

  const [columnVisibility, setColumnVisibilityState] =
    useState<ColumnVisibilityState>(initialColumnVisibility);

  const handleColumnVisibilityChange = useCallback(
    (value: Updater<ColumnVisibilityState>) => {
      setColumnVisibilityState(prev => {
        const newValue = typeof value === 'function' ? value(prev) : value;
        onColumnVisibilityChange?.(newValue);
        return newValue;
      });
    },
    [onColumnVisibilityChange]
  );

  const [rowSelection, setRowSelectionState] = useState<RowSelectionState>({});

  const handleRowSelectionChange = useCallback(
    (value: Updater<RowSelectionState>) => {
      setRowSelectionState(prev => {
        const newValue = typeof value === 'function' ? value(prev) : value;
        onRowSelectionChange?.(newValue);
        return newValue;
      });
    },
    [onRowSelectionChange]
  );

  const [currentQuery, setCurrentQuery] = useControlled<
    DataViewQuery | undefined
  >({
    controlled: query,
    default: defaultQuery,
    name: 'DataView',
    state: 'query'
  });
  const [tableQuery, setTableQuery] = useState<InternalQuery>(() =>
    getDefaultTableQuery(defaultSort, currentQuery, fields)
  );
  // The query `tableQuery` last matched. `tableQuery` also keeps filters that
  // have no value yet, which the query leaves out, so it follows a new query
  // only when the query differs from it.
  const [syncedQuery, setSyncedQuery] = useState(currentQuery);
  // Server mode reports the first query on mount, so the first page can load.
  const [reportedQuery, setReportedQuery] = useState<InternalQuery | null>(
    mode === 'server' ? null : tableQuery
  );
  if (currentQuery !== syncedQuery) {
    setSyncedQuery(currentQuery);
    // A copy of the reported query, for example from the URL, keeps `tableQuery`.
    if (!isSameQuery(currentQuery, transformToDataViewQuery(tableQuery))) {
      const next = getDefaultTableQuery(defaultSort, currentQuery, fields);
      if (hasQueryChanged(tableQuery, next)) {
        setTableQuery(next);
        setReportedQuery(next);
      }
    }
  }

  // One memo per slice: the row models compare slices by identity, so a new
  // filter array would run the filters on every row again.
  const sorting = useMemo(
    () => toSortingState(tableQuery.sort),
    [tableQuery.sort]
  );
  const columnFilters = useMemo(
    () => toColumnFiltersState(tableQuery.filters),
    [tableQuery.filters]
  );

  const onDisplaySettingsReset = useCallback(() => {
    setTableQuery(prev => ({
      ...prev,
      ...defaultTableQuery,
      sort: [defaultSort],
      group_by: [defaultGroupOption.id]
    }));
    handleColumnVisibilityChange(initialColumnVisibility);
  }, [
    defaultSort,
    defaultTableQuery,
    initialColumnVisibility,
    handleColumnVisibilityChange
  ]);

  const group_by = tableQuery.group_by?.[0];
  const isGrouped = Boolean(group_by) && group_by !== defaultGroupOption.id;

  // Column defs are derived from EFFECTIVE fields so toolbar + headless filter/
  // sort/visibility reflect the active view's metadata override.
  const columnDefs = useMemo(
    () => fieldsToColumnDefs<TData>(effectiveFields),
    [effectiveFields]
  );

  const groupedData = useMemo(
    () => groupData(data, group_by, effectiveFields, groupByResolvers),
    [data, group_by, effectiveFields, groupByResolvers]
  );

  // StrictMode runs the mount effect twice with the same `reportedQuery`.
  const lastReportRef = useRef<InternalQuery | null>(null);
  useEffect(() => {
    if (
      !hasQueryChanged(reportedQuery, tableQuery) ||
      lastReportRef.current === tableQuery
    )
      return;
    lastReportRef.current = tableQuery;
    const next = transformToDataViewQuery(tableQuery);
    onQueryChange?.(next, createChangeDetails('none'));
    setReportedQuery(tableQuery);
    setSyncedQuery(next);
    setCurrentQuery(next);
  }, [tableQuery, reportedQuery, onQueryChange, setCurrentQuery]);

  const resolveRowId = useMemo(() => createRowIdResolver(getRowId), [getRowId]);

  // `useTable` returns a new table object whenever this object changes, and the
  // table is part of the context value.
  const tableOptions = useMemo(
    (): TableOptions<DataViewFeatures, TData> => ({
      features: dataViewFeatures,
      data: groupedData as unknown as TData[],
      columns: columnDefs,
      getRowId: resolveRowId,
      // Group rows render without cells, so they have no checkbox, so keeping them
      // unselectable keeps `rowSelection` one key per data row.
      enableRowSelection: row => !isGroupRowData(row.original),
      getSubRows: row => (isGroupRowData<TData>(row) ? row.subRows : undefined),
      manualSorting: mode === 'server',
      manualFiltering: mode === 'server',
      globalFilterFn: searchFilterFn,
      onColumnVisibilityChange: handleColumnVisibilityChange,
      onRowSelectionChange: handleRowSelectionChange,
      initialState: { columnVisibility: initialColumnVisibility },
      // A group row matches when one of its data rows does, so grouped data
      // filters from the leaves. That builds a new object for every row, so
      // flat data filters from the root, which keeps the row objects.
      filterFromLeafRows: isGrouped,
      state: {
        sorting,
        columnFilters,
        globalFilter: tableQuery.search,
        columnVisibility,
        rowSelection,
        expanded: isGrouped ? true : undefined
      }
    }),
    [
      groupedData,
      columnDefs,
      resolveRowId,
      mode,
      handleColumnVisibilityChange,
      handleRowSelectionChange,
      initialColumnVisibility,
      sorting,
      columnFilters,
      tableQuery.search,
      columnVisibility,
      rowSelection,
      isGrouped
    ]
  );
  const table = useTable(tableOptions);

  const updateTableQuery = useCallback((fn: TableQueryUpdateFn) => {
    setTableQuery(prev => fn(prev));
  }, []);

  const loadMoreData = useCallback(() => {
    if (mode === 'server' && onLoadMore) onLoadMore();
  }, [mode, onLoadMore]);

  const rowCount = (() => {
    try {
      return table.getRowModel().rows.length;
    } catch {
      return data.length;
    }
  })();

  const hasData = rowCount > 0 || loading;

  // List rows and Timeline cards are memoized against `onRowClick`, so an
  // inline handler would re-render all of them on each render of the parent.
  const stableRowClick = useStableCallback(onRowClick);
  const handleRowClick = onRowClick ? stableRowClick : undefined;

  const hasActiveQueryFlag = useMemo(
    () => computeHasActiveQuery(tableQuery, defaultSort),
    [tableQuery, defaultSort]
  );

  const isZeroState = !hasData && !hasActiveQueryFlag;
  const isEmptyState = !hasData && hasActiveQueryFlag;

  // The filter bar shows whenever there's data OR an active query. The pure
  // zero state (no data + no query) keeps the surface clean.
  const shouldShowFilters = hasData || hasActiveQueryFlag;

  const contextValue: DataViewContextType<TData> = useMemo(
    () => ({
      table,
      fields: effectiveFields,
      rootFields: fields,
      data,
      mode,
      isLoading: loading,
      loadMoreData,
      tableQuery,
      updateTableQuery,
      onDisplaySettingsReset,
      defaultSort,
      totalRowCount,
      loadingRowCount,
      onRowClick: handleRowClick,
      shouldShowFilters,
      columnVisibility,
      setColumnVisibility: handleColumnVisibilityChange,
      rowSelection,
      setRowSelection: handleRowSelectionChange,
      views,
      activeView,
      setActiveView,
      registerFieldsForView,
      hasData,
      hasActiveQuery: hasActiveQueryFlag,
      isZeroState,
      isEmptyState
    }),
    [
      table,
      effectiveFields,
      fields,
      data,
      mode,
      loading,
      loadMoreData,
      tableQuery,
      updateTableQuery,
      onDisplaySettingsReset,
      defaultSort,
      totalRowCount,
      loadingRowCount,
      handleRowClick,
      shouldShowFilters,
      columnVisibility,
      handleColumnVisibilityChange,
      rowSelection,
      handleRowSelectionChange,
      views,
      activeView,
      setActiveView,
      registerFieldsForView,
      hasData,
      hasActiveQueryFlag,
      isZeroState,
      isEmptyState
    ]
  );

  const element = useRender({
    defaultTagName: 'div',
    ref,
    render,
    props: mergeProps<'div'>(
      {
        className: cx(styles.root, className),
        'data-slot': 'data-view',
        children
      } as useRender.ComponentProps<'div'>,
      props
    )
  });

  return (
    <DataViewContext
      value={contextValue as unknown as DataViewContextType<RowData>}
    >
      {element}
    </DataViewContext>
  );
}

DataViewRoot.displayName = 'DataView';

// biome-ignore lint/suspicious/noShadowRestrictedNames: public component name intentionally matches the package export
export const DataView = Object.assign(DataViewRoot, {
  List: DataViewList,
  Timeline: DataViewTimeline,
  Custom: DataViewCustom,
  DisplayAccess: DisplayAccess,
  EmptyState: DataViewEmptyState,
  ZeroState: DataViewZeroState,
  ClearFilters: DataViewClearFilters,
  Toolbar: Toolbar,
  Search: DataViewSearch,
  Filters: Filters,
  DisplayControls: DisplayControls
});
