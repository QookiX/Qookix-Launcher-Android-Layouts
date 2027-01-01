import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, ExternalLink, Eye, EyeOff, Heart, Pencil, Play, X } from "lucide-react";
import {
  categoryLabel,
  fetchLayoutJson,
  formatBytes,
  formatDate,
} from "../lib/api";
import {
  ASPECT_PRESETS,
  extractLayers,
  formatKeycodes,
  type SelectedControl,
} from "../lib/layoutEngine";
import type { LayoutIndexItem, RawLayoutJson, SceneMode } from "../lib/types";
import { LayoutCanvas } from "./LayoutCanvas";

interface LayoutWorkbenchProps {
  item: LayoutIndexItem;
  downloads?: number;
  favorites?: number;
  isFavorited?: boolean;
  onToggleFavorite?: () => void;
  onToast: (msg: string) => void;
  onFilterAuthor: (author: string) => void;
  onEditCopy: (layout: RawLayoutJson, name: string, desc: string) => void;
  onPlaytest: (layout: RawLayoutJson, name: string) => void;
  onClose: () => void;
}

export function LayoutWorkbench({
  item,
  downloads = 0,
  favorites = 0,
  isFavorited = false,
  onToggleFavorite,
  onToast,
  onFilterAuthor,
  onEditCopy,
  onPlaytest,
  onClose,
}: LayoutWorkbenchProps) {
  const [selectedRev, setSelectedRev] = useState<number>(0);
  const [layout, setLayout] = useState<RawLayoutJson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scene, setScene] = useState<SceneMode>("game");
  const [presetId, setPresetId] = useState<string>(
    ASPECT_PRESETS.some((p) => p.ratio === item.aspect_ratio) ? item.aspect_ratio : "20:9"
  );
  const [showGrid, setShowGrid] = useState(true);
  const [expandDrawers, setExpandDrawers] = useState(false);
  const [hiddenLayers, setHiddenLayers] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<SelectedControl | null>(null);
  const [copied, setCopied] = useState(false);

  const preset = ASPECT_PRESETS.find((p) => p.id === presetId) ?? ASPECT_PRESETS[0];

  useEffect(() => {
    setSelectedRev(0);
    setPresetId(
      ASPECT_PRESETS.some((p) => p.ratio === item.aspect_ratio) ? item.aspect_ratio : "20:9"
    );
  }, [item.id, item.aspect_ratio]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setSelected(null);
    fetchLayoutJson(item.id, selectedRev || undefined, item.revision)
      .then((data) => {
        if (!active) return;
        setLayout(data);
        const layers = extractLayers(data);
        const initialHidden = new Set<string>();
        for (const l of layers) {
          if (!l.defaultVisible) initialHidden.add(l.id);
        }
        setHiddenLayers(initialHidden);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : "加载布局文件失败");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [item.id, selectedRev]);

  const layers = useMemo(() => (layout ? extractLayers(layout) : []), [layout]);

  const toggleLayer = (id: string) => {
    setHiddenLayers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyLink = async () => {
    const shareUrl = `https://layouts.qookix.cn/?layout=${encodeURIComponent(item.id)}`;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    onToast("已复制链接");
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadVersion = async (rev?: number) => {
    try {
      const target = rev && rev !== selectedRev ? await fetchLayoutJson(item.id, rev) : layout;
      if (!target) return;
      const blob = new Blob([JSON.stringify(target, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      const suffix = rev ? `-v${rev}` : item.revision ? `-v${item.revision}` : "";
      a.download = `${item.name || item.id}${suffix}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      onToast(rev ? `已开始下载 v${rev}` : "已开始下载");
    } catch {
      onToast("下载失败，请稍后重试");
    }
  };

  const handleDownload = () => handleDownloadVersion(selectedRev || undefined);

  return (
    <section className="rounded-xl border border-[#DDE1DA] bg-white">
      {/* Header row */}
      <div className="flex flex-col gap-3 border-b border-[#DDE1DA] px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="text-lg font-semibold tracking-tight text-[#1F2421] sm:text-xl">{item.name}</h2>
            <span className="text-sm text-[#5B645D]">{categoryLabel(item.category)}</span>
            {item.revision > 0 && (
              <span className="text-xs text-[#5B645D]">v{selectedRev || item.revision}</span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#5B645D]">
            <button
              type="button"
              onClick={() => onFilterAuthor(item.github_login || item.author)}
              className="underline decoration-[#DDE1DA] underline-offset-2 transition hover:text-[#B45309] hover:decoration-[#B45309]"
              title="查看该作者发布的全部布局"
            >
              {item.author}
              {item.github_login ? ` (@${item.github_login})` : ""}
            </button>
            {item.device_model ? `，实测机型 ${item.device_model}` : ""}
            {item.screen_res ? ` ${item.screen_res}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!layout}
            onClick={() => layout && onPlaytest(layout, item.name)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F2421] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#323A35] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            试玩测试
          </button>
          <button
            type="button"
            disabled={!layout}
            onClick={() => layout && onEditCopy(layout, `${item.name}（副本）`, item.description || "")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE1DA] bg-white px-3 py-1.5 text-xs font-medium text-[#1F2421] transition hover:bg-[#F5F6F3] disabled:opacity-50"
          >
            <Pencil className="h-3.5 w-3.5" />
            编辑副本
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE1DA] bg-white px-3 py-1.5 text-xs font-medium text-[#1F2421] transition hover:bg-[#F5F6F3]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
            复制链接
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!layout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#B45309] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#92400E] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            下载布局
          </button>
          <div className="hidden h-5 w-[1px] bg-[#DDE1DA] sm:block" />
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-lg border border-transparent p-1.5 text-[#5B645D] transition hover:border-[#DDE1DA] hover:bg-[#F5F6F3] hover:text-[#1F2421]"
            title="关闭详情 (Esc)"
            aria-label="关闭详情"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Interactive body */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_276px]">
        <div className="p-3 sm:p-5">
          {/* Inline controls */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 sm:gap-4">
              <div className="flex items-center gap-1">
                {(
                  [
                    ["game", "游戏中"],
                    ["menu", "菜单界面"],
                    ["all", "全部"],
                  ] as [SceneMode, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setScene(m)}
                    className={`rounded-md px-2.5 py-1 transition ${
                      scene === m
                        ? "bg-[#1F2421] font-medium text-white"
                        : "text-[#5B645D] hover:bg-[#F5F6F3] hover:text-[#1F2421]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="hidden h-4 w-[1px] bg-[#DDE1DA] sm:block" />

              <div className="flex items-center gap-1">
                {ASPECT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPresetId(p.id)}
                    className={`rounded-md px-2 py-1 transition ${
                      presetId === p.id
                        ? "bg-[#FEF3E2] font-medium text-[#92400E]"
                        : "text-[#5B645D] hover:bg-[#F5F6F3] hover:text-[#1F2421]"
                    }`}
                  >
                    {p.ratio}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`rounded-md px-2 py-1 transition ${
                  showGrid ? "bg-[#F5F6F3] font-medium text-[#1F2421]" : "text-[#5B645D] hover:text-[#1F2421]"
                }`}
              >
                网格
              </button>
              {item.drawers > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandDrawers((v) => !v)}
                  className={`rounded-md px-2 py-1 transition ${
                    expandDrawers ? "bg-[#F5F6F3] font-medium text-[#1F2421]" : "text-[#5B645D] hover:text-[#1F2421]"
                  }`}
                >
                  展开抽屉
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="flex aspect-[20/9] w-full items-center justify-center rounded-lg bg-[#1A211C] text-xs text-white/60">
              正在读取布局数据…
            </div>
          ) : error ? (
            <div className="flex aspect-[20/9] w-full items-center justify-center rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {error}
            </div>
          ) : layout ? (
            <LayoutCanvas
              layout={layout}
              viewportW={preset.width}
              viewportH={preset.height}
              scene={scene}
              hiddenLayers={hiddenLayers}
              showGrid={showGrid}
              expandDrawers={expandDrawers}
              selected={selected}
              onSelect={setSelected}
            />
          ) : null}

          {layers.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#5B645D]">图层</span>
              {layers.map((l) => {
                const hidden = hiddenLayers.has(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => toggleLayer(l.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 transition ${
                      hidden
                        ? "border-[#DDE1DA] bg-white text-[#8B938C] line-through"
                        : "border-[#1F2421]/20 bg-[#F5F6F3] text-[#1F2421]"
                    }`}
                  >
                    {hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {l.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Side inspector */}
        <aside className="border-t border-[#DDE1DA] p-5 text-xs lg:border-l lg:border-t-0">
          {selected ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-[#DDE1DA] pb-2">
                <span className="font-semibold text-[#1F2421]">选中控件</span>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="text-[#5B645D] hover:text-[#1F2421]"
                >
                  返回概况
                </button>
              </div>
              <Row
                label="名称"
                value={
                  selected.kind === "drawer"
                    ? selected.data.properties?.name || "未命名"
                    : selected.data.name || "未命名"
                }
              />
              <Row
                label="类型"
                value={
                  selected.kind === "button" ? "按键" : selected.kind === "drawer" ? "抽屉" : "摇杆"
                }
              />
              {selected.kind === "button" && (
                <>
                  <Row label="绑定键位" value={formatKeycodes(selected.data.keycodes)} />
                  {selected.data.binding && <Row label="原版映射" value={selected.data.binding} />}
                  <Row
                    label="显示时机"
                    value={
                      [
                        selected.data.displayInGame !== false ? "游戏中" : null,
                        selected.data.displayInMenu ? "菜单" : null,
                      ]
                        .filter(Boolean)
                        .join("、") || "无"
                    }
                  />
                  <Row
                    label="交互属性"
                    value={
                      [
                        selected.data.isToggle ? "切换" : null,
                        selected.data.isSwipeable ? "滑触" : null,
                        selected.data.passThruEnabled ? "透传" : null,
                      ]
                        .filter(Boolean)
                        .join("、") || "常规"
                    }
                  />
                  <Row label="透明度" value={`${Math.round((selected.data.opacity ?? 1) * 100)}%`} />
                </>
              )}
              <Row label="尺寸" value={`${Math.round(selected.w)} × ${Math.round(selected.h)}`} />
              <Row label="位置" value={`(${Math.round(selected.x)}, ${Math.round(selected.y)})`} />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="border-b border-[#DDE1DA] pb-2 font-semibold text-[#1F2421]">
                布局说明
              </div>
              {item.description && (
                <p className="leading-relaxed text-[#5B645D]">{item.description}</p>
              )}
              <div className="grid grid-cols-3 gap-2 border-y border-[#DDE1DA] py-3 text-center">
                <div>
                  <div className="text-base font-semibold text-[#1F2421]">{item.buttons}</div>
                  <div className="text-[11px] text-[#5B645D]">按键</div>
                </div>
                <div>
                  <div className="text-base font-semibold text-[#1F2421]">{item.joysticks}</div>
                  <div className="text-[11px] text-[#5B645D]">摇杆</div>
                </div>
                <div>
                  <div className="text-base font-semibold text-[#1F2421]">{item.drawers}</div>
                  <div className="text-[11px] text-[#5B645D]">抽屉</div>
                </div>
              </div>
              <Row label="适用比例" value={item.aspect_ratio || "通用"} />
              <Row label="文件大小" value={formatBytes(item.raw_size)} />
              <Row label="更新时间" value={formatDate(item.updated_at)} />
              <Row label="下载量" value={String(downloads)} />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5B645D]">收藏量</span>
                {onToggleFavorite ? (
                  <button
                    type="button"
                    onClick={onToggleFavorite}
                    className={`inline-flex items-center gap-1 font-medium transition hover:text-[#B45309] ${
                      isFavorited ? "text-[#B45309]" : "text-[#1F2421]"
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${isFavorited ? "fill-[#B45309]" : ""}`} />
                    {favorites}
                  </button>
                ) : (
                  <span className="text-right font-medium text-[#1F2421]">{favorites}</span>
                )}
              </div>
              <Row label="来源" value={item.source_type === "repost" ? "转载" : "原创"} />
              {item.source_url && (
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#B45309] hover:underline"
                >
                  查看原出处
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {item.changelog && (
                <div className="rounded-lg bg-[#F5F6F3] p-2.5 text-[#5B645D]">
                  <div className="mb-1 font-medium text-[#1F2421]">更新记录</div>
                  <p className="whitespace-pre-wrap">{item.changelog}</p>
                </div>
              )}

              {/* 版本记录（支持预览与下载任意版本） */}
              <div className="border-t border-[#DDE1DA] pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-[#1F2421]">版本记录</span>
                  <span className="text-[11px] text-[#5B645D]">
                    共 {Math.max(1, item.versions?.length ?? 0)} 个版本
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {item.versions && item.versions.length > 0 ? (
                    [...item.versions]
                      .sort((a, b) => b.revision - a.revision)
                      .map((v) => {
                        const isCurrent =
                          selectedRev === v.revision ||
                          (selectedRev === 0 && v.revision === item.revision);
                        return (
                          <div
                            key={v.revision}
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              setSelectedRev(v.revision === item.revision ? 0 : v.revision)
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedRev(v.revision === item.revision ? 0 : v.revision);
                              }
                            }}
                            className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                              isCurrent
                                ? "border-[#B45309]/60 bg-[#FEF3E2]/70"
                                : "border-[#DDE1DA] bg-white hover:border-[#9CA69D] hover:bg-[#F5F6F3]/60"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 font-medium text-[#1F2421]">
                                <span>v{v.revision}</span>
                                {v.revision === item.revision && (
                                  <span className="rounded bg-[#1F2421] px-1 py-0 text-[10px] text-white">
                                    最新
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#5B645D]">
                                {formatDate(v.created_at)}，{v.buttons} 键，{formatBytes(v.raw_size)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadVersion(v.revision);
                              }}
                              className="inline-flex shrink-0 items-center rounded border border-[#DDE1DA] bg-white p-1.5 text-[#1F2421] hover:border-[#B45309] hover:text-[#B45309]"
                              title={`下载 v${v.revision}`}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })
                  ) : (
                    <div className="flex items-center justify-between rounded-lg border border-[#B45309]/50 bg-[#FEF3E2]/60 px-2.5 py-2">
                      <div>
                        <div className="font-medium text-[#1F2421]">v{item.revision || 1}</div>
                        <div className="text-[10px] text-[#5B645D]">
                          {formatDate(item.updated_at)}，{item.buttons} 键，{formatBytes(item.raw_size)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadVersion()}
                        className="inline-flex items-center gap-1 rounded border border-[#DDE1DA] bg-white px-2 py-1 text-[11px] text-[#1F2421] hover:bg-[#F5F6F3]"
                      >
                        <Download className="h-3 w-3" />
                        下载
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="shrink-0 text-[#5B645D]">{label}</span>
      <span className="truncate text-right text-[#1F2421]">{value}</span>
    </div>
  );
}
