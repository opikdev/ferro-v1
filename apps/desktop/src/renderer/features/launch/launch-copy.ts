import { AlertCircleIcon, SquareLock02Icon } from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

import type { DaemonFailure } from "../../../shared/bridge.ts";

interface FailureCopy {
  icon: IconSvgElement;
  title: string;
  description: string;
}

export const failureCopy: Record<DaemonFailure, FailureCopy> = {
  locked: {
    icon: SquareLock02Icon,
    title: "Ferro's data is in use",
    description: "Another Ferro process is using this data folder. Quit it, then try again.",
  },
  keeps_stopping: {
    icon: AlertCircleIcon,
    title: "Ferro couldn't start",
    description:
      "Its background service stopped several times in a row. The logs show what went wrong.",
  },
};
