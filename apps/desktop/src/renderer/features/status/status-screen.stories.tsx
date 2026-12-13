import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { mockHealth } from "@/mock/fixtures.ts";

import { StatusScreen } from "./status-screen.tsx";

const meta = {
  component: StatusScreen,
  args: { status: { state: "connecting" } },
} satisfies Meta<typeof StatusScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Starting: Story = {};

export const Connected: Story = {
  args: { status: { state: "connected", health: mockHealth() } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Connected")).toBeVisible();
    await expect(canvas.getByText("Ready")).toBeVisible();
  },
};

export const CheckingTerminals: Story = {
  args: { status: { state: "connected", health: mockHealth({ terminals: "checking" }) } },
};

export const TerminalsFailed: Story = {
  args: { status: { state: "connected", health: mockHealth({ terminals: "failed" }) } },
};

export const Reconnecting: Story = {
  args: { status: { state: "reconnecting", attempt: 3 } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Reconnecting, try 3")).toBeVisible();
  },
};

export const Unavailable: Story = {
  args: { status: { state: "unavailable", reason: "The daemon stopped after 5 restarts." } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Unavailable")).toBeVisible();
  },
};
