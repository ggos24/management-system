import React from 'react';
import { AlertCircle, X } from '../icons';

interface AlertBannerProps {
  message: string;
  icon?: React.ElementType;
  variant?: 'error' | 'warning' | 'info';
}

const variantClasses = {
  error: 'bg-danger-soft border-danger/25 text-danger-strong',
  warning: 'bg-warning-soft border-warning/25 text-warning-strong',
  info: 'bg-info-soft border-info/25 text-info-strong',
};

const defaultIcons = {
  error: X,
  warning: AlertCircle,
  info: AlertCircle,
};

export const AlertBanner: React.FC<AlertBannerProps> = ({ message, icon, variant = 'error' }) => {
  const Icon = icon || defaultIcons[variant];

  return (
    <div className={`p-3 border rounded-lg flex items-center gap-2 text-sm ${variantClasses[variant]}`}>
      <Icon size={16} className="flex-shrink-0" />
      {message}
    </div>
  );
};
