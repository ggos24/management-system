import React, { useState } from 'react';
import {
  AlertBanner,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  FormField,
  IconButton,
  Input,
  Label,
  SegmentedControl,
  Tabs,
  Toggle,
} from './ui';
import { LayoutGrid, List, Plus, Settings } from './icons';
import { AppearanceSettings } from './AppearanceSettings';
import { useUiStore } from '../stores/uiStore';

/**
 * Living reference of the design system: every token and primitive in one place.
 * Dev-only route /dev/ui (see routes.tsx). Check here first when adding or changing a component.
 */

const SURFACES = [
  'canvas',
  'surface',
  'surface-raised',
  'surface-muted',
  'surface-hover',
  'surface-strong',
  'surface-stronger',
  'surface-inverse',
];
const TEXTS = ['fg', 'fg-secondary', 'fg-muted', 'fg-subtle', 'fg-faint'];
const LINES = ['line', 'line-control', 'line-subtle', 'line-strong'];
const STATUSES = ['accent', 'danger', 'success', 'warning', 'info'];

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-3">
    <Label variant="section">{title}</Label>
    {children}
  </section>
);

const Swatch: React.FC<{ name: string; style: React.CSSProperties; textClass?: string }> = ({
  name,
  style,
  textClass,
}) => (
  <div className="space-y-1">
    <div className="h-12 rounded-lg border border-line" style={style} />
    <code className={`text-caption ${textClass ?? 'text-fg-muted'}`}>{name}</code>
  </div>
);

const DesignSystemShowcase: React.FC = () => {
  const isDarkMode = useUiStore((s) => s.isDarkMode);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const [tab, setTab] = useState('Overview');
  const [view, setView] = useState<'table' | 'board'>('table');
  const [mode, setMode] = useState<'labels' | 'test'>('labels');
  const [on, setOn] = useState(true);

  return (
    <div className="min-h-screen bg-canvas text-fg">
      <div className="max-w-5xl mx-auto p-6 md:p-10 space-y-10">
        <header className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Design system</h1>
            <p className="text-sm text-fg-muted">Tokens and components from app.css and components/ui.</p>
          </div>
          <Button variant="secondary" size="sm" onClick={toggleTheme}>
            {isDarkMode ? 'Light theme' : 'Dark theme'}
          </Button>
        </header>

        <Section title="Surfaces">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {SURFACES.map((name) => (
              <Swatch key={name} name={`bg-${name}`} style={{ background: `var(--ds-${name})` }} />
            ))}
          </div>
        </Section>

        <Section title="Text">
          <div className="space-y-1">
            {TEXTS.map((name) => (
              <p key={name} className="text-sm" style={{ color: `var(--ds-${name})` }}>
                text-{name} — The quick brown fox jumps over the lazy dog
              </p>
            ))}
          </div>
        </Section>

        <Section title="Lines and status">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {LINES.map((name) => (
              <Swatch key={name} name={`border-${name}`} style={{ border: `2px solid var(--ds-${name})` }} />
            ))}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {STATUSES.map((name) => (
              <Swatch key={name} name={name} style={{ background: `var(--ds-${name})` }} />
            ))}
          </div>
        </Section>

        <Section title="Type scale">
          <div className="space-y-1">
            <p className="text-2xl font-semibold">text-2xl — Page title</p>
            <p className="text-xl font-semibold">text-xl — Section title</p>
            <p className="text-lg font-medium">text-lg — Card title</p>
            <p className="text-base">text-base — Body on phones</p>
            <p className="text-sm">text-sm — Body on desktop</p>
            <p className="text-xs">text-xs — Secondary text, buttons</p>
            <p className="text-caption text-fg-muted">text-caption (11px) — Meta lines, table headers</p>
            <p className="text-micro text-fg-muted">text-micro (10px) — Badges, counters</p>
          </div>
        </Section>

        <Section title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="danger">Danger</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="link">Link</Button>
            <Button size="sm">
              <Plus size={14} className="mr-1" />
              Small
            </Button>
            <IconButton aria-label="Settings">
              <Settings size={18} />
            </IconButton>
          </div>
        </Section>

        <Section title="Forms">
          <div className="grid md:grid-cols-2 gap-4">
            <FormField label="Task title" required>
              <Input placeholder="Write a headline…" />
            </FormField>
            <div className="flex items-center gap-3">
              <Toggle checked={on} onChange={() => setOn(!on)} />
              <span className="text-sm text-fg-secondary">Toggle</span>
            </div>
          </div>
        </Section>

        <Section title="Navigation">
          <Tabs tabs={['Overview', 'Members', 'History']} value={tab} onChange={setTab} aria-label="Example tabs" />
          <div className="flex flex-wrap gap-6">
            <SegmentedControl
              options={[
                { value: 'labels', label: 'Labels' },
                { value: 'test', label: 'Test sheet' },
              ]}
              value={mode}
              onChange={setMode}
              aria-label="Track variant"
            />
            <SegmentedControl
              variant="ghost"
              options={[
                { value: 'table', label: 'Table', icon: <List size={14} /> },
                { value: 'board', label: 'Board', icon: <LayoutGrid size={14} /> },
              ]}
              value={view}
              onChange={setView}
              aria-label="Ghost variant"
            />
          </div>
        </Section>

        <Section title="Display">
          <div className="flex flex-wrap items-center gap-2">
            {(['zinc', 'emerald', 'red', 'blue', 'amber', 'purple'] as const).map((color) => (
              <Badge key={color} color={color}>
                {color}
              </Badge>
            ))}
            <Avatar alt="Anna Koval" size="md" />
          </div>
          <Card padding="md" hoverable className="max-w-sm">
            <p className="text-sm font-medium">Card</p>
            <p className="text-xs text-fg-muted">bg-surface, border-line, rounded-lg</p>
          </Card>
          <Divider />
          <div className="space-y-2">
            <AlertBanner variant="error" message="Something went wrong." />
            <AlertBanner variant="warning" message="This needs attention." />
            <AlertBanner variant="info" message="For your information." />
          </div>
        </Section>

        <AppearanceSettings />
      </div>
    </div>
  );
};

export default DesignSystemShowcase;
