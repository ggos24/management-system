import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { ArrowLeft, IdCard, Pencil, Plus, Search, Trash2 } from './icons';
import { Avatar } from './ui/Avatar';
import { Modal } from './ui/Modal';
import { CustomSelect } from './CustomSelect';
import { SimpleDatePicker } from './SimpleDatePicker';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { Badge, Button, Input, FormField, IconButton } from './ui';
import { useDataStore } from '../stores/dataStore';
import { useNow } from '../hooks/useNow';
import { formatDateEU } from '../lib/utils';
import {
  ACCREDITATION_KINDS,
  ACCREDITATION_KIND_LABEL,
  ACCREDITATION_STATE_BADGE,
  EXPIRING_SOON_DAYS,
  countdownClass,
  daysUntil,
  deriveAccreditationState,
  describeCountdown,
  type AccreditationState,
} from '../lib/renewals';
import type { Accreditation, AccreditationKind, Member } from '../types';

type FilterKey = 'all' | 'expiring' | 'expired' | 'valid';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'expiring', label: 'Expiring soon' },
  { key: 'expired', label: 'Expired' },
  { key: 'valid', label: 'Valid' },
];

const textareaClass =
  'w-full px-3 py-2 bg-surface-muted border border-line-control rounded-lg outline-none focus:ring-1 focus:ring-focus text-base md:text-sm text-fg resize-none';

interface Row {
  item: Accreditation;
  state: AccreditationState;
  days: number | null;
}

