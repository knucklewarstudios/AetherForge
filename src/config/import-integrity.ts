export function normalizeConfigPath(path: string): string {
  if (typeof path !== "string" || path.length === 0 || path.includes("\0")) {
    throw new Error("A configuration file has an empty or invalid path.");
  }

  const normalized = path.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Absolute configuration paths are not allowed: ${path}`);
  }

  const segments = normalized.split("/");
  if (segments.some((segment) => segment.length === 0 || segment === "." || segment === "..")) {
    throw new Error(`Unsafe configuration path rejected: ${path}`);
  }

  return segments.join("/");
}

export function assertUniqueConfigPaths(paths: string[]): void {
  const seen = new Map<string, string>();
  for (const path of paths) {
    const normalized = normalizeConfigPath(path);
    const key = normalized.toLowerCase();
    const previous = seen.get(key);
    if (previous) {
      throw new Error(
        `Duplicate configuration path detected: "${path}" conflicts with "${previous}". Rename or remove one file before importing or exporting.`,
      );
    }
    seen.set(key, normalized);
  }
}
