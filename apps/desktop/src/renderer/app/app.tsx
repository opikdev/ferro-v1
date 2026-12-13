import { useDaemonStatus } from "./daemon-context.tsx";

export function App() {
  const status = useDaemonStatus();
  return <main>{status.state}</main>;
}
