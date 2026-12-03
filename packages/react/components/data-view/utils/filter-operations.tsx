import { dateFilterFns, toDayKey } from '~/shared/date-filters';
import {
  DateFilterOperatorType,
  EmptyFilterValue,
  FilterDataType,
  FilterOperatorTypes,
  FilterPredicate,
  FilterType,
  FilterTypes,
  FilterValue,
  MultiSelectFilterOperatorType,
  NumberFilterOperatorType,
  SelectFilterOperatorType,
  StringFilterOperatorType
} from '~/types/filters';
import type {
  DataViewFilterOperatorTypes,
  DataViewFilterValue,
  DataViewFilterValues
} from '../data-view.types';

export type FilterFunctionsMap = {
  number: Record<NumberFilterOperatorType, FilterPredicate>;
  string: Record<StringFilterOperatorType, FilterPredicate>;
  date: Record<DateFilterOperatorType, FilterPredicate>;
  select: Record<SelectFilterOperatorType, FilterPredicate>;
  multiselect: Record<MultiSelectFilterOperatorType, FilterPredicate>;
};

export const filterOperationsMap: FilterFunctionsMap = {
  number: {
    eq: (value, filterValue) => Number(value) === Number(filterValue.value),
    neq: (value, filterValue) => Number(value) !== Number(filterValue.value),
    lt: (value, filterValue) => Number(value) < Number(filterValue.value),
    lte: (value, filterValue) => Number(value) <= Number(filterValue.value),
    gt: (value, filterValue) => Number(value) > Number(filterValue.value),
    gte: (value, filterValue) => Number(value) >= Number(filterValue.value)
  },
  string: {
    eq: (value, filterValue) =>
      String(value).toLowerCase() === String(filterValue.value).toLowerCase(),
    neq: (value, filterValue) =>
      String(value).toLowerCase() !== String(filterValue.value).toLowerCase(),
    contains: (value, filterValue) =>
      String(value)
        .toLowerCase()
        .includes(String(filterValue.value).toLowerCase()),
    starts_with: (value, filterValue) =>
      String(value)
        .toLowerCase()
        .startsWith(String(filterValue.value).toLowerCase()),
    ends_with: (value, filterValue) =>
      String(value)
        .toLowerCase()
        .endsWith(String(filterValue.value).toLowerCase())
  },
  date: dateFilterFns,
  select: {
    eq: (value, filterValue) => {
      if (String(filterValue.value) === EmptyFilterValue) return value === '';
      return String(value) === String(filterValue.value);
    },
    neq: (value, filterValue) => {
      if (String(filterValue.value) === EmptyFilterValue) return value !== '';
      return String(value) !== String(filterValue.value);
    }
  },
  // The chip shows a value that is not an array as no option picked.
  multiselect: {
    in: (value, filterValue) => {
      if (!Array.isArray(filterValue.value)) return true;
      return filterValue.value
        .map(option => (option === EmptyFilterValue ? '' : String(option)))
        .includes(String(value));
    },
    notin: (value, filterValue) => {
      if (!Array.isArray(filterValue.value)) return true;
      return !filterValue.value
        .map(option => (option === EmptyFilterValue ? '' : String(option)))
        .includes(String(value));
    }
  }
} as const;

/** The part of a table row that a filter reads. */
export interface FilterableRow {
  getValue: (columnId: string) => unknown;
}

/** Tests one row against a filter. */
export type RowFilterPredicate = (
  row: FilterableRow,
  columnId: string,
  filterValue: FilterValue
) => boolean;

/**
 * The row filter for an operator. A row whose value is an array matches when
 * any item matches, or with `neq` and `notin` when every item does. An empty
 * array is read as `''`.
 */
export function getFilterFn(
  type: FilterTypes,
  operator: FilterOperatorTypes
): RowFilterPredicate | undefined {
  const predicates: Partial<Record<FilterOperatorTypes, FilterPredicate>> =
    filterOperationsMap[type];
  const predicate = predicates[operator];
  if (!predicate) return undefined;
  const matchesEveryItem = operator === 'neq' || operator === 'notin';

  return (row, columnId, filterValue) => {
    const value = row.getValue(columnId);
    if (!Array.isArray(value)) return predicate(value, filterValue);
    const items = value.length > 0 ? value : [''];
    const matches = (item: unknown) => predicate(item, filterValue);
    return matchesEveryItem ? items.every(matches) : items.some(matches);
  };
}

const toStringValue = (value: DataViewFilterValue) =>
  value == null ? undefined : typeof value === 'string' ? value : String(value);

const handleStringBasedTypes = (
  filterType: FilterTypes,
  value: DataViewFilterValue,
  operator?: FilterOperatorTypes | DataViewFilterOperatorTypes
): DataViewFilterValues => {
  switch (filterType) {
    case FilterType.date: {
      const day = toDayKey(value);
      return { value, stringValue: day ?? '' };
    }
    case FilterType.select:
      return {
        stringValue: value === EmptyFilterValue ? '' : toStringValue(value),
        value
      };
    case FilterType.multiselect:
      return {
        value,
        stringValue: (Array.isArray(value) ? value : [])
          .map(v => (v === EmptyFilterValue ? '' : v))
          .join()
      };
    case FilterType.string: {
      const text = toStringValue(value) ?? '';
      let processedValue = toStringValue(value);
      if (operator === 'contains') processedValue = `%${text}%`;
      else if (operator === 'starts_with') processedValue = `${text}%`;
      else if (operator === 'ends_with') processedValue = `%${text}`;
      else if (operator === 'ilike') {
        if (!text.includes('%')) processedValue = `%${text}%`;
      }
      return { stringValue: processedValue, value };
    }
    default:
      return { stringValue: toStringValue(value), value };
  }
};

export const getFilterOperator = ({
  value,
  filterType,
  operator
}: {
  value: DataViewFilterValue;
  filterType?: FilterTypes;
  operator: FilterOperatorTypes;
}): DataViewFilterOperatorTypes => {
  if (value === EmptyFilterValue && filterType === FilterType.select)
    return 'empty';
  if (
    filterType === FilterType.string &&
    (operator === 'contains' ||
      operator === 'starts_with' ||
      operator === 'ends_with')
  ) {
    return 'ilike';
  }
  return operator as DataViewFilterOperatorTypes;
};

export const getFilterValue = ({
  value,
  dataType = 'string',
  filterType = FilterType.string,
  operator
}: {
  value: DataViewFilterValue;
  dataType?: FilterDataType;
  filterType?: FilterTypes;
  operator?: FilterOperatorTypes | DataViewFilterOperatorTypes;
}): DataViewFilterValues => {
  // `numberValue` and `boolValue` hold one value, so a multiselect joins its options into `stringValue`.
  if (filterType !== FilterType.multiselect) {
    if (dataType === 'boolean') return { boolValue: value as boolean, value };
    if (dataType === 'number') return { numberValue: value as number, value };
  }
  return handleStringBasedTypes(filterType, value, operator);
};

export const getDataType = ({
  filterType = FilterType.string,
  dataType = 'string'
}: {
  dataType?: FilterDataType;
  filterType?: FilterTypes;
}): FilterDataType => {
  switch (filterType) {
    case FilterType.multiselect:
    case FilterType.select:
      return dataType;
    case FilterType.date:
      return 'string';
    default:
      return filterType;
  }
};
