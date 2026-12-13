import { useId, useState } from 'react';
import type { ComponentProps } from 'react';
import { DebouncedInput } from '../../components/DebouncedInput';
import { CATEGORY_STYLES } from './category';
import { FILTER_KEYS } from './filters';
import type { FilterKey } from './filters';
import { CATEGORIES } from './types';

interface FilterBarProps {
  params: URLSearchParams;
  onChange: (key: FilterKey, value: string) => void;
  onClear: () => void;
}

export function FilterBar({ params, onChange, onClear }: FilterBarProps) {
  const id = useId();
  // Changing the key remounts the fields, which also drops half-typed values.
  const [generation, setGeneration] = useState(0);
  const filtered = FILTER_KEYS.some((key) => params.has(key));

  const field = (
    key: FilterKey,
    label: string,
    input: Omit<ComponentProps<typeof DebouncedInput>, 'value' | 'onCommit'>,
    width = '',
  ) => (
    <div className={width}>
      <label htmlFor={`${id}-${key}`} className="field-label">
        {label}
      </label>
      <DebouncedInput
        id={`${id}-${key}`}
        className="field-input"
        value={params.get(key) ?? ''}
        onCommit={(value) => onChange(key, value)}
        {...input}
      />
    </div>
  );

  return (
    <form
      role="search"
      aria-label="Filter events"
      onSubmit={(submit) => submit.preventDefault()}
      className="border-line rounded-2xl border bg-white p-4 shadow-sm"
    >
      <div key={generation} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {field('name', 'Name', { type: 'search', maxLength: 120 }, 'col-span-2 md:col-span-1')}
        {field('venue', 'Venue', { type: 'search', maxLength: 120 }, 'col-span-2 md:col-span-1')}
        <div className="col-span-2">
          <label htmlFor={`${id}-category`} className="field-label">
            Category
          </label>
          <select
            id={`${id}-category`}
            className="field-input"
            value={params.get('category') ?? ''}
            onChange={(change) => onChange('category', change.target.value)}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_STYLES[category].label}
              </option>
            ))}
          </select>
        </div>
        {field('from', 'From', { type: 'date' }, 'col-span-2 sm:col-span-1')}
        {field('to', 'To', { type: 'date' }, 'col-span-2 sm:col-span-1')}
        {field('minPrice', 'Min price (₹)', { type: 'number', min: 0, inputMode: 'decimal' })}
        {field('maxPrice', 'Max price (₹)', { type: 'number', min: 0, inputMode: 'decimal' })}
      </div>
      {filtered && (
        <button
          type="button"
          className="btn-secondary mt-3"
          onClick={() => {
            setGeneration((current) => current + 1);
            onClear();
          }}
        >
          Clear filters
        </button>
      )}
    </form>
  );
}
