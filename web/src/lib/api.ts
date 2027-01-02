import type { LayoutIndex, RawLayoutJson, StatsMap } from "./types";

const REPO = "QookiX/Qookix-Launcher-Android-Layouts";
const CDN_MAIN = `https://cdn.jsdelivr.net/gh/${REPO}@main`;
const RAW_MAIN = `https://raw.githubusercontent.com/${REPO}/main`;
const CDN_STATS = `https://cdn.jsdelivr.net/gh/${REPO}@stats`;
const RAW_STATS = `https://raw.githubusercontent.com/${REPO}/stats`;

export const REPO_URL = `https://github.com/${REPO}`;

async function fetchJsonWithFallback<T>(urls: string[]): Promise<T> {
  let lastErr: unknown = new Error("加载失败");
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

export async function fetchLayoutIndex(): Promise<LayoutIndex> {
  return fetchJsonWithFallback<LayoutIndex>([
    `${CDN_MAIN}/index.json`,
    `${RAW_MAIN}/index.json`,
  ]);
}

/** 后台静默校验 GitHub Raw 实时索引（带 5s 超时），避免 jsDelivr @main 边缘缓存残留导致已删布局仍可见。 */
export async function fetchLayoutIndexFresh(): Promise<LayoutIndex | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(`${RAW_MAIN}/index.json`, {
      cache: "no-store",
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as LayoutIndex;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchStats(): Promise<StatsMap> {
  try {
    const raw = await fetchJsonWithFallback<Record<string, unknown>>([
      `${CDN_STATS}/stats.json`,
      `${RAW_STATS}/stats.json`,
    ]);
    // 兼容 { items: { id: { downloads, favorites } } } 与直接 { id: { ... } }
    if (raw && typeof raw.items === "object" && raw.items !== null) {
      return raw.items as StatsMap;
    }
    return raw as StatsMap;
  } catch {
    return {};
  }
}

export function layoutDirectUrl(id: string, revision?: number): string {
  if (revision && revision > 0) {
    return `${CDN_MAIN}/layouts/${id}/versions/v${revision}.json`;
  }
  return `${CDN_MAIN}/layouts/${id}.json`;
}

export async function fetchLayoutJson(
  id: string,
  revision?: number,
  latestRevision?: number
): Promise<RawLayoutJson> {
  if (revision && revision > 0) {
    const verRel = `layouts/${id}/versions/v${revision}.json`;
    try {
      return await fetchJsonWithFallback<RawLayoutJson>([
        `${CDN_MAIN}/${verRel}`,
        `${RAW_MAIN}/${verRel}`,
      ]);
    } catch (err) {
      if (latestRevision && revision === latestRevision) {
        return fetchJsonWithFallback<RawLayoutJson>([
          `${CDN_MAIN}/layouts/${id}.json`,
          `${RAW_MAIN}/layouts/${id}.json`,
        ]);
      }
      throw new Error("该历史版本未归档，暂无快照");
    }
  }
  const rel = `layouts/${id}.json`;
  return fetchJsonWithFallback<RawLayoutJson>([
    `${CDN_MAIN}/${rel}`,
    `${RAW_MAIN}/${rel}`,
  ]);
}

export function categoryLabel(cat: string): string {
  const map: Record<string, string> = {
    general: "综合",
    survival: "生存",
    pvp: "PVP",
    modpack: "整合包",
    build: "建筑",
    parkour: "跑酷",
    creative: "创造",
    other: "其他",
  };
  return map[cat?.toLowerCase()] || cat || "综合";
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDate(unixSec: number): string {
  if (!unixSec) return "未知";
  const d = new Date(unixSec * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}
