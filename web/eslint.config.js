// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');

/**
 * Layers of src/app (see CLAUDE.md, "Web"): features → core → shared → api.
 * A slice is shared/, core/ or one features/<name>/. Relative imports stay inside the slice;
 * anything else goes through an alias, and the aliases a layer may use are listed below.
 * Features have no alias on purpose: a feature can't import another one.
 */
const SLICES = [
  { root: 'src/app/shared', forbidden: ['@core/*'], why: 'shared/ holds no app state' },
  { root: 'src/app/core', forbidden: [], why: 'core/ must not depend on features' },
  { root: 'src/app/features/*', forbidden: [], why: 'features do not import each other' },
];
const MAX_DEPTH = 3;

const layerRules = SLICES.flatMap(({ root, forbidden, why }) =>
  Array.from({ length: MAX_DEPTH + 1 }, (_, depth) => ({
    files: [`${root}/${'*/'.repeat(depth)}*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: `^(\\.\\./){${depth + 1},}`,
              message: `Relative import leaves its slice: use @core/@shared/@api (${why}).`,
            },
            ...(forbidden.length
              ? [{ group: forbidden, message: `Not allowed here: ${why}.` }]
              : []),
          ],
        },
      ],
    },
  })),
);

module.exports = defineConfig([
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
    },
  },
  ...layerRules,
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {},
  },
]);
