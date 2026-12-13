import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { ReconnectingNotice } from "./reconnecting-notice.tsx";

const meta = { component: ReconnectingNotice } satisfies Meta<typeof ReconnectingNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Reconnecting: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("status")).toHaveTextContent("Reconnecting");
  },
};

export const ReconnectingLight: Story = { ...Reconnecting, globals: { theme: "light" } };
