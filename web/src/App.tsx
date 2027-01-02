import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Heart, Plus, Search, Upload, User, X } from "lucide-react";
import {
  REPO_URL,
  categoryLabel,
  fetchLayoutIndex,
  fetchLayoutIndexFresh,
  fetchLayoutJson,
  fetchStats,
  formatDate,
  layoutDirectUrl,
} from "./lib/api";
import { createBlankLayout, validateLayoutJson } from "./lib/editorHelpers";
import {
  fetchMe,
  fetchMyFavoriteIds,
  getSavedToken,
  reportLayoutDownload,
  toggleFavorite,
  type MySubmission,
  type QookixUser,
} from "./lib/serviceApi";
import type { LayoutIndexItem, RawLayoutJson, StatsMap } from "./lib/types";
import { LayoutCanvas } from "./components/LayoutCanvas";
import { LayoutWorkbench } from "./components/LayoutWorkbench";
import { LayoutEditor } from "./components/LayoutEditor";
import { LayoutPlaytest } from "./components/LayoutPlaytest";
import { AccountModal } from "./components/AccountModal";
import { SubmitModal, type SubmitExistingMeta } from "./components/SubmitModal";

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

function MiniThumb({ item }: { item: LayoutIndexItem }) {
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
      <div className="flex aspect-[20/9] w-full items-center justify-center rounded-lg bg-[#1A211C] text-[11px] text-white/40">
        载入中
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
  const [activeId, setActiveId] = useState<string>("");
  const [toast, setToast] = useState("");
  const [editorState, setEditorState] = useState<{
    layout: RawLayoutJson;
    name: string;
    desc: string;
    existingMeta?: SubmitExistingMeta | null;
  } | null>(null);
  const [playtestState, setPlaytestState] = useState<{
    layout: RawLayoutJson;
    name: string;
  } | null>(null);
  const [user, setUser] = useState<QookixUser | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountTab, setAccountTab] = useState<"account" | "submissions">("account");
  const [submitTarget, setSubmitTarget] = useState<{
    layout: RawLayoutJson;
    name: string;
    desc: string;
    existingMeta?: SubmitExistingMeta | null;
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!getSavedToken()) return;
    fetchMe()
      .then((u) => setUser(u))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setFavoriteIds(new Set());
      setOnlyFavorites(false);
      return;
    }
    fetchMyFavoriteIds()
      .then((ids) => setFavoriteIds(new Set(ids)))
      .catch(() => {});
  }, [user]);

  const handleToggleFavorite = async (id: string) => {
    if (!user) {
      setAccountTab("account");
      setAccountOpen(true);
      showToast("请先登录再收藏");
      return;
    }
    const nextFav = !favoriteIds.has(id);
    try {
      const res = await toggleFavorite(id, nextFav);
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (res.favorited) next.add(id);
        else next.delete(id);
        return next;
      });
      setStats((prev) => ({
        ...prev,
        [id]: { ...(prev[id] ?? {}), favorites: res.favorites },
      }));
      showToast(res.favorited ? "已收藏" : "已取消收藏");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "收藏操作失败");
    }
  };

  const handleHeaderImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const check = validateLayoutJson(parsed);
        if (!check.ok) {
          showToast(`导入失败：${check.reason}`);
          return;
        }
        setEditorState({
          layout: check.layout,
          name: file.name.replace(/\.json$/i, ""),
          desc: "",
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
        showToast("已导入到在线编辑器");
      } catch {
        showToast("导入失败：JSON 格式无效");
      }
    };
    reader.readAsText(file);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 1800);
  };

  const focusAuthor = (author: string) => {
    setAuthorFilter(author);
    document.getElementById("catalog-section")?.scrollIntoView({ behavior: "smooth" });
  };

  const openLayout = (id: string) => {
    setActiveId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("layout", id);
    if (window.location.search !== url.search) {
      window.history.pushState({ layout: id }, "", url.toString());
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const closeLayout = () => {
    setActiveId("");
    const url = new URL(window.location.href);
    if (url.searchParams.has("layout")) {
      url.searchParams.delete("layout");
      window.history.pushState({}, "", url.toString());
    }
  };

  useEffect(() => {
    const onPopState = () => {
      const paramId = new URLSearchParams(window.location.search).get("layout") || "";
      setActiveId(paramId);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (accountOpen || submitTarget || editorState || playtestState || !activeId) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      closeLayout();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [accountOpen, submitTarget, editorState, playtestState, activeId]);

  const quickDownload = async (item: LayoutIndexItem) => {
    try {
      const data = await fetchLayoutJson(item.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${item.name || item.id}${item.revision ? `-v${item.revision}` : ""}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      reportLayoutDownload(item.id);
      setStats((prev) => ({
        ...prev,
        [item.id]: {
          ...(prev[item.id] ?? {}),
          downloads: (prev[item.id]?.downloads ?? 0) + 1,
        },
      }));
      showToast("已开始下载");
    } catch {
      window.open(layoutDirectUrl(item.id), "_blank");
    }
  };

  useEffect(() => {
    setLoading(true);
    setError("");
    Promise.all([fetchLayoutIndex(), fetchStats()])
      .then(([idx, st]) => {
        const list = idx.items ?? [];
        setItems(list);
        setStats(st);
        const paramId = new URLSearchParams(window.location.search).get("layout");
        if (paramId && list.some((it) => it.id === paramId)) {
          setActiveId(paramId);
        }
        // 首屏先用 jsDelivr 秒开，后台静默向 GitHub Raw 校验一次（不一致才无感更新）
        const key = (arr: typeof list) =>
          `${arr.length}:${arr.map((it) => `${it.id}@${it.revision ?? 1}`).join(",")}`;
        const prevKey = key(list);
        void fetchLayoutIndexFresh().then((fresh) => {
          if (!fresh?.items) return;
          if (key(fresh.items) !== prevKey) {
            setItems(fresh.items);
          }
        });
      })
      .catch((e) => setError(e instanceof Error ? e.message : "加载布局列表失败"))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const dq = deviceQuery.trim().toLowerCase();
    const af = authorFilter.trim().toLowerCase();
    return items
      .filter((it) => {
        if (onlyFavorites && !favoriteIds.has(it.id)) return false;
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
        return [
          it.name,
          it.description,
          it.author,
          it.github_login,
          it.device_model,
          categoryLabel(it.category),
        ]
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
  }, [items, stats, query, category, ratio, deviceQuery, authorFilter, sort, onlyFavorites, favoriteIds]);

  const activeItem = activeId ? items.find((it) => it.id === activeId) ?? null : null;

  const hasFilters = Boolean(
    query || category !== "all" || ratio !== "all" || deviceQuery || authorFilter || onlyFavorites
  );

  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setRatio("all");
    setDeviceQuery("");
    setAuthorFilter("");
    setOnlyFavorites(false);
  };

  return (
    <div className="min-h-screen bg-[#F5F6F3] text-[#1F2421]">
      {/* Minimal header */}
      <header className="border-b border-[#DDE1DA] bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="whitespace-nowrap text-base font-semibold tracking-tight text-[#1F2421]">
              QookiX 布局市场
            </h1>
          </div>
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 text-xs sm:flex-wrap sm:overflow-visible sm:pb-0">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleHeaderImport(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#DDE1DA] bg-white px-2.5 py-1.5 text-[#1F2421] transition hover:bg-[#F5F6F3]"
            >
              <Upload className="h-3.5 w-3.5" />
              导入编辑
            </button>
            <button
              type="button"
              onClick={() => {
                setEditorState({ layout: createBlankLayout(), name: "新建布局", desc: "" });
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-[#1F2421] px-2.5 py-1.5 font-medium text-white transition hover:bg-[#323A35]"
            >
              <Plus className="h-3.5 w-3.5" />
              新建布局
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountTab("account");
                setAccountOpen(true);
              }}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#DDE1DA] bg-white px-2.5 py-1.5 font-medium text-[#1F2421] transition hover:border-[#B45309] hover:text-[#B45309]"
            >
              <User className="h-3.5 w-3.5" />
              {user ? user.nickname || user.username : "登录"}
            </button>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden px-1.5 font-medium text-[#5B645D] transition hover:text-[#1F2421] sm:inline"
            >
              GitHub 仓库
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-3.5 py-4 sm:space-y-8 sm:px-5 sm:py-6">
        {/* Live interactive stage / online editor / 3D voxel playtest */}
        {playtestState ? (
          <LayoutPlaytest
            layout={playtestState.layout}
            title={playtestState.name}
            onExit={() => setPlaytestState(null)}
          />
        ) : editorState ? (
          <LayoutEditor
            initialLayout={editorState.layout}
            initialName={editorState.name}
            initialDesc={editorState.desc}
            onExit={() => setEditorState(null)}
            onSubmitClick={(layout, name, desc) =>
              setSubmitTarget({ layout, name, desc, existingMeta: editorState.existingMeta ?? null })
            }
            onPlaytestClick={(layout, name) => setPlaytestState({ layout, name })}
            onToast={showToast}
          />
        ) : loading && new URLSearchParams(window.location.search).get("layout") ? (
          <div className="h-[360px] rounded-xl border border-[#DDE1DA] bg-white p-8 text-sm text-[#5B645D]">
            正在加载布局数据…
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
            加载失败：{error}
          </div>
        ) : activeItem ? (
          <LayoutWorkbench
            item={activeItem}
            downloads={stats[activeItem.id]?.downloads ?? 0}
            favorites={stats[activeItem.id]?.favorites ?? 0}
            isFavorited={favoriteIds.has(activeItem.id)}
            onToggleFavorite={() => handleToggleFavorite(activeItem.id)}
            onToast={showToast}
            onFilterAuthor={focusAuthor}
            onEditCopy={(layout, name, desc) => {
              setEditorState({ layout, name, desc });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onPlaytest={(layout, name) => {
              setPlaytestState({ layout, name });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onClose={closeLayout}
          />
        ) : null}

        {/* Catalog */}
        <section id="catalog-section" className="space-y-4">
          {/* Underline category tabs + filters */}
          <div className="flex flex-col gap-3 border-b border-[#DDE1DA] lg:flex-row lg:items-center lg:justify-between">
            <nav className="no-scrollbar -mb-[1px] flex flex-nowrap gap-4 overflow-x-auto sm:gap-5" aria-label="玩法分类">
              {CATEGORIES.map((c) => {
                const active = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`shrink-0 whitespace-nowrap border-b-2 pb-2.5 text-sm transition ${
                      active
                        ? "border-[#B45309] font-medium text-[#1F2421]"
                        : "border-transparent text-[#5B645D] hover:text-[#1F2421]"
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex flex-wrap items-center gap-2 pb-2.5 text-xs lg:pb-2">
              <div className="relative w-full sm:w-48">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5B645D]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索名称或作者"
                  className="w-full rounded-lg border border-[#DDE1DA] bg-white py-1.5 pl-8 pr-2.5 text-[#1F2421] outline-none focus:border-[#B45309]"
                />
              </div>
              <input
                value={deviceQuery}
                onChange={(e) => setDeviceQuery(e.target.value)}
                placeholder="机型关键词"
                className="min-w-[104px] flex-1 rounded-lg border border-[#DDE1DA] bg-white px-2.5 py-1.5 text-[#1F2421] outline-none focus:border-[#B45309] sm:w-28 sm:flex-none"
              />
              <select
                value={ratio}
                onChange={(e) => setRatio(e.target.value)}
                className="rounded-lg border border-[#DDE1DA] bg-white px-2 py-1.5 text-[#1F2421] outline-none"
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
                className="rounded-lg border border-[#DDE1DA] bg-white px-2 py-1.5 text-[#1F2421] outline-none"
              >
                <option value="updated">最新</option>
                <option value="downloads">下载最多</option>
                <option value="favorites">收藏最多</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    setAccountTab("account");
                    setAccountOpen(true);
                    showToast("请先登录查看收藏");
                    return;
                  }
                  setOnlyFavorites((v) => !v);
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 transition ${
                  onlyFavorites
                    ? "border-[#B45309] bg-[#FEF3E2] font-medium text-[#92400E]"
                    : "border-[#DDE1DA] bg-white text-[#1F2421] hover:bg-[#F5F6F3]"
                }`}
              >
                <Heart className={`h-3 w-3 ${onlyFavorites ? "fill-[#B45309] text-[#B45309]" : ""}`} />
                我的收藏
              </button>
            </div>
          </div>

          {/* Active author filter banner / count */}
          {authorFilter ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#B45309]/30 bg-[#FEF3E2]/70 px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-[#1F2421]">
                <span>
                  作者 <strong>{authorFilter}</strong> 的全部布局（共 {filtered.length} 个）
                </span>
                <a
                  href={`https://github.com/${authorFilter}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#B45309] hover:underline"
                >
                  GitHub 主页
                </a>
              </div>
              <button
                type="button"
                onClick={() => setAuthorFilter("")}
                className="inline-flex items-center gap-1 rounded border border-[#B45309]/30 bg-white px-2 py-0.5 text-[#92400E] hover:bg-white/80"
              >
                显示全部作者
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs text-[#5B645D]">
              <span>共 {filtered.length} 个布局</span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-[#B45309] hover:underline"
                >
                  清除筛选
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-[#DDE1DA] bg-white p-10 text-center text-sm text-[#5B645D]">
              正在加载布局…
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-[#DDE1DA] bg-white p-10 text-center text-sm text-[#5B645D]">
              没有匹配的布局。
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="ml-2 font-medium text-[#B45309] hover:underline"
                >
                  清除筛选
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item, idx) => {
                const isActive = activeItem?.id === item.id;
                const st = stats[item.id] ?? {};
                return (
                  <article
                    key={item.id}
                    onClick={() => openLayout(item.id)}
                    style={{ animationDelay: `${Math.min(idx * 32, 240)}ms` }}
                    className={`qx-card-enter qx-card-hover cursor-pointer rounded-xl border bg-white p-3 ${
                      isActive
                        ? "border-[#B45309] ring-1 ring-[#B45309]/25"
                        : "border-[#DDE1DA] hover:border-[#9CA69D]"
                    }`}
                  >
                    <MiniThumb item={item} />
                    <div className="mt-3 flex items-baseline justify-between gap-2">
                      <div className="flex min-w-0 items-baseline gap-1.5">
                        <h3 className="truncate text-sm font-semibold text-[#1F2421]">{item.name}</h3>
                        <span className="shrink-0 rounded bg-[#F5F6F3] px-1.5 py-0.5 text-[10px] font-medium text-[#5B645D]">
                          v{item.revision || 1}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs text-[#5B645D]">
                        {item.aspect_ratio || categoryLabel(item.category)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#5B645D]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          focusAuthor(item.github_login || item.author);
                        }}
                        className="truncate underline decoration-[#DDE1DA] underline-offset-2 hover:text-[#B45309] hover:decoration-[#B45309]"
                      >
                        {item.author}
                        {item.github_login ? ` (@${item.github_login})` : ""}
                      </button>
                      <span className="shrink-0">{item.buttons} 键</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-[#ECEFE9] pt-2 text-[11px] text-[#5B645D]">
                      <span className="truncate">{item.device_model || "通用设备"}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        {(st.downloads ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <Download className="h-3 w-3" />
                            {st.downloads}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleFavorite(item.id);
                          }}
                          className={`inline-flex items-center gap-0.5 transition hover:text-[#B45309] ${
                            favoriteIds.has(item.id) ? "text-[#B45309]" : ""
                          }`}
                          title={favoriteIds.has(item.id) ? "取消收藏" : "收藏此布局"}
                        >
                          <Heart
                            className={`h-3 w-3 ${favoriteIds.has(item.id) ? "fill-[#B45309]" : ""}`}
                          />
                          {(st.favorites ?? 0) > 0 && st.favorites}
                        </button>
                        <span>{formatDate(item.updated_at)}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            quickDownload(item);
                          }}
                          className="inline-flex items-center rounded border border-[#DDE1DA] bg-[#F5F6F3] p-1 text-[#1F2421] transition hover:border-[#B45309] hover:text-[#B45309]"
                          title="下载此布局 JSON"
                        >
                          <Download className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {accountOpen && (
        <AccountModal
          user={user}
          onUserChange={setUser}
          onEditSubmission={(sub: MySubmission, layout: RawLayoutJson) => {
            setEditorState({
              layout,
              name: sub.name,
              desc: sub.description || "",
              existingMeta: {
                existingId: sub.id,
                revision: sub.revision,
                category: sub.category,
                deviceModel: sub.device_model,
                screenRes: sub.screen_res,
                aspectRatio: sub.aspect_ratio,
                sourceType: sub.source_type,
                sourceUrl: sub.source_url,
              },
            });
            window.scrollTo({ top: 0, behavior: "smooth" });
            showToast(`已载入「${sub.name}」，编辑后点击投稿即可发布更新`);
          }}
          onClose={() => setAccountOpen(false)}
          onToast={showToast}
          initialTab={accountTab}
        />
      )}

      {submitTarget && (
        <SubmitModal
          layout={submitTarget.layout}
          initialName={submitTarget.name}
          initialDesc={submitTarget.desc}
          existingMeta={submitTarget.existingMeta ?? null}
          user={user}
          onOpenLogin={() => {
            setAccountTab("account");
            setAccountOpen(true);
          }}
          onClose={() => setSubmitTarget(null)}
          onToast={showToast}
        />
      )}

      {toast && (
        <div className="qx-toast-in fixed bottom-5 left-1/2 z-50 rounded-lg bg-[#1F2421] px-4 py-2 text-xs text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
