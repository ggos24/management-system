import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Plus, ChevronDown, Trash2 } from './icons';
import { useViewportPortalPosition } from '../hooks/useViewportPortalPosition';
import { useExitAnimation } from '../hooks/useExitAnimation';

const TAG_COLORS = [
  { name: 'Gray', bg: 'bg-zinc-100 dark:bg-zinc-700', text: 'text-fg-secondary', hex: '#71717a' },
  { name: 'Red', bg: 'bg-danger-soft', text: 'text-danger-strong', hex: '#ef4444' },
  {
    name: 'Orange',
    bg: 'bg-orange-100 dark:bg-orange-900/40',
    text: 'text-orange-700 dark:text-orange-300',
    hex: '#f97316',
  },
  {
    name: 'Amber',
    bg: 'bg-warning-soft',
    text: 'text-warning-strong',
    hex: '#f59e0b',
  },
  {
    name: 'Green',
    bg: 'bg-success-soft',
    text: 'text-success-strong',
    hex: '#10b981',
  },
  { name: 'Teal', bg: 'bg-teal-100 dark:bg-teal-900/40', text: 'text-teal-700 dark:text-teal-300', hex: '#14b8a6' },
  { name: 'Blue', bg: 'bg-info-soft', text: 'text-info-strong', hex: '#3b82f6' },
  {
    name: 'Indigo',
    bg: 'bg-indigo-100 dark:bg-indigo-900/40',
    text: 'text-indigo-700 dark:text-indigo-300',
    hex: '#6366f1',
  },
  {
    name: 'Purple',
    bg: 'bg-purple-100 dark:bg-purple-900/40',
    text: 'text-purple-700 dark:text-purple-300',
    hex: '#a855f7',
  },
  { name: 'Pink', bg: 'bg-pink-100 dark:bg-pink-900/40', text: 'text-pink-700 dark:text-pink-300', hex: '#ec4899' },
];

export function getTagColorClasses(hex: string | undefined) {
  const found = TAG_COLORS.find((c) => c.hex === hex);
  return found || TAG_COLORS[0];
}

interface TagSelectProps {
  tags: string[];
  selected: string[];
  tagColors: Record<string, string>;
  onChange: (selected: string[]) => void;
  onAddTag?: (name: string, color: string) => void;
  onUpdateTagColor?: (name: string, color: string) => void;
  onDeleteTag?: (name: string) => void;
  placeholder?: string;
  compact?: boolean;
  maxVisible?: number;
}

interface ColorPickerPos {
  top: number;
  left: number;
}

