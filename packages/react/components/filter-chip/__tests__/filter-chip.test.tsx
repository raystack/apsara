import { reset as resetBaseUiLog } from '@base-ui/utils/error';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { defaultFormatValue } from '~/components/calendar-preview/calendar-preview-root';
import { getAllSlots, getSlot } from '~/test-utils/data-slots';
import { FilterType } from '~/types/filters';
import { FilterChip } from '../filter-chip';
import styles from '../filter-chip.module.css';

describe('FilterChip', () => {
  describe('Rendering', () => {
    it('renders with label', () => {
      render(<FilterChip label='Name' />);
      expect(screen.getByText('Name')).toBeInTheDocument();
    });

    it('applies outline variant classes by default', () => {
      const { container } = render(<FilterChip label='Test' />);
      const chip = container.querySelector(`.${styles.chip}`);
      expect(chip).toBeInTheDocument();
      expect(chip).toHaveClass(styles['variant-outline']);
    });

    it('applies text variant', () => {
      const { container } = render(<FilterChip label='Test' variant='text' />);
      const chip = container.querySelector(`.${styles.chip}`);
      expect(chip).toBeInTheDocument();
      expect(chip).toHaveAttribute('data-variant', 'text');
    });

    it('applies custom className', () => {
      const { container } = render(
        <FilterChip label='Test' className='custom-chip' />
      );
      const chip = container.querySelector('.custom-chip');
      expect(chip).toBeInTheDocument();
      expect(chip).toHaveClass(styles.chip);
    });

    it('renders leading icon when provided', () => {
      const icon = <span data-testid='filter-icon'>📅</span>;
      render(<FilterChip label='Date' leadingIcon={icon} />);

      expect(screen.getByTestId('filter-icon')).toBeInTheDocument();
      expect(screen.getByText('📅')).toBeInTheDocument();
    });
  });

  describe('Operation', () => {
    const flushMicrotasks = async () =>
      await new Promise(r => setTimeout(r, 0));

    const operationText = async (ui: React.ReactElement) => {
      const { container } = render(ui);
      await act(flushMicrotasks);
      return getSlot(container, 'filter-chip-operation')?.textContent;
    };

    it('shows the operation named by the prop', async () => {
      expect(
        await operationText(<FilterChip label='Name' operation='neq' />)
      ).toBe('is not');
    });

    it('falls back to the first operation when the type does not have it', async () => {
      expect(
        await operationText(<FilterChip label='Name' operation='in' />)
      ).toBe('is');
    });

    it('shows the first operation when the prop is absent', async () => {
      expect(await operationText(<FilterChip label='Name' />)).toBe('is');
    });

    it('reads the operation from a custom list', async () => {
      expect(
        await operationText(
          <FilterChip
            label='Name'
            operations={[
              { value: 'eq', label: 'is' },
              { value: 'neq', label: 'is not' }
            ]}
            operation='neq'
          />
        )
      ).toBe('is not');
    });

    it('starts on the default operation', async () => {
      expect(
        await operationText(<FilterChip label='Name' defaultOperation='neq' />)
      ).toBe('is not');
    });

    it('falls back to the first operation when the list does not have the default', async () => {
      expect(
        await operationText(<FilterChip label='Name' defaultOperation='in' />)
      ).toBe('is');
    });

    it('prefers the operation prop over the default', async () => {
      expect(
        await operationText(
          <FilterChip label='Name' operation='eq' defaultOperation='neq' />
        )
      ).toBe('is');
    });

    it('changes the operation the default started on', async () => {
      const onOperationChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Name'
          defaultOperation='neq'
          onOperationChange={onOperationChange}
        />
      );
      await act(flushMicrotasks);

      fireEvent.click(getSlot(container, 'filter-chip-operation') as Element);
      await act(flushMicrotasks);
      const item = screen.getByLabelText('Filter Name contains');
      fireEvent.pointerDown(item);
      fireEvent.click(item);
      await act(flushMicrotasks);

      expect(onOperationChange).toHaveBeenCalledWith(
        'contains',
        expect.objectContaining({ reason: expect.any(String) })
      );
      expect(getSlot(container, 'filter-chip-operation')).toHaveTextContent(
        'contains'
      );
    });
  });

  describe('Operations', () => {
    const operationText = (ui: React.ReactElement) => {
      const { container } = render(ui);
      return getSlot(container, 'filter-chip-operation')?.textContent;
    };

    it('replaces the operations with the array given', () => {
      expect(
        operationText(
          <FilterChip
            label='Name'
            operations={[{ value: 'eq', label: 'matches' }]}
          />
        )
      ).toBe('matches');
    });

    it('calls the function with the operations of the column type', () => {
      expect(
        operationText(
          <FilterChip
            label='Name'
            operations={defaults => defaults.slice(-1)}
          />
        )
      ).toBe('ends with');
    });

    it('moves to the first operation when the list drops the selected one', () => {
      const onOperationChange = vi.fn();
      const { rerender, container } = render(
        <FilterChip
          label='Name'
          onOperationChange={onOperationChange}
          operations={[
            { value: 'eq', label: 'is' },
            { value: 'neq', label: 'is not' }
          ]}
        />
      );
      expect(getSlot(container, 'filter-chip-operation')).toHaveTextContent(
        'is'
      );

      rerender(
        <FilterChip
          label='Name'
          onOperationChange={onOperationChange}
          operations={[{ value: 'neq', label: 'is not' }]}
        />
      );

      expect(getSlot(container, 'filter-chip-operation')).toHaveTextContent(
        'is not'
      );
      expect(onOperationChange).toHaveBeenCalledWith(
        'neq',
        expect.objectContaining({ reason: 'none' })
      );
    });

    it('does not warn when the list changes', () => {
      // Base UI logs each message once per process, so earlier tests can hide it.
      resetBaseUiLog();
      const error = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      const { rerender } = render(
        <FilterChip
          label='Name'
          operations={[
            { value: 'eq', label: 'is' },
            { value: 'neq', label: 'is not' }
          ]}
        />
      );
      rerender(
        <FilterChip
          label='Name'
          operations={[{ value: 'neq', label: 'is not' }]}
        />
      );

      expect(error).not.toHaveBeenCalled();
      error.mockRestore();
    });

    it('tells the parent when the list drops the operation it holds', () => {
      const onOperationChange = vi.fn();
      const chip = (operations: { value: string; label: string }[]) => (
        <FilterChip
          label='Name'
          operation='eq'
          onOperationChange={onOperationChange}
          operations={operations}
        />
      );
      const { rerender, container } = render(
        chip([
          { value: 'eq', label: 'is' },
          { value: 'neq', label: 'is not' }
        ])
      );
      expect(onOperationChange).not.toHaveBeenCalled();

      rerender(chip([{ value: 'neq', label: 'is not' }]));

      expect(onOperationChange).toHaveBeenCalledWith(
        'neq',
        expect.objectContaining({ reason: 'none' })
      );
      expect(getSlot(container, 'filter-chip-operation')).toHaveTextContent(
        'is not'
      );
    });

    it('keeps an operation the column type does not list', () => {
      const onOperationChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Name'
          operation='gt'
          onOperationChange={onOperationChange}
        />
      );

      expect(onOperationChange).not.toHaveBeenCalled();
      expect(getSlot(container, 'filter-chip-operation')).toHaveTextContent(
        'is'
      );
    });

    it('keeps the empty operation, which no list has', () => {
      const onOperationChange = vi.fn();
      render(
        <FilterChip
          label='Name'
          columnType='select'
          operation='empty'
          onOperationChange={onOperationChange}
          operations={[
            { value: 'eq', label: 'is' },
            { value: 'neq', label: 'is not' }
          ]}
        />
      );

      expect(onOperationChange).not.toHaveBeenCalled();
    });

    it('reports the first operation when the list does not have the one it is given', () => {
      const onOperationChange = vi.fn();
      render(
        <FilterChip
          label='Name'
          operation='gt'
          onOperationChange={onOperationChange}
          operations={[
            { value: 'eq', label: 'is' },
            { value: 'neq', label: 'is not' }
          ]}
        />
      );

      expect(onOperationChange).toHaveBeenCalledWith(
        'eq',
        expect.objectContaining({ reason: 'none' })
      );
    });

    it('does not change the operations of the column type', () => {
      render(
        <FilterChip label='Name' operations={defaults => defaults.reverse()} />
      );

      const { container } = render(<FilterChip label='Name' />);
      expect(getSlot(container, 'filter-chip-operation')).toHaveTextContent(
        'is'
      );
    });

    it('does not change the labels of the column type', () => {
      render(
        <FilterChip
          label='Name'
          operations={defaults => {
            defaults[0].label = 'matches';
            return defaults;
          }}
        />
      );

      const { container } = render(<FilterChip label='Name' />);
      expect(getSlot(container, 'filter-chip-operation')).toHaveTextContent(
        'is'
      );
    });

    it('keeps a selection the new list still offers', () => {
      const onOperationChange = vi.fn();
      const { rerender } = render(
        <FilterChip
          label='Name'
          onOperationChange={onOperationChange}
          operations={[
            { value: 'eq', label: 'is' },
            { value: 'neq', label: 'is not' }
          ]}
        />
      );
      rerender(
        <FilterChip
          label='Name'
          onOperationChange={onOperationChange}
          operations={[
            { value: 'eq', label: 'is' },
            { value: 'contains', label: 'contains' }
          ]}
        />
      );

      expect(onOperationChange).not.toHaveBeenCalled();
    });

    it('falls back to the column type when the function returns nothing', () => {
      const { container } = render(
        <FilterChip label='Name' operations={() => []} />
      );
      expect(getSlot(container, 'filter-chip-operation')).toHaveAttribute(
        'aria-label',
        'Name filter operation'
      );
    });
  });

  describe('Remove Functionality', () => {
    it('shows remove button when onRemove is provided', () => {
      const onRemove = vi.fn();
      render(<FilterChip label='Name' onRemove={onRemove} />);

      const removeButton = screen.getByRole('button', {
        name: 'Remove Name filter'
      });
      expect(removeButton).toBeInTheDocument();
    });

    it('calls onRemove when remove button is clicked', () => {
      const onRemove = vi.fn();
      render(<FilterChip label='Name' onRemove={onRemove} />);

      const removeButton = screen.getByRole('button', {
        name: 'Remove Name filter'
      });
      fireEvent.click(removeButton);

      expect(onRemove).toHaveBeenCalledTimes(1);
    });

    it('does not show remove button when onRemove is not provided', () => {
      render(<FilterChip label='Name' />);

      const removeButton = screen.queryByRole('button', {
        name: 'Remove Name filter'
      });
      expect(removeButton).not.toBeInTheDocument();
    });
  });

  describe('String Filter Type', () => {
    it('renders input field for string type', () => {
      const { container } = render(
        <FilterChip label='Name' columnType={FilterType.string} />
      );

      const input = container.querySelector(
        `.${styles.inputFieldWrapper} input`
      );
      expect(input).toBeInTheDocument();
    });

    it('handles value change for string input', () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Name'
          columnType={FilterType.string}
          onValueChange={onValueChange}
        />
      );

      const input = container.querySelector(
        `.${styles.inputFieldWrapper} input`
      ) as HTMLInputElement;
      fireEvent.change(input, { target: { value: 'test value' } });

      expect(onValueChange).toHaveBeenCalledWith(
        'test value',
        expect.objectContaining({ operation: expect.any(String) })
      );
    });

    it('shows initial value for string input', () => {
      const { container } = render(
        <FilterChip
          label='Name'
          value='initial value'
          columnType={FilterType.string}
        />
      );

      const input = container.querySelector(
        `.${styles.inputFieldWrapper} input`
      );
      expect(input).toHaveValue('initial value');
    });

    it('follows a controlled value', () => {
      const onValueChange = vi.fn();
      const { container, rerender } = render(
        <FilterChip label='Name' value='one' onValueChange={onValueChange} />
      );
      const input = container.querySelector(
        `.${styles.inputFieldWrapper} input`
      ) as HTMLInputElement;

      fireEvent.change(input, { target: { value: 'typed' } });
      expect(onValueChange).toHaveBeenCalledWith('typed', expect.anything());
      expect(input).toHaveValue('one');

      rerender(<FilterChip label='Name' value='two' />);
      expect(input).toHaveValue('two');
    });
  });

  describe('Operation', () => {
    it('starts at defaultOperation and reports a change with details', async () => {
      const onOperationChange = vi.fn();
      render(
        <FilterChip
          label='Status'
          columnType={FilterType.select}
          defaultOperation='neq'
          onOperationChange={onOperationChange}
        />
      );
      const trigger = getSlot(document.body, 'filter-chip-operation');
      expect(trigger).toHaveTextContent('is not');

      fireEvent.click(trigger as Element);
      await act(async () => {
        await new Promise(r => setTimeout(r, 0));
      });
      await userEvent.click(screen.getByRole('option', { name: /is$/ }));
      expect(onOperationChange).toHaveBeenCalledWith(
        'eq',
        expect.objectContaining({ reason: expect.any(String) })
      );
      expect(trigger).toHaveTextContent(/^is$/);
    });

    it('shows a controlled operation', () => {
      const { rerender } = render(
        <FilterChip
          label='Status'
          columnType={FilterType.select}
          operation='eq'
        />
      );
      const trigger = getSlot(document.body, 'filter-chip-operation');
      expect(trigger).toHaveTextContent(/^is$/);

      rerender(
        <FilterChip
          label='Status'
          columnType={FilterType.select}
          operation='neq'
        />
      );
      expect(trigger).toHaveTextContent('is not');
    });
  });

  describe('Select Filter Type', () => {
    it('shows and reports option values with their own type', async () => {
      const onValueChange = vi.fn();
      render(
        <FilterChip
          label='Priority'
          columnType={FilterType.multiselect}
          value={[1]}
          options={[
            { label: 'One', value: 1 },
            { label: 'Two', value: 2 }
          ]}
          onValueChange={onValueChange}
        />
      );
      const flush = () =>
        act(async () => {
          await new Promise(r => setTimeout(r, 0));
        });
      fireEvent.click(getSlot(document.body, 'filter-chip-value') as Element);
      await flush();
      expect(screen.getByRole('option', { name: 'One' })).toHaveAttribute(
        'aria-selected',
        'true'
      );

      await userEvent.click(screen.getByRole('option', { name: 'Two' }));
      await flush();
      expect(onValueChange).toHaveBeenLastCalledWith(
        [1, 2],
        expect.objectContaining({ operation: 'in' })
      );
    });
  });

  describe('Number Filter Type', () => {
    const getInput = (container: HTMLElement) =>
      container.querySelector(
        `.${styles.inputFieldWrapper} input`
      ) as HTMLInputElement;

    it('emits a number, not a string, for numeric input', () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Size'
          columnType={FilterType.number}
          onValueChange={onValueChange}
        />
      );

      fireEvent.change(getInput(container), { target: { value: '42' } });

      expect(onValueChange).toHaveBeenCalledWith(
        42,
        expect.objectContaining({ operation: expect.any(String) })
      );
    });

    it('rejects non-numeric input', () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Size'
          columnType={FilterType.number}
          onValueChange={onValueChange}
        />
      );

      const input = getInput(container);
      fireEvent.change(input, { target: { value: 'abc' } });

      expect(onValueChange).not.toHaveBeenCalled();
      expect(input).toHaveValue('');
    });

    it('rejects a partially numeric paste wholesale', () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Size'
          columnType={FilterType.number}
          onValueChange={onValueChange}
        />
      );

      const input = getInput(container);
      fireEvent.change(input, { target: { value: '12ab' } });

      expect(onValueChange).not.toHaveBeenCalled();
      expect(input).toHaveValue('');
    });

    it('keeps intermediate states typeable', () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Size'
          columnType={FilterType.number}
          onValueChange={onValueChange}
        />
      );

      const input = getInput(container);

      fireEvent.change(input, { target: { value: '-' } });
      expect(input).toHaveValue('-');

      fireEvent.change(input, { target: { value: '1.' } });
      expect(input).toHaveValue('1.');

      expect(onValueChange).toHaveBeenNthCalledWith(
        1,
        '-',
        expect.objectContaining({ operation: expect.any(String) })
      );
      expect(onValueChange).toHaveBeenNthCalledWith(
        2,
        1,
        expect.objectContaining({ operation: expect.any(String) })
      );
    });

    it('emits a trailing decimal as the number it parses to', () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Size'
          columnType={FilterType.number}
          onValueChange={onValueChange}
        />
      );

      const input = getInput(container);

      fireEvent.change(input, { target: { value: '1.' } });
      expect(onValueChange).toHaveBeenLastCalledWith(
        1,
        expect.objectContaining({ operation: expect.any(String) })
      );

      fireEvent.change(input, { target: { value: '1.5' } });
      expect(onValueChange).toHaveBeenLastCalledWith(
        1.5,
        expect.objectContaining({ operation: expect.any(String) })
      );
    });

    it('rejects a second decimal point', () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Size'
          columnType={FilterType.number}
          onValueChange={onValueChange}
        />
      );

      const input = getInput(container);
      fireEvent.change(input, { target: { value: '1.2' } });
      fireEvent.change(input, { target: { value: '1.2.' } });

      expect(input).toHaveValue('1.2');
      expect(onValueChange).toHaveBeenCalledTimes(1);
    });

    it('rejects input that parses to Infinity', () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Size'
          columnType={FilterType.number}
          onValueChange={onValueChange}
        />
      );

      const input = getInput(container);
      fireEvent.change(input, { target: { value: '9'.repeat(309) } });

      expect(onValueChange).not.toHaveBeenCalled();
      expect(input).toHaveValue('');
    });

    it('shows a numeric value without an exponent', () => {
      const { container: small } = render(
        <FilterChip label='Size' value={1e-7} columnType={FilterType.number} />
      );
      const { container: large } = render(
        <FilterChip label='Size' value={1e21} columnType={FilterType.number} />
      );

      expect(getInput(small)).toHaveValue('0.0000001');
      expect(getInput(large)).toHaveValue('1000000000000000000000');
    });

    it('shows a numeric value and starts empty for a non-numeric one', () => {
      const { container: numeric } = render(
        <FilterChip label='Size' value={-1.5} columnType={FilterType.number} />
      );
      const { container: nonNumeric } = render(
        <FilterChip label='Size' value='abc' columnType={FilterType.number} />
      );

      expect(getInput(numeric)).toHaveValue('-1.5');
      expect(getInput(nonNumeric)).toHaveValue('');
    });

    it('emits an empty string when the field is cleared', () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Size'
          value={7}
          columnType={FilterType.number}
          onValueChange={onValueChange}
        />
      );

      fireEvent.change(getInput(container), { target: { value: '' } });

      expect(onValueChange).toHaveBeenCalledWith(
        '',
        expect.objectContaining({ operation: expect.any(String) })
      );
    });
  });

  describe('Date Filter Type', () => {
    it('renders the calendar without crashing when no value is set', () => {
      expect(() =>
        render(<FilterChip label='Created' columnType={FilterType.date} />)
      ).not.toThrow();
      expect(screen.getByPlaceholderText('Select date')).toBeInTheDocument();
    });

    it.each([
      ['a serialized string', '2026-05-27'],
      ['an epoch number', new Date(2026, 4, 27).getTime()],
      ['a Date', new Date(2026, 4, 27)],
      [
        'an object with a numeric valueOf',
        { valueOf: () => new Date(2026, 4, 27).getTime() }
      ]
    ])('shows %s as its day', (_label, value) => {
      render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          value={value as never}
        />
      );
      expect(
        screen.getByDisplayValue(
          defaultFormatValue(new Date(2026, 4, 27), 'day')
        )
      ).toBeInTheDocument();
    });

    it.each([
      ['an unparseable string', 'not-a-date'],
      ['an invalid Date', new Date('')],
      ['a year above 9999', new Date(10000, 0, 1)],
      ['a timestamp in a year above 9999', Date.UTC(10000, 6, 1)],
      [
        'an object whose valueOf throws',
        {
          valueOf() {
            throw new TypeError('valueOf');
          }
        }
      ]
    ])('renders %s as unselected instead of crashing', (_label, value) => {
      expect(() =>
        render(
          <FilterChip
            label='Created'
            columnType={FilterType.date}
            value={value as never}
          />
        )
      ).not.toThrow();
      expect(screen.getByPlaceholderText('Select date')).toHaveValue('');
    });

    it('opens the calendar on 31 December 9999', () => {
      render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          value={new Date(9999, 11, 31)}
        />
      );
      const input = screen.getByPlaceholderText('Select date');
      act(() => input.focus());
      expect(isOpen()).toBe(true);
    });

    it('renders a value that is past 9999 in calendarProps.timeZone as unselected', () => {
      /* In UTC the value is still in 9999, so only the calendar zone rejects it. */
      const previous = process.env.TZ;
      process.env.TZ = 'UTC';
      try {
        expect(() =>
          render(
            <FilterChip
              label='Created'
              columnType={FilterType.date}
              value={new Date(Date.UTC(9999, 11, 31, 20))}
              calendarProps={{ timeZone: 'Pacific/Kiritimati' }}
            />
          )
        ).not.toThrow();
        expect(screen.getByPlaceholderText('Select date')).toHaveValue('');
      } finally {
        if (previous === undefined) delete process.env.TZ;
        else process.env.TZ = previous;
      }
    });

    it('forwards calendarProps to the calendar', () => {
      render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          value={new Date(2026, 4, 27)}
          calendarProps={{
            formatValue: (date, timeZone) =>
              `${date.getDate()} ${timeZone ?? 'local'}`
          }}
        />
      );
      expect(screen.getByDisplayValue('27 local')).toBeInTheDocument();
    });

    it('emits the typed date', () => {
      const onValueChange = vi.fn();
      render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          onValueChange={onValueChange}
        />
      );
      const input = screen.getByPlaceholderText('Select date');
      fireEvent.change(input, { target: { value: '27 May 2026' } });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onValueChange).toHaveBeenCalledWith(
        new Date(2026, 4, 27),
        expect.objectContaining({ operation: expect.any(String) })
      );
    });

    it('emits an empty value when the date is cleared', () => {
      const onValueChange = vi.fn();
      render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          defaultValue={new Date(2026, 4, 27)}
          onValueChange={onValueChange}
        />
      );
      const input = screen.getByPlaceholderText('Select date');
      fireEvent.change(input, { target: { value: '' } });
      fireEvent.blur(input);
      expect(onValueChange).toHaveBeenCalledWith(
        '',
        expect.objectContaining({ operation: expect.any(String) })
      );
      expect(input).toHaveValue('');
    });

    const isOpen = () =>
      getSlot(document.body, 'calendar-preview-content') !== null;
    const clickDay = (day: string) => {
      const cell = getAllSlots(document.body, 'calendar-preview-day').find(
        one =>
          getSlot(one, 'calendar-preview-day-number')?.textContent === day &&
          !one.hasAttribute('data-outside')
      ) as HTMLElement;
      fireEvent.pointerDown(cell);
      act(() => cell.focus());
      fireEvent.click(cell);
    };

    it('closes the calendar when a day is picked', async () => {
      const onValueChange = vi.fn();
      render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          value={new Date(2026, 4, 27)}
          onValueChange={onValueChange}
        />
      );
      const input = screen.getByPlaceholderText('Select date');
      act(() => input.focus());
      expect(isOpen()).toBe(true);
      clickDay('12');
      expect(onValueChange).toHaveBeenCalledWith(
        new Date(2026, 4, 12),
        expect.objectContaining({ operation: expect.any(String) })
      );
      await act(() => new Promise(resolve => setTimeout(resolve, 100)));
      expect(isOpen()).toBe(false);
    });

    it('keeps the calendar open when the picked day is cleared', () => {
      render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          value={new Date(2026, 4, 27)}
        />
      );
      fireEvent.focus(screen.getByPlaceholderText('Select date'));
      clickDay('27');
      expect(isOpen()).toBe(true);
    });

    it('forwards slotProps to the input and the popup', () => {
      const { container } = render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          calendarProps={{
            slotProps: {
              input: {
                placeholder: 'Pick a day',
                classNames: { container: 'custom-input' }
              },
              popover: { className: 'custom-popup' }
            }
          }}
        />
      );
      const input = screen.getByPlaceholderText('Pick a day');
      expect(container.querySelector('.custom-input')).toHaveClass(
        styles.dateField
      );
      fireEvent.focus(input);
      expect(
        getSlot(document.body, 'calendar-preview-content')?.querySelector(
          '.custom-popup'
        )
      ).toBeInTheDocument();
    });

    it('shows the calendar icon only with showCalendarIcon', () => {
      const icons = (showCalendarIcon?: boolean) =>
        render(
          <FilterChip
            label='Created'
            columnType={FilterType.date}
            calendarProps={{ showCalendarIcon }}
          />
        ).container.querySelectorAll('[data-slot="filter-chip-value"] svg')
          .length;
      expect(icons()).toBe(0);
      expect(icons(true)).toBe(1);
    });

    it('reports a typed error through onValidityChange', () => {
      const onValidityChange = vi.fn();
      render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          calendarProps={{ slotProps: { input: { onValidityChange } } }}
        />
      );
      const input = screen.getByPlaceholderText('Select date');
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: 'not a date' } });
      expect(onValidityChange).toHaveBeenLastCalledWith({
        valid: false,
        reason: 'unparseable',
        message: 'Invalid date'
      });
      fireEvent.change(input, { target: { value: '27 May 2026' } });
      expect(onValidityChange).toHaveBeenLastCalledWith({ valid: true });
    });

    it('keeps a typed error when a string value rerenders the chip', () => {
      function Parent() {
        const [error, setError] = useState<string>();
        return (
          <>
            <span data-testid='error'>{error}</span>
            <FilterChip
              label='Created'
              columnType={FilterType.date}
              value='2026-05-27'
              calendarProps={{
                slotProps: {
                  input: {
                    onValidityChange: validity => setError(validity.message)
                  }
                }
              }}
            />
          </>
        );
      }
      render(<Parent />);
      const input = screen.getByDisplayValue(
        defaultFormatValue(new Date(2026, 4, 27), 'day')
      );
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: 'not a date' } });
      expect(input).toHaveValue('not a date');
      expect(screen.getByTestId('error')).toHaveTextContent('Invalid date');
    });

    it('does not select a day when slotProps.input is disabled', () => {
      const onValueChange = vi.fn();
      render(
        <FilterChip
          label='Created'
          columnType={FilterType.date}
          value={new Date(2026, 4, 27)}
          onValueChange={onValueChange}
          calendarProps={{ slotProps: { input: { disabled: true } } }}
        />
      );
      fireEvent.click(
        getSlot(document.body, 'calendar-preview-trigger') as HTMLElement
      );
      if (isOpen()) clickDay('12');
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });

  describe('Virtualized options', () => {
    const OPTIONS = Array.from({ length: 1000 }, (_, i) => ({
      value: i,
      label: `Label ${i}`
    }));
    const original = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'offsetHeight'
    );

    /* jsdom gives every element a zero size, so the virtualizer shows no rows. */
    beforeAll(() => {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
        configurable: true,
        get: () => 320
      });
    });

    afterAll(() => {
      if (original) {
        Object.defineProperty(HTMLElement.prototype, 'offsetHeight', original);
      }
    });

    it('renders only the visible options and keeps the option type', async () => {
      const onValueChange = vi.fn();
      const { container } = render(
        <FilterChip
          label='Owner'
          columnType={FilterType.multiselect}
          options={OPTIONS}
          onValueChange={onValueChange}
          selectProps={{ autocomplete: true, virtualized: true }}
        />
      );
      const trigger = getSlot(container, 'filter-chip-value') as HTMLElement;
      await act(async () => {
        fireEvent.click(trigger);
      });
      const options = screen.getAllByRole('option');
      expect(options.length).toBeLessThan(OPTIONS.length);

      await act(async () => {
        fireEvent.pointerDown(options[2]);
        fireEvent.click(options[2]);
      });
      expect(onValueChange).toHaveBeenCalledWith([2], expect.anything());
      expect(trigger).toHaveTextContent('Label 2');
    });

    it('keeps its own options when selectProps has items', async () => {
      const { container } = render(
        <FilterChip
          label='Owner'
          columnType={FilterType.select}
          options={OPTIONS}
          selectProps={{
            autocomplete: true,
            virtualized: true,
            // @ts-expect-error `items` is not a prop of `selectProps`.
            items: [{ value: 'other', label: 'Other' }]
          }}
        />
      );
      const trigger = getSlot(container, 'filter-chip-value') as HTMLElement;
      await act(async () => {
        fireEvent.click(trigger);
      });
      expect(screen.getAllByRole('option')[0]).toHaveTextContent('Label 0');
    });
  });

  describe('Slot props', () => {
    const flush = () =>
      act(async () => {
        await new Promise(r => setTimeout(r, 0));
      });

    it('passes valueContent to the value popup', async () => {
      render(
        <FilterChip
          label='Priority'
          columnType={FilterType.select}
          options={[{ label: 'One', value: 1 }]}
          slotProps={{ valueContent: { className: 'value-popup' } }}
        />
      );
      fireEvent.click(getSlot(document.body, 'filter-chip-value') as Element);
      await flush();
      const option = screen.getByRole('option', { name: 'One' });
      const content = option.closest('[data-slot="select-content"]');
      expect(content).toHaveClass('value-popup');
      expect(content).toHaveAttribute('data-variant', 'filter');
    });

    it('passes operationContent to the operation popup', async () => {
      const { container } = render(
        <FilterChip
          label='Name'
          slotProps={{ operationContent: { className: 'operation-popup' } }}
        />
      );
      await flush();
      fireEvent.click(getSlot(container, 'filter-chip-operation') as Element);
      await flush();
      const content = screen
        .getByLabelText('Filter Name contains')
        .closest('[data-slot="select-content"]');
      expect(content).toHaveClass('operation-popup');
    });
  });

  describe('Forwarded HTML attributes', () => {
    it('forwards arbitrary HTML attributes onto the root div', () => {
      render(
        <FilterChip
          label='Name'
          id='my-filter'
          data-testid='filter-root'
          title='Tooltip'
        />
      );

      const root = screen.getByTestId('filter-root');
      expect(root).toHaveAttribute('id', 'my-filter');
      expect(root).toHaveAttribute('title', 'Tooltip');
    });
  });
});
