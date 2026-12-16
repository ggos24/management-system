import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X, Check, CheckSquare, Plus, Search, Square } from './icons';
import { useViewportPortalPosition } from '../hooks/useViewportPortalPosition';
import { useExitAnimation } from '../hooks/useExitAnimation';

export interface MultiSelectOptionGroup {
  label: string;
  teamId: string;
  options: { value: string; label: string }[];
  highlighted?: boolean;
}

interface MultiSelectProps {
  icon: React.ElementType;
  label: string;
  hint?: string;
  options?: { value: string; label: string }[];
  groups?: MultiSelectOptionGroup[];
  selected: string[];
  onChange: (selected: string[]) => void;
  onToggleWithGroup?: (value: string, selected: boolean, group: MultiSelectOptionGroup) => void;
  onAdd?: (newValue: string) => void;
  placeholder?: string;
  className?: string;
  compact?: boolean;
  maxVisible?: number;
  renderTrigger?: (onClick: () => void, selected: string[]) => React.ReactNode;
  searchable?: boolean;
  highlightValue?: string;
  /**
   * Toolbar-filter look: a single-row trigger (checkbox icon + first choice + "+N" badge) and a
   * dropdown with checkboxes, a "Select several" hint and Clear — so a multi-choice filter reads
   * differently from the single-choice CustomSelect filters next to it.
   */
  filterStyle?: boolean;
}

