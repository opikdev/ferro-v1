import { StatusScreen } from "@/features/status/status-screen.tsx";

import { useDaemonStatus } from "./daemon-context.tsx";
import { TitleBar } from "./title-bar.tsx";

export function App() {
  const status = useDaemonStatus();
  return (
    <div className="flex h-screen flex-col">
      <TitleBar />
      <main className="flex flex-1 items-center justify-center p-6">
        <StatusScreen status={status} />
      </main>
    </div>
  );
}