export const TagSelect: React.FC<TagSelectProps> = ({
  tags,
  selected,
  tagColors,
  onChange,
  onAddTag,
  onUpdateTagColor,
  onDeleteTag,
  placeholder = 'Select tags...',
  compact,
  maxVisible,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[4].hex);
  const [isAdding, setIsAdding] = useState(false);
  const [editingTagColor, setEditingTagColor] = useState<string | null>(null);
  const [colorPickerPos, setColorPickerPos] = useState<ColorPickerPos | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const colorPickerRef = useRef<HTMLDivElement>(null);
  const { shouldRender: dropdownShouldRender, state: dropdownState } = useExitAnimation(isOpen, 120);
  const { shouldRender: pickerShouldRender, state: pickerState } = useExitAnimation(Boolean(editingTagColor), 120);
  const dropdownPos = useViewportPortalPosition({
    isOpen: dropdownShouldRender,
    triggerRef,
    minWidth: 160,
    estimatedHeight: 288,
  });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!isOpen) return;
      const target = event.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        (!dropdownRef.current || !dropdownRef.current.contains(target)) &&
        (!colorPickerRef.current || !colorPickerRef.current.contains(target))
      ) {
        setIsOpen(false);
        setIsAdding(false);
        setEditingTagColor(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const openColorPicker = useCallback(
    (tag: string, buttonEl: HTMLButtonElement) => {
      if (editingTagColor === tag) {
        setEditingTagColor(null);
        return;
      }
      const rect = buttonEl.getBoundingClientRect();
      const pickerWidth = 180;
      const pickerHeight = 56;
      const vw = window.innerWidth;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      let left = rect.right + 4;
      if (left + pickerWidth > vw - 8) left = Math.max(8, rect.left - pickerWidth - 4);
      let top = rect.top;
      if (top + pickerHeight > vh - 8) top = Math.max(8, vh - pickerHeight - 8);
      setColorPickerPos({ top, left });
      setEditingTagColor(tag);
    },
    [editingTagColor],
  );

  const toggleSelection = (tag: string) => {
    // Single-select: clicking the already-selected tag deselects it, otherwise replace
    const newSelected = selected.includes(tag) ? [] : [tag];
    onChange(newSelected);
    if (!selected.includes(tag)) setIsOpen(false);
  };

  const handleAddTag = () => {
    const trimmed = newTagName.trim();
    if (!trimmed || !onAddTag) return;
    onAddTag(trimmed, newTagColor);
    onChange([trimmed]);
    setNewTagName('');
    setNewTagColor(TAG_COLORS[4].hex);
    setIsAdding(false);
    setIsOpen(false);
  };

  const visibleTags = maxVisible != null && !isOpen ? selected.slice(0, maxVisible) : selected;
  const hiddenCount = maxVisible != null && !isOpen ? Math.max(0, selected.length - maxVisible) : 0;

  const handleTriggerClick = () => setIsOpen(!isOpen);

  return (
    <div className={`relative ${compact ? '' : 'space-y-1'}`} ref={triggerRef}>
      <div
        onClick={handleTriggerClick}
        className={
          compact
            ? 'w-full min-h-[1.5rem] px-1.5 py-0.5 rounded text-xs cursor-pointer flex flex-wrap gap-1 items-center transition-colors hover:bg-surface-strong relative'
            : 'w-full min-h-[2rem] pl-2 pr-6 py-1 bg-surface-raised border border-line-control rounded-lg text-xs cursor-pointer flex flex-wrap gap-1 items-center transition-colors hover:bg-surface-hover relative'
        }
      >
        {selected.length === 0 && <span className="text-fg-subtle">{placeholder}</span>}
        {visibleTags.map((tag) => {
          const color = getTagColorClasses(tagColors[tag]);
          return (
            <span
              key={tag}
              className={`${color.bg} ${color.text} px-1.5 py-0.5 rounded text-caption md:text-micro flex items-center gap-1 font-medium`}
            >
              {tag}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(selected.filter((s) => s !== tag));
                }}
                className="opacity-60 hover:opacity-100"
              >
                <X size={10} />
              </button>
            </span>
          );
        })}
        {hiddenCount > 0 && (
          <span className="text-caption md:text-micro font-medium text-fg-muted px-1 py-0.5">+{hiddenCount}</span>
        )}
        {!compact && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-fg-subtle">
            <ChevronDown size={12} />
          </div>
        )}
      </div>

      {dropdownShouldRender &&
        dropdownPos &&
        createPortal(
          <div
            ref={dropdownRef}
            data-state={dropdownState}
            style={{
              position: 'fixed',
              top: dropdownPos.top,
              left: dropdownPos.left,
              width: dropdownPos.width,
              maxHeight: dropdownPos.maxHeight,
              transform: dropdownPos.flipUp ? 'translateY(-100%)' : undefined,
            }}
            className="bg-surface-raised border border-line-control rounded-md shadow-lg z-popover overflow-y-auto p-0.5"
          >
            {tags.length === 0 && !isAdding && (
              <p className="text-xs text-fg-subtle px-2 py-2 text-center">No tags yet</p>
            )}
            {tags.map((tag) => {
              const color = getTagColorClasses(tagColors[tag]);
              const isSelected = selected.includes(tag);
              return (
                <div key={tag} className="flex items-center group/tag">
                  <div
                    onClick={() => toggleSelection(tag)}
                    className={`flex-1 px-1.5 py-1 rounded text-xs cursor-pointer flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-700 ${isSelected ? 'font-semibold' : ''}`}
                  >
                    <span
                      className={`${color.bg} ${color.text} px-1.5 py-0.5 rounded text-caption md:text-micro font-medium`}
                    >
                      {tag}
                    </span>
                    {isSelected && <Check size={10} className="text-fg flex-shrink-0" />}
                  </div>
                  {onUpdateTagColor && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openColorPicker(tag, e.currentTarget);
                      }}
                      className="p-1 rounded opacity-100 md:opacity-0 md:group-hover/tag:opacity-100 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-opacity flex-shrink-0"
                    >
                      <div
                        className="w-3 h-3 rounded-full border border-line-strong"
                        style={{ backgroundColor: tagColors[tag] || TAG_COLORS[0].hex }}
                      />
                    </button>
                  )}
                  {onDeleteTag && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTag(tag);
                      }}
                      className="p-1 rounded opacity-100 md:opacity-0 md:group-hover/tag:opacity-100 hover:bg-danger-soft text-fg-subtle hover:text-danger transition-all flex-shrink-0"
                      title="Delete tag"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              );
            })}

            {onAddTag && !isAdding && (
              <button
                onClick={() => setIsAdding(true)}
                className="w-full px-2 py-1.5 rounded text-xs cursor-pointer flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-fg-muted border-t border-line-subtle mt-1"
              >
                <Plus size={12} /> Create tag
              </button>
            )}

            {isAdding && (
              <div className="border-t border-line-subtle mt-1 pt-2 px-1 space-y-2">
                <input
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  className="w-full bg-surface-muted border border-line-control rounded px-2 py-1.5 text-xs outline-none focus:ring-1 focus:ring-focus"
                  placeholder="Tag name..."
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddTag();
                    if (e.key === 'Escape') setIsAdding(false);
                  }}
                />
                <div className="flex gap-1 items-center">
                  {TAG_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => setNewTagColor(c.hex)}
                      className={`w-7 h-7 md:w-4 md:h-4 rounded-full border-2 transition-transform hover:scale-110 ${newTagColor === c.hex ? 'border-line-inverse scale-110' : 'border-transparent'}`}
                      style={{ backgroundColor: c.hex }}
                      title={c.name}
                    />
                  ))}
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={handleAddTag}
                    className="flex-1 px-2 py-1 bg-surface-inverse text-fg-inverse rounded text-xs font-medium hover:opacity-90"
                  >
                    Add
                  </button>
                  <button
                    onClick={() => {
                      setIsAdding(false);
                      setNewTagName('');
                    }}
                    className="px-2 py-1 text-xs text-fg-muted hover:text-fg-secondary"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )}

      {pickerShouldRender &&
        colorPickerPos &&
        onUpdateTagColor &&
        createPortal(
          <div
            ref={colorPickerRef}
            data-state={pickerState}
            className="fixed bg-surface-raised border border-line-control rounded-lg shadow-lg p-2"
            style={{
              top: colorPickerPos.top,
              left: colorPickerPos.left,
              zIndex: 10001,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grid grid-cols-5 gap-1">
              {TAG_COLORS.map((c) => (
                <button
                  key={c.hex}
                  onClick={() => {
                    if (editingTagColor) onUpdateTagColor(editingTagColor, c.hex);
                    setEditingTagColor(null);
                  }}
                  className={`w-8 h-8 md:w-5 md:h-5 rounded-full border-2 transition-transform hover:scale-110 ${editingTagColor && tagColors[editingTagColor] === c.hex ? 'border-line-inverse scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: c.hex }}
                  title={c.name}
                />
              ))}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};
