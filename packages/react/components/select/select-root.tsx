'use client';

import {
  Combobox as ComboboxPrimitive,
  Select as SelectPrimitive
} from '@base-ui/react';
import { useControlled } from '@base-ui/utils/useControlled';
import {
  createContext,
  ReactNode,
  RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useFieldContext } from '../field';
import { ItemType, SelectOption } from './types';

interface CommonProps {
  /**
   * Whether the list has a search input that filters the items.
   * @default false
   */
  autocomplete?: boolean;
  /**
   * How the search filters the items. `"auto"` filters them as the user types. With `"manual"`, you filter them in `onInputValueChange`.
   * @default "auto"
   */
  autocompleteMode?: 'auto' | 'manual';
}

interface SelectContextValue extends CommonProps {
  inputValue?: string;
  registerItem: (item: ItemType) => void;
  unregisterItem: (value: string) => void;
  multiple: boolean;
  hasItems?: boolean;
  virtualized?: boolean;
  /** Labels of the root `items`, by value. `Select.Value` reads them. */
  labels: Map<string, string>;
  scrollToIndexRef: RefObject<((index: number) => void) | null>;
}

interface UseSelectContext extends SelectContextValue {
  shouldFilter?: boolean;
}

/*
Root context to manage the Select control
@remarks Only for internal usage.
*/
const SelectContext = createContext<SelectContextValue | undefined>(undefined);

export const useSelectContext = (): UseSelectContext => {
  const context = useContext(SelectContext);
  if (!context) {
    throw new Error('useSelectContext must be used within a SelectProvider');
  }
  const shouldFilter = !!(
    context?.autocomplete &&
    context?.autocompleteMode === 'auto' &&
    context?.inputValue?.length
  );
  return {
    ...context,
    shouldFilter
  };
};

interface SelectValueContextValue {
  value?: string | string[];
  /** The registered `Select.Item`s, by value. */
  items: Record<string, ItemType>;
}

/* Every item reads `SelectContext`. State that changes on a pick or a
   registration stays here, so items do not re-render. */
const SelectValueContext = createContext<SelectValueContextValue>({
  items: {}
});

export const useSelectValue = () => useContext(SelectValueContext);

/** Base UI's `eventDetails`, from Combobox when `autocomplete` is set. */
export type SelectChangeEventDetails =
  | SelectPrimitive.Root.ChangeEventDetails
  | ComboboxPrimitive.Root.ChangeEventDetails;

export interface BaseSelectProps extends CommonProps {
  /** The search text when `autocomplete` is set. */
  inputValue?: string;
  /**
   * The search text on first render when `inputValue` is not set.
   * @default ""
   */
  defaultInputValue?: string;
  /** Called when the search text changes. */
  onInputValueChange?: (
    inputValue: string,
    eventDetails: ComboboxPrimitive.Root.ChangeEventDetails
  ) => void;
  /** The select's parts, such as `Select.Trigger` and `Select.Content`. */
  children?: ReactNode;
  /** Whether the list is open. */
  open?: boolean;
  /**
   * Whether the list is open on first render when `open` is not set.
   * @default false
   */
  defaultOpen?: boolean;
  /** Called when the list opens or closes. */
  onOpenChange?: (
    open: boolean,
    eventDetails: SelectChangeEventDetails
  ) => void;
  /**
   * Whether the select is disabled.
   * @default false
   */
  disabled?: boolean;
  /** Whether a value is required. Defaults to the `required` of the surrounding `Field`, otherwise `false`. */
  required?: boolean;
  /** Name of the field when the select is submitted with a form. */
  name?: string;
  /** All items, as values or `{ value, label }` objects. With `autocomplete`, setting it turns off the filtering of the `Select.Item` children and the search matches the labels. It has no effect without `autocomplete`. */
  items?: string[] | SelectOption[];
}

export type SelectVirtualizedProps =
  | {
      /**
       * Renders only the visible items of `items`. Needs `autocomplete` and `items`.
       * @default false
       */
      virtualized?: false;
    }
  | {
      virtualized: true;
      autocomplete: true;
      items: string[] | SelectOption[];
    };

