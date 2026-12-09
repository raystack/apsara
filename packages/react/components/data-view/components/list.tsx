'use client';

import type {
  CellContext,
  Header,
  RowData,
  Table
} from '@tanstack/react-table';
import { flexRender } from '@tanstack/react-table';
import { cx } from 'class-variance-authority';
import {
  CSSProperties,
  KeyboardEvent,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef
} from 'react';
import { Badge } from '../../badge';
import { Skeleton } from '../../skeleton';
import { useScaling } from '../../theme/use-scaling';
import styles from '../data-view.module.css';
import {
  DataViewListColumn,
  DataViewListProps,
  DataViewRow,
  defaultGroupOption,
  GroupedData
} from '../data-view.types';
import type { DataViewFeatures } from '../features';
import { useDataView } from '../hooks/useDataView';
import { useElementHeight } from '../hooks/useElementHeight';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useStickyGroupAnchor } from '../hooks/useStickyGroupAnchor';
import { useVirtualRows } from '../hooks/useVirtualRows';
import { FilterSummary } from './clear-filters';

function formatGridWidth(width: string | number | undefined) {
  if (width === undefined) return '1fr';
  if (typeof width === 'number') return `${width}px`;
  return width;
}

const GROUP_HEADER_HEIGHT = 34;
const DEFAULT_TABLE_ROW_HEIGHT = 40;
const DEFAULT_LIST_ROW_HEIGHT = 56;

interface DataViewListRowProps<TData extends RowData, TValue> {
  row: DataViewRow<TData>;
  /**
   * The row does not read this prop. A change re-renders the row, so cells
   * that call `row.getIsSelected()` update.
   */
  selected: boolean;
  /**
   * The row's position in the List. A change re-renders the row, so cells
   * that call `row.getDisplayIndex()` update after a sort. Virtualized rows
   * also put it in `data-index` for measuring.
   */
  index: number;
  accessors: string[];
  columnMap: Map<string, DataViewListColumn<TData, TValue>>;
  ariaRole: 'table' | 'list';
  dividers: boolean;
  onRowClick?: (row: TData) => void;
  className?: string;
  cellClassName?: string;
  /** Virtualized rows only: the offset from the top of the body. */
  start?: number;
  measure?: (el: HTMLElement | null) => void;
  gridTemplateColumns?: string;
}

/**
 * One data row. It is memoized, so it skips the List's re-renders until its
 * row data, its selection, its position or the List's columns change.
 * Every prop but `row`, `accessors`, `columnMap`, `onRowClick` and `measure`
 * is primitive.
 */
