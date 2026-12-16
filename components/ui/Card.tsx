import React from 'react';
import { cn } from '../../lib/cn';

const paddingMap = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: keyof typeof paddingMap;
  hoverable?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ padding = 'none', hoverable = false, className, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'bg-surface border border-line rounded-lg',
          paddingMap[padding],
          hoverable &&
            'transition-[transform,border-color,box-shadow] duration-base hover:border-line-strong hover:-translate-y-px hover:shadow-sm motion-reduce:hover:transform-none',
          className,
        )}
        {...props}
      />
    );
  },
);

Card.displayName = 'Card';
