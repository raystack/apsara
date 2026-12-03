'use client';

import type { ComponentPropsType } from '@/components/demo/types';
import { getPropsString } from '@/lib/utils';

export const getCode = (props: ComponentPropsType) => {
  const { onRemove, ...rest } = props;
  const onRemoveProp = onRemove ? `onRemove={() => alert("Removed")}` : '';

  if (props.columnType === 'select' || props.columnType === 'multiselect')
    return `
    <FilterChip${getPropsString(rest)}
      options={[
        { label: "Active", value: "active" },
        { label: "Inactive", value: "inactive" }
      ]}
        ${onRemoveProp}
    />`;
  return `<FilterChip${getPropsString(rest)}${onRemoveProp}/>`;
};

export const playground = {
  type: 'playground',
  controls: {
    columnType: {
      type: 'select',
      options: ['select', 'multiselect', 'date', 'string', 'number'],
      defaultValue: 'string'
    },
    variant: {
      type: 'select',
      options: ['outline', 'text'],
      defaultValue: 'outline'
    },
    label: {
      type: 'text',
      initialValue: 'Status'
    },
    leadingIcon: { type: 'icon' },
    onRemove: {
      type: 'checkbox',
      defaultValue: false
    }
  },
  getCode
};

export const inputDemo = {
  type: 'code',
  tabs: [
    {
      name: 'Select',
      code: `
<FilterChip
  label="Status"
  leadingIcon={<Info />}
  columnType="select"
  options={[
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" }
  ]}
/>`
    },
    {
      name: 'Multiselect',
      code: `
<FilterChip
  label="Status"
  leadingIcon={<Info />}
  columnType="multiselect"
  options={[
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" },
    { label: "Pending", value: "pending" }
  ]}
/>`
    },
    {
      name: 'Date',
      code: `
<FilterChip
  label="Created"
  leadingIcon={<Info />}
  columnType="date"
/>`
    },
    {
      name: 'String',
      code: `
<FilterChip
  label="Search"
  leadingIcon={<Info />}
  columnType="string"
/>`
    },
    {
      name: 'Number',
      code: `
<FilterChip
  label="Search"
  leadingIcon={<Info />}
  columnType="number"
/>`
    }
  ]
};

export const autocompleteDemo = {
  type: 'code',
  code: `
<FilterChip
  label="Status"
  leadingIcon={<Info />}
  columnType="select"
  options={[
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" },
    { label: "Pending", value: "pending" },
    { label: "Archived", value: "archived" }
  ]}
  selectProps={{ autocomplete: true }}
/>`
};
export const virtualizedDemo = {
  type: 'code',
  code: `
function VirtualizedDemo() {
  const options = React.useMemo(
    () =>
      Array.from({ length: 10000 }, (_, i) => ({
        label: \`User \${i + 1}\`,
        value: i
      })),
    []
  );
  return (
    <FilterChip
      label="Owner"
      leadingIcon={<Info />}
      columnType="multiselect"
      options={options}
      selectProps={{
        autocomplete: true,
        virtualized: true,
        slotProps: { content: { style: { width: 200 } } }
      }}
    />
  );
}`
};
export const calendarPropsDemo = {
  type: 'code',
  tabs: [
    {
      name: 'Max date',
      code: `
<FilterChip
  label="Created"
  leadingIcon={<Info />}
  columnType="date"
  calendarProps={{
    maxDate: new Date()
  }}
/>`
    },
    {
      name: 'Custom format',
      code: `
<FilterChip
  label="Created"
  leadingIcon={<Info />}
  columnType="date"
  calendarProps={{
    formatValue: (date, timeZone) =>
      date.toLocaleDateString('en-CA', { timeZone })
  }}
/>`
    }
  ]
};
export const iconDemo = {
  type: 'code',
  code: `
  <FilterChip
  label="Status"
  leadingIcon={<Info />}
  columnType="select"
  options={[
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" }
  ]}
/>`
};
export const actionDemo = {
  type: 'code',
  code: `
  <FilterChip
  label="Status"
  leadingIcon={<Info />}
  columnType="select"
  options={[
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" }
  ]}
  onRemove={() => alert('Removed')}
/>`
};
export const operationsDemo = {
  type: 'code',
  code: `
  <Flex direction="column" gap={8} justify="center" align="center">
  <FilterChip
  label="Status"
  leadingIcon={<Info />}
  columnType="select"
  options={[
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" }
  ]}
  operations={[
    { label: "is", value: "is" },
    { label: "is not", value: "is not" }
  ]}
/>
<FilterChip
  label="Status"
  leadingIcon={<Info />}
  columnType="select"
  options={[
    { label: "Active", value: "active" },
    { label: "Inactive", value: "inactive" }
  ]}
  operations={[
    { label: "is", value: "is" },
  ]}
/>
</Flex>`
};

export const controlledDemo = {
  type: 'code',
  code: `
function ControlledFilterChip() {
  const [status, setStatus] = React.useState('active');

  return (
    <Flex direction="column" gap={5}>
      <FilterChip
        label="Status"
        columnType="select"
        value={status}
        onValueChange={setStatus}
        options={[
          { label: "Active", value: "active" },
          { label: "Inactive", value: "inactive" }
        ]}
      />
      <Text size="small" color="secondary">Querying for: {status}</Text>
    </Flex>
  );
}`
};