export const MultiSelect: React.FC<MultiSelectProps> = ({
  icon: Icon,
  label,
  hint,
  options = [],
  groups,
  selected,
  onChange,
  onToggleWithGroup,
  onAdd,
  placeholder = 'Select...',
  className,
  compact,
  maxVisible,
  renderTrigger,
  searchable,
  highlightValue,
  filterStyle,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [newItem, setNewItem] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const triggerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { shouldRender, state } = useExitAnimation(isOpen, 120);
  const dropdownPos = useViewportPortalPosition({ isOpen: shouldRender, triggerRef, minWidth: 150 });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!isOpen) return;
      const target = event.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        (!dropdownRef.current || !dropdownRef.current.contains(target))
      ) {
        setIsOpen(false);
        setSearchQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const setSearchInputRef = useCallback((el: HTMLInputElement | null) => {
    searchInputRef.current = el;
    if (el) el.focus();
  }, []);

  // Flat options list for chip label lookup (from groups or options)
  const allOptions = groups ? groups.flatMap((g) => g.options) : options;
  const selectedLabels = selected.map((val) => allOptions.find((o) => o.value === val)?.label || val);

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchQuery.trim()) return options;
    const q = searchQuery.toLowerCase();
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, searchQuery, searchable]);

  const filteredGroups = useMemo(() => {
    if (!searchable || !searchQuery.trim() || !groups) return groups;
    const q = searchQuery.toLowerCase();
    return groups
      .map((g) => ({ ...g, options: g.options.filter((opt) => opt.label.toLowerCase().includes(q)) }))
      .filter((g) => g.options.length > 0);
  }, [groups, searchQuery, searchable]);

  const toggleSelection = (value: string, group?: MultiSelectOptionGroup) => {
    const isSelected = !selected.includes(value);
    if (onToggleWithGroup && group) {
      onToggleWithGroup(value, isSelected, group);
    } else {
      const newSelected = isSelected ? [...selected, value] : selected.filter((s) => s !== value);
      onChange(newSelected);
    }
  };

  const renderOption = (opt: { value: string; label: string }, group?: MultiSelectOptionGroup) => (
    <div
      key={`${group?.teamId || 'flat'}-${opt.value}`}
      onClick={() => toggleSelection(opt.value, group)}
      className={`px-2 py-1.5 rounded text-sm cursor-pointer flex items-center hover:bg-surface-strong ${filterStyle ? 'gap-2' : 'justify-between'} ${selected.includes(opt.value) ? 'bg-surface-hover font-semibold' : opt.value === highlightValue ? 'bg-info-soft' : ''}`}
    >
      {filterStyle &&
        (selected.includes(opt.value) ? (
          <CheckSquare size={16} className="flex-shrink-0 text-fg" />
        ) : (
          <Square size={16} className="flex-shrink-0 text-fg-subtle" />
        ))}
      <span className={filterStyle ? 'truncate' : undefined}>{opt.label}</span>
      {!filterStyle && selected.includes(opt.value) && <Check size={12} className="text-fg" />}
    </div>
  );

  const toggle = () => {
    setIsOpen((v) => {
      if (v) setSearchQuery('');
      return !v;
    });
  };

  return (
    <div className={`relative space-y-1 ${className}`} ref={triggerRef}>
      {label && (
        <div>
          <label className="text-xs font-medium text-fg-muted flex items-center gap-1.5">
            <Icon size={12} /> {label}
          </label>
          {hint && <p className="text-micro text-fg-subtle mt-0.5">{hint}</p>}
        </div>
      )}
      {renderTrigger ? (
        renderTrigger(
          () =>
            setIsOpen((v) => {
              if (v) setSearchQuery('');
              return !v;
            }),
          selected,
        )
      ) : filterStyle ? (
        <div
          onClick={toggle}
          role="button"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          title={selected.length > 0 ? selectedLabels.join(', ') : undefined}
          className={`w-full min-h-[2rem] pl-2 pr-7 py-1.5 rounded-lg border text-sm cursor-pointer flex items-center gap-1.5 relative transition-colors ${
            selected.length > 0
              ? 'bg-surface-strong border-line-strong'
              : 'bg-surface-raised border-line-control hover:bg-zinc-50'
          }`}
        >
          <CheckSquare size={14} className="flex-shrink-0 text-fg-subtle" />
          {selected.length === 0 ? (
            <span className="truncate text-fg-subtle">{placeholder}</span>
          ) : (
            <>
              <span className="truncate text-fg">{selectedLabels[0]}</span>
              {selected.length > 1 && (
                <span className="flex-shrink-0 rounded-full bg-surface-inverse px-1.5 text-micro font-semibold leading-4 text-fg-inverse">
                  +{selected.length - 1}
                </span>
              )}
            </>
          )}
          <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-fg-subtle">
            <ChevronDown size={12} />
          </div>
        </div>
      ) : (
        <div
          onClick={toggle}
          className={
            compact
              ? 'w-full min-h-[1.5rem] px-1.5 py-0.5 rounded text-xs cursor-pointer flex flex-col gap-0.5 items-start transition-colors hover:bg-surface-strong relative'
              : 'w-full min-h-[2rem] pl-2 pr-8 py-2 bg-surface-raised border border-line-control rounded-lg text-sm cursor-pointer flex flex-wrap gap-1 items-center transition-colors hover:bg-surface-hover relative'
          }
        >
          {selected.length === 0 && <span className="text-fg-subtle">{placeholder}</span>}
          {(() => {
            const visible = maxVisible != null && !isOpen ? selected.slice(0, maxVisible) : selected;
            const hiddenCount = maxVisible != null && !isOpen ? Math.max(0, selected.length - maxVisible) : 0;
            return (
              <>
                {visible.map((val) => {
                  const matched = allOptions.find((o) => o.value === val);
                  const optionLabel = matched?.label || (val.includes(':') ? val.substring(val.indexOf(':') + 1) : val);
                  return (
                    <span
                      key={val}
                      className="bg-surface-strong px-1.5 py-0.5 rounded text-caption md:text-micro flex items-center gap-1 font-medium border border-line-control"
                    >
                      {optionLabel}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onChange(selected.filter((s) => s !== val));
                        }}
                        className="hover:text-red-500"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  );
                })}
                {hiddenCount > 0 && (
                  <span className="text-caption md:text-micro font-medium text-fg-muted px-1 py-0.5">
                    +{hiddenCount}
                  </span>
                )}
              </>
            );
          })()}
          {!compact && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-fg-subtle">
              <ChevronDown size={12} />
            </div>
          )}
        </div>
      )}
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
              {filterStyle && (
                <div className="flex items-center justify-between gap-2 px-2 pt-1.5 pb-1">
                  <span className="text-micro uppercase tracking-wider font-semibold text-fg-subtle">
                    Select several
                  </span>
                  {selected.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onChange([]);
                      }}
                      className="text-xs font-medium text-fg-muted hover:text-fg"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
              {(filteredGroups ?? filteredOptions).length === 0 && searchQuery ? (
                <div className="px-3 py-4 text-xs text-fg-subtle text-center">No results found</div>
              ) : filteredGroups ? (
                filteredGroups.map((group, gi) => (
                  <div key={group.teamId}>
                    {gi > 0 && <div className="border-t border-line-subtle my-1" />}
                    <div
                      className={`text-micro uppercase tracking-wider font-semibold px-2 pt-2 pb-1 ${group.highlighted ? 'text-info' : 'text-fg-subtle'}`}
                    >
                      {group.label}
                    </div>
                    {group.options.map((opt) => renderOption(opt, group))}
                  </div>
                ))
              ) : (
                filteredOptions.map((opt) => renderOption(opt))
              )}
              {onAdd && (
                <div className="border-t border-line-subtle mt-1 pt-1 p-1 flex gap-1">
                  <input
                    value={newItem}
                    onChange={(e) => setNewItem(e.target.value)}
                    className="flex-1 bg-surface-hover border border-line-control rounded px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-focus"
                    placeholder="Add new..."
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newItem) {
                        onAdd(newItem);
                        setNewItem('');
                      }
                    }}
                  />
                  <button
                    onClick={() => {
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
