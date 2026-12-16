import React from 'react';
import { cn } from '../../lib/cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** track: segments on a tinted rail (switching modes). ghost: no rail (view switchers in a header). */
  variant?: 'track' | 'ghost';
  'aria-label'?: string;
  className?: string;
}

const containerVariants = {
  track: 'flex items-center gap-0.5 p-0.5 rounded-lg bg-surface-strong',
  ghost: 'flex items-center gap-1',
};

const itemBase =
  'flex items-center gap-1.5 rounded-md text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1';

const itemVariants = {
  track: {
    base: 'px-2.5 py-1',
    on: 'bg-surface-raised text-fg shadow-sm',
    off: 'text-fg-muted hover:text-fg',
  },
  ghost: {
    base: 'px-2 py-1',
    on: 'bg-surface-strong text-fg',
    off: 'text-fg-muted hover:text-fg hover:bg-surface-hover',
  },
};

/** A small set of mutually exclusive options shown side by side (view or mode switch). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  variant = 'track',
  className,
  ...aria
}: SegmentedControlProps<T>) {
  const styles = itemVariants[variant];
  return (
    <div role="group" aria-label={aria['aria-label']} className={cn(containerVariants[variant], className)}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(itemBase, styles.base, selected ? styles.on : styles.off)}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
