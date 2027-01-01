import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Copy,
  Download,
  Keyboard,
  Play,
  Plus,
  Redo2,
  Send,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import {
  ASPECT_PRESETS,
  argbToCss,
  computeControlRect,
  cornerRadiusPx,
  formatKeycodes,
  isVisibleInScene,
  resolveControlStyle,
} from "../lib/layoutEngine";
import {
  SPECIAL_KEYS,
  argbToHexAndAlpha,
  createDefaultButton,
  createDefaultDrawer,
  createDefaultJoystick,
  domEventToGlfwKeycode,
  validateLayoutJson,
  hexAndAlphaToArgb,
  smartAnchorFormulas,
  syncAppearanceFields,
} from "../lib/editorHelpers";
import type {
  RawControlButton,
  RawDrawer,
  RawJoystick,
  RawLayoutJson,
  SceneMode,
} from "../lib/types";

type Sel = { kind: "button" | "drawer" | "joystick"; index: number } | null;

interface LayoutEditorProps {
  initialLayout: RawLayoutJson;
  initialName: string;
  initialDesc?: string;
  onExit: () => void;
  onSubmitClick: (layout: RawLayoutJson, name: string, desc: string) => void;
  onPlaytestClick: (layout: RawLayoutJson, name: string) => void;
  onToast: (msg: string) => void;
}

