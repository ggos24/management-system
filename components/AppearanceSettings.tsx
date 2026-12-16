import React from 'react';
import { useAuthStore } from '../stores/authStore';
import { useUiStore } from '../stores/uiStore';
import { UI_SCALE_OPTIONS } from '../lib/uiScale';
import { cn } from '../lib/cn';

/**
 * Settings → Appearance. The interface size applies at once (no Save button) so the
 * person sees the result immediately and can step back if it is too big; it is saved to
 * the account, so it follows them to every device.
 */
export const AppearanceSettings: React.FC = () => {
  const currentUserId = useAuthStore((s) => s.currentUser?.id);
  const uiScale = useUiStore((s) => s.uiScale);
  const setUiScale = useUiStore((s) => s.setUiScale);

  return (
    <div className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="text-xs font-semibold text-zinc-500 uppercase">Interface size</legend>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Makes text, icons and spacing bigger across the whole app. Saved to your account, so it applies on every
          device you sign in on.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {UI_SCALE_OPTIONS.map((option) => {
            const selected = option.value === uiScale;
            return (
              <label
                key={option.value}
                className={cn(
                  'relative flex flex-col items-center justify-end gap-2 rounded-lg border px-3 pt-4 pb-3 cursor-pointer transition-colors',
                  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-zinc-400 has-[:focus-visible]:ring-offset-1',
                  selected
                    ? 'border-zinc-900 bg-zinc-50 dark:border-white dark:bg-zinc-800'
                    : 'border-zinc-200 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800/50',
                )}
              >
                <input
                  type="radio"
                  name="ui-scale"
                  value={option.value}
                  checked={selected}
                  onChange={() => void setUiScale(option.value, currentUserId)}
                  className="sr-only"
                />
                {/* Preview glyph drawn in px so each card shows its size relative to the others,
                    independent of the size currently applied. */}
                <span
                  aria-hidden="true"
                  className="font-semibold leading-none text-zinc-900 dark:text-white"
                  style={{ fontSize: `${(18 * option.value) / 100}px` }}
                >
                  Aa
                </span>
                <span className="text-xs font-medium text-zinc-900 dark:text-white">{option.label}</span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">{option.value}%</span>
              </label>
            );
          })}
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Your browser zoom (Ctrl/⌘ + and −) still works on top of this setting.
        </p>
      </fieldset>
    </div>
  );
};
