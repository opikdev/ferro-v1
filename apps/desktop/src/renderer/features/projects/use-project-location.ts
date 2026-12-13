import { useEffect, useState } from "react";

import { pickFolder } from "@/lib/files.ts";

import { useDaemon } from "../../app/daemon-context.tsx";

/** Where clones and new projects go: the daemon's guess until the user picks a folder. */
export function useProjectLocation() {
  const client = useDaemon();
  const [parent, setParent] = useState<string | undefined>();

  useEffect(() => {
    let current = true;
    client
      .request("projects.location", {})
      .then((location) => {
        if (current) setParent((picked) => picked ?? location.parent);
      })
      .catch(() => {
        // The form waits for a folder; Change… picks one.
      });
    return () => {
      current = false;
    };
  }, [client]);

  const change = async () => {
    const picked = await pickFolder("place");
    if (picked) setParent(picked);
  };

  return { parent, change: () => void change() };
}
