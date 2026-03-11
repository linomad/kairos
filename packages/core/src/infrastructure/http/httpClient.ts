import { fetch } from "undici";

export interface HttpClient {
  getJson<T>(url: string): Promise<T>;
}

export class UndiciHttpClient implements HttpClient {
  constructor(private readonly timeoutMs: number) {}

  async getJson<T>(url: string): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }

      const rawBody = await response.text();

      try {
        return JSON.parse(rawBody) as T;
      } catch {
        const preview = rawBody.slice(0, 200);
        throw new Error(`Invalid JSON response from ${url}: ${preview}`);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`HTTP timeout after ${this.timeoutMs}ms for ${url}`);
      }

      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
