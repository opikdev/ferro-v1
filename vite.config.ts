import { defineConfig } from "vite-plus";

const GENERATED = [
  "**/dist/**",
  "**/dist-electron/**",
  "**/release/**",
  "**/storybook-static/**",
  "**/coverage/**",
  "pnpm-lock.yaml",
];

export default defineConfig({
  fmt: {
    printWidth: 100,
    ignorePatterns: GENERATED,
    sortImports: {},
    sortPackageJson: {},
  },
  lint: {
    ignorePatterns: GENERATED,
    plugins: [
      "eslint",
      "oxc",
      "typescript",
      "unicorn",
      "import",
      "react",
      "react-perf",
      "jsx-a11y",
    ],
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
      "import/no-default-export": "off",
      "typescript/consistent-type-imports": "error",
      "typescript/no-floating-promises": "error",
      "typescript/no-misused-promises": "error",
      "typescript/switch-exhaustiveness-check": "error",
      // The automatic JSX runtime needs no React import.
      "react/react-in-jsx-scope": "off",
      // Meant for window.postMessage; Electron's MessagePorts take no target origin.
      "unicorn/require-post-message-target-origin": "off",
    },
  },
  staged: {
    // In order, so lint reads the formatted file.
    "*": ["vp fmt --no-error-on-unmatched-pattern", "vp lint --no-error-on-unmatched-pattern"],
    // knip reads the whole repo, so it takes no file list.
    "{*.{ts,tsx,mts,cts,js,mjs},package.json,knip.jsonc}": () => "knip",
  },
});
