import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Plus, Search, X } from './icons';
import { useViewportPortalPosition } from '../hooks/useViewportPortalPosition';
import { useExitAnimation } from '../hooks/useExitAnimation';

export interface SelectOption {
  value: string;
  label: React.ReactNode;
}

interface CustomSelectProps {
  icon?: React.ElementType;
  label?: string;
  hint?: string;
  options: (string | SelectOption)[];
  value: string;
  onChange: (value: string) => void;
  onAdd?: (newValue: string) => void;
  placeholder?: string;
  className?: string;
  renderValue?: (value: string) => React.ReactNode;
  compact?: boolean;
  dropdownMinWidth?: number;
  searchable?: boolean;
  highlightValue?: string;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  icon: Icon,
  label,
  hint,
  options,
  value,
  onChange,
  onAdd,
  placeholder = 'Select...',
  className,
  renderValue,
  compact,
  dropdownMinWidth = 150,
  searchable,
  highlightValue,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [newItem, setNewItem] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const triggerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { shouldRender, state } = useExitAnimation(isOpen, 120);
  const dropdownPos = useViewportPortalPosition({ isOpen: shouldRender, triggerRef, minWidth: dropdownMinWidth });

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const setSearchInputRef = useCallback((el: HTMLInputElement | null) => {
    searchInputRef.current = el;
    if (el) el.focus();
  }, []);

  const normalizeOption = (opt: string | SelectOption): SelectOption => {
    if (typeof opt === 'string') return { value: opt, label: opt };
    return opt;
  };

  const normalizedOptions = useMemo(() => options.map(normalizeOption), [options]);

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchQuery.trim()) return normalizedOptions;
    const q = searchQuery.toLowerCase();
    return normalizedOptions.filter((opt) => {
      if (opt.value === value) return true;
      const text = typeof opt.label === 'string' ? opt.label : String(opt.value);
      return text.toLowerCase().includes(q);
    });
  }, [normalizedOptions, searchQuery, searchable, value]);

  const selectedOption = normalizedOptions.find((o) => o.value === value);

  return (
    <div className={`relative space-y-1 ${className || ''}`} ref={triggerRef}>
      {label && (
        <div>
          <label className="text-xs font-medium text-fg-muted flex items-center gap-1.5">
            {Icon && <Icon size={12} />} {label}
          </label>
          {hint && <p className="text-micro text-fg-subtle mt-0.5">{hint}</p>}
        </div>
      )}
      <div
        onClick={() => {
          if (isOpen) setSearchQuery('');
          setIsOpen(!isOpen);
        }}
        className={
          compact
            ? 'w-full min-h-[1.5rem] px-1.5 py-0.5 rounded cursor-pointer flex items-center transition-colors hover:bg-surface-strong relative text-sm'
            : 'w-full min-h-[2rem] pl-2 pr-8 py-2 bg-surface-raised border border-line-control rounded-lg text-sm cursor-pointer flex items-center transition-colors hover:bg-surface-hover relative'
        }
      >
        <span className={`truncate ${value ? 'text-fg' : 'text-fg-subtle'}`}>
          {renderValue ? renderValue(value) : selectedOption?.label || value || placeholder}
        </span>
        {!compact && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-fg-subtle">
            <ChevronDown size={14} />
          </div>
        )}
      </div>
      {shouldRender &&
        dropdownPos &&
        createPortal(
          <div
            ref={dropdownRef}
            data-state={state}
            style={{
              position: 'fixed',
              top: dropdownPos.top,
              left: dropdownPos.left,
              width: dropdownPos.width,
              maxHeight: dropdownPos.maxHeight,
              transform: dropdownPos.flipUp ? 'translateY(-100%)' : undefined,
            }}
            className="bg-surface-raised border border-line-control rounded-lg shadow-lg z-popover overflow-hidden flex flex-col"
          >
            {searchable && (
              <div className="sticky top-0 z-10 p-1.5 bg-surface-raised border-b border-line-subtle flex-shrink-0">
                <div className="relative">
                  <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-fg-subtle" />
                  <input
                    ref={setSearchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search..."
                    className="w-full pl-7 pr-7 py-1.5 text-xs bg-surface-muted border border-line-control rounded outline-none focus:ring-1 focus:ring-focus"
                    onClick={(e) => e.stopPropagation()}
                  />
                  {searchQuery && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSearchQuery('');
                        searchInputRef.current?.focus();
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-subtle hover:text-zinc-600"
                    >
                      <X size={10} />
                    </button>
                  )}
                </div>
              </div>
            )}
            <div className="overflow-y-auto p-1 flex-1">
              {filteredOptions.length === 0 && searchQuery ? (
                <div className="px-3 py-4 text-xs text-fg-subtle text-center">No results found</div>
              ) : (
                filteredOptions.map((opt) => (
                  <div
                    key={opt.value}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                    className={`px-2 py-2.5 md:py-1.5 rounded text-sm cursor-pointer flex items-center justify-between hover:bg-zinc-100 dark:hover:bg-zinc-700 ${value === opt.value ? 'bg-zinc-50 dark:bg-zinc-700/50 font-semibold' : opt.value === highlightValue ? 'bg-info-soft' : ''}`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {value === opt.value && <Check size={14} className="text-fg flex-shrink-0" />}
                  </div>
                ))
              )}
              {onAdd && (
                <div className="border-t border-line-subtle mt-1 pt-1 p-1 flex gap-1">
                  <input
                    value={newItem}
                    onChange={(e) => setNewItem(e.target.value)}
                    className="flex-1 bg-surface-muted border border-line-control rounded px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-focus"
                    placeholder="Add new..."
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newItem) {
                        onAdd(newItem);
                        setNewItem('');
                      }
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (newItem) {
                        onAdd(newItem);
                        setNewItem('');
                      }
                    }}
                    className="p-1 bg-surface-inverse text-fg-inverse rounded hover:opacity-90"
                  >
                    <Plus size={12} />
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
