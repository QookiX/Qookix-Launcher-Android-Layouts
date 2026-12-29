import { useEffect, useMemo, useRef, useState } from "react";
import {
  argbToCss,
  computeControlRect,
  cornerRadiusPx,
  isVisibleInScene,
  resolveControlStyle,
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
  const containerRef = useRef<HTMLDivElement>(null);
  const [renderedW, setRenderedW] = useState<number>(viewportW);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientWidth > 0) setRenderedW(el.clientWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pxScale = renderedW / viewportW;

  const sortedButtons = useMemo(() => {
    return (layout.mControlDataList ?? [])
      .map((data, index) => ({ data, index }))
      .sort((a, b) => (a.data.zOrder ?? 0) - (b.data.zOrder ?? 0));
  }, [layout.mControlDataList]);

  const drawers = layout.mDrawerDataList ?? [];
  const joysticks = layout.mJoystickDataList ?? [];

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-lg bg-[#1A211C] select-none ${
        showGrid ? "stage-grid" : ""
      }`}
      style={{ aspectRatio: `${viewportW} / ${viewportH}` }}
      onClick={() => interactive && onSelect?.(null)}
    >
      {/* Subtle game crosshair & hotbar reference */}
      {showGrid && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-30">
          <div className="h-[1px] w-4 bg-white" />
          <div className="absolute h-4 w-[1px] bg-white" />
        </div>
      )}
      {showGrid && scene !== "menu" && (
        <div
          className="pointer-events-none absolute bottom-[2%] left-1/2 -translate-x-1/2 rounded-sm border border-white/20 bg-black/25"
          style={{ width: "36%", height: "8.5%" }}
        />
      )}

      {/* Buttons */}
      {sortedButtons.map(({ data: b, index: idx }) => {
        if (!isVisibleInScene(b, scene)) return null;
        const gid = b.groupId || b.layer;
        if (gid && hiddenLayers.has(gid)) return null;

        const rect = computeControlRect(b, viewportW, viewportH);
        const st = resolveControlStyle(b, layout.styles);
        const isSel = selected?.kind === "button" && selected.index === idx;
        const borderW = Math.max(0.75, st.strokeWidth * pxScale);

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
              left: `${(rect.x / viewportW) * 100}%`,
              top: `${(rect.y / viewportH) * 100}%`,
              width: `${(rect.w / viewportW) * 100}%`,
              height: `${(rect.h / viewportH) * 100}%`,
              backgroundColor: argbToCss(st.bgColor),
              borderColor: argbToCss(st.strokeColor, "rgba(255,255,255,0.3)"),
              borderWidth: `${borderW.toFixed(2)}px`,
              borderStyle: "solid",
              borderRadius: cornerRadiusPx(st.corners, rect.w, rect.h, pxScale),
              opacity: b.opacity ?? 1,
              color: st.textColor != null ? argbToCss(st.textColor, "#fff") : "#f8fafc",
            }}
            className={`absolute flex items-center justify-center overflow-hidden px-0.5 text-center leading-none ${
              interactive
                ? "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
                : "pointer-events-none"
            } ${isSel ? "ring-2 ring-[#F59E0B] ring-offset-1 ring-offset-[#1A211C] z-20" : "z-10"}`}
            title={b.name || `按键 ${idx + 1}`}
          >
            {interactive && (
              <span
                className="truncate font-medium"
                style={{ fontSize: `${Math.max(8, Math.min(14, 12 * pxScale)).toFixed(1)}px` }}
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

        const rect = computeControlRect(p, viewportW, viewportH);
        const st = resolveControlStyle(p, layout.styles);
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
                backgroundColor: argbToCss(st.bgColor, "rgba(180, 83, 9, 0.35)"),
                borderColor: argbToCss(st.strokeColor, "rgba(245, 158, 11, 0.7)"),
                borderWidth: `${Math.max(0.75, st.strokeWidth * pxScale).toFixed(2)}px`,
                borderStyle: "dashed",
                borderRadius: cornerRadiusPx(st.corners, rect.w, rect.h, pxScale),
                opacity: p.opacity ?? 1,
              }}
              className={`flex h-full w-full items-center justify-center text-white ${
                interactive ? "cursor-pointer" : "pointer-events-none"
              } ${isSel ? "ring-2 ring-[#F59E0B]" : ""}`}
              title={`抽屉：${p.name || `#${idx + 1}`}`}
            >
              {interactive && (
                <span
                  className="truncate px-0.5 font-medium"
                  style={{ fontSize: `${Math.max(8, Math.min(13, 11 * pxScale)).toFixed(1)}px` }}
                >
                  {p.name || "抽屉"}
                </span>
              )}
            </button>
            {interactive && expandDrawers && subButtons.length > 0 && (
              <div className="mt-1 flex flex-col gap-1">
                {subButtons.map((sb, sIdx) => (
                  <div
                    key={sIdx}
                    className="rounded border border-white/25 bg-[#121714]/95 px-1.5 py-0.5 text-center text-[9px] text-white"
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

        const rect = computeControlRect(j, viewportW, viewportH);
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
              backgroundColor: argbToCss(j.bgColor, "rgba(255, 255, 255, 0.14)"),
              borderColor: argbToCss(j.strokeColor, "rgba(255, 255, 255, 0.48)"),
              borderWidth: `${Math.max(1, (j.strokeWidth ?? 1.5) * pxScale).toFixed(2)}px`,
              borderStyle: "solid",
              opacity: j.opacity ?? 1,
            }}
            className={`absolute flex items-center justify-center rounded-full ${
              interactive ? "cursor-pointer" : "pointer-events-none"
            } ${isSel ? "ring-2 ring-[#F59E0B] z-20" : "z-10"}`}
            title={j.name || "摇杆"}
          >
            <span className="h-[36%] w-[36%] rounded-full border border-white/60 bg-white/25" />
          </button>
        );
      })}
    </div>
  );
}
