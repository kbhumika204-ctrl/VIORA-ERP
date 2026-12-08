const ENV_API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export const API_BASE_URL =
  typeof window !== 'undefined' &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1'
    ? '/api/v1'
    : ENV_API_URL;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface AuthSessionData {
  accessToken: string;
  refreshToken: string;
  tenant: { id: string; name: string; slug: string };
  branch: { id: string; name: string; code: string; city?: string | null } | null;
  user: {
    id: string;
    email: string;
    fullName: string;
    roleCode: string;
    permissions: string[];
  };
}

export async function rawApiRequest<T>(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token, headers, ...rest } = options;
  const isFormData =
    typeof FormData !== 'undefined' && rest.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      `Cannot connect to API server (${API_BASE_URL}). Start the backend with "npm.cmd run dev:api".`,
      0,
    );
  }

  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const msg =
      typeof parsed?.message === 'string'
        ? parsed.message
        : Array.isArray(parsed?.message)
          ? parsed.message.join(', ')
          : `Request failed with status ${response.status}`;
    throw new ApiError(msg, response.status);
  }

  return (parsed as T) ?? ({} as T);
}

export async function rawBlobRequest(
  path: string,
  token?: string,
): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  } catch {
    throw new ApiError(
      `Cannot connect to API server (${API_BASE_URL}). Start the backend with "npm.cmd run dev:api".`,
      0,
    );
  }

  if (!response.ok) {
    let msg = `Download failed with status ${response.status}`;
    try {
      const parsed = (await response.json()) as { message?: string | string[] };
      if (typeof parsed?.message === 'string') {
        msg = parsed.message;
      } else if (Array.isArray(parsed?.message)) {
        msg = parsed.message.join(', ');
      }
    } catch {
      // Ignore parse failures on error blob
    }
    throw new ApiError(msg, response.status);
  }

  return response.blob();
}
