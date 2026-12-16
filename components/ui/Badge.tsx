import React from 'react';
import { cn } from '../../lib/cn';

const badgeColors = {
  zinc: 'bg-surface-strong text-fg-secondary',
  emerald: 'bg-success-soft text-success-strong',
  red: 'bg-danger-soft text-danger-strong',
  blue: 'bg-info-soft text-info-strong',
  amber: 'bg-warning-soft text-warning-strong',
  purple: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300',
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  color?: keyof typeof badgeColors;
}

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(({ color = 'zinc', className, ...props }, ref) => {
  return (
    <span
      ref={ref}
      className={cn(
        'px-1.5 py-0.5 rounded text-micro font-semibold uppercase tracking-wider',
        badgeColors[color],
        className,
      )}
      {...props}
    />
  );
});

Badge.displayName = 'Badge';
