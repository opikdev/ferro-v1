import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn } from "storybook/test";

import { UnavailableScreen } from "./unavailable-screen.tsx";

const meta = {
  component: UnavailableScreen,
  args: { reason: "keeps_stopping", onRetry: fn(), onShowLogs: fn() },
} satisfies Meta<typeof UnavailableScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const KeepsStopping: Story = {
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByText("Ferro couldn't start")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Try again" }));
    await expect(args.onRetry).toHaveBeenCalledOnce();
    await userEvent.click(canvas.getByRole("button", { name: "Show logs" }));
    await expect(args.onShowLogs).toHaveBeenCalledOnce();
  },
};

export const Locked: Story = {
  args: { reason: "locked" },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Ferro's data is in use")).toBeVisible();
  },
};

export const LockedLight: Story = { ...Locked, globals: { theme: "light" } };

export const WithoutLogs: Story = {
  render: (args) => <UnavailableScreen {...args} onShowLogs={undefined} />,
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: "Show logs" })).toBeNull();
  },
};
