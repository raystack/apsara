'use client';

import { cx } from 'class-variance-authority';
import { useCallback } from 'react';
import { FilterOperation, FilterOperator } from '~/types/filters';
import { Select, type SelectContentProps } from '../select';
import type { SelectChangeEventDetails } from '../select/select-root';
import { Text } from '../text';
import styles from './filter-chip.module.css';

interface OperationProps {
  label: string;
  value?: FilterOperation;
  onChange: (
    operation: FilterOperation,
    eventDetails: SelectChangeEventDetails
  ) => void;
  operations: FilterOperator<string>[];
  showAlternateLabel?: boolean;
  contentProps?: Omit<SelectContentProps, 'children'>;
}

export const Operation = ({
  label,
  value,
  onChange,
  operations,
  showAlternateLabel = false,
  contentProps
}: OperationProps) => {
  const operationValue = value?.value ?? '';

  const handleValueChange = useCallback(
    (newValue: string, eventDetails: SelectChangeEventDetails) => {
      const operation = operations.find(o => o.value === newValue);
      if (operation) onChange(operation, eventDetails);
    },
    [operations, onChange]
  );

  if (operations.length === 1)
    return (
      <Text
        color='secondary'
        className={cx(styles.selectValue, styles.operationValue)}
        data-slot='filter-chip-operation'
      >
        {operations[0].label}
      </Text>
    );

  return (
    <Select
      value={operationValue}
      onValueChange={handleValueChange}
      aria-labelledby={`${label}-label`}
    >
      <Select.Trigger
        variant='text'
        className={cx(styles.selectValue, styles.operationValue)}
        aria-label={`${label} filter operation`}
        iconProps={{
          style: {
            display: 'none'
          }
        }}
        data-slot='filter-chip-operation'
      >
        <Select.Value
          placeholder='Select operation'
          className={styles.operationText}
          data-slot='filter-chip-operation-text'
        />
      </Select.Trigger>
      <Select.Content {...contentProps} data-variant='filter'>
        {operations.map(operation => {
          return (
            <Select.Item
              key={operation.value}
              value={operation.value}
              aria-label={`Filter ${label} ${operation.label}`}
            >
              {showAlternateLabel && operation?.alternateLabel
                ? operation.alternateLabel
                : operation.label}
            </Select.Item>
          );
        })}
      </Select.Content>
    </Select>
  );
};
