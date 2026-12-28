import {
  argbToCss,
  computeControlRect,
  cornerRadiusPx,
  isVisibleInScene,
  type SelectedControl,
} from "../lib/layoutEngine";
import type { RawLayoutJson, SceneMode } from "../lib/types";

interface LayoutCanvasProps {
  layout: RawLayoutJson;
  viewportW: number;
  viewportH: number;
  scene: SceneMode;
  hiddenLayers?: Set<string>;
  showGrid?: boolean;
  expandDrawers?: boolean;
  selected?: SelectedControl | null;
  onSelect?: (ctrl: SelectedControl | null) => void;
  interactive?: boolean;
}

export function LayoutCanvas({
  layout,
  viewportW,
  viewportH,
  scene,
  hiddenLayers = new Set(),
  showGrid = true,
  expandDrawers = false,
  selected = null,
  onSelect,
  interactive = true,
}: LayoutCanvasProps) {
  const buttons = layout.mControlDataList ?? [];
  const drawers = layout.mDrawerDataList ?? [];
  const joysticks = layout.mJoystickDataList ?? [];
  const scaleFactor = (layout.scaledAt ?? 100) / 100;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-white/10 bg-[#0d111a] select-none ${
        showGrid ? "preview-grid" : ""
      }`}
      style={{ aspectRatio: `${viewportW} / ${viewportH}` }}
      onClick={() => interactive && onSelect?.(null)}
    >
      {/* Center crosshair hint */}
      {showGrid && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-25">
          <div className="h-[1px] w-4 bg-white" />
          <div className="absolute h-4 w-[1px] bg-white" />
        </div>
      )}

      {/* Subtle hotbar guide */}
      {showGrid && scene !== "menu" && (
        <div
          className="pointer-events-none absolute bottom-[2%] left-1/2 -translate-x-1/2 rounded border border-white/15 bg-black/25"
          style={{ width: "36%", height: "8.5%" }}
        />
      )}

      {/* Buttons */}
      {buttons.map((b, idx) => {
        if (!isVisibleInScene(b, scene)) return null;
        const gid = b.groupId || b.layer;
        if (gid && hiddenLayers.has(gid)) return null;

        const rect = computeControlRect(b, viewportW, viewportH, scaleFactor);
        const isSel = selected?.kind === "button" && selected.index === idx;
        const leftPct = (rect.x / viewportW) * 100;
        const topPct = (rect.y / viewportH) * 100;
        const widthPct = (rect.w / viewportW) * 100;
        const heightPct = (rect.h / viewportH) * 100;
        const borderW = Math.max(1, b.strokeWidth ?? 1);

        return (
          <button
            key={`btn-${idx}`}
            type="button"
            disabled={!interactive}
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.({ kind: "button", index: idx, data: b, ...rect });
            }}
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              width: `${widthPct}%`,
              height: `${heightPct}%`,
              backgroundColor: argbToCss(b.bgColor),
              borderColor: argbToCss(b.strokeColor, "rgba(255,255,255,0.28)"),
              borderWidth: interactive ? `${borderW}px` : "1px",
              borderStyle: "solid",
              borderRadius: cornerRadiusPx(b, rect.w, rect.h),
              opacity: b.opacity ?? 1,
              color: b.textColor != null ? argbToCss(b.textColor, "#fff") : "#f8fafc",
            }}
            className={`absolute flex items-center justify-center overflow-hidden px-0.5 text-center leading-none transition ${
              interactive ? "cursor-pointer hover:brightness-125" : "pointer-events-none"
            } ${isSel ? "ring-2 ring-indigo-400 ring-offset-1 ring-offset-[#0d111a] z-20" : "z-10"}`}
            title={b.name || `按键 #${idx + 1}`}
          >
            {interactive && (
              <span
                className="truncate font-medium drop-shadow"
                style={{ fontSize: "clamp(8px, 1.35vw, 13px)" }}
              >
                {b.name || ""}
              </span>
            )}
          </button>
        );
      })}

      {/* Drawers */}
      {drawers.map((d, idx) => {
        const p = d.properties ?? {};
        if (!isVisibleInScene(p, scene)) return null;
        const gid = p.groupId || p.layer;
        if (gid && hiddenLayers.has(gid)) return null;

        const rect = computeControlRect(p, viewportW, viewportH, scaleFactor);
        const isSel = selected?.kind === "drawer" && selected.index === idx;
        const subButtons = d.buttonProperties ?? [];

        return (
          <div
            key={`drw-${idx}`}
            style={{
              left: `${(rect.x / viewportW) * 100}%`,
              top: `${(rect.y / viewportH) * 100}%`,
              width: `${(rect.w / viewportW) * 100}%`,
              height: `${(rect.h / viewportH) * 100}%`,
            }}
            className="absolute z-10"
          >
            <button
              type="button"
              disabled={!interactive}
              onClick={(e) => {
                e.stopPropagation();
                onSelect?.({ kind: "drawer", index: idx, data: d, ...rect });
              }}
              style={{
                backgroundColor: argbToCss(p.bgColor, "rgba(59, 130, 246, 0.35)"),
                borderColor: argbToCss(p.strokeColor, "rgba(147, 197, 253, 0.6)"),
                borderWidth: "1px",
                borderStyle: "dashed",
                borderRadius: cornerRadiusPx(p, rect.w, rect.h),
                opacity: p.opacity ?? 1,
              }}
              className={`flex h-full w-full items-center justify-center text-white ${
                interactive ? "cursor-pointer hover:brightness-125" : "pointer-events-none"
              } ${isSel ? "ring-2 ring-indigo-400" : ""}`}
              title={`抽屉：${p.name || `#${idx + 1}`}`}
            >
              {interactive && (
                <span className="truncate px-0.5 text-[10px] font-medium">
                  {p.name || "抽屉"}
                </span>
              )}
            </button>
            {interactive && expandDrawers && subButtons.length > 0 && (
              <div className="mt-1 flex flex-col gap-1">
                {subButtons.map((sb, sIdx) => (
                  <div
                    key={sIdx}
                    className="rounded border border-white/20 bg-slate-900/85 px-1.5 py-0.5 text-center text-[9px] text-slate-200 backdrop-blur"
                  >
                    {sb.name || `子键 ${sIdx + 1}`}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {/* Joysticks */}
      {joysticks.map((j, idx) => {
        if (!isVisibleInScene(j, scene)) return null;
        if (j.groupId && hiddenLayers.has(j.groupId)) return null;

        const rect = computeControlRect(j, viewportW, viewportH, scaleFactor);
        const isSel = selected?.kind === "joystick" && selected.index === idx;

        return (
          <button
            key={`joy-${idx}`}
            type="button"
            disabled={!interactive}
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.({ kind: "joystick", index: idx, data: j, ...rect });
            }}
            style={{
              left: `${(rect.x / viewportW) * 100}%`,
              top: `${(rect.y / viewportH) * 100}%`,
              width: `${(rect.w / viewportW) * 100}%`,
              height: `${(rect.h / viewportH) * 100}%`,
              backgroundColor: argbToCss(j.bgColor, "rgba(15, 23, 42, 0.45)"),
              borderColor: argbToCss(j.strokeColor, "rgba(255, 255, 255, 0.45)"),
              borderWidth: "1.5px",
              borderStyle: "solid",
              opacity: j.opacity ?? 1,
            }}
            className={`absolute flex items-center justify-center rounded-full ${
              interactive ? "cursor-pointer hover:brightness-125" : "pointer-events-none"
            } ${isSel ? "ring-2 ring-indigo-400 z-20" : "z-10"}`}
            title={j.name || "摇杆"}
          >
            <span className="h-[36%] w-[36%] rounded-full border border-white/50 bg-white/25" />
          </button>
        );
      })}
    </div>
  );
}
