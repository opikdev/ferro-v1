import type { ProjectId } from "@ferro/protocol/ids";
import type { ProjectConfig, ProjectConfigChange } from "@ferro/protocol/projects";
import { useEffect, useState } from "react";

import { useDaemon } from "../../app/daemon-context.tsx";

/** A project's setup settings, read when shown and replaced by what a save returns. */
export function useProjectConfig(projectId: ProjectId) {
  const client = useDaemon();
  const [config, setConfig] = useState<ProjectConfig | undefined>();
  const [loadedFor, setLoadedFor] = useState<ProjectId | undefined>();

  useEffect(() => {
    let current = true;
    client.request("projects.config.read", { projectId }).then(
      (read) => {
        if (!current) return;
        setConfig(read);
        setLoadedFor(projectId);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [client, projectId]);

  const save = async (change: Omit<ProjectConfigChange, "projectId">) => {
    const saved = await client.request("projects.config.write", { projectId, ...change });
    setConfig(saved);
    return saved;
  };

  return { config: loadedFor === projectId ? config : undefined, save };
}
