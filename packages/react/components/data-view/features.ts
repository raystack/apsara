import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createExpandedRowModel,
  createFilteredRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  makeObjectMap,
  type Row,
  type RowData,
  type RowModel,
  rowExpandingFeature,
  rowSelectionFeature,
  rowSortingFeature,
  type Table,
  tableFeatures
} from '@tanstack/react-table';

const features = tableFeatures({
  columnVisibilityFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowExpandingFeature,
  rowSelectionFeature
});

function keepLeafRows<TData extends RowData>(
  table: Table<typeof features, TData>
) {
  type DataViewRow = Row<typeof features, TData>;
  const getFilteredRowModel = createFilteredRowModel<typeof features, TData>()(
    table
  );
  let filtered: RowModel<typeof features, TData> | undefined;
  let result: RowModel<typeof features, TData> | undefined;
  return () => {
    const next = getFilteredRowModel();
    if (next === filtered && result) return result;
    filtered = next;
    const core = table.getCoreRowModel();
    if (next === core || !table.options.filterFromLeafRows) {
      result = next;
      return result;
    }
    const flatRows: DataViewRow[] = [];
    const rowsById = makeObjectMap<DataViewRow>();
    const visit = (rows: DataViewRow[]) =>
      rows.map(row => {
        const leaf = core.rowsById[row.id];
        const kept = leaf && leaf.subRows.length === 0 ? leaf : row;
        flatRows.push(kept);
        rowsById[kept.id] = kept;
        if (kept === row) row.subRows = visit(row.subRows);
        return kept;
      });
    result = { rows: visit(next.rows), flatRows, rowsById };
    return result;
  };
}

export const dataViewFeatures = tableFeatures({
  ...features,
  filteredRowModel: keepLeafRows,
  sortedRowModel: createSortedRowModel(),
  expandedRowModel: createExpandedRowModel()
});

export type DataViewFeatures = typeof dataViewFeatures;
