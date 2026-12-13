import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { StartingScreen } from "./starting-screen.tsx";

const meta = { component: StartingScreen } satisfies Meta<typeof StartingScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Starting: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent("Starting Ferro");
  },
};

export const StartingLight: Story = { ...Starting, globals: { theme: "light" } };
