import tseslintParser from '@typescript-eslint/parser';
import tseslintPlugin from '@typescript-eslint/eslint-plugin';
import reactHooks from 'eslint-plugin-react-hooks';

const generatedAndExternalFiles = [
  'node_modules/**',
  'dist/**',
  'dist-electron/**',
  'release/**',
  'coverage/**',
  'test-results/**',
  'playwright-report/**',
  'THIRD_PARTY_LICENSES.txt',
  'THIRD_PARTY_NOTICES.txt',
];

// UI-Vertrag: zentrale Komponenten und eindeutige Aktionsfarben (siehe docs/UI_COMPONENTS bzw. AI_INSTRUCTIONS).
const uiContractSyntax = [
  {
    selector: "JSXOpeningElement[name.name='select']:not(:has(Literal[value=/industrial-select/])):not(:has(TemplateElement[value.raw=/industrial-select/]))",
    message: 'Native Selects laufen über den zentralen Industrial-Select-Vertrag (Klasse industrial-select).',
  },
  {
    selector: "JSXElement:has(> JSXOpeningElement[name.name='IndustrialButton']:not(:has(JSXAttribute[name.name='variant']))) > JSXText[value=/^\\s*Schließen\\s*$/]",
    message: 'Schließen ist keine Primary-Aktion: IndustrialButton braucht variant="secondary".',
  },
  {
    selector: "JSXElement:has(> JSXOpeningElement:has(JSXAttribute[name.name='className'][value.value=/^industrial-button( |$)/])) > JSXText[value=/^\\s*Schließen\\s*$/]",
    message: 'Schließen ist keine Primary-Aktion: bitte die Secondary-Darstellung verwenden.',
  },
  {
    selector: "JSXElement:has(> JSXOpeningElement:has(JSXAttribute[name.name='className'][value.value=/^industrial-secondary-button( |$)/])) JSXText[value=/Löschen/]",
    message: 'Textuelle Löschaktionen brauchen die Danger-Darstellung.',
  },
  {
    selector: "JSXAttribute[name.name='key'] > JSXExpressionContainer > Identifier[name='index']",
    message: 'Keine Array-Indizes als React-Key; einen stabilen fachlichen Schlüssel verwenden.',
  },
];

// Prozess- und Übersichtsmodule nutzen ausschließlich die zentralen Button-Komponenten.
const processModulesWithCentralButtons = [
  'src/app/features/bem/BemView.tsx',
  'src/app/features/bem/BemProcessDetail.tsx',
  'src/app/features/prevention/PreventionProcessDetail.tsx',
  'src/app/features/termination/TerminationView.tsx',
  'src/app/features/termination/TerminationProcessDetail.tsx',
  'src/app/features/equalization/EqualizationProcessDetail.tsx',
  'src/app/features/workplace-accommodation/WorkplaceAccommodationView.tsx',
  'src/app/features/workplace-accommodation/WorkplaceAccommodationProcessDetail.tsx',
  'src/app/features/participation/ParticipationView.tsx',
  'src/app/features/participation/ParticipationProcessDetail.tsx',
];

export default [
  {
    name: 'gremia/ignores',
    ignores: generatedAndExternalFiles,
  },
  {
    name: 'gremia/typescript',
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser: tseslintParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      '@typescript-eslint': tseslintPlugin,
      'react-hooks': reactHooks,
    },
    rules: {
      'no-debugger': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // Der historische Bestand wird durch das AST-Ratchet in
      // maintenance/type-safety/explicit-any-baseline.json exakt eingefroren.
      // Nach vollständigem Abbau wird diese ESLint-Regel auf error gestellt.
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    name: 'gremia/playwright-fixture-callback',
    files: ['e2e/support/test.ts'],
    rules: {
      // Playwright nennt den Fixture-Consumer bewusst `use`. Das ist kein
      // React Hook, wird von react-hooks/rules-of-hooks aber namensbasiert
      // als solcher interpretiert. Die Ausnahme bleibt auf diese eine
      // Playwright-Adapterdatei begrenzt.
      'react-hooks/rules-of-hooks': 'off',
      'react-hooks/exhaustive-deps': 'off',
    },
  },
  {
    name: 'gremia/renderer-console',
    files: ['src/app/**/*.ts', 'src/app/**/*.tsx'],
    rules: {
      'no-console': 'error',
    },
  },
  {
    name: 'gremia/ui-contract',
    files: ['src/app/**/*.tsx'],
    rules: {
      'no-restricted-syntax': ['error', ...uiContractSyntax],
    },
  },
  {
    name: 'gremia/ui-central-buttons',
    files: processModulesWithCentralButtons,
    rules: {
      'no-restricted-syntax': ['error', ...uiContractSyntax, {
        selector: "JSXOpeningElement[name.name='button']",
        message: 'Prozess- und Übersichtsmodule verwenden die zentralen Button-Komponenten (IndustrialButton, ToolbarButton, …).',
      }],
    },
  },
  {
    name: 'gremia/external-preview-opener',
    files: [
      'electron/ipc/sbvOfficeWorkflowIpc.ts',
      'electron/ipc/sbvElectionIpc.ts',
      'electron/ipc/sbvParticipationViolationIpc.ts',
      'electron/ipc/templateIpc.ts',
    ],
    rules: {
      'no-restricted-properties': ['error', {
        object: 'shell',
        property: 'openPath',
        message: 'PDF-Vorschauen öffnen ausschließlich über createExternalPreviewOpener (Pfadprüfung und Aufräumen).',
      }],
    },
  },
  {
    name: 'gremia/javascript-tooling',
    files: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    rules: {
      'no-debugger': 'error',
    },
  },
];
