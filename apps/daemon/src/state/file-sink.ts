import { closeSync, existsSync, openSync, renameSync, statSync, writeSync } from "node:fs";

import type { LogSink } from "../log.ts";

const MAX_BYTES = 5 * 1024 * 1024;
const KEEP_FILES = 3;

/**
 * Appends synchronously so the last lines before a crash are on disk, and rotates by size:
 * daemon.log → daemon.1.log → … → daemon.<KEEP_FILES>.log.
 */
export function createFileSink(path: string, maxBytes = MAX_BYTES): LogSink {
  const rotated = (index: number) => path.replace(/\.log$/, `.${index}.log`);
  const rotate = () => {
    for (let index = KEEP_FILES - 1; index >= 1; index -= 1) {
      if (existsSync(rotated(index))) renameSync(rotated(index), rotated(index + 1));
    }
    if (existsSync(path)) renameSync(path, rotated(1));
  };

  let size = existsSync(path) ? statSync(path).size : 0;
  if (size >= maxBytes) {
    rotate();
    size = 0;
  }
  let fd = openSync(path, "a", 0o600);

  return (line) => {
    const bytes = Buffer.from(`${line}\n`);
    if (size + bytes.length > maxBytes && size > 0) {
      closeSync(fd);
      rotate();
      fd = openSync(path, "a", 0o600);
      size = 0;
    }
    writeSync(fd, bytes);
    size += bytes.length;
  };
}
