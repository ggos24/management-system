import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../lib/database';
import { applyUiScale, readCachedUiScale } from '../lib/uiScale';
import { useUiStore } from '../stores/uiStore';
import { useAuthStore } from '../stores/authStore';
import { AppearanceSettings } from '../components/AppearanceSettings';

const rootScale = () => document.documentElement.style.getPropertyValue('--ui-scale');

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  applyUiScale(100);
  useUiStore.setState({ uiScale: 100 });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem('ui-scale');
});

describe('interface size', () => {
  it('applies the scale to the root and caches only non-default values', () => {
    applyUiScale(125);
    expect(rootScale()).toBe('1.25');
    expect(readCachedUiScale()).toBe(125);
    applyUiScale(100);
    expect(rootScale()).toBe('1');
    expect(localStorage.getItem('ui-scale')).toBeNull();
  });

  it('ignores an unknown cached value', () => {
    localStorage.setItem('ui-scale', '300');
    expect(readCachedUiScale()).toBe(100);
  });

  it('saves the choice to the account and applies it at once', async () => {
    const upsert = vi.spyOn(db, 'upsertUiScale').mockResolvedValue(true);
    await useUiStore.getState().setUiScale(110, 'member-1');
    expect(upsert).toHaveBeenCalledWith('member-1', 110);
    expect(useUiStore.getState().uiScale).toBe(110);
    expect(rootScale()).toBe('1.1');
  });

  it('rolls back when the save fails', async () => {
    vi.spyOn(db, 'upsertUiScale').mockRejectedValue(new Error('boom'));
    await useUiStore.getState().setUiScale(140, 'member-1');
    expect(useUiStore.getState().uiScale).toBe(100);
    expect(rootScale()).toBe('1');
  });

  it('keeps the device value while the preferences table is not deployed', async () => {
    vi.spyOn(db, 'upsertUiScale').mockResolvedValue(false);
    await useUiStore.getState().setUiScale(125, 'member-1');
    expect(useUiStore.getState().uiScale).toBe(125);

    vi.spyOn(db, 'fetchUiScale').mockResolvedValue(undefined);
    await useUiStore.getState().loadUiScale('member-1');
    expect(useUiStore.getState().uiScale).toBe(125);
  });

  it("loads the account's saved value, and the default when nothing is saved", async () => {
    const fetch = vi.spyOn(db, 'fetchUiScale').mockResolvedValue(140);
    await useUiStore.getState().loadUiScale('member-1');
    expect(useUiStore.getState().uiScale).toBe(140);

    fetch.mockResolvedValue(null);
    await useUiStore.getState().loadUiScale('member-2');
    expect(useUiStore.getState().uiScale).toBe(100);
    expect(rootScale()).toBe('1');
  });

  it('offers the sizes as one accessible radio group', () => {
    const upsert = vi.spyOn(db, 'upsertUiScale').mockResolvedValue(true);
    useAuthStore.setState({ currentUser: { id: 'member-1' } as never });
    render(<AppearanceSettings />);

    expect(screen.getByRole('group', { name: 'Interface size' })).toBeTruthy();
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(4);
    expect((screen.getByRole('radio', { name: /Default/ }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole('radio', { name: /Slightly larger/ }));
    expect(upsert).toHaveBeenCalledWith('member-1', 110);
    expect((screen.getByRole('radio', { name: /Slightly larger/ }) as HTMLInputElement).checked).toBe(true);
    useAuthStore.setState({ currentUser: null });
  });
});