export function LayoutEditor({
  initialLayout,
  initialName,
  initialDesc = "",
  onExit,
  onSubmitClick,
  onPlaytestClick,
  onToast,
}: LayoutEditorProps) {
  const [layout, setLayout] = useState<RawLayoutJson>(() => structuredClone(initialLayout));
  const [history, setHistory] = useState<RawLayoutJson[]>([]);
  const [future, setFuture] = useState<RawLayoutJson[]>([]);
  const [docName, setDocName] = useState(initialName || "未命名布局");
  const [scene, setScene] = useState<SceneMode>("game");
  const [presetId, setPresetId] = useState("20:9");
  const [snapControls, setSnapControls] = useState(true);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});
  const [sel, setSel] = useState<Sel>(null);
  const [recordingKey, setRecordingKey] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [renderedW, setRenderedW] = useState(880);
  const dragRef = useRef<{
    mode: "move" | "resize";
    kind: "button" | "drawer" | "joystick";
    index: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    snapshot: RawLayoutJson;
  } | null>(null);

  const preset = ASPECT_PRESETS.find((p) => p.id === presetId) ?? ASPECT_PRESETS[0];
  const pxScale = renderedW / preset.width;

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => el.clientWidth > 0 && setRenderedW(el.clientWidth);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const commitChange = (next: RawLayoutJson, prevSnapshot?: RawLayoutJson) => {
    setHistory((h) => [...h.slice(-40), structuredClone(prevSnapshot ?? layout)]);
    setFuture([]);
    setLayout(next);
  };

  const undo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [structuredClone(layout), ...f.slice(0, 40)]);
    setLayout(prev);
  };

  const redo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-40), structuredClone(layout)]);
    setLayout(next);
  };

  const updateButton = (idx: number, patch: Partial<RawControlButton>, record = true) => {
    const list = [...(layout.mControlDataList ?? [])];
    list[idx] = syncAppearanceFields({ ...list[idx], ...patch });
    const next = { ...layout, mControlDataList: list };
    if (record) commitChange(next);
    else setLayout(next);
  };

  const updateJoystick = (idx: number, patch: Partial<RawJoystick>, record = true) => {
    const list = [...(layout.mJoystickDataList ?? [])];
    list[idx] = { ...list[idx], ...patch };
    const next = { ...layout, mJoystickDataList: list };
    if (record) commitChange(next);
    else setLayout(next);
  };

  const updateDrawer = (idx: number, patch: Partial<RawDrawer>, record = true) => {
    const list = [...(layout.mDrawerDataList ?? [])];
    list[idx] = { ...list[idx], ...patch };
    const next = { ...layout, mDrawerDataList: list };
    if (record) commitChange(next);
    else setLayout(next);
  };

  const updateDrawerProps = (
    idx: number,
    patch: Partial<RawControlButton>,
    record = true
  ) => {
    const cur = layout.mDrawerDataList?.[idx];
    if (!cur) return;
    updateDrawer(
      idx,
      { properties: syncAppearanceFields({ ...(cur.properties ?? {}), ...patch }) },
      record
    );
  };

  const handleDuplicate = () => {
    if (!sel) return;
    if (sel.kind === "button") {
      const src = layout.mControlDataList?.[sel.index];
      if (!src) return;
      const r = computeControlRect(src, preset.width, preset.height);
      const anchor = smartAnchorFormulas(r.x + 14, r.y + 14, r.w, r.h, preset.width, preset.height);
      const list = [...(layout.mControlDataList ?? []), { ...structuredClone(src), ...anchor }];
      commitChange({ ...layout, mControlDataList: list });
      setSel({ kind: "button", index: list.length - 1 });
    } else if (sel.kind === "drawer") {
      const src = layout.mDrawerDataList?.[sel.index];
      if (!src) return;
      const p = src.properties ?? {};
      const r = computeControlRect(p, preset.width, preset.height);
      const anchor = smartAnchorFormulas(r.x + 14, r.y + 14, r.w, r.h, preset.width, preset.height);
      const copy = structuredClone(src);
      copy.properties = { ...(copy.properties ?? {}), ...anchor };
      const list = [...(layout.mDrawerDataList ?? []), copy];
      commitChange({ ...layout, mDrawerDataList: list });
      setSel({ kind: "drawer", index: list.length - 1 });
    } else {
      const src = layout.mJoystickDataList?.[sel.index];
      if (!src) return;
      const r = computeControlRect(src, preset.width, preset.height);
      const anchor = smartAnchorFormulas(r.x + 14, r.y + 14, r.w, r.h, preset.width, preset.height);
      const list = [...(layout.mJoystickDataList ?? []), { ...structuredClone(src), ...anchor }];
      commitChange({ ...layout, mJoystickDataList: list });
      setSel({ kind: "joystick", index: list.length - 1 });
    }
  };

  const handleDelete = () => {
    if (!sel) return;
    if (sel.kind === "button") {
      const list = (layout.mControlDataList ?? []).filter((_, i) => i !== sel.index);
      commitChange({ ...layout, mControlDataList: list });
    } else if (sel.kind === "drawer") {
      const list = (layout.mDrawerDataList ?? []).filter((_, i) => i !== sel.index);
      commitChange({ ...layout, mDrawerDataList: list });
    } else {
      const list = (layout.mJoystickDataList ?? []).filter((_, i) => i !== sel.index);
      commitChange({ ...layout, mJoystickDataList: list });
    }
    setSel(null);
  };

  // Pointer drag / resize
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = (e.clientX - d.startClientX) / pxScale;
      const dy = (e.clientY - d.startClientY) / pxScale;
      // 与安卓端 ControlInterface.java (getSnapDistance = 6dp) 完全一致
      const MIN_DISTANCE = 6;

      if (d.mode === "move") {
        const x = Math.max(0, Math.min(preset.width - d.origW, d.origX + dx));
        const y = Math.max(0, Math.min(preset.height - d.origH, d.origY + dy));
        const w = d.origW;
        const h = d.origH;
        let snappedX = x;
        let snappedY = y;
        let guideX = -1;
        let guideY = -1;

        if (snapControls) {
          const others: { x: number; y: number; w: number; h: number }[] = [];
          (layout.mControlDataList ?? []).forEach((b, i) => {
            if (d.kind === "button" && i === d.index) return;
            if (!isVisibleInScene(b, scene)) return;
            others.push(computeControlRect(b, preset.width, preset.height));
          });
          (layout.mDrawerDataList ?? []).forEach((dr, i) => {
            if (d.kind === "drawer" && i === d.index) return;
            const p = dr.properties ?? {};
            if (!isVisibleInScene(p, scene)) return;
            others.push(computeControlRect(p, preset.width, preset.height));
          });
          (layout.mJoystickDataList ?? []).forEach((j, i) => {
            if (d.kind === "joystick" && i === d.index) return;
            if (!isVisibleInScene(j, scene)) return;
            others.push(computeControlRect(j, preset.width, preset.height));
          });

          const left = x;
          const right = x + w;
          const top = y;
          const bottom = y + h;

          for (const btn of others) {
            // 与安卓端 ControlInterface#canSnap 一致：仅吸附邻近控件
            const dist = Math.hypot(
              btn.x + btn.w / 2 - (x + w / 2),
              btn.y + btn.h / 2 - (y + h / 2)
            );
            if (dist > Math.max(btn.w / 2 + w / 2, btn.h / 2 + h / 2) + MIN_DISTANCE) {
              continue;
            }

            const btnTop = btn.y;
            const btnBottom = btn.y + btn.h;
            const btnLeft = btn.x;
            const btnRight = btn.x + btn.w;

            if (guideY < 0) {
              if (Math.abs(top - btnBottom) < MIN_DISTANCE) {
                guideY = btnBottom;
                snappedY = btnBottom;
              } else if (Math.abs(btnBottom - bottom) < MIN_DISTANCE) {
                guideY = btnBottom;
                snappedY = btnBottom - h;
              } else if (Math.abs(btnTop - bottom) < MIN_DISTANCE) {
                guideY = btnTop;
                snappedY = btnTop - h;
              } else if (Math.abs(btnTop - top) < MIN_DISTANCE) {
                guideY = btnTop;
                snappedY = btnTop;
              }
            }
            if (guideX < 0) {
              if (Math.abs(btnLeft - right) < MIN_DISTANCE) {
                guideX = btnLeft;
                snappedX = btnLeft - w;
              } else if (Math.abs(btnLeft - left) < MIN_DISTANCE) {
                guideX = btnLeft;
                snappedX = btnLeft;
              } else if (Math.abs(left - btnRight) < MIN_DISTANCE) {
                guideX = btnRight;
                snappedX = btnRight;
              } else if (Math.abs(btnRight - right) < MIN_DISTANCE) {
                guideX = btnRight;
                snappedX = btnRight - w;
              }
            }
            if (guideX >= 0 && guideY >= 0) break;
          }
        }

        setSnapGuides(
          guideX >= 0 || guideY >= 0
            ? { x: guideX >= 0 ? guideX : undefined, y: guideY >= 0 ? guideY : undefined }
            : {}
        );
        const formulas = smartAnchorFormulas(snappedX, snappedY, w, h, preset.width, preset.height);
        if (d.kind === "button") updateButton(d.index, formulas, false);
        else if (d.kind === "drawer") updateDrawerProps(d.index, formulas, false);
        else updateJoystick(d.index, formulas, false);
      } else {
        setSnapGuides({});
        const nw = Math.max(20, Math.min(preset.width, Math.round(d.origW + dx)));
        const nh = Math.max(20, Math.min(preset.height, Math.round(d.origH + dy)));
        const formulas = smartAnchorFormulas(d.origX, d.origY, nw, nh, preset.width, preset.height);
        if (d.kind === "button") updateButton(d.index, { width: nw, height: nh, ...formulas }, false);
        else if (d.kind === "drawer") updateDrawerProps(d.index, { width: nw, height: nh, ...formulas }, false);
        else updateJoystick(d.index, { width: nw, height: nh, ...formulas }, false);
      }
    };

    const onUp = () => {
      const d = dragRef.current;
      if (!d) return;
      dragRef.current = null;
      setSnapGuides({});
      setHistory((h) => [...h.slice(-40), d.snapshot]);
      setFuture([]);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  });

  // Keyboard shortcuts & key recorder
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (recordingKey && sel?.kind === "button") {
        e.preventDefault();
        const code = domEventToGlfwKeycode(e);
        if (code != null) {
          updateButton(sel.index, { keycodes: [code, 0, 0, 0] });
          setRecordingKey(false);
          onToast(`已绑定：${formatKeycodes([code])}`);
        }
        return;
      }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (!sel) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleDelete();
        return;
      }
      const step = e.shiftKey ? 10 : 1;
      let dx = 0, dy = 0;
      if (e.key === "ArrowLeft") dx = -step;
      if (e.key === "ArrowRight") dx = step;
      if (e.key === "ArrowUp") dy = -step;
      if (e.key === "ArrowDown") dy = step;
      if (dx || dy) {
        e.preventDefault();
        const ctrl =
          sel.kind === "button"
            ? layout.mControlDataList?.[sel.index]
            : sel.kind === "drawer"
              ? layout.mDrawerDataList?.[sel.index]?.properties
              : layout.mJoystickDataList?.[sel.index];
        if (!ctrl) return;
        const r = computeControlRect(ctrl, preset.width, preset.height);
        const f = smartAnchorFormulas(
          Math.max(0, Math.min(preset.width - r.w, r.x + dx)),
          Math.max(0, Math.min(preset.height - r.h, r.y + dy)),
          r.w,
          r.h,
          preset.width,
          preset.height
        );
        if (sel.kind === "button") updateButton(sel.index, f);
        else if (sel.kind === "drawer") updateDrawerProps(sel.index, f);
        else updateJoystick(sel.index, f);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(layout, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${docName || "qookix-layout"}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    onToast("已导出 JSON");
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const check = validateLayoutJson(parsed);
        if (!check.ok) {
          onToast(`导入失败：${check.reason}`);
          return;
        }
        commitChange(check.layout);
        setDocName(file.name.replace(/\.json$/i, ""));
        setSel(null);
        onToast("已导入布局 JSON");
      } catch {
        onToast("导入失败：JSON 格式无效");
      }
    };
    reader.readAsText(file);
  };

  const startDrag = (
    e: React.PointerEvent,
    mode: "move" | "resize",
    kind: "button" | "drawer" | "joystick",
    index: number,
    ctrl: RawControlButton | RawJoystick
  ) => {
    e.stopPropagation();
    const r = computeControlRect(ctrl, preset.width, preset.height);
    setSel({ kind, index });
    dragRef.current = {
      mode,
      kind,
      index,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: r.x,
      origY: r.y,
      origW: r.w,
      origH: r.h,
      snapshot: structuredClone(layout),
    };
  };

  const selBtn = sel?.kind === "button" ? layout.mControlDataList?.[sel.index] : undefined;
  const selDrawer = sel?.kind === "drawer" ? layout.mDrawerDataList?.[sel.index] : undefined;
  const selJoy = sel?.kind === "joystick" ? layout.mJoystickDataList?.[sel.index] : undefined;

  return (
    <section className="rounded-xl border border-[#DDE1DA] bg-white">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE1DA] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDE1DA] px-2.5 py-1.5 text-xs text-[#1F2421] hover:bg-[#F5F6F3]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回市场
          </button>
          <input
            value={docName}
            onChange={(e) => setDocName(e.target.value)}
            className="w-40 rounded-lg border border-transparent bg-[#F5F6F3] px-2.5 py-1.5 text-sm font-semibold text-[#1F2421] outline-none focus:border-[#B45309]"
            title="布局名称"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={undo}
            disabled={history.length === 0}
            className="rounded-lg border border-[#DDE1DA] p-1.5 text-[#1F2421] hover:bg-[#F5F6F3] disabled:opacity-35"
            title="撤销 (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={future.length === 0}
            className="rounded-lg border border-[#DDE1DA] p-1.5 text-[#1F2421] hover:bg-[#F5F6F3] disabled:opacity-35"
            title="重做 (Ctrl+Y)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const list = [...(layout.mControlDataList ?? [])];
              list.push(createDefaultButton(list.length));
              commitChange({ ...layout, mControlDataList: list });
              setSel({ kind: "button", index: list.length - 1 });
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDE1DA] px-2.5 py-1.5 hover:bg-[#F5F6F3]"
          >
            <Plus className="h-3.5 w-3.5" />
            按键
          </button>
          <button
            type="button"
            onClick={() => {
              const list = [...(layout.mDrawerDataList ?? [])];
              list.push(createDefaultDrawer(list.length));
              commitChange({ ...layout, mDrawerDataList: list });
              setSel({ kind: "drawer", index: list.length - 1 });
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDE1DA] px-2.5 py-1.5 hover:bg-[#F5F6F3]"
          >
            <Plus className="h-3.5 w-3.5" />
            抽屉
          </button>
          <button
            type="button"
            onClick={() => {
              const list = [...(layout.mJoystickDataList ?? [])];
              list.push(createDefaultJoystick());
              commitChange({ ...layout, mJoystickDataList: list });
              setSel({ kind: "joystick", index: list.length - 1 });
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDE1DA] px-2.5 py-1.5 hover:bg-[#F5F6F3]"
          >
            <Plus className="h-3.5 w-3.5" />
            摇杆
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDE1DA] px-2.5 py-1.5 hover:bg-[#F5F6F3]"
          >
            <Upload className="h-3.5 w-3.5" />
            导入
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDE1DA] px-2.5 py-1.5 hover:bg-[#F5F6F3]"
          >
            <Download className="h-3.5 w-3.5" />
            导出 JSON
          </button>
          <button
            type="button"
            onClick={() => onPlaytestClick(layout, docName)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#1F2421] px-3 py-1.5 font-medium text-white hover:bg-[#323A35]"
          >
            <Play className="h-3.5 w-3.5" />
            试玩
          </button>
          <button
            type="button"
            onClick={() => onSubmitClick(layout, docName, initialDesc)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#B45309] px-3 py-1.5 font-medium text-white hover:bg-[#92400E]"
          >
            <Send className="h-3.5 w-3.5" />
            投稿
          </button>
        </div>
      </div>

      {/* Main editor body */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_290px]">
        <div className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                {(
                  [
                    ["game", "游戏中"],
                    ["menu", "菜单"],
                    ["all", "全部"],
                  ] as [SceneMode, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setScene(m)}
                    className={`rounded-md px-2 py-1 ${
                      scene === m ? "bg-[#1F2421] text-white" : "text-[#5B645D] hover:bg-[#F5F6F3]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                {ASPECT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPresetId(p.id)}
                    className={`rounded-md px-2 py-1 ${
                      presetId === p.id
                        ? "bg-[#FEF3E2] font-medium text-[#92400E]"
                        : "text-[#5B645D] hover:bg-[#F5F6F3]"
                    }`}
                  >
                    {p.ratio}
                  </button>
                ))}
              </div>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#5B645D]">
              <input
                type="checkbox"
                checked={snapControls}
                onChange={(e) => setSnapControls(e.target.checked)}
                className="accent-[#B45309]"
              />
              按键吸附
            </label>
          </div>

          <div
            ref={stageRef}
            onClick={() => setSel(null)}
            style={{ aspectRatio: `${preset.width} / ${preset.height}` }}
            className="stage-grid relative w-full touch-none select-none overflow-hidden rounded-lg bg-[#1A211C]"
          >
            {/* Crosshair & hotbar guide */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-25">
              <div className="h-[1px] w-4 bg-white" />
              <div className="absolute h-4 w-[1px] bg-white" />
            </div>
            {snapGuides.x != null && (
              <div
                style={{ left: `${(snapGuides.x / preset.width) * 100}%` }}
                className="pointer-events-none absolute inset-y-0 z-30 w-[1px] bg-[#F59E0B]"
              />
            )}
            {snapGuides.y != null && (
              <div
                style={{ top: `${(snapGuides.y / preset.height) * 100}%` }}
                className="pointer-events-none absolute inset-x-0 z-30 h-[1px] bg-[#F59E0B]"
              />
            )}
            {scene !== "menu" && (
              <div
                className="pointer-events-none absolute bottom-[2%] left-1/2 -translate-x-1/2 rounded-sm border border-white/20 bg-black/25"
                style={{ width: "36%", height: "8.5%" }}
              />
            )}

            {/* Editable Buttons */}
            {(layout.mControlDataList ?? []).map((b, idx) => {
              if (!isVisibleInScene(b, scene)) return null;
              const r = computeControlRect(b, preset.width, preset.height);
              const st = resolveControlStyle(b, layout.styles);
              const isSel = sel?.kind === "button" && sel.index === idx;
              return (
                <div
                  key={`ebtn-${idx}`}
                  onPointerDown={(e) => startDrag(e, "move", "button", idx, b)}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    left: `${(r.x / preset.width) * 100}%`,
                    top: `${(r.y / preset.height) * 100}%`,
                    width: `${(r.w / preset.width) * 100}%`,
                    height: `${(r.h / preset.height) * 100}%`,
                    backgroundColor: argbToCss(st.bgColor),
                    borderColor: argbToCss(st.strokeColor, "rgba(255,255,255,0.35)"),
                    borderWidth: `${Math.max(0.75, st.strokeWidth * pxScale).toFixed(2)}px`,
                    borderStyle: "solid",
                    borderRadius: cornerRadiusPx(st.corners, r.w, r.h, pxScale),
                    opacity: b.opacity ?? 1,
                    color: st.textColor != null ? argbToCss(st.textColor, "#fff") : "#fff",
                  }}
                  className={`absolute flex cursor-move items-center justify-center touch-none ${
                    isSel ? "z-20 ring-2 ring-[#F59E0B]" : "z-10"
                  }`}
                >
                  <span
                    className="pointer-events-none truncate px-0.5 font-medium"
                    style={{ fontSize: `${Math.max(8, Math.min(14, 12 * pxScale)).toFixed(1)}px` }}
                  >
                    {b.name || ""}
                  </span>
                  {isSel && (
                    <div
                      onPointerDown={(e) => startDrag(e, "resize", "button", idx, b)}
                      className="absolute -bottom-1 -right-1 h-3 w-3 cursor-nwse-resize rounded-sm bg-[#F59E0B]"
                    />
                  )}
                </div>
              );
            })}

            {/* Editable Drawers */}
            {(layout.mDrawerDataList ?? []).map((d, idx) => {
              const p = d.properties ?? {};
              if (!isVisibleInScene(p, scene)) return null;
              const r = computeControlRect(p, preset.width, preset.height);
              const st = resolveControlStyle(p, layout.styles);
              const isSel = sel?.kind === "drawer" && sel.index === idx;
              return (
                <div
                  key={`edrw-${idx}`}
                  onPointerDown={(e) => startDrag(e, "move", "drawer", idx, p)}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    left: `${(r.x / preset.width) * 100}%`,
                    top: `${(r.y / preset.height) * 100}%`,
                    width: `${(r.w / preset.width) * 100}%`,
                    height: `${(r.h / preset.height) * 100}%`,
                    backgroundColor: argbToCss(st.bgColor, "rgba(180,83,9,0.35)"),
                    borderColor: argbToCss(st.strokeColor, "rgba(245,158,11,0.7)"),
                    borderWidth: `${Math.max(1, st.strokeWidth * pxScale).toFixed(2)}px`,
                    borderStyle: "dashed",
                    borderRadius: cornerRadiusPx(st.corners, r.w, r.h, pxScale),
                    opacity: p.opacity ?? 1,
                  }}
                  className={`absolute flex cursor-move items-center justify-center text-white touch-none ${
                    isSel ? "z-20 ring-2 ring-[#F59E0B]" : "z-10"
                  }`}
                >
                  <span
                    className="pointer-events-none truncate px-0.5 font-medium"
                    style={{ fontSize: `${Math.max(8, Math.min(13, 11 * pxScale)).toFixed(1)}px` }}
                  >
                    {p.name || "抽屉"}
                  </span>
                  {isSel && (
                    <div
                      onPointerDown={(e) => startDrag(e, "resize", "drawer", idx, p)}
                      className="absolute -bottom-1 -right-1 h-3 w-3 cursor-nwse-resize rounded-sm bg-[#F59E0B]"
                    />
                  )}
                </div>
              );
            })}

            {/* Editable Joysticks */}
            {(layout.mJoystickDataList ?? []).map((j, idx) => {
              if (!isVisibleInScene(j, scene)) return null;
              const r = computeControlRect(j, preset.width, preset.height);
              const isSel = sel?.kind === "joystick" && sel.index === idx;
              return (
                <div
                  key={`ejoy-${idx}`}
                  onPointerDown={(e) => startDrag(e, "move", "joystick", idx, j)}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    left: `${(r.x / preset.width) * 100}%`,
                    top: `${(r.y / preset.height) * 100}%`,
                    width: `${(r.w / preset.width) * 100}%`,
                    height: `${(r.h / preset.height) * 100}%`,
                    backgroundColor: argbToCss(j.bgColor, "rgba(255,255,255,0.14)"),
                    borderColor: argbToCss(j.strokeColor, "rgba(255,255,255,0.48)"),
                    borderWidth: `${Math.max(1, (j.strokeWidth ?? 1.5) * pxScale).toFixed(2)}px`,
                    borderStyle: "solid",
                    opacity: j.opacity ?? 1,
                  }}
                  className={`absolute flex cursor-move items-center justify-center rounded-full touch-none ${
                    isSel ? "z-20 ring-2 ring-[#F59E0B]" : "z-10"
                  }`}
                >
                  <span className="pointer-events-none h-[36%] w-[36%] rounded-full border border-white/60 bg-white/25" />
                  {isSel && (
                    <div
                      onPointerDown={(e) => startDrag(e, "resize", "joystick", idx, j)}
                      className="absolute -bottom-1 -right-1 h-3 w-3 cursor-nwse-resize rounded-sm bg-[#F59E0B]"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right property inspector */}
        <aside className="border-t border-[#DDE1DA] p-3.5 text-xs sm:p-4 lg:max-h-[600px] lg:overflow-y-auto lg:border-l lg:border-t-0">
          {!sel ? (
            <div className="space-y-3 text-[#5B645D]">
              <div className="border-b border-[#DDE1DA] pb-2 font-semibold text-[#1F2421]">
                属性面板
              </div>
              <p>未选中控件</p>
            </div>
          ) : selBtn && sel.kind === "button" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#DDE1DA] pb-2">
                <span className="font-semibold text-[#1F2421]">编辑按键</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={handleDuplicate}
                    className="rounded border border-[#DDE1DA] p-1 hover:bg-[#F5F6F3]"
                    title="复制"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="rounded border border-[#DDE1DA] p-1 text-red-600 hover:bg-red-50"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[#5B645D]">名称</label>
                <input
                  value={selBtn.name || ""}
                  onChange={(e) => updateButton(sel.index, { name: e.target.value })}
                  className="w-full rounded border border-[#DDE1DA] px-2.5 py-1.5 outline-none focus:border-[#B45309]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[#5B645D]">绑定键位</span>
                  <button
                    type="button"
                    onClick={() => setRecordingKey((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] ${
                      recordingKey
                        ? "border-[#B45309] bg-[#FEF3E2] text-[#92400E]"
                        : "border-[#DDE1DA] hover:bg-[#F5F6F3]"
                    }`}
                  >
                    <Keyboard className="h-3 w-3" />
                    {recordingKey ? "请按键…" : "键盘录键"}
                  </button>
                </div>
                <div className="mb-1.5 rounded bg-[#F5F6F3] px-2.5 py-1.5 text-[#1F2421]">
                  {formatKeycodes(selBtn.keycodes)}
                </div>
                <div className="flex flex-wrap gap-1">
                  {SPECIAL_KEYS.map((sk) => (
                    <button
                      key={sk.code}
                      type="button"
                      onClick={() => updateButton(sel.index, { keycodes: [sk.code, 0, 0, 0] })}
                      className="rounded border border-[#DDE1DA] px-1.5 py-0.5 text-[10px] hover:bg-[#F5F6F3]"
                    >
                      {sk.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[#5B645D]">宽 (dp)</label>
                  <input
                    type="number"
                    value={Math.round(selBtn.width ?? 50)}
                    onChange={(e) => updateButton(sel.index, { width: Math.max(16, Number(e.target.value) || 16) })}
                    className="w-full rounded border border-[#DDE1DA] px-2 py-1"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#5B645D]">高 (dp)</label>
                  <input
                    type="number"
                    value={Math.round(selBtn.height ?? 50)}
                    onChange={(e) => updateButton(sel.index, { height: Math.max(16, Number(e.target.value) || 16) })}
                    className="w-full rounded border border-[#DDE1DA] px-2 py-1"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[#5B645D]">
                  圆角：{Math.round(selBtn.cornerRadius ?? 0)}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(selBtn.cornerRadius ?? 0)}
                  onChange={(e) => updateButton(sel.index, { cornerRadius: Number(e.target.value) })}
                  className="w-full accent-[#B45309]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[#5B645D]">
                  透明度：{Math.round((selBtn.opacity ?? 1) * 100)}%
                </label>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round((selBtn.opacity ?? 1) * 100)}
                  onChange={(e) => updateButton(sel.index, { opacity: Number(e.target.value) / 100 })}
                  className="w-full accent-[#B45309]"
                />
              </div>

              <ColorControl
                label="背景色"
                argb={selBtn.bgColor}
                fallbackHex="#121620"
                fallbackAlpha={0.6}
                onChange={(v) => updateButton(sel.index, { bgColor: v })}
              />
              <ColorControl
                label="边框色"
                argb={selBtn.strokeColor}
                fallbackHex="#ffffff"
                fallbackAlpha={0.4}
                onChange={(v) => updateButton(sel.index, { strokeColor: v })}
              />

              <div className="flex flex-wrap gap-3 pt-1">
                <label className="inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={selBtn.displayInGame !== false}
                    onChange={(e) => updateButton(sel.index, { displayInGame: e.target.checked })}
                    className="accent-[#B45309]"
                  />
                  游戏中
                </label>
                <label className="inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={selBtn.displayInMenu === true}
                    onChange={(e) => updateButton(sel.index, { displayInMenu: e.target.checked })}
                    className="accent-[#B45309]"
                  />
                  菜单
                </label>
                <label className="inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={selBtn.isToggle === true}
                    onChange={(e) => updateButton(sel.index, { isToggle: e.target.checked })}
                    className="accent-[#B45309]"
                  />
                  切换
                </label>
                <label className="inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={selBtn.passThruEnabled === true}
                    onChange={(e) => updateButton(sel.index, { passThruEnabled: e.target.checked })}
                    className="accent-[#B45309]"
                  />
                  透传
                </label>
              </div>

              <div>
                <label className="mb-1 block text-[#5B645D]">X 公式</label>
                <input
                  value={selBtn.dynamicX || ""}
                  onChange={(e) => updateButton(sel.index, { dynamicX: e.target.value })}
                  className="w-full rounded border border-[#DDE1DA] px-2 py-1 font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#5B645D]">Y 公式</label>
                <input
                  value={selBtn.dynamicY || ""}
                  onChange={(e) => updateButton(sel.index, { dynamicY: e.target.value })}
                  className="w-full rounded border border-[#DDE1DA] px-2 py-1 font-mono text-[11px]"
                />
              </div>
            </div>
          ) : selDrawer && sel.kind === "drawer" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#DDE1DA] pb-2">
                <span className="font-semibold text-[#1F2421]">编辑抽屉</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={handleDuplicate}
                    className="rounded border border-[#DDE1DA] p-1 hover:bg-[#F5F6F3]"
                    title="复制"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="rounded border border-[#DDE1DA] p-1 text-red-600 hover:bg-red-50"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[#5B645D]">名称</label>
                <input
                  value={selDrawer.properties?.name || ""}
                  onChange={(e) => updateDrawerProps(sel.index, { name: e.target.value })}
                  className="w-full rounded border border-[#DDE1DA] px-2.5 py-1.5 outline-none focus:border-[#B45309]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[#5B645D]">展开方向</label>
                <select
                  value={selDrawer.orientation || "DOWN"}
                  onChange={(e) => updateDrawer(sel.index, { orientation: e.target.value })}
                  className="w-full rounded border border-[#DDE1DA] bg-white px-2 py-1.5 outline-none"
                >
                  {["DOWN", "UP", "LEFT", "RIGHT", "FREE"].map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[#5B645D]">宽 (dp)</label>
                  <input
                    type="number"
                    value={Math.round(selDrawer.properties?.width ?? 52)}
                    onChange={(e) =>
                      updateDrawerProps(sel.index, {
                        width: Math.max(20, Number(e.target.value) || 20),
                      })
                    }
                    className="w-full rounded border border-[#DDE1DA] px-2 py-1"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#5B645D]">高 (dp)</label>
                  <input
                    type="number"
                    value={Math.round(selDrawer.properties?.height ?? 52)}
                    onChange={(e) =>
                      updateDrawerProps(sel.index, {
                        height: Math.max(20, Number(e.target.value) || 20),
                      })
                    }
                    className="w-full rounded border border-[#DDE1DA] px-2 py-1"
                  />
                </div>
              </div>
              <ColorControl
                label="背景色"
                argb={selDrawer.properties?.bgColor}
                fallbackHex="#b45309"
                fallbackAlpha={0.4}
                onChange={(v) => updateDrawerProps(sel.index, { bgColor: v })}
              />
              <ColorControl
                label="边框色"
                argb={selDrawer.properties?.strokeColor}
                fallbackHex="#f59e0b"
                fallbackAlpha={0.7}
                onChange={(v) => updateDrawerProps(sel.index, { strokeColor: v })}
              />
              <div className="border-t border-[#DDE1DA] pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-[#1F2421]">
                    子按键 ({(selDrawer.buttonProperties ?? []).length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const subs = [...(selDrawer.buttonProperties ?? [])];
                      subs.push(createDefaultButton(subs.length));
                      updateDrawer(sel.index, { buttonProperties: subs });
                    }}
                    className="inline-flex items-center gap-0.5 rounded border border-[#DDE1DA] px-1.5 py-0.5 text-[11px] hover:bg-[#F5F6F3]"
                  >
                    <Plus className="h-3 w-3" />
                    添加
                  </button>
                </div>
                <div className="space-y-1.5">
                  {(selDrawer.buttonProperties ?? []).map((sb, sIdx) => (
                    <div
                      key={sIdx}
                      className="flex items-center gap-1.5 rounded border border-[#DDE1DA] bg-[#F5F6F3] p-1.5"
                    >
                      <input
                        value={sb.name || ""}
                        onChange={(e) => {
                          const subs = [...(selDrawer.buttonProperties ?? [])];
                          subs[sIdx] = { ...subs[sIdx], name: e.target.value };
                          updateDrawer(sel.index, { buttonProperties: subs });
                        }}
                        className="w-20 flex-1 rounded border border-[#DDE1DA] bg-white px-1.5 py-1 text-[11px]"
                        placeholder="子键名"
                      />
                      <span className="text-[10px] text-[#5B645D]">
                        {formatKeycodes(sb.keycodes)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const subs = (selDrawer.buttonProperties ?? []).filter((_, i) => i !== sIdx);
                          updateDrawer(sel.index, { buttonProperties: subs });
                        }}
                        className="rounded p-0.5 text-red-600 hover:bg-red-50"
                        title="移除子按键"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : selJoy && sel.kind === "joystick" ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#DDE1DA] pb-2">
                <span className="font-semibold text-[#1F2421]">编辑摇杆</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={handleDuplicate}
                    className="rounded border border-[#DDE1DA] p-1 hover:bg-[#F5F6F3]"
                    title="复制"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="rounded border border-[#DDE1DA] p-1 text-red-600 hover:bg-red-50"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[#5B645D]">宽 (dp)</label>
                  <input
                    type="number"
                    value={Math.round(selJoy.width ?? 112)}
                    onChange={(e) => updateJoystick(sel.index, { width: Math.max(40, Number(e.target.value) || 40) })}
                    className="w-full rounded border border-[#DDE1DA] px-2 py-1"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#5B645D]">高 (dp)</label>
                  <input
                    type="number"
                    value={Math.round(selJoy.height ?? 112)}
                    onChange={(e) => updateJoystick(sel.index, { height: Math.max(40, Number(e.target.value) || 40) })}
                    className="w-full rounded border border-[#DDE1DA] px-2 py-1"
                  />
                </div>
              </div>
              <ColorControl
                label="背景色"
                argb={selJoy.bgColor}
                fallbackHex="#ffffff"
                fallbackAlpha={0.2}
                onChange={(v) => updateJoystick(sel.index, { bgColor: v })}
              />
              <ColorControl
                label="边框色"
                argb={selJoy.strokeColor}
                fallbackHex="#ffffff"
                fallbackAlpha={0.48}
                onChange={(v) => updateJoystick(sel.index, { strokeColor: v })}
              />
            </div>
          ) : null}
        </aside>
      </div>
    </section>
  );
}

function ColorControl({
  label,
  argb,
  fallbackHex,
  fallbackAlpha,
  onChange,
}: {
  label: string;
  argb: number | undefined;
  fallbackHex: string;
  fallbackAlpha: number;
  onChange: (nextArgb: number) => void;
}) {
  const { hex, alpha } = argbToHexAndAlpha(argb, fallbackHex, fallbackAlpha);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[#5B645D]">{label}</span>
        <span className="text-[10px] text-[#5B645D]">{Math.round(alpha * 100)}%</span>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={hex}
          onChange={(e) => onChange(hexAndAlphaToArgb(e.target.value, alpha))}
          className="h-7 w-9 cursor-pointer rounded border border-[#DDE1DA] bg-white p-0.5"
        />
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(alpha * 100)}
          onChange={(e) => onChange(hexAndAlphaToArgb(hex, Number(e.target.value) / 100))}
          className="flex-1 accent-[#B45309]"
        />
      </div>
    </div>
  );
}
