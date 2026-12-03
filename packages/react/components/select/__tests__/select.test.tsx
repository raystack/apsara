import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import labelStyles from '../../label/label.module.css';
import { Select } from '../select';
import { SelectRootProps, useSelectContext } from '../select-root';

vi.mock('../select-root', async importOriginal => {
  const actual = await importOriginal<typeof import('../select-root')>();
  return { ...actual, useSelectContext: vi.fn(actual.useSelectContext) };
});

// Mock scrollIntoView for test environment
Object.defineProperty(Element.prototype, 'scrollIntoView', {
  value: vi.fn(),
  writable: true
});

const flushMicrotasks = async () => await new Promise(r => setTimeout(r, 0));

const TRIGGER_TEXT = 'Select a fruit';
const FRUIT_OPTIONS = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana' },
  { value: 'blueberry', label: 'Blueberry' },
  { value: 'grapes', label: 'Grapes' },
  { value: 'pineapple', label: 'Pineapple' }
];

const BasicSelect = ({ ...props }: SelectRootProps) => {
  return (
    <Select {...props}>
      <Select.Trigger>
        <Select.Value placeholder={TRIGGER_TEXT} />
      </Select.Trigger>
      <Select.Content>
        <Select.Group>
          {FRUIT_OPTIONS.map(option => (
            <Select.Item key={option.value} value={option.value}>
              {option.label}
            </Select.Item>
          ))}
        </Select.Group>
      </Select.Content>
    </Select>
  );
};

const openSelect = async (user: ReturnType<typeof userEvent.setup>) => {
  const trigger = screen.getByRole('combobox');
  await user.click(trigger);
  await screen.findByRole('listbox');
};