function DataViewListRowInner<TData extends RowData, TValue>({
  row,
  index,
  accessors,
  columnMap,
  ariaRole,
  dividers,
  onRowClick,
  className,
  cellClassName,
  start,
  measure,
  gridTemplateColumns
}: DataViewListRowProps<TData, TValue>) {
  const isVirtual = start !== undefined;
  const handleRowActivate = () => onRowClick?.(row.original);
  const handleRowKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Only act on keys aimed at the row itself; ignore events bubbling up
    // from interactive children (buttons, links) so they don't also
    // trigger row activation.
    if (event.target !== event.currentTarget) return;
    // Enter and Space both activate, matching a native button.
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault(); // Space would otherwise scroll the page.
      handleRowActivate();
    }
  };

  return (
    <div
      // Keep the structural role (row/listitem) so cells stay associated with
      // their row; a clickable row becomes keyboard-activatable via tabIndex +
      // keydown. Swapping to role="button" would break that association.
      role={ariaRole === 'table' ? 'row' : 'listitem'}
      tabIndex={onRowClick ? 0 : undefined}
      onKeyDown={onRowClick ? handleRowKeyDown : undefined}
      ref={measure}
      data-index={isVirtual ? index : undefined}
      className={cx(
        isVirtual ? styles.listRowVirtual : styles.listRow,
        dividers && styles.listRowDivider,
        onRowClick && styles.clickable,
        className
      )}
      style={
        isVirtual
          ? { transform: `translateY(${start}px)`, gridTemplateColumns }
          : undefined
      }
      onClick={handleRowActivate}
      data-slot='data-view-list-row'
    >
      {accessors.map(accessor => {
        const spec = columnMap.get(accessor);
        const cell = row.getVisibleCells().find(c => c.column.id === accessor);
        let content: React.ReactNode = null;
        if (cell) {
          content = spec?.cell
            ? flexRender(
                spec.cell,
                // The table does not track per-column value types, so cells come back as `unknown`.
                cell.getContext() as CellContext<
                  DataViewFeatures,
                  TData,
                  TValue
                >
              )
            : ((cell.getValue() as React.ReactNode) ?? null);
        } else if (spec?.cell !== undefined) {
          // Unmanaged column (e.g. selection): no TanStack cell, so render the
          // spec's cell with a synthetic context covering the common reads.
          content =
            typeof spec.cell === 'function'
              ? (
                  spec.cell as (ctx: {
                    row: DataViewRow<TData>;
                    table: Table<DataViewFeatures, TData>;
                  }) => React.ReactNode
                )({ row, table: row.table })
              : (spec.cell as React.ReactNode);
        }
        return (
          <div
            role={ariaRole === 'table' ? 'cell' : undefined}
            key={cell?.id ?? accessor}
            className={cx(
              styles.listCell,
              spec?.classNames?.cell,
              cellClassName
            )}
            style={spec?.styles?.cell}
            data-slot='data-view-list-cell'
            data-column={accessor}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
}

function isSameRow<TData extends RowData>(
  a: DataViewRow<TData>,
  b: DataViewRow<TData>
) {
  return (
    a === b ||
    (a.id === b.id &&
      a.original === b.original &&
      a.index === b.index &&
      a.depth === b.depth &&
      a.parentId === b.parentId)
  );
}

/**
 * Compares `row` by its fields, not by object: new `data` and a filter on
 * grouped data build new row objects for unchanged rows. The event handlers
 * of a skipped row keep the old object, where `getDisplayIndex()` returns -1.
 */
function areRowPropsEqual<TData extends RowData, TValue>(
  prev: DataViewListRowProps<TData, TValue>,
  next: DataViewListRowProps<TData, TValue>
) {
  for (const key of Object.keys(next) as (keyof typeof next)[]) {
    if (key !== 'row' && prev[key] !== next[key]) return false;
  }
  return isSameRow(prev.row, next.row);
}

const DataViewListRow = memo(
  DataViewListRowInner,
  areRowPropsEqual
) as unknown as typeof DataViewListRowInner & { displayName?: string };
DataViewListRow.displayName = 'DataView.ListRow';

export function DataViewList<TData extends RowData, TValue = unknown>({
  name,
  variant = 'list',
  showHeaders,
  role,
  fields: fieldsOverride,
  columns,
  estimatedRowHeight,
  virtualized = false,
  showDividers,
  hideGroupHeaders = false,
  stickyGroupHeader = false,
  classNames = {}
}: DataViewListProps<TData, TValue>) {
  const {
    table,
    mode,
    onRowClick,
    isLoading,
    loadingRowCount = 3,
    loadMoreData,
    tableQuery,
    activeView,
    registerFieldsForView,
    hasData
  } = useDataView<TData>();

  // Register per-view field override so the toolbar's effectiveFields reflects
  // this renderer's metadata while it's the active view.
  useEffect(() => {
    if (!name || !fieldsOverride) return;
    return registerFieldsForView(name, fieldsOverride);
  }, [name, fieldsOverride, registerFieldsForView]);

  // Multi-view gate. When `name` is set, render only when this is the active
  // view. When unset (single-renderer mode), always render.
  const isActive = !name || activeView === undefined || activeView === name;

  const isTableVariant = variant === 'table';
  const headersVisible = showHeaders ?? isTableVariant;
  const ariaRole = role ?? (isTableVariant ? 'table' : 'list');
  const dividers = showDividers ?? isTableVariant;

  const visibleLeafColumns = table.getVisibleLeafColumns();

  const columnMap = useMemo(() => {
    const map = new Map<string, DataViewListColumn<TData, TValue>>();
    columns.forEach(c => map.set(c.accessorKey, c));
    return map;
  }, [columns]);

  // Render order from `columns`. TanStack-managed accessors (those declared in
  // root `fields`) gate on the current visibility map. Accessors with no
  // matching field are "unmanaged" display columns (selection, row actions,
  // drag handles, …), so render unconditionally.
  const allLeafColumns = table.getAllLeafColumns();
  const allLeafIds = useMemo(
    () => new Set(allLeafColumns.map(c => c.id)),
    [allLeafColumns]
  );
  const renderedAccessors = useMemo(() => {
    const visibleSet = new Set(visibleLeafColumns.map(c => c.id));
    return columns
      .map(c => c.accessorKey)
      .filter(k => !allLeafIds.has(k) || visibleSet.has(k));
  }, [columns, visibleLeafColumns, allLeafIds]);

  const gridTemplateColumns = useMemo(() => {
    if (renderedAccessors.length === 0) return '1fr';
    return renderedAccessors
      .map(accessor => formatGridWidth(columnMap.get(accessor)?.width))
      .join(' ');
  }, [renderedAccessors, columnMap]);

  const headerGroups = table?.getHeaderGroups() ?? [];
  const lastHeaderGroup = headerGroups[headerGroups.length - 1];
  const headerByAccessor = useMemo(() => {
    const map = new Map<string, Header<DataViewFeatures, TData, TValue>>();
    // The table does not track per-column value types, so headers come back as `unknown`.
    lastHeaderGroup?.headers.forEach(h =>
      map.set(h.column.id, h as Header<DataViewFeatures, TData, TValue>)
    );
    return map;
  }, [lastHeaderGroup]);

  const rowModel = table?.getRowModel();
  const { rows = [] } = rowModel || {};

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  // Measure the column-header row so sticky group elements sit directly under it.
  const [headerMeasureRef, headerHeight] = useElementHeight();

  // Rows are sized by tokens, so the estimates the virtualizer and the sticky
  // group anchor run on follow the theme zoom. An explicit prop is left alone.
  const scaling = useScaling();
  const groupHeaderHeight = GROUP_HEADER_HEIGHT * scaling;
  const effectiveRowHeight =
    estimatedRowHeight ??
    (isTableVariant ? DEFAULT_TABLE_ROW_HEIGHT : DEFAULT_LIST_ROW_HEIGHT) *
      scaling;

  // Group offsets, needed for the sticky group anchor under virtualization.
  const group_by = tableQuery?.group_by?.[0];
  const isGrouped = Boolean(group_by) && group_by !== defaultGroupOption.id;

  const groupHeaderList = useMemo(() => {
    const list: {
      index: number;
      start: number;
      data: GroupedData<TData>;
    }[] = [];
    let offset = 0;
    rows.forEach((row, i) => {
      const isGroupHeader = row.subRows && row.subRows.length > 0;
      if (isGroupHeader) {
        list.push({
          index: i,
          start: offset,
          data: row.original as GroupedData<TData>
        });
      }
      offset += isGroupHeader ? groupHeaderHeight : effectiveRowHeight;
    });
    return list;
  }, [rows, effectiveRowHeight, groupHeaderHeight]);

  const { totalSize, items, measureRef } = useVirtualRows({
    enabled: virtualized,
    rows,
    scrollRef,
    estimatedRowHeight: effectiveRowHeight,
    estimateSize: row => {
      const isGroupHeader = row?.subRows && row.subRows.length > 0;
      return isGroupHeader ? groupHeaderHeight : effectiveRowHeight;
    }
  });

  // Sticky group anchor (virtualized + grouped + opt-in).
  const {
    stickyGroup,
    stickyGroupIndex,
    recompute: recomputeStickyGroup
  } = useStickyGroupAnchor<TData>({
    enabled: virtualized && stickyGroupHeader && isGrouped,
    groupHeaderList,
    scrollContainerRef: scrollRef
  });

  // Single sentinel-based load-more for both virtualized and non-virtualized.
  useInfiniteScroll({
    enabled: isActive && mode === 'server' && Boolean(loadMoreData),
    sentinelRef,
    scrollRef,
    isLoading,
    onLoadMore: loadMoreData
  });

  // Sticky group anchor needs to recompute on scroll only. rAF-throttled so
  // the binary search runs at most once per frame regardless of how fast the
  // scroll events fire (mousewheel can dispatch dozens per frame on macOS).
  const rafIdRef = useRef<number | null>(null);
  const handleScroll = useCallback(() => {
    if (!(virtualized && stickyGroupHeader && isGrouped)) return;
    if (rafIdRef.current !== null) return;
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      recomputeStickyGroup();
    });
  }, [virtualized, stickyGroupHeader, isGrouped, recomputeStickyGroup]);

  useEffect(
    () => () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    },
    []
  );

  if (!isActive) return null;
  // Render nothing when there's truly no data and no loading. The sibling
  // `<DataView.EmptyState>` / `<DataView.ZeroState>` handle messaging.
  if (!hasData) return null;

  const renderHeaderRow = () => {
    if (!headersVisible) return null;
    return (
      <div
        ref={headerMeasureRef}
        role={ariaRole === 'table' ? 'rowgroup' : undefined}
        className={cx(styles.listHeader, classNames.header)}
        data-slot='data-view-list-header'
      >
        <div
          role={ariaRole === 'table' ? 'row' : undefined}
          className={styles.listHeaderRow}
          data-slot='data-view-list-header-row'
        >
          {renderedAccessors.map(accessor => {
            const spec = columnMap.get(accessor);
            const header = headerByAccessor.get(accessor);
            let content: React.ReactNode = null;
            if (header) {
              const source =
                spec?.header !== undefined
                  ? spec.header
                  : header.column.columnDef.header;
              content = flexRender(source, header.getContext());
            } else if (spec?.header !== undefined) {
              // Unmanaged column (e.g. selection): no TanStack header, so render
              // the spec's header with a minimal context.
              content =
                typeof spec.header === 'function'
                  ? (
                      spec.header as (ctx: {
                        table: Table<DataViewFeatures, TData>;
                      }) => React.ReactNode
                    )({ table })
                  : (spec.header as React.ReactNode);
            }
            return (
              <div
                role={ariaRole === 'table' ? 'columnheader' : undefined}
                key={accessor}
                className={cx(
                  styles.listHeaderCell,
                  spec?.classNames?.header,
                  classNames.headerCell
                )}
                style={spec?.styles?.header}
                data-slot='data-view-list-header-cell'
                data-column={accessor}
              >
                {content}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  type RowVisualProps = {
    style?: CSSProperties;
    key?: string;
    /** Virtualizer measure ref (auto-measurement). */
    measure?: (el: HTMLElement | null) => void;
    /** TanStack index, set so the virtualizer can reconcile measurements. */
    dataIndex?: number;
    /** When true, swap subgrid styles for inline grid-template-columns. */
    isVirtual?: boolean;
    hidden?: boolean;
  };

  const renderGroupHeader = (
    row: DataViewRow<TData>,
    props: RowVisualProps = {}
  ) => {
    const { style, key, measure, dataIndex, isVirtual, hidden } = props;
    const data = row.original as GroupedData<unknown>;
    const isStickyInFlow = !virtualized && stickyGroupHeader;
    const composedStyle: CSSProperties = {
      ...style,
      ...(isStickyInFlow ? { top: headerHeight } : null),
      ...(hidden ? { visibility: 'hidden' } : null)
    };
    return (
      <div
        key={key ?? row.id}
        ref={measure}
        data-index={dataIndex}
        className={cx(
          isVirtual ? styles.listGroupHeaderVirtual : styles.listGroupHeader,
          isStickyInFlow && styles.listGroupHeaderSticky,
          classNames.groupHeader
        )}
        style={composedStyle}
        aria-hidden={hidden || undefined}
        data-slot='data-view-list-group-header'
      >
        {data?.label}
        {data?.showGroupCount ? (
          <Badge size='mini' color='neutral'>
            {data?.count}
          </Badge>
        ) : null}
      </div>
    );
  };

  const renderDataRow = (
    row: DataViewRow<TData>,
    index: number,
    virtual?: { key: string; start: number }
  ) => (
    <DataViewListRow
      key={virtual?.key ?? row.id}
      row={row}
      selected={row.getIsSelected()}
      index={index}
      accessors={renderedAccessors}
      columnMap={columnMap}
      ariaRole={ariaRole}
      dividers={dividers}
      onRowClick={onRowClick}
      className={classNames.row}
      cellClassName={classNames.cell}
      start={virtual?.start}
      measure={measureRef}
      gridTemplateColumns={virtual ? gridTemplateColumns : undefined}
    />
  );

  const renderLoaderRows = () => {
    if (!isLoading) return null;
    const count = Math.max(1, loadingRowCount);
    return Array.from({ length: count }, (_, i) => (
      <div
        key={`__loader-${i}`}
        role={ariaRole === 'table' ? 'row' : 'listitem'}
        className={cx(styles.listLoaderRow, dividers && styles.listRowDivider)}
        aria-busy='true'
        style={{ minHeight: effectiveRowHeight }}
        data-slot='data-view-list-loader-row'
      >
        {renderedAccessors.map(accessor => {
          const spec = columnMap.get(accessor);
          return (
            <div
              role={ariaRole === 'table' ? 'cell' : undefined}
              key={accessor}
              className={cx(
                styles.listCell,
                spec?.classNames?.cell,
                classNames.cell
              )}
              style={spec?.styles?.cell}
              data-slot='data-view-list-cell'
              data-column={accessor}
            >
              <Skeleton containerClassName={styles.skeletonFill} />
            </div>
          );
        })}
      </div>
    ));
  };

  const renderVirtualBody = () => (
    <div
      role={ariaRole === 'table' ? 'rowgroup' : undefined}
      className={styles.listBodyVirtual}
      style={{ height: totalSize }}
      data-slot='data-view-list-body'
    >
      {stickyGroup && stickyGroupHeader ? (
        <div
          aria-hidden='true'
          className={cx(styles.listGroupAnchor, classNames.groupHeader)}
          style={{ top: headerHeight }}
          data-slot='data-view-list-group-header'
        >
          {stickyGroup.label}
          {stickyGroup.showGroupCount ? (
            <Badge color='neutral'>{stickyGroup.count}</Badge>
          ) : null}
        </div>
      ) : null}
      {items.map(item => {
        const row = rows[item.index];
        if (!row) return null;
        const isGroupHeader = row.subRows && row.subRows.length > 0;
        const key = row.id + '-' + item.index;
        if (isGroupHeader) {
          if (hideGroupHeaders) return null;
          const hidden = stickyGroupIndex === item.index;
          return renderGroupHeader(row, {
            style: { transform: `translateY(${item.start}px)` },
            key,
            measure: measureRef,
            dataIndex: item.index,
            isVirtual: true,
            hidden
          });
        }
        return renderDataRow(row, item.index, { key, start: item.start });
      })}
    </div>
  );

  const renderFlatBody = () => (
    <div
      role={ariaRole === 'table' ? 'rowgroup' : undefined}
      className={styles.listBody}
      data-slot='data-view-list-body'
    >
      {rows.map((row, index) => {
        const isGroupHeader = row.subRows && row.subRows.length > 0;
        if (isGroupHeader) {
          return hideGroupHeaders ? null : renderGroupHeader(row);
        }
        return renderDataRow(row, index);
      })}
    </div>
  );

  return (
    <div
      ref={scrollRef}
      className={cx(styles.listRoot, classNames.root)}
      onScroll={handleScroll}
      data-slot='data-view-list'
    >
      <div
        role={ariaRole}
        className={styles.listGrid}
        style={{ gridTemplateColumns }}
        data-slot='data-view-list-grid'
      >
        {renderHeaderRow()}
        {virtualized ? renderVirtualBody() : renderFlatBody()}
        {renderLoaderRows()}
        {/* Sentinel: fires onLoadMore via IntersectionObserver in server mode. */}
        <div
          ref={sentinelRef}
          className={styles.listSentinel}
          aria-hidden='true'
          data-slot='data-view-list-sentinel'
        />
      </div>
      <FilterSummary />
    </div>
  );
}

DataViewList.displayName = 'DataView.List';
