// vp check skips dot folders when it maps files to tsconfigs, so this file names its types itself.
/// <reference types="vite-plus/client" />
import "../src/renderer/styles/globals.css";
import type { Decorator, Preview } from "@storybook/react-vite";

const THEMES = ["dark", "light"] as const;
type Theme = (typeof THEMES)[number];

const isTheme = (value: unknown): value is Theme => THEMES.some((theme) => theme === value);

const withTheme: Decorator = (Story, context) => {
  const theme: unknown = context.globals["theme"];
  document.documentElement.classList.toggle("dark", !isTheme(theme) || theme === "dark");
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <Story />
    </div>
  );
};

const preview: Preview = {
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: "Colour theme",
      toolbar: { title: "Theme", icon: "mirror", items: [...THEMES], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: "dark" },
  parameters: {
    layout: "fullscreen",
    // Violations fail the story's test, not just the panel.
    a11y: { test: "error" },
  },
};

export default preview;
