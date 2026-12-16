import { useEffect } from 'react';
import { captureAuthSession, isAuthSessionCurrent, useAuthStore } from '../stores/authStore';
import { useUiStore } from '../stores/uiStore';

/** Loads the signed-in account's interface preferences (interface size) once per account. */
export function useUiPreferences(): void {
  const currentUserId = useAuthStore((s) => s.currentUser?.id);

  useEffect(() => {
    if (!currentUserId) return;
    const snapshot = captureAuthSession();
    void useUiStore.getState().loadUiScale(currentUserId, () => isAuthSessionCurrent(snapshot));
  }, [currentUserId]);
}
