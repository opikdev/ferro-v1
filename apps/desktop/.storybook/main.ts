import { defineMain } from "@storybook/react-vite/node";

export default defineMain({
  framework: "@storybook/react-vite",
  stories: ["../src/renderer/**/*.stories.tsx"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-vitest"],
  core: { disableTelemetry: true },
  // Docgen needs a compiler API: TypeScript 7.0 has none, so it reads types with 6 until 7.1.
  typescript: { docgenSpecifier: "@typescript/typescript6" },
});
