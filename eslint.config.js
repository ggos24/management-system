import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import eslintConfigPrettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: ['dist/', 'node_modules/', 'supabase/functions/'],
  },
  ...tseslint.configs.recommended,
  {
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Design system guard (DESIGN_SYSTEM.md): feature code uses role classes (bg-surface,
    // text-fg-muted, border-line…) and components/ui, not raw neutral colours or hex values.
    files: ['components/**/*.tsx', 'layouts/**/*.tsx'],
    ignores: ['components/ui/**'],
    rules: {
      'no-restricted-syntax': [
        'warn',
        {
          selector:
            'Literal[value=/(^|[\\s:])(bg|text|border|divide|ring)(-[trblxy])?-(zinc|neutral|gray|slate|stone)-\\d/]',
          message:
            'Use a design-system role class (bg-surface, text-fg-muted, border-line…) instead of a raw zinc colour.',
        },
        {
          selector:
            'TemplateElement[value.raw=/(^|[\\s:])(bg|text|border|divide|ring)(-[trblxy])?-(zinc|neutral|gray|slate|stone)-\\d/]',
          message:
            'Use a design-system role class (bg-surface, text-fg-muted, border-line…) instead of a raw zinc colour.',
        },
      ],
    },
  },
  eslintConfigPrettier,
);
