// 仅与套了 Cloudflare 的正式 API 域名通信（绝不写入源站 IP、后台域名或 GitHub Token）
export const SERVICE_BASE = "https://service.qookix.cn";

const TOKEN_KEY = "qookix_web_access_token";

export function getSavedToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function saveToken(token: string): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export interface QookixUser {
  id: number;
  username: string;
  nickname?: string;
  email?: string;
  github_id?: number;
  github_login?: string;
}

export interface LoginResult {
  access_token?: string;
  token?: string;
  tokens?: {
    access_token?: string;
    refresh_token?: string;
    token_type?: string;
    expires_in?: number;
  };
  user?: QookixUser;
  two_factor_required?: boolean;
  requires_2fa?: boolean;
  challenge?: string;
  challenge_token?: string;
  twofa_challenge?: string;
}

export interface MySubmission {
  id: string;
  name: string;
  description: string;
  category: string;
  device_model?: string;
  screen_res?: string;
  aspect_ratio?: string;
  source_type?: "original" | "repost";
  source_url?: string;
  revision: number;
  status: string;
  reject_reason?: string;
  ai_confidence?: number;
  ai_risk_level?: string;
  pr_number?: number;
  pr_url?: string;
  buttons: number;
  joysticks: number;
  drawers: number;
  updated_at: number;
}

export interface SubmitLayoutPayload {
  id?: string;
  name: string;
  description: string;
  category: string;
  device_model: string;
  screen_res: string;
  aspect_ratio: string;
  changelog: string;
  source_type: "original" | "repost";
  source_url: string;
  layout_json: string;
}

interface ApiEnvelope<T> {
  ok?: boolean;
  data?: T;
  error?: string | { code?: string; message?: string };
  message?: string;
  code?: string;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  requireAuth = false
): Promise<T> {
  const token = getSavedToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  } else if (requireAuth) {
    throw new Error("请先登录 QookiX 账号");
  }

  let res: Response;
  try {
    res = await fetch(`${SERVICE_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error("无法连接 service.qookix.cn（请检查网络或确认服务端已放行当前域名 CORS）");
  }

  let json: ApiEnvelope<T> | null = null;
  try {
    json = (await res.json()) as ApiEnvelope<T>;
  } catch {
    throw new Error(`服务返回异常 (HTTP ${res.status})`);
  }

  if (!res.ok || json?.ok === false) {
    const errMsg =
      typeof json?.error === "string"
        ? json.error
        : json?.error?.message || json?.message || `请求失败 (HTTP ${res.status})`;
    throw new Error(errMsg);
  }
  return (json?.data ?? (json as unknown as T)) as T;
}

function extractAccessToken(data: LoginResult): string {
  return data.tokens?.access_token || data.access_token || data.token || "";
}

export async function loginQookix(login: string, password: string): Promise<LoginResult> {
  const data = await apiRequest<LoginResult>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ login, password }),
  });
  const tok = extractAccessToken(data);
  if (tok) saveToken(tok);
  return data;
}

export async function verifyTwoFA(challenge: string, code: string): Promise<LoginResult> {
  const data = await apiRequest<LoginResult>("/api/v1/auth/login/2fa", {
    method: "POST",
    body: JSON.stringify({ challenge_token: challenge, code }),
  });
  const tok = extractAccessToken(data);
  if (tok) saveToken(tok);
  return data;
}

export async function fetchMe(): Promise<QookixUser> {
  const data = await apiRequest<{ user?: QookixUser } & QookixUser>(
    "/api/v1/me",
    { method: "GET" },
    true
  );
  return data.user ?? data;
}

export async function fetchMySubmissions(): Promise<MySubmission[]> {
  const data = await apiRequest<{ items?: MySubmission[] }>(
    "/api/v1/me/layouts",
    { method: "GET" },
    true
  );
  return data.items ?? [];
}

export async function submitLayout(payload: SubmitLayoutPayload): Promise<MySubmission> {
  return apiRequest<MySubmission>(
    "/api/v1/me/layouts",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    true
  );
}

export async function deleteMySubmission(id: string): Promise<void> {
  await apiRequest(
    `/api/v1/me/layouts?id=${encodeURIComponent(id)}`,
    { method: "DELETE" },
    true
  );
}

export async function downloadMySubmission(
  id: string
): Promise<{ name: string; layout_json: string }> {
  const data = await apiRequest<{ name?: string; layout_json?: string }>(
    `/api/v1/layouts/download?id=${encodeURIComponent(id)}`,
    { method: "GET" },
    true
  );
  if (!data.layout_json) {
    throw new Error("未获取到布局内容");
  }
  return { name: data.name || "layout", layout_json: data.layout_json };
}

export async function fetchMyFavoriteIds(): Promise<string[]> {
  const data = await apiRequest<{ ids?: string[] }>(
    "/api/v1/me/layouts/favorites",
    { method: "GET" },
    true
  );
  return data.ids ?? [];
}

export async function toggleFavorite(
  id: string,
  favorite: boolean
): Promise<{ favorited: boolean; favorites: number }> {
  const data = await apiRequest<{ favorited?: boolean; favorites?: number }>(
    "/api/v1/me/layouts/favorite",
    {
      method: "POST",
      body: JSON.stringify({ id, favorite }),
    },
    true
  );
  return {
    favorited: data.favorited ?? favorite,
    favorites: data.favorites ?? 0,
  };
}

export function reportLayoutDownload(id: string): void {
  fetch(`${SERVICE_BASE}/api/v1/layouts/download`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  }).catch(() => {});
}