export const AccreditationsTool: React.FC = () => {
  const navigate = useNavigate();
  const { accreditations, members, saveAccreditation, removeAccreditation } = useDataStore(
    useShallow((s) => ({
      accreditations: s.accreditations,
      members: s.members,
      saveAccreditation: s.saveAccreditation,
      removeAccreditation: s.removeAccreditation,
    })),
  );
  const now = useNow();

  const [filter, setFilter] = useState<FilterKey>('all');
  // Local, not the header's global search: that box only renders on task views.
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<Accreditation> | null>(null);
  const [deleting, setDeleting] = useState<Accreditation | null>(null);

  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);

  const allRows = useMemo<Row[]>(
    () =>
      accreditations.map((item) => ({
        item,
        state: deriveAccreditationState(item, now),
        days: daysUntil(item.validUntil, now),
      })),
    [accreditations, now],
  );

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (
      allRows
        .filter(({ item, state }) => {
          if (query && !item.holderName.toLowerCase().includes(query)) return false;
          switch (filter) {
            case 'expiring':
              return state === 'expiring';
            case 'expired':
              return state === 'expired';
            case 'valid':
              return state === 'valid' || state === 'expiring' || state === 'no_expiry';
            default:
              return true;
          }
        })
        // Nearest date first, which puts what has already lapsed at the top and
        // the rows with no expiry (days === null) at the bottom.
        .sort(
          (a, b) =>
            (a.days ?? Number.MAX_SAFE_INTEGER) - (b.days ?? Number.MAX_SAFE_INTEGER) ||
            a.item.holderName.localeCompare(b.item.holderName),
        )
    );
  }, [allRows, filter, search]);

  // Header badges count everything, not just the rows passing the filter.
  const expiringCount = allRows.filter((row) => row.state === 'expiring').length;
  const expiredCount = allRows.filter((row) => row.state === 'expired').length;

  const filtersActive = filter !== 'all' || search.trim().length > 0;
  const resetFilters = () => {
    setFilter('all');
    setSearch('');
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex-shrink-0 border-b border-line px-4 md:px-6 py-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/tools')}
              className="p-1.5 -ml-1.5 rounded-md text-fg-muted hover:text-fg hover:bg-surface-strong"
              title="Back to Tools"
            >
              <ArrowLeft size={18} />
            </button>
            <h1 className="text-lg font-semibold flex items-center gap-2">
              <IdCard size={18} className="text-fg-muted" />
              Accreditations
              {expiringCount > 0 && (
                <Badge color="amber" className="ml-1">
                  {expiringCount} expiring
                </Badge>
              )}
              {expiredCount > 0 && <Badge color="red">{expiredCount} expired</Badge>}
            </h1>
          </div>
          <Button size="sm" onClick={() => setEditing({ kind: 'press_card' })}>
            <Plus size={14} className="mr-1.5" />
            New accreditation
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <div className="relative w-56">
            <Search
              size={14}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-subtle pointer-events-none"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Holder name…"
              aria-label="Search accreditations"
              className="pl-8 py-1.5 text-xs"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {FILTERS.map((entry) => (
              <button
                key={entry.key}
                onClick={() => setFilter(entry.key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  filter === entry.key ? 'bg-surface-stronger text-fg' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {entry.label}
              </button>
            ))}
          </div>

          {filtersActive && (
            <span className="ml-auto text-xs text-fg-subtle whitespace-nowrap">
              {rows.length} of {allRows.length}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {rows.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6">
            <IdCard size={32} className="text-fg-faint mb-3" />
            <p className="text-sm text-fg-muted">
              {accreditations.length === 0 ? 'No accreditations recorded yet.' : 'Nothing matches these filters.'}
            </p>
            {filtersActive && (
              <Button variant="ghost" size="sm" className="mt-3" onClick={resetFilters}>
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-canvas border-b border-line">
              <tr className="text-left text-xs text-fg-muted">
                <th className="px-3 py-2 font-medium">Holder</th>
                <th className="px-3 py-2 font-medium">Kind</th>
                <th className="px-3 py-2 font-medium">Valid until</th>
                <th className="px-3 py-2 font-medium">State</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ item, state, days }) => {
                const holder = item.holderId ? memberById.get(item.holderId) : undefined;
                const badge = ACCREDITATION_STATE_BADGE[state];
                return (
                  <tr
                    key={item.id}
                    onClick={() => setEditing(item)}
                    className="border-b border-line-subtle hover:bg-surface-hover cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2 min-w-0">
                        <Avatar src={holder?.avatar} alt={item.holderName} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate text-fg">{item.holderName}</span>
                          {!item.holderId && <span className="block text-micro text-fg-subtle">Former member</span>}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-2 text-fg-secondary">{ACCREDITATION_KIND_LABEL[item.kind]}</td>
                    <td className="px-3 py-2 text-xs">
                      {item.validUntil ? (
                        <>
                          <span className={countdownClass(days, EXPIRING_SOON_DAYS)}>
                            {formatDateEU(item.validUntil)}
                          </span>
                          <span className="block text-micro text-fg-subtle">{describeCountdown(days)}</span>
                        </>
                      ) : (
                        <span className="text-fg-subtle">No expiry</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <Badge color={badge.color}>{badge.label}</Badge>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                        <IconButton size="sm" title="Edit" onClick={() => setEditing(item)}>
                          <Pencil size={14} />
                        </IconButton>
                        <IconButton size="sm" title="Delete" onClick={() => setDeleting(item)}>
                          <Trash2 size={14} />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <AccreditationFormModal
          item={editing}
          members={members}
          onClose={() => setEditing(null)}
          onSave={async (draft) => {
            const saved = await saveAccreditation(draft);
            if (saved) setEditing(null);
          }}
          onDelete={
            editing.id
              ? () => {
                  const target = accreditations.find((candidate) => candidate.id === editing.id);
                  setEditing(null);
                  if (target) setDeleting(target);
                }
              : undefined
          }
        />
      )}

      {deleting && (
        <ConfirmDeleteModal
          title="Delete accreditation"
          description={
            <>
              Remove the <strong>{ACCREDITATION_KIND_LABEL[deleting.kind].toLowerCase()}</strong> accreditation held by{' '}
              <strong>{deleting.holderName}</strong>? This cannot be undone.
            </>
          }
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            removeAccreditation(deleting.id);
            setDeleting(null);
          }}
        />
      )}
    </div>
  );
};

// --- Admin form ---

interface AccreditationFormModalProps {
  item: Partial<Accreditation>;
  members: Member[];
  onClose: () => void;
  onSave: (draft: Partial<Accreditation> & { id?: string }) => Promise<void>;
  onDelete?: () => void;
}

const AccreditationFormModal: React.FC<AccreditationFormModalProps> = ({
  item,
  members,
  onClose,
  onSave,
  onDelete,
}) => {
  const [draft, setDraft] = useState<Partial<Accreditation>>(item);
  const [saving, setSaving] = useState(false);
  const update = (patch: Partial<Accreditation>) => setDraft((prev) => ({ ...prev, ...patch }));

  const holderOptions = members
    .filter((member) => member.accessScope === 'full')
    .map((member) => ({ value: member.id, label: member.name }));
  // The holder left: the snapshot name stays unless someone new is picked.
  const formerHolder = Boolean(item.id) && !item.holderId;
  const canSave = (Boolean(draft.holderId) || formerHolder) && !saving;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={item.id ? 'Edit accreditation' : 'New accreditation'}
      size="md"
      actions={
        <div className="flex items-center justify-between w-full">
          {onDelete ? (
            <Button variant="ghost" className="text-red-600" onClick={onDelete}>
              Delete
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!canSave}
              onClick={async () => {
                setSaving(true);
                await onSave(draft);
                setSaving(false);
              }}
            >
              Save
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <FormField label="Holder" required>
          <CustomSelect
            options={holderOptions}
            value={draft.holderId || ''}
            onChange={(value) => update({ holderId: value })}
            placeholder="Choose a team member"
            searchable
          />
          {formerHolder && !draft.holderId && (
            <p className="text-xs text-fg-muted mt-1">
              Recorded for {item.holderName}, who is no longer a member. Pick someone to reassign it, or leave as is.
            </p>
          )}
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Kind">
            <CustomSelect
              options={ACCREDITATION_KINDS.map((entry) => ({ value: entry, label: ACCREDITATION_KIND_LABEL[entry] }))}
              value={draft.kind || 'press_card'}
              onChange={(value) => update({ kind: value as AccreditationKind })}
            />
          </FormField>
          <FormField label="Valid until">
            <SimpleDatePicker
              value={draft.validUntil || ''}
              onChange={(value) => update({ validUntil: value || null })}
              placeholder="No expiry"
            />
          </FormField>
        </div>
        <p className="-mt-2 text-xs text-fg-muted">
          Leave the date empty if it never expires. A warning shows a month before it runs out.
        </p>

        <FormField label="Notes">
          <textarea
            rows={3}
            className={textareaClass}
            value={draft.notes || ''}
            placeholder="Zones, renewal contact, what was needed to apply…"
            onChange={(e) => update({ notes: e.target.value })}
          />
        </FormField>
      </div>
    </Modal>
  );
};

export default AccreditationsTool;