export interface SingleSelectProps extends BaseSelectProps {
  /**
   * Whether the user can select more than one item. `value`, `defaultValue`, and `onValueChange` then use an array.
   * @default false
   */
  multiple?: false;
  /** The selected value. An array when `multiple` is set. */
  value?: string;
  /** Called when the selection changes. Receives an array when `multiple` is set. */
  onValueChange?: (
    value: string,
    eventDetails: SelectChangeEventDetails
  ) => void;
  /** The value selected on first render when `value` is not set. An array when `multiple` is set. */
  defaultValue?: string;
}

export interface MultipleSelectProps extends BaseSelectProps {
  /** Whether the user can select more than one item. `value`, `defaultValue`, and `onValueChange` then use an array. */
  multiple: true;
  /** The selected value. An array when `multiple` is set. */
  value?: string[];
  /** Called when the selection changes. Receives an array when `multiple` is set. */
  onValueChange?: (
    value: string[],
    eventDetails: SelectChangeEventDetails
  ) => void;
  /** The value selected on first render when `value` is not set. An array when `multiple` is set. */
  defaultValue?: string[];
}

export type SelectRootProps = (SingleSelectProps | MultipleSelectProps) &
  SelectVirtualizedProps;

export const SelectRoot = (props: SelectRootProps) => {
  const {
    children,
    value: providedValue,
    onValueChange,
    defaultValue,
    autocomplete,
    autocompleteMode = 'auto',
    inputValue: providedInputValue,
    onInputValueChange,
    defaultInputValue = '',
    open: providedOpen,
    defaultOpen = false,
    onOpenChange,
    multiple = false,
    disabled,
    required,
    name,
    items,
    virtualized = false,
    ...rest
  } = props;
  /* The `SelectVirtualizedProps` union makes `items` an intersection. */
  const itemsProp: BaseSelectProps['items'] = items;

  const options = useMemo(
    () =>
      itemsProp?.map(item =>
        typeof item === 'string' ? { value: item, label: item } : item
      ),
    [itemsProp]
  );
  const collection = useMemo(
    () =>
      options &&
      ComboboxPrimitive.createItems(options, {
        getValue: option => option.value,
        getLabel: option => option.label
      }),
    [options]
  );
  /* `Select.Value` reads it for selected items that are not rendered. */
  const labels = useMemo(
    () => new Map(options?.map(o => [o.value, o.label])),
    [options]
  );
  /* Virtualized rows come from `items`. Without it, the children render as usual. */
  const isVirtualized = !!autocomplete && virtualized && !!itemsProp;
  const scrollToIndexRef = useRef<((index: number) => void) | null>(null);
  const prevReasonRef =
    useRef<ComboboxPrimitive.Root.HighlightEventDetails['reason']>(null);
  const highlightFrameRef = useRef(0);
  useEffect(() => () => cancelAnimationFrame(highlightFrameRef.current), []);
  const handleItemHighlighted = useCallback(
    (
      _value: unknown,
      details: ComboboxPrimitive.Root.HighlightEventDetails
    ) => {
      const { index, reason } = details;
      const prevReason = prevReasonRef.current;
      prevReasonRef.current = reason;
      if (reason === 'pointer' || index < 0) return;
      cancelAnimationFrame(highlightFrameRef.current);
      if (reason === 'keyboard') {
        scrollToIndexRef.current?.(index);
        return;
      }
      /* Base UI highlights the first row when the pointer leaves the rows. */
      if (prevReason === 'pointer') return;
      /* The popup cannot scroll before it shows. A cleared search highlights
         the first row and then the picked one, and only the last scrolls. */
      highlightFrameRef.current = requestAnimationFrame(() =>
        scrollToIndexRef.current?.(index)
      );
    },
    []
  );

  const fieldContext = useFieldContext();
  const resolvedRequired = required ?? fieldContext?.required;

  const [computedValue, setValueUnwrapped] = useControlled<
    string | string[] | undefined
  >({
    controlled: providedValue,
    default: defaultValue,
    name: 'Select',
    state: 'value'
  });
  const [inputValue, setInputValueUnwrapped] = useControlled({
    controlled: providedInputValue,
    default: defaultInputValue,
    name: 'Select',
    state: 'inputValue'
  });
  const [registeredItems, setRegisteredItems] = useState<
    SelectValueContextValue['items']
  >({});

  const handleValueChange = useCallback(
    (
      value: string | string[] | null,
      eventDetails: SelectChangeEventDetails
    ) => {
      if (multiple) {
        (onValueChange as MultipleSelectProps['onValueChange'])?.(
          value as string[],
          eventDetails
        );
      } else {
        (onValueChange as SingleSelectProps['onValueChange'])?.(
          value as string,
          eventDetails
        );
      }
      if (eventDetails.isCanceled) return;
      setValueUnwrapped(value ?? undefined);
    },
    [multiple, onValueChange, setValueUnwrapped]
  );

  const handleInputValueChange = useCallback(
    (
      value: string,
      eventDetails: ComboboxPrimitive.Root.ChangeEventDetails
    ) => {
      onInputValueChange?.(value, eventDetails);
      if (eventDetails.isCanceled) return;
      setInputValueUnwrapped(value);
    },
    [onInputValueChange, setInputValueUnwrapped]
  );

  const registerItem = useCallback<SelectContextValue['registerItem']>(item => {
    setRegisteredItems(prev => ({ ...prev, [item.value]: item }));
  }, []);

  const unregisterItem = useCallback<SelectContextValue['unregisterItem']>(
    value => {
      setRegisteredItems(prev => {
        const { [value]: _, ...rest } = prev;
        return rest;
      });
    },
    []
  );

  const contextValue = useMemo(
    () => ({
      registerItem,
      unregisterItem,
      autocomplete,
      autocompleteMode,
      inputValue,
      multiple,
      hasItems: !!itemsProp,
      virtualized: isVirtualized,
      labels,
      scrollToIndexRef
    }),
    [
      registerItem,
      unregisterItem,
      autocomplete,
      autocompleteMode,
      inputValue,
      multiple,
      itemsProp,
      isVirtualized,
      labels
    ]
  );

  const valueContextValue = useMemo(
    () => ({ value: computedValue, items: registeredItems }),
    [computedValue, registeredItems]
  );

  const commonProps = {
    value: providedValue,
    defaultValue,
    onValueChange: handleValueChange,
    open: providedOpen,
    defaultOpen,
    onOpenChange,
    multiple,
    disabled,
    modal: true as const,
    ...rest,
    required: resolvedRequired,
    name
  };

  if (autocomplete) {
    return (
      <SelectContext value={contextValue}>
        <ComboboxPrimitive.Root
          {...commonProps}
          inputValue={providedInputValue}
          defaultInputValue={defaultInputValue}
          onInputValueChange={handleInputValueChange}
          filter={
            itemsProp && (autocompleteMode === 'auto' || !isVirtualized)
              ? undefined
              : null
          }
          items={collection}
          virtualized={isVirtualized}
          onItemHighlighted={isVirtualized ? handleItemHighlighted : undefined}
          loopFocus={false}
          // @ts-ignore @base-ui/react@1.3.0 ComboboxRootProps types `autoHighlight` as `boolean | undefined`, but the runtime accepts `always | input-change`. Remove when upstream types are corrected.
          autoHighlight='always'
        >
          <SelectValueContext value={valueContextValue}>
            {children}
          </SelectValueContext>
        </ComboboxPrimitive.Root>
      </SelectContext>
    );
  }

  return (
    <SelectContext.Provider value={contextValue}>
      <SelectPrimitive.Root {...commonProps}>
        <SelectValueContext value={valueContextValue}>
          {children}
        </SelectValueContext>
      </SelectPrimitive.Root>
    </SelectContext.Provider>
  );
};

SelectRoot.displayName = 'Select';
