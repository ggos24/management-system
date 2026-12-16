import React from 'react';
import { cn } from '../../lib/cn';

const buttonVariants = {
  primary: 'bg-accent text-accent-fg font-semibold rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50',
  secondary:
    'bg-surface text-fg border border-line-control font-medium rounded-lg hover:bg-surface-hover transition-colors disabled:opacity-50',
  ghost: 'font-medium text-fg-muted hover:text-fg transition-colors',
  danger: 'bg-red-600 text-white font-semibold rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors',
  link: 'text-info hover:underline font-medium',
};

const buttonSizes = {
  sm: 'px-3 py-2.5 md:py-1.5 text-sm md:text-xs',
  md: 'px-6 py-3 md:py-2 text-sm',
};

const looseSizes = {
  sm: 'px-2 py-1 text-xs',
  md: 'px-4 py-2 text-sm',
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof buttonVariants;
  size?: 'sm' | 'md';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', className, ...props }, ref) => {
    const useTight = variant === 'primary' || variant === 'secondary' || variant === 'danger';
    const sizeClass = useTight ? buttonSizes[size] : looseSizes[size];

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1 transition-transform duration-fast active:scale-[0.98] motion-reduce:active:scale-100 disabled:active:scale-100',
          buttonVariants[variant],
          sizeClass,
          className,
        )}
        {...props}
      />
    );
  },
);

Button.displayName = 'Button';

const iconButtonSizes = {
  sm: 'h-11 w-11 md:h-8 md:w-8 p-0 flex items-center justify-center md:p-1.5',
  md: 'h-11 w-11 md:h-9 md:w-9 p-0 flex items-center justify-center md:p-2',
};

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'sm' | 'md';
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ size = 'md', className, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          'hover:bg-surface-strong rounded-full text-fg-muted transition-[color,background-color,transform] duration-fast active:scale-[0.92] motion-reduce:active:scale-100 disabled:active:scale-100 focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1',
          iconButtonSizes[size],
          className,
        )}
        {...props}
      />
    );
  },
);

IconButton.displayName = 'IconButton';