describe('Select', () => {
  describe('Basic Rendering', () => {
    it('renders select trigger', () => {
      render(<BasicSelect />);
      const trigger = screen.getByRole('combobox');
      expect(trigger).toBeInTheDocument();
      expect(screen.getByText(TRIGGER_TEXT)).toBeInTheDocument();
    });

    it('renders with custom className on trigger', () => {
      render(
        <Select>
          <Select.Trigger className='custom-trigger'>
            <Select.Value placeholder='Select' />
          </Select.Trigger>
        </Select>
      );

      const trigger = screen.getByRole('combobox');
      expect(trigger).toHaveClass('custom-trigger');
    });

    it('shows content when trigger is clicked', async () => {
      render(<BasicSelect />);
      const user = userEvent.setup();
      await openSelect(user);

      expect(screen.getByRole('listbox')).toBeInTheDocument();
      FRUIT_OPTIONS.forEach(option => {
        expect(screen.getByText(option.label)).toBeInTheDocument();
      });
    });
  });

  describe('Positioning', () => {
    it.each([
      false,
      true
    ])('forwards positioner props to the positioner (autocomplete: %s)', async autocomplete => {
      render(
        <Select autocomplete={autocomplete}>
          <Select.Trigger>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
          <Select.Content positionMethod='fixed'>
            <Select.Item value='apple'>Apple</Select.Item>
          </Select.Content>
        </Select>
      );
      fireEvent.click(screen.getByLabelText('Select option'));
      await flushMicrotasks();

      expect(
        document.querySelector('[data-slot="select-positioner"]')
      ).toHaveStyle({ position: 'fixed' });
    });
  });

  describe('Label', () => {
    it('labels the trigger', async () => {
      render(
        <Select>
          <Select.Label>Fruit</Select.Label>
          <Select.Trigger aria-label={undefined}>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
          <Select.Content>
            <Select.Item value='apple'>Apple</Select.Item>
          </Select.Content>
        </Select>
      );
      await flushMicrotasks();

      const label = screen.getByText('Fruit');
      expect(screen.getByRole('combobox')).toHaveAttribute(
        'aria-labelledby',
        expect.stringContaining(label.id)
      );
    });

    it('renders the Label component with its props', () => {
      const { container } = render(
        <Select>
          <Select.Label required={false}>Fruit</Select.Label>
          <Select.Trigger>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
        </Select>
      );

      const label = container.querySelector('[data-slot="select-label"]');
      expect(label?.tagName).toBe('LABEL');
      expect(label).toHaveClass(labelStyles.label);
      expect(label).toHaveTextContent('(optional)');
    });
  });

  describe('Empty', () => {
    const EmptySelect = ({
      withItem,
      ...props
    }: SelectRootProps & { withItem: boolean }) => (
      <Select {...props}>
        <Select.Trigger>
          <Select.Value placeholder={TRIGGER_TEXT} />
        </Select.Trigger>
        <Select.Content>
          <Select.Empty>No fruit found</Select.Empty>
          {withItem && <Select.Item value='apple'>Apple</Select.Item>}
        </Select.Content>
      </Select>
    );

    it('shows its content only when the list has no items', async () => {
      const { rerender } = render(<EmptySelect withItem />);
      await flushMicrotasks();
      expect(screen.queryByText('No fruit found')).not.toBeInTheDocument();

      rerender(<EmptySelect withItem={false} />);
      await flushMicrotasks();
      expect(screen.getByText('No fruit found')).toBeInTheDocument();
    });

    it('shows its content only when no item matches the search', async () => {
      const user = userEvent.setup();
      render(<EmptySelect autocomplete withItem />);

      fireEvent.click(screen.getByLabelText('Select option'));
      await flushMicrotasks();
      expect(screen.queryByText('No fruit found')).not.toBeInTheDocument();

      await user.type(screen.getByPlaceholderText('Search...'), 'zzz');
      await flushMicrotasks();
      expect(screen.getByText('No fruit found')).toBeInTheDocument();
      expect(screen.queryAllByRole('option')).toHaveLength(0);
    });
  });

  describe('Single Selection', () => {
    it('displays selected value in trigger', async () => {
      render(<BasicSelect defaultValue='apple' />);
      await flushMicrotasks();

      const trigger = screen.getByRole('combobox');
      expect(trigger).toHaveTextContent('Apple');
    });

    it('works as controlled component', async () => {
      const handleValueChange = vi.fn();
      render(<BasicSelect value='apple' onValueChange={handleValueChange} />);
      await flushMicrotasks();

      const trigger = screen.getByRole('combobox');
      expect(trigger).toHaveTextContent('Apple');
    });

    it('selects option when clicked', async () => {
      const handleValueChange = vi.fn();
      render(
        <BasicSelect defaultValue='apple' onValueChange={handleValueChange} />
      );
      const user = userEvent.setup();
      await openSelect(user);

      const options = screen.getAllByRole('option');
      await user.click(options[1]);
      await flushMicrotasks();

      expect(handleValueChange).toHaveBeenCalledWith(
        'banana',
        expect.objectContaining({ reason: 'item-press' })
      );
      expect(handleValueChange).toHaveBeenCalledTimes(1);
    });

    it('keeps the value when onValueChange cancels the change', async () => {
      render(
        <BasicSelect
          defaultValue='apple'
          onValueChange={(_, eventDetails) => eventDetails.cancel()}
        />
      );
      const user = userEvent.setup();
      await openSelect(user);

      await user.click(screen.getAllByRole('option')[1]);
      await flushMicrotasks();

      expect(screen.getByRole('combobox')).toHaveTextContent('Apple');
    });

    it('closes content after selection', async () => {
      render(<BasicSelect />);
      const user = userEvent.setup();
      await openSelect(user);

      expect(screen.getByRole('listbox')).toBeInTheDocument();

      const options = screen.getAllByRole('option');
      await user.click(options[1]);
      await flushMicrotasks();

      // Base UI keeps the popup in the DOM and toggles visibility.
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  describe('Multiple Selection', () => {
    it('supports multiple selection', async () => {
      const handleValueChange = vi.fn();
      render(<BasicSelect multiple onValueChange={handleValueChange} />);
      const user = userEvent.setup();
      await openSelect(user);

      const options = screen.getAllByRole('option');

      await user.click(options[1]);
      await flushMicrotasks();
      expect(handleValueChange).toHaveBeenCalledWith(
        ['banana'],
        expect.anything()
      );

      await user.click(options[4]);
      await flushMicrotasks();
      expect(handleValueChange).toHaveBeenCalledWith(
        ['banana', 'pineapple'],
        expect.anything()
      );

      const optionsAfterSelection = screen.getAllByRole('option');
      expect(optionsAfterSelection[1]).toHaveAttribute('aria-selected', 'true');
      expect(optionsAfterSelection[4]).toHaveAttribute('aria-selected', 'true');
    });

    it('allows deselecting items in multiple mode', async () => {
      const handleValueChange = vi.fn();
      render(<BasicSelect multiple onValueChange={handleValueChange} />);
      const user = userEvent.setup();
      await openSelect(user);

      const options = screen.getAllByRole('option');

      await user.click(options[1]);
      await flushMicrotasks();
      expect(handleValueChange).toHaveBeenCalledWith(
        ['banana'],
        expect.anything()
      );

      await user.click(options[1]);
      await flushMicrotasks();
      expect(handleValueChange).toHaveBeenCalledWith([], expect.anything());
    });

    it('renders a checkbox indicator that reflects selection state', async () => {
      const user = userEvent.setup();
      render(<BasicSelect multiple />);
      await openSelect(user);

      const options = screen.getAllByRole('option');
      // One checkbox per item (the hidden native input is aria-hidden).
      expect(within(options[1]).getAllByRole('checkbox')).toHaveLength(1);

      const checkbox = within(options[1]).getByRole('checkbox');
      expect(checkbox).toHaveAttribute('aria-checked', 'false');

      await user.click(options[1]);
      await flushMicrotasks();
      expect(
        within(screen.getAllByRole('option')[1]).getByRole('checkbox')
      ).toHaveAttribute('aria-checked', 'true');
    });

    it('keeps the item checkbox out of the tab order', async () => {
      const user = userEvent.setup();
      render(<BasicSelect multiple />);
      await openSelect(user);

      const option = screen.getAllByRole('option')[0];
      expect(within(option).getByRole('checkbox')).toHaveAttribute(
        'tabindex',
        '-1'
      );
    });

    it('fires onValueChange exactly once per click on an option', async () => {
      const handleValueChange = vi.fn();
      render(<BasicSelect multiple onValueChange={handleValueChange} />);
      const user = userEvent.setup();
      await openSelect(user);

      await user.click(screen.getAllByRole('option')[1]);
      await flushMicrotasks();
      expect(handleValueChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('Keyboard Navigation', () => {
    it('opens with Enter key', async () => {
      const user = userEvent.setup();
      render(<BasicSelect />);

      const trigger = screen.getByRole('combobox');
      trigger.focus();
      await user.keyboard('{Enter}');

      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });

    it('opens with Space key', async () => {
      const user = userEvent.setup();
      render(<BasicSelect />);

      const trigger = screen.getByRole('combobox');
      trigger.focus();
      await user.keyboard(' ');

      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });

    it('closes with Escape key', async () => {
      const user = userEvent.setup();
      render(<BasicSelect />);
      await openSelect(user);

      await user.keyboard('{Escape}');

      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('selects option with Enter key', async () => {
      const user = userEvent.setup();
      const handleValueChange = vi.fn();
      render(
        <BasicSelect defaultValue='apple' onValueChange={handleValueChange} />
      );
      await openSelect(user);

      const options = screen.getAllByRole('option');
      options[1].focus();
      await user.keyboard('{Enter}');
      await flushMicrotasks();

      expect(handleValueChange).toHaveBeenCalledWith(
        'banana',
        expect.anything()
      );
      expect(handleValueChange).toHaveBeenCalledTimes(1);
    });

    it('navigates options with arrow keys', async () => {
      const user = userEvent.setup();
      const handleValueChange = vi.fn();
      render(
        <BasicSelect defaultValue='apple' onValueChange={handleValueChange} />
      );
      await openSelect(user);

      // Ensure keyboard events target the listbox.
      const options = screen.getAllByRole('option');
      options[0]?.focus();
      await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
      await flushMicrotasks();

      expect(handleValueChange).toHaveBeenCalledWith(
        'blueberry',
        expect.anything()
      );
    });
  });

  describe('Autocomplete Mode', () => {
    it('renders search input in autocomplete mode', async () => {
      render(<BasicSelect autocomplete />);

      const trigger = screen.getByLabelText('Select option');
      fireEvent.click(trigger);
      await flushMicrotasks();

      expect(screen.getByRole('listbox')).toBeInTheDocument();
      const searchInput = screen.getByPlaceholderText('Search...');
      expect(searchInput).toBeInTheDocument();
    });

    it('filters options based on search', async () => {
      const user = userEvent.setup();
      render(<BasicSelect autocomplete />);

      const trigger = screen.getByLabelText('Select option');
      fireEvent.click(trigger);
      await flushMicrotasks();

      const searchInput = screen.getByPlaceholderText('Search...');
      await user.type(searchInput, 'app');
      await flushMicrotasks();

      const options = screen.getAllByRole('option');
      expect(options.length).toBe(2);
      expect(options[0]).toHaveTextContent('Apple');
      expect(options[1]).toHaveTextContent('Pineapple');
    });

    it('filters options by a controlled inputValue', async () => {
      const onInputValueChange = vi.fn();
      render(
        <Select
          autocomplete
          inputValue='app'
          onInputValueChange={onInputValueChange}
        >
          <Select.Trigger>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
          <Select.Content>
            {FRUIT_OPTIONS.map(option => (
              <Select.Item key={option.value} value={option.value}>
                {option.label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      );

      fireEvent.click(screen.getByLabelText('Select option'));
      await flushMicrotasks();
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'b' }
      });
      await flushMicrotasks();

      expect(onInputValueChange).toHaveBeenCalledWith(
        'b',
        expect.objectContaining({ reason: 'input-change' })
      );
      const options = screen.getAllByRole('option');
      expect(options.length).toBe(2);
      expect(options[0]).toHaveTextContent('Apple');
      expect(options[1]).toHaveTextContent('Pineapple');
    });

    it('shows a controlled inputValue in the search input', async () => {
      render(<BasicSelect autocomplete inputValue='app' />);

      fireEvent.click(screen.getByLabelText('Select option'));
      await flushMicrotasks();
      const searchInput = screen.getByPlaceholderText('Search...');
      fireEvent.change(searchInput, { target: { value: 'b' } });
      await flushMicrotasks();

      expect(searchInput).toHaveValue('app');
    });

    it('shows and filters by defaultInputValue', async () => {
      render(<BasicSelect autocomplete defaultInputValue='app' />);

      fireEvent.click(screen.getByLabelText('Select option'));
      await flushMicrotasks();

      expect(screen.getByPlaceholderText('Search...')).toHaveValue('app');
      const options = screen.getAllByRole('option');
      expect(options.length).toBe(2);
      expect(options[0]).toHaveTextContent('Apple');
      expect(options[1]).toHaveTextContent('Pineapple');
    });
  });

  describe('Preset Values', () => {
    const getValue = (container: HTMLElement) =>
      container.querySelector('[data-slot="select-value"]');

    it.each([
      { defaultValue: ['apple', 'banana'] },
      { value: ['apple', 'banana'] },
      { defaultValue: ['apple', 'banana'], defaultOpen: true }
    ])('shows chips for preset multiple values (%o)', props => {
      const { container } = render(<BasicSelect multiple {...props} />);
      const chips = container.querySelectorAll('[data-slot="chip"]');
      expect(chips[0]).toHaveTextContent('Apple');
      expect(getValue(container)).toHaveTextContent('+1');
    });

    it('shows chips for preset multiple values in autocomplete mode', () => {
      const { container } = render(
        <BasicSelect multiple autocomplete defaultValue={['apple', 'banana']} />
      );
      expect(getValue(container)).toHaveTextContent('Apple');
    });

    it('shows the raw value for a value with no matching item', () => {
      const { container } = render(
        <BasicSelect multiple defaultValue={['zzz', 'apple']} />
      );
      const chips = container.querySelectorAll('[data-slot="chip"]');
      expect(chips[0]).toHaveTextContent('zzz');
    });

    it('shows the raw value for a value named like an Object.prototype key', () => {
      const { container } = render(
        <BasicSelect multiple defaultValue={['constructor', 'apple']} />
      );
      const chips = container.querySelectorAll('[data-slot="chip"]');
      expect(chips[0]).toHaveTextContent('constructor');
    });

    it('renders preset multiple values on the server', () => {
      const html = renderToString(
        <BasicSelect multiple defaultValue={['apple', 'banana']} />
      );
      expect(html).toContain('apple');
      expect(html).toContain('banana');
    });

    it('passes an item for every value to a children function', () => {
      const renderValue = vi.fn((_value?: unknown) => null);
      render(
        <Select multiple defaultValue={['apple', 'banana']}>
          <Select.Trigger>
            <Select.Value>
              {
                // SelectValueProps intersects span children with the function type.
                renderValue as unknown as ReactNode
              }
            </Select.Value>
          </Select.Trigger>
          <Select.Content>
            {FRUIT_OPTIONS.map(option => (
              <Select.Item key={option.value} value={option.value}>
                {option.label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      );
      expect(renderValue).toHaveBeenCalled();
      for (const [arg] of renderValue.mock.calls) {
        expect(Array.isArray(arg)).toBe(true);
        expect(arg).not.toContain(undefined);
      }
    });

    it('passes an item to a single-mode children function', () => {
      const renderValue = vi.fn((_value?: unknown) => null);
      render(
        <Select defaultValue='apple'>
          <Select.Trigger>
            <Select.Value>{renderValue as unknown as ReactNode}</Select.Value>
          </Select.Trigger>
          <Select.Content>
            {FRUIT_OPTIONS.map(option => (
              <Select.Item key={option.value} value={option.value}>
                {option.label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      );
      expect(renderValue).toHaveBeenCalled();
      for (const [arg] of renderValue.mock.calls) {
        expect(arg).toBeDefined();
      }
    });

    it('shows one preset multiple value as text', () => {
      const { container } = render(
        <BasicSelect multiple defaultValue={['apple']} />
      );
      expect(getValue(container)).toHaveTextContent('Apple');
      expect(container.querySelector('[data-slot="chip"]')).toBeNull();
    });
  });

  it('does not re-render the items when the list opens and closes', async () => {
    const onRender = vi.fn();
    const ContextReader = () => {
      useSelectContext();
      onRender();
      return null;
    };
    render(
      <Select autocomplete>
        <Select.Trigger>
          <Select.Value placeholder={TRIGGER_TEXT} />
        </Select.Trigger>
        <Select.Content>
          <Select.Item value='apple'>Apple</Select.Item>
        </Select.Content>
        <ContextReader />
      </Select>
    );
    await flushMicrotasks();
    onRender.mockClear();
    fireEvent.click(screen.getByRole('combobox'));
    await flushMicrotasks();
    fireEvent.keyDown(screen.getByPlaceholderText('Search...'), {
      key: 'Escape'
    });
    await flushMicrotasks();
    expect(onRender).not.toHaveBeenCalled();
  });

  it('does not re-render the items when an item is picked or registers', async () => {
    const onRender = vi.fn();
    const ContextReader = () => {
      useSelectContext();
      onRender();
      return null;
    };
    const reader = <ContextReader />;
    const Fruits = ({ extra }: { extra?: boolean }) => (
      <Select autocomplete multiple>
        <Select.Trigger>
          <Select.Value placeholder={TRIGGER_TEXT} />
        </Select.Trigger>
        <Select.Content>
          <Select.Item value='apple'>Apple</Select.Item>
          {extra && <Select.Item value='banana'>Banana</Select.Item>}
        </Select.Content>
        {reader}
      </Select>
    );
    const { rerender } = render(<Fruits />);
    fireEvent.click(screen.getByRole('combobox'));
    await flushMicrotasks();
    onRender.mockClear();

    const apple = screen.getByRole('option', { name: 'Apple' });
    fireEvent.pointerDown(apple);
    fireEvent.click(apple);
    await flushMicrotasks();
    expect(apple).toHaveAttribute('aria-selected', 'true');
    expect(onRender).not.toHaveBeenCalled();

    rerender(<Fruits extra />);
    await flushMicrotasks();
    expect(screen.getByRole('option', { name: 'Banana' })).toBeInTheDocument();
    expect(onRender).not.toHaveBeenCalled();
  });

  it('does not re-render the items when a controlled value changes', async () => {
    const values = Array.from({ length: 20 }, (_, i) => `v${i}`);
    const Controlled = () => {
      const [value, setValue] = useState<string[]>([]);
      return (
        <Select autocomplete multiple value={value} onValueChange={setValue}>
          <Select.Trigger>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
          <Select.Content>
            {values.map(v => (
              <Select.Item key={v} value={v}>
                {v}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      );
    };
    render(<Controlled />);
    fireEvent.click(screen.getByRole('combobox'));
    await flushMicrotasks();
    const contextReads = vi.mocked(useSelectContext);
    contextReads.mockClear();

    const option = screen.getByRole('option', { name: 'v0' });
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    await flushMicrotasks();
    expect(option).toHaveAttribute('aria-selected', 'true');
    expect(contextReads.mock.calls.length).toBeLessThan(values.length);
  });

  it('removes a selected item that does not match the search and keeps its label', async () => {
    render(
      <Select autocomplete multiple defaultValue={['apple']}>
        <Select.Trigger>
          <Select.Value placeholder={TRIGGER_TEXT} />
        </Select.Trigger>
        <Select.Content>
          <Select.Item value='apple'>Apple</Select.Item>
          <Select.Item value='banana'>Banana</Select.Item>
        </Select.Content>
      </Select>
    );
    fireEvent.click(screen.getByRole('combobox'));
    await flushMicrotasks();
    fireEvent.change(screen.getByPlaceholderText('Search...'), {
      target: { value: 'ban' }
    });
    await flushMicrotasks();
    expect(screen.queryByRole('option', { name: 'Apple' })).toBeNull();
    expect(
      document.querySelector('[data-slot="select-trigger"]')
    ).toHaveTextContent('Apple');
  });

  describe('Virtualized', () => {
    const ITEMS = Array.from({ length: 1000 }, (_, i) => ({
      value: `v${i}`,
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

    const VirtualizedSelect = (props: { defaultValue?: string }) => (
      <Select autocomplete virtualized items={ITEMS} {...props}>
        <Select.Trigger>
          <Select.Value placeholder={TRIGGER_TEXT} />
        </Select.Trigger>
        <Select.Content>
          <Select.Empty>No results</Select.Empty>
        </Select.Content>
      </Select>
    );

    const open = async () => {
      fireEvent.click(screen.getByRole('combobox'));
      await flushMicrotasks();
    };

    it('renders only the visible items', async () => {
      render(<VirtualizedSelect />);
      await open();
      const options = screen.getAllByRole('option');
      expect(options.length).toBeGreaterThan(0);
      expect(options.length).toBeLessThan(ITEMS.length);
      expect(options[0]).toHaveTextContent('Label 0');
    });

    it('filters the items by label', async () => {
      render(<VirtualizedSelect />);
      await open();
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Label 999' }
      });
      await flushMicrotasks();
      const options = screen.getAllByRole('option');
      expect(options).toHaveLength(1);
      expect(options[0]).toHaveTextContent('Label 999');
    });

    it('scrolls to the first result when the search changes', async () => {
      render(<VirtualizedSelect />);
      await open();
      const list = screen.getByRole('listbox');
      const scrollTo = vi.fn();
      list.scrollTo = scrollTo;
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Label 1' }
      });
      await flushMicrotasks();
      expect(scrollTo).toHaveBeenCalledWith(
        expect.objectContaining({ top: 0 })
      );
    });

    it('shows Select.Empty when no item matches', async () => {
      render(<VirtualizedSelect />);
      await open();
      expect(screen.queryByText('No results')).not.toBeInTheDocument();
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'zzz' }
      });
      await flushMicrotasks();
      expect(screen.queryAllByRole('option')).toHaveLength(0);
      expect(screen.getByText('No results')).toBeInTheDocument();
    });

    const spyOnScroll = () => {
      const original = Element.prototype.scrollTo;
      const scrollTo = vi.fn();
      Element.prototype.scrollTo = scrollTo;
      return {
        scrollTo,
        restore: () => {
          Element.prototype.scrollTo = original;
        }
      };
    };
    /* The component scrolls in a frame it requested before this one. */
    const waitForFrame = async () => {
      await flushMicrotasks();
      await new Promise(r => requestAnimationFrame(r));
    };

    it('scrolls to the selected item when it opens by default', async () => {
      const { scrollTo, restore } = spyOnScroll();
      try {
        render(
          <Select
            autocomplete
            virtualized
            items={ITEMS}
            defaultOpen
            defaultValue='v900'
          >
            <Select.Trigger>
              <Select.Value placeholder={TRIGGER_TEXT} />
            </Select.Trigger>
            <Select.Content />
          </Select>
        );
        await waitForFrame();
        const tops = scrollTo.mock.calls.map(([options]) => options.top);
        expect(Math.max(...tops)).toBeGreaterThan(0);
      } finally {
        restore();
      }
    });

    it('finds the selected item in the filtered items', async () => {
      const items = [
        ...Array.from({ length: 800 }, (_, i) => `other-${i}`),
        ...Array.from({ length: 100 }, (_, i) => `match-${i}`)
      ];
      const { scrollTo, restore } = spyOnScroll();
      try {
        render(
          <Select
            autocomplete
            virtualized
            items={items}
            inputValue='match'
            defaultValue='match-0'
          >
            <Select.Trigger>
              <Select.Value placeholder={TRIGGER_TEXT} />
            </Select.Trigger>
            <Select.Content />
          </Select>
        );
        await open();
        await waitForFrame();
        expect(scrollTo).toHaveBeenCalled();
        const tops = scrollTo.mock.calls.map(([options]) => options.top);
        expect(tops.every(top => top === 0)).toBe(true);
      } finally {
        restore();
      }
    });

    it('scrolls to the selected item when a controlled value re-renders before the frame', async () => {
      const { scrollTo, restore } = spyOnScroll();
      try {
        const Controlled = ({ value }: { value: string[] }) => (
          <Select autocomplete virtualized multiple items={ITEMS} value={value}>
            <Select.Trigger>
              <Select.Value placeholder={TRIGGER_TEXT} />
            </Select.Trigger>
            <Select.Content />
          </Select>
        );
        const { rerender } = render(<Controlled value={['v900']} />);
        await open();
        rerender(<Controlled value={['v900']} />);
        await waitForFrame();
        const tops = scrollTo.mock.calls.map(([options]) => options.top);
        expect(Math.max(...tops)).toBeGreaterThan(0);
      } finally {
        restore();
      }
    });

    it('lets a keyboard highlight win over a pending highlight scroll', async () => {
      render(
        <Select autocomplete virtualized multiple items={ITEMS}>
          <Select.Trigger>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
          <Select.Content />
        </Select>
      );
      await open();
      const list = screen.getByRole('listbox');
      const scrollTo = vi.fn();
      list.scrollTo = scrollTo;
      const input = screen.getByPlaceholderText('Search...');
      fireEvent.change(input, { target: { value: 'Label 73' } });
      await flushMicrotasks();
      const option = screen.getByRole('option', { name: 'Label 732' });
      fireEvent.pointerDown(option);
      fireEvent.click(option);
      await flushMicrotasks();
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      const keyboardTop = scrollTo.mock.lastCall?.[0].top;
      await new Promise(r => requestAnimationFrame(r));
      expect(keyboardTop).toBeGreaterThan(0);
      expect(scrollTo.mock.lastCall?.[0].top).toBe(keyboardTop);
    });

    it('scrolls to the item highlighted with the keyboard', async () => {
      render(<VirtualizedSelect />);
      await open();
      const list = screen.getByRole('listbox');
      const scrollTo = vi.fn();
      list.scrollTo = scrollTo;
      fireEvent.keyDown(screen.getByPlaceholderText('Search...'), {
        key: 'ArrowDown'
      });
      await flushMicrotasks();
      expect(scrollTo).toHaveBeenCalled();
      expect(scrollTo.mock.lastCall?.[0].top).toBeGreaterThan(0);
    });

    it('keeps the items as given in manual mode', async () => {
      render(
        <Select
          autocomplete
          autocompleteMode='manual'
          virtualized
          inputValue='NYC'
          items={[{ value: 'ny', label: 'New York' }]}
        >
          <Select.Trigger>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
          <Select.Content />
        </Select>
      );
      await open();
      expect(screen.getByRole('option', { name: 'New York' })).toBeVisible();
    });

    it('renders the children when items is not set', async () => {
      render(
        // @ts-expect-error `virtualized` needs `items`
        <Select autocomplete virtualized>
          <Select.Trigger>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
          <Select.Content>
            <Select.Item value='apple'>Apple</Select.Item>
          </Select.Content>
        </Select>
      );
      await open();
      expect(
        document.querySelector('[data-slot="select-virtual-rows"]')
      ).toBeNull();
      expect(screen.getByRole('option', { name: 'Apple' })).toBeVisible();
    });

    it('gives each row its full label as a title', async () => {
      render(<VirtualizedSelect />);
      await open();
      expect(screen.getAllByRole('option')[0]).toHaveAttribute(
        'title',
        'Label 0'
      );
    });

    it('shows the label of a selected item that is not rendered', () => {
      render(<VirtualizedSelect defaultValue='v900' />);
      expect(screen.getByRole('combobox')).toHaveTextContent('Label 900');
    });

    it('gives each row its position in the full list', async () => {
      render(<VirtualizedSelect />);
      await open();
      const options = screen.getAllByRole('option');
      expect(options[0]).toHaveAttribute('aria-setsize', String(ITEMS.length));
      expect(options[0]).toHaveAttribute('aria-posinset', '1');
      expect(options[1]).toHaveAttribute('aria-posinset', '2');
    });

    it('scrolls to the picked item when a pick clears the search', async () => {
      render(
        <Select autocomplete virtualized multiple items={ITEMS}>
          <Select.Trigger>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
          <Select.Content />
        </Select>
      );
      await open();
      const list = screen.getByRole('listbox');
      const scrollTo = vi.fn();
      list.scrollTo = scrollTo;
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Label 73' }
      });
      await flushMicrotasks();
      scrollTo.mockClear();
      const option = screen.getByRole('option', { name: 'Label 732' });
      fireEvent.pointerDown(option);
      fireEvent.click(option);
      await flushMicrotasks();
      await new Promise(r => requestAnimationFrame(r));
      expect(screen.getByPlaceholderText('Search...')).toHaveValue('');
      expect(scrollTo).toHaveBeenCalled();
      const tops = scrollTo.mock.calls.map(([options]) => options.top);
      expect(tops).not.toContain(0);
    });

    it('does not scroll when the pointer leaves a row after a pick', async () => {
      render(
        <Select autocomplete virtualized multiple items={ITEMS}>
          <Select.Trigger>
            <Select.Value placeholder={TRIGGER_TEXT} />
          </Select.Trigger>
          <Select.Content />
        </Select>
      );
      await open();
      const list = screen.getByRole('listbox');
      const scrollTo = vi.fn();
      list.scrollTo = scrollTo;
      fireEvent.change(screen.getByPlaceholderText('Search...'), {
        target: { value: 'Label 73' }
      });
      await flushMicrotasks();
      const option = screen.getByRole('option', { name: 'Label 732' });
      fireEvent.pointerDown(option);
      fireEvent.click(option);
      await vi.waitFor(() => expect(scrollTo).toHaveBeenCalled());
      scrollTo.mockClear();
      const row = screen.getAllByRole('option')[1];
      fireEvent.mouseMove(row);
      fireEvent.mouseLeave(row);
      fireEvent.pointerLeave(row);
      await waitForFrame();
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });
});
