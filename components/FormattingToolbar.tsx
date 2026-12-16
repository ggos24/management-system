import React from 'react';
import { Bold, Italic, List, CheckSquare, Link as LinkIcon } from './icons';

interface FormattingToolbarProps {
  onAction: (action: string) => void;
}

export const FormattingToolbar: React.FC<FormattingToolbarProps> = ({ onAction }) => (
  <div className="flex items-center gap-1 border-b border-line-control p-2 bg-surface-hover rounded-t-lg">
    <button
      onClick={() => onAction('h2')}
      className="px-2 py-1.5 hover:bg-surface-stronger rounded-md text-fg-muted text-xs font-bold leading-[0.875rem] -translate-y-[3px]"
      title="Heading 2"
    >
      H2
    </button>
    <button
      onClick={() => onAction('h3')}
      className="px-2 py-1.5 hover:bg-surface-stronger rounded-md text-fg-muted text-xs font-bold leading-[0.875rem] -translate-y-[3px]"
      title="Heading 3"
    >
      H3
    </button>
    <button
      onClick={() => onAction('bold')}
      className="p-1.5 hover:bg-surface-stronger rounded-md text-fg-muted"
      title="Bold"
    >
      <Bold size={14} />
    </button>
    <button
      onClick={() => onAction('italic')}
      className="p-1.5 hover:bg-surface-stronger rounded-md text-fg-muted"
      title="Italic"
    >
      <Italic size={14} />
    </button>
    <button
      onClick={() => onAction('list')}
      className="p-1.5 hover:bg-surface-stronger rounded-md text-fg-muted"
      title="Bullet List"
    >
      <List size={14} />
    </button>
    <button
      onClick={() => onAction('todo')}
      className="p-1.5 hover:bg-surface-stronger rounded-md text-fg-muted flex items-center gap-1"
      title="To-do List"
    >
      <CheckSquare size={14} />
    </button>
    <button
      onClick={() => onAction('link')}
      className="p-1.5 hover:bg-surface-stronger rounded-md text-fg-muted"
      title="Link"
    >
      <LinkIcon size={14} />
    </button>
  </div>
);
