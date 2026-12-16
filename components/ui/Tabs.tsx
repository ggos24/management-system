import React, { useRef } from 'react';
import { cn } from '../../lib/cn';

interface TabsProps<T extends string> {
  tabs: readonly T[] | readonly { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  orientation?: 'horizontal' | 'vertical';
  'aria-label'?: string;
  className?: string;
}

/**
 * Tab list (WAI-ARIA tabs pattern): one tab stop, arrow keys move between tabs, Home/End jump.
 * Renders only the list; the caller renders the selected panel.
 */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  orientation = 'horizontal',
  className,
  ...aria
}: TabsProps<T>) {
  const items = tabs.map((tab) => (typeof tab === 'string' ? { value: tab, label: tab } : tab));
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: React.KeyboardEvent, index: number) => {
    const next = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
    const prev = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';
    let target: number | null = null;
    if (event.key === next) target = (index + 1) % items.length;
    else if (event.key === prev) target = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = items.length - 1;
    if (target === null) return;
    event.preventDefault();
    onChange(items[target].value);
    refs.current[target]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-orientation={orientation}
      aria-label={aria['aria-label']}
      className={cn(orientation === 'vertical' ? 'flex flex-col gap-1' : 'flex gap-1 whitespace-nowrap', className)}
    >
      {items.map((item, index) => {
        const selected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'px-3 py-2 rounded-md text-sm font-medium transition-colors duration-fast flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
              orientation === 'vertical' && 'w-full text-left',
              selected ? 'bg-surface-strong text-fg' : 'text-fg-muted hover:bg-surface-hover',
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
