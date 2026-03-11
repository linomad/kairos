import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export interface CacheStore {
  read<T>(key: string): Promise<{ cachedAt: string; value: T } | null>;
  write<T>(key: string, value: T): Promise<void>;
}

function toSafeFileName(key: string): string {
  return key.replace(/[^a-zA-Z0-9-_]/g, "_");
}

export class FileCacheStore implements CacheStore {
  constructor(private readonly cacheDir: string) {}

  private resolveFilePath(key: string): string {
    return path.join(this.cacheDir, `${toSafeFileName(key)}.json`);
  }

  async read<T>(key: string): Promise<{ cachedAt: string; value: T } | null> {
    const filePath = this.resolveFilePath(key);

    try {
      const content = await readFile(filePath, "utf8");
      return JSON.parse(content) as { cachedAt: string; value: T };
    } catch {
      return null;
    }
  }

  async write<T>(key: string, value: T): Promise<void> {
    const filePath = this.resolveFilePath(key);

    await mkdir(this.cacheDir, { recursive: true });

    const payload = {
      cachedAt: new Date().toISOString(),
      value
    };

    await writeFile(filePath, JSON.stringify(payload, null, 2), "utf8");
  }
}
