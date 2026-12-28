import { useEffect, useMemo, useState } from "react";
import {
  Download,
  ExternalLink,
  Gamepad2,
  Heart,
  RefreshCw,
  Search,
  Smartphone,
  User,
  X,
} from "lucide-react";
import {
  REPO_URL,
  categoryLabel,
  fetchLayoutIndex,
  fetchLayoutJson,
  fetchStats,
  formatDate,
} from "./lib/api";
import type { LayoutIndexItem, RawLayoutJson, StatsMap } from "./lib/types";
import { LayoutCanvas } from "./components/LayoutCanvas";
import { LayoutPreviewModal } from "./components/LayoutPreviewModal";

const CATEGORIES = [
  { id: "all", label: "全部" },
  { id: "general", label: "综合" },
  { id: "survival", label: "生存" },
  { id: "pvp", label: "PVP" },
  { id: "modpack", label: "整合包" },
  { id: "build", label: "建筑" },
  { id: "parkour", label: "跑酷" },
];

const RATIOS = ["all", "20:9", "16:9", "19.5:9", "21:9", "4:3", "16:10"];

type SortMode = "updated" | "downloads" | "favorites";

function MiniPreview({ item }: { item: LayoutIndexItem }) {
  const [data, setData] = useState<RawLayoutJson | null>(null);
  useEffect(() => {
    let active = true;
    fetchLayoutJson(item.id)
      .then((d) => active && setData(d))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [item.id]);

  if (!data) {
    return (
      <div className="flex aspect-[20/9] w-full items-center justify-center rounded-xl border border-white/5 bg-[#0d111a] text-[11px] text-slate-600">
        预览加载中…
      </div>
    );
  }
  const w = item.aspect_ratio === "4:3" ? 640 : item.aspect_ratio === "16:9" ? 768 : 880;
  const h = item.aspect_ratio === "4:3" ? 480 : item.aspect_ratio === "16:9" ? 432 : 396;
  return (
    <LayoutCanvas
      layout={data}
      viewportW={w}
      viewportH={h}
      scene="game"
      showGrid={false}
      interactive={false}
    />
  );
}

export default function App() {
  const [items, setItems] = useState<LayoutIndexItem[]>([]);
  const [stats, setStats] = useState<StatsMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [ratio, setRatio] = useState("all");
  const [deviceQuery, setDeviceQuery] = useState("");
  const [authorFilter, setAuthorFilter] = useState("");
  const [sort, setSort] = useState<SortMode>("updated");
  const [activeItem, setActiveItem] = useState<LayoutIndexItem | null>(null);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2000);
  };

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const [idx, st] = await Promise.all([fetchLayoutIndex(), fetchStats()]);
      setItems(idx.items ?? []);
      setStats(st);
    } catch (e) {
      setError(e instanceof Error ? e.message : "无法加载布局索引");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const dq = deviceQuery.trim().toLowerCase();
    const af = authorFilter.trim().toLowerCase();

    return items
      .filter((it) => {
        if (category !== "all" && (it.category || "general").toLowerCase() !== category) {
          return false;
        }
        if (ratio !== "all" && it.aspect_ratio !== ratio) return false;
        if (dq && !`${it.device_model} ${it.screen_res}`.toLowerCase().includes(dq)) {
          return false;
        }
        if (
          af &&
          it.author.toLowerCase() !== af &&
          (it.github_login || "").toLowerCase() !== af
        ) {
          return false;
        }
        if (!q) return true;
        return [it.name, it.description, it.author, it.github_login, it.device_model, categoryLabel(it.category)]
          .filter(Boolean)
          .some((f) => String(f).toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (sort === "downloads") {
          return (stats[b.id]?.downloads ?? 0) - (stats[a.id]?.downloads ?? 0);
        }
        if (sort === "favorites") {
          return (stats[b.id]?.favorites ?? 0) - (stats[a.id]?.favorites ?? 0);
        }
        return (b.updated_at ?? 0) - (a.updated_at ?? 0);
      });
  }, [items, stats, query, category, ratio, deviceQuery, authorFilter, sort]);

  const hasFilters =
    query || category !== "all" || ratio !== "all" || deviceQuery || authorFilter;

  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setRatio("all");
    setDeviceQuery("");
    setAuthorFilter("");
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b0e14]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 md:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 ring-1 ring-indigo-500/30">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight text-white">
                QookiX 按键布局市场
              </h1>
              <p className="text-[11px] text-slate-400">
                在线预览 · 切换层级与屏幕比例 · 一键下载 JSON
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-300 transition hover:bg-white/10"
              title="刷新列表"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              刷新
            </button>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 transition hover:bg-white/10"
            >
              GitHub 仓库
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 md:px-6">
        {/* Search & filters */}
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px_140px_140px]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索布局名称、简介、作者…"
                className="w-full rounded-xl border border-white/10 bg-black/30 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500/60"
              />
            </div>
            <div className="relative">
              <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                value={deviceQuery}
                onChange={(e) => setDeviceQuery(e.target.value)}
                placeholder="机型关键词…"
                className="w-full rounded-xl border border-white/10 bg-black/30 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 outline-none transition focus:border-indigo-500/60"
              />
            </div>
            <select
              value={ratio}
              onChange={(e) => setRatio(e.target.value)}
              className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-200 outline-none"
            >
              {RATIOS.map((r) => (
                <option key={r} value={r}>
                  {r === "all" ? "全部比例" : r}
                </option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortMode)}
              className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm text-slate-200 outline-none"
            >
              <option value="updated">最新更新</option>
              <option value="downloads">下载最多</option>
              <option value="favorites">收藏最多</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`rounded-full px-3 py-1 text-xs transition ${
                    category === c.id
                      ? "bg-indigo-600 font-medium text-white"
                      : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              {authorFilter && (
                <button
                  type="button"
                  onClick={() => setAuthorFilter("")}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-indigo-300"
                >
                  <User className="h-3 w-3" />
                  {authorFilter}
                  <X className="h-3 w-3" />
                </button>
              )}
              <span>共 {filtered.length} 个布局</span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-indigo-400 hover:underline"
                >
                  清除筛选
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-64 animate-pulse rounded-2xl border border-white/5 bg-white/[0.03]"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center text-sm text-rose-300">
            加载失败：{error}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-12 text-center">
            <p className="text-sm text-slate-400">没有找到匹配的布局</p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-3 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
              >
                清除筛选
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => {
              const st = stats[item.id] ?? {};
              return (
                <div
                  key={item.id}
                  onClick={() => setActiveItem(item)}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 transition hover:-translate-y-0.5 hover:border-indigo-500/40 hover:bg-white/[0.05]"
                >
                  <MiniPreview item={item} />

                  <div className="mt-3 flex items-start justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold text-white group-hover:text-indigo-300">
                      {item.name}
                    </h3>
                    <span className="shrink-0 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-300">
                      {categoryLabel(item.category)}
                    </span>
                  </div>

                  {item.description && (
                    <p className="mt-1 line-clamp-1 text-xs text-slate-400">{item.description}</p>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setAuthorFilter(item.github_login || item.author);
                    }}
                    className="mt-2 flex items-center gap-1 self-start text-xs text-slate-400 transition hover:text-indigo-300"
                    title="只看该作者的布局"
                  >
                    <User className="h-3 w-3" />
                    <span>
                      {item.author}
                      {item.github_login ? ` · @${item.github_login}` : ""}
                    </span>
                  </button>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2.5 text-[11px] text-slate-400">
                    <span>
                      {item.buttons} 键 · {item.joysticks} 摇杆 · {item.drawers} 抽屉
                    </span>
                    <div className="flex items-center gap-2.5">
                      {item.aspect_ratio && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {item.aspect_ratio}
                        </span>
                      )}
                      {(st.downloads ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <Download className="h-3 w-3" />
                          {st.downloads}
                        </span>
                      )}
                      {(st.favorites ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <Heart className="h-3 w-3" />
                          {st.favorites}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                    <span>{item.device_model || "通用设备"}</span>
                    <span>
                      {item.revision > 0 ? `v${item.revision} · ` : ""}
                      {formatDate(item.updated_at)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {activeItem && (
        <LayoutPreviewModal
          item={activeItem}
          onClose={() => setActiveItem(null)}
          onToast={showToast}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-full border border-white/15 bg-slate-900/95 px-4 py-2 text-xs text-white shadow-xl backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
