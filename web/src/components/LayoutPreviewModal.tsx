import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Grid,
  Layers,
  Monitor,
  X,
} from "lucide-react";
import {
  categoryLabel,
  fetchLayoutJson,
  formatBytes,
  formatDate,
  layoutDirectUrl,
} from "../lib/api";
import {
  ASPECT_PRESETS,
  extractLayers,
  formatKeycodes,
  type SelectedControl,
} from "../lib/layoutEngine";
import type { LayoutIndexItem, RawLayoutJson, SceneMode } from "../lib/types";
import { LayoutCanvas } from "./LayoutCanvas";

interface LayoutPreviewModalProps {
  item: LayoutIndexItem;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function LayoutPreviewModal({ item, onClose, onToast }: LayoutPreviewModalProps) {
  const [selectedRev, setSelectedRev] = useState<number>(0); // 0 = latest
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
    let active = true;
    setLoading(true);
    setError("");
    setSelected(null);
    fetchLayoutJson(item.id, selectedRev || undefined)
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
        setError(e instanceof Error ? e.message : "加载布局 JSON 失败");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [item.id, selectedRev]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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
    const url = layoutDirectUrl(item.id, selectedRev || undefined);
    await navigator.clipboard.writeText(url);
    setCopied(true);
    onToast("已复制布局 JSON 直链");
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!layout) return;
    const blob = new Blob([JSON.stringify(layout, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${item.name || item.id}${selectedRev ? `-v${selectedRev}` : ""}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    onToast("已开始下载布局 JSON");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm md:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111622] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-lg font-semibold text-white">{item.name}</h2>
              <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 text-xs text-indigo-300">
                {categoryLabel(item.category)}
              </span>
              {item.revision > 0 && (
                <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs text-slate-300">
                  v{selectedRev || item.revision}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              作者：{item.author}
              {item.github_login ? ` (@${item.github_login})` : ""}
              {item.device_model ? ` · ${item.device_model}` : ""}
              {item.screen_res ? ` · ${item.screen_res}` : ""}
              {item.aspect_ratio ? ` (${item.aspect_ratio})` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-white/10"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              复制直链
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={!layout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              下载 JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="关闭"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-white/[0.02] px-5 py-2.5 text-xs">
          {/* Scene switch */}
          <div className="flex items-center rounded-lg border border-white/10 bg-black/30 p-0.5">
            {(
              [
                ["game", "游戏中"],
                ["menu", "菜单界面"],
                ["all", "全部显示"],
              ] as [SceneMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setScene(m)}
                className={`rounded-md px-2.5 py-1 transition ${
                  scene === m ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Aspect ratio switch */}
          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/30 p-0.5">
            <Monitor className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
            {ASPECT_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPresetId(p.id)}
                className={`rounded-md px-2 py-1 transition ${
                  presetId === p.id ? "bg-white/15 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {p.ratio}
              </button>
            ))}
          </div>

          {/* Grid toggle */}
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 transition ${
              showGrid
                ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300"
                : "border-white/10 bg-black/20 text-slate-400 hover:text-slate-200"
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            网格
          </button>

          {/* Drawer expand toggle */}
          {item.drawers > 0 && (
            <button
              type="button"
              onClick={() => setExpandDrawers((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 transition ${
                expandDrawers
                  ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300"
                  : "border-white/10 bg-black/20 text-slate-400 hover:text-slate-200"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              展开抽屉
            </button>
          )}

          {/* Version switcher */}
          {item.versions && item.versions.length > 1 && (
            <select
              value={selectedRev}
              onChange={(e) => setSelectedRev(Number(e.target.value))}
              className="ml-auto rounded-lg border border-white/10 bg-black/30 px-2.5 py-1 text-slate-200 outline-none"
            >
              <option value={0}>最新 (v{item.revision})</option>
              {item.versions.map((v) => (
                <option key={v.revision} value={v.revision}>
                  v{v.revision} ({formatDate(v.created_at)})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-[1fr_280px]">
          <div className="flex flex-col gap-3">
            {loading ? (
              <div className="flex aspect-[20/9] w-full items-center justify-center rounded-xl border border-white/10 bg-[#0d111a] text-sm text-slate-400">
                正在加载布局数据…
              </div>
            ) : error ? (
              <div className="flex aspect-[20/9] w-full items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm text-rose-300">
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

            {/* Layer pills */}
            {layers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                  <Layers className="h-3.5 w-3.5" />
                  图层开关：
                </span>
                {layers.map((l) => {
                  const hidden = hiddenLayers.has(l.id);
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => toggleLayer(l.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition ${
                        hidden
                          ? "border-white/10 bg-white/5 text-slate-500 line-through"
                          : "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      {l.label}
                    </button>
                  );
                })}
              </div>
            )}

            <p className="text-[11px] text-slate-500">
              提示：点击预览画面中的任意按键、抽屉或摇杆，可在右侧查看绑定键位与位置公式。
            </p>
          </div>

          {/* Right inspector */}
          <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-black/25 p-4 text-xs">
            {selected ? (
              <>
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-semibold text-white">控件属性</span>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="text-slate-400 hover:text-white"
                  >
                    返回概况
                  </button>
                </div>
                <InfoRow
                  label="类型"
                  value={
                    selected.kind === "button"
                      ? "按键"
                      : selected.kind === "drawer"
                        ? "抽屉"
                        : "摇杆"
                  }
                />
                <InfoRow
                  label="名称"
                  value={
                    selected.kind === "drawer"
                      ? selected.data.properties?.name || "未命名"
                      : selected.data.name || "未命名"
                  }
                />
                {selected.kind === "button" && (
                  <>
                    <InfoRow label="键位绑定" value={formatKeycodes(selected.data.keycodes)} />
                    {selected.data.binding && (
                      <InfoRow label="原版映射" value={selected.data.binding} />
                    )}
                    <InfoRow
                      label="显示场景"
                      value={[
                        selected.data.displayInGame !== false ? "游戏中" : null,
                        selected.data.displayInMenu ? "菜单" : null,
                      ]
                        .filter(Boolean)
                        .join(" / ")}
                    />
                    <InfoRow
                      label="特殊行为"
                      value={[
                        selected.data.isToggle ? "切换" : null,
                        selected.data.isSwipeable ? "滑触" : null,
                        selected.data.passThruEnabled ? "透传" : null,
                      ]
                        .filter(Boolean)
                        .join(" / ") || "常规"}
                    />
                  </>
                )}
                <InfoRow label="尺寸" value={`${Math.round(selected.w)} × ${Math.round(selected.h)}`} />
                <InfoRow
                  label="计算位置"
                  value={`(${Math.round(selected.x)}, ${Math.round(selected.y)})`}
                />
                {selected.kind === "button" && (
                  <>
                    <InfoRow label="X 公式" value={selected.data.dynamicX || "—"} mono />
                    <InfoRow label="Y 公式" value={selected.data.dynamicY || "—"} mono />
                    <InfoRow
                      label="透明度"
                      value={`${Math.round((selected.data.opacity ?? 1) * 100)}%`}
                    />
                  </>
                )}
              </>
            ) : (
              <>
                <div className="border-b border-white/10 pb-2 font-semibold text-white">布局信息</div>
                {item.description && (
                  <p className="leading-relaxed text-slate-300">{item.description}</p>
                )}
                <InfoRow
                  label="控件统计"
                  value={`${item.buttons} 按键 · ${item.joysticks} 摇杆 · ${item.drawers} 抽屉`}
                />
                <InfoRow label="文件大小" value={formatBytes(item.raw_size)} />
                <InfoRow label="更新时间" value={formatDate(item.updated_at)} />
                <InfoRow
                  label="来源"
                  value={item.source_type === "repost" ? "转载" : "原创"}
                />
                {item.source_url && (
                  <a
                    href={item.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-400 hover:underline"
                  >
                    查看原始出处
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {item.changelog && (
                  <div className="mt-1 rounded-lg bg-white/5 p-2.5">
                    <div className="mb-1 text-[11px] font-medium text-slate-300">更新说明</div>
                    <p className="whitespace-pre-wrap text-slate-400">{item.changelog}</p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-slate-500">{label}</span>
      <span className={`break-all text-slate-200 ${mono ? "font-mono text-[11px]" : ""}`}>
        {value}
      </span>
    </div>
  );
}
