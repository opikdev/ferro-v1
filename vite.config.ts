import { defineConfig } from "vite-plus";

const GENERATED = [
  "**/dist/**",
  "**/dist-electron/**",
  "**/release/**",
  "**/coverage/**",
  "pnpm-lock.yaml",
];

export default defineConfig({
  fmt: {
    printWidth: 100,
    ignorePatterns: GENERATED,
    sortImports: {},
    sortTailwindcss: {
      stylesheet: "apps/desktop/src/renderer/styles/globals.css",
      functions: ["cn", "cva"],
    },
    sortPackageJson: {},
  },
  lint: {
    ignorePatterns: GENERATED,
    // No react-perf: the React Compiler memoizes callbacks and objects, which is all it asks for.
    plugins: ["eslint", "oxc", "typescript", "unicorn", "import", "react", "jsx-a11y"],
    categories: {
      correctness: "error",
      suspicious: "warn",
      perf: "warn",
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    rules: {
      "eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      "import/no-cycle": "error",
      "import/no-unassigned-import": ["warn", { allow: ["**/*.css"] }],
      "import/no-default-export": "off",
      "typescript/consistent-type-imports": "error",
      "typescript/no-floating-promises": "error",
      "typescript/no-misused-promises": "error",
      "typescript/switch-exhaustiveness-check": "error",
      // TypeScript's noImplicitReturns covers this and understands exhaustive switches.
      "typescript/consistent-return": "off",
      // The automatic JSX runtime needs no React import.
      "react/react-in-jsx-scope": "off",
      // Meant for window.postMessage; Electron's MessagePorts take no target origin.
      "unicorn/require-post-message-target-origin": "off",
    },
    overrides: [
      {
        // shadcn's generated files stay as generated, so updates apply cleanly; their ARIA roles
        // and keys are upstream's choice.
        files: ["apps/desktop/src/renderer/components/ui/**"],
        rules: {
          "jsx-a11y/label-has-associated-control": "off",
          "jsx-a11y/prefer-tag-over-role": "off",
          "react/no-array-index-key": "off",
        },
      },
    ],
  },
  staged: {
    // In order, so lint reads the formatted file.
    "*": ["vp fmt --no-error-on-unmatched-pattern", "vp lint --no-error-on-unmatched-pattern"],
    // knip reads the whole repo, so it takes no file list.
    "{*.{ts,tsx,mts,cts,js,mjs},package.json,knip.jsonc}": () => "knip",
  },
});
