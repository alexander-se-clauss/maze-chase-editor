const API_BASE_URL = "http://127.0.0.1:8000";

export type LevelResponse = {
  id: string;
  version: number;
  ascii2d: string;
};

export type GenerateResponse = {
  seed: number;
  size: number;
  ascii2d: string;
};

export class LevelApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.name = "LevelApiError";
    this.status = status;
  }
}

export async function listLevels(): Promise<string[]> {
  const response = await request(`${API_BASE_URL}/levels`);
  await assertOk(response, "List levels failed");
  return await response.json() as string[];
}

export async function loadLevel(id: string): Promise<LevelResponse> {
  const params = new URLSearchParams({ id });
  const response = await request(`${API_BASE_URL}/level/load?${params}`);
  await assertOk(response, `Load level ${id} failed`);
  return await response.json() as LevelResponse;
}

export async function createLevel(ascii2d: string): Promise<LevelResponse> {
  const response = await request(`${API_BASE_URL}/level/store`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ascii2d })
  });
  await assertOk(response, "Create level failed");
  return await response.json() as LevelResponse;
}

export async function updateLevel(
  id: string,
  baseVersion: number,
  ascii2d: string,
): Promise<LevelResponse> {
  const response = await request(`${API_BASE_URL}/level/store`, {
    method: "POST",
    headers: { "Content-Type": "application/json", },
    body: JSON.stringify({ id, base_version: baseVersion, ascii2d })
  });
  await assertOk(response, `Save level ${id} failed`);
  return await response.json() as LevelResponse;
}

export async function generateLevel(seed: number, size: number,): Promise<GenerateResponse> {
  const response = await request(`${API_BASE_URL}/level/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json",},
    body: JSON.stringify({ seed, size })
  });
  await assertOk(response, "Generate level failed");
  return await response.json() as GenerateResponse;
}

async function request(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new LevelApiError("Backend is unreachable.", null);
  }
}

async function assertOk(response: Response, fallback: string): Promise<void> {
  if (response.ok) {
    return;
  }

  const bodyText = await response.text();
  let detail = bodyText.trim();
  try {
    const body = JSON.parse(bodyText) as { detail?: unknown };
    detail = formatErrorDetail(body.detail) || detail;
  } catch {
    // Plain-text error bodies are already readable.
  }

  throw new LevelApiError(detail.length > 0 ? detail : fallback, response.status);
}

function formatErrorDetail(detail: unknown): string {
  if (typeof detail === "string") {
    return detail;
  }
  if (!Array.isArray(detail)) {
    return "";
  }

  return detail
    .map((error) => (
      typeof error === "object" && error !== null && "msg" in error && typeof error.msg === "string"
        ? error.msg
        : ""
    ))
    .filter((message) => message.length > 0)
    .join("; ");
}
