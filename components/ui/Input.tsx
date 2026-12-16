import React from 'react';
import { cn } from '../../lib/cn';

type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(({ className, ...props }, ref) => {
  return (
    <input
      ref={ref}
      className={cn(
        'w-full px-3 py-2 bg-surface-muted border border-line-control rounded-lg outline-none focus:ring-1 focus:ring-focus text-base md:text-sm text-fg',
        className,
      )}
      {...props}
    />
  );
});

Input.displayName = 'Input';
