import type {
  AspectPreset,
  RawControlButton,
  RawDrawer,
  RawJoystick,
  RawLayoutJson,
  SceneMode,
} from "./types";

export const ASPECT_PRESETS: AspectPreset[] = [
  { id: "20:9", label: "20:9 全面屏", width: 880, height: 396, ratio: "20:9" },
  { id: "16:9", label: "16:9 横屏", width: 768, height: 432, ratio: "16:9" },
  { id: "4:3", label: "4:3 平板", width: 640, height: 480, ratio: "4:3" },
];

/** 将 Java 有符号/无符号 32 位 ARGB 整数转换为 CSS rgba(...) */
export function argbToCss(color: number | undefined, fallback = "rgba(18, 22, 32, 0.6)"): string {
  if (typeof color !== "number" || !Number.isFinite(color)) return fallback;
  const u = color >>> 0;
  const a = ((u >>> 24) & 0xff) / 255;
  const r = (u >>> 16) & 0xff;
  const g = (u >>> 8) & 0xff;
  const b = u & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

/** 安全的递归下降四则运算解析器（支持 ${var}，绝不使用 eval） */
export function evalDynamicExpr(
  expr: string | number | undefined,
  vars: Record<string, number>,
  fallback = 0
): number {
  if (typeof expr === "number" && Number.isFinite(expr)) return expr;
  if (typeof expr !== "string" || !expr.trim()) return fallback;

  const replaced = expr.replace(/\$\{([a-zA-Z0-9_]+)\}/g, (_, key: string) =>
    String(vars[key] ?? 0)
  );

  let i = 0;
  const s = replaced;

  const skipWs = () => {
    while (i < s.length && /\s/.test(s[i])) i++;
  };

  const parsePrimary = (): number => {
    skipWs();
    if (s[i] === "(") {
      i++;
      const v = parseAddSub();
      skipWs();
      if (s[i] === ")") i++;
      return v;
    }
    if (s[i] === "-") {
      i++;
      return -parsePrimary();
    }
    if (s[i] === "+") {
      i++;
      return parsePrimary();
    }
    const start = i;
    while (i < s.length && /[0-9.]/.test(s[i])) i++;
    const num = Number(s.slice(start, i));
    return Number.isFinite(num) ? num : 0;
  };

  const parseMulDiv = (): number => {
    let left = parsePrimary();
    while (true) {
      skipWs();
      const op = s[i];
      if (op !== "*" && op !== "/") break;
      i++;
      const right = parsePrimary();
      left = op === "*" ? left * right : right === 0 ? 0 : left / right;
    }
    return left;
  };

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (true) {
      skipWs();
      const op = s[i];
      if (op !== "+" && op !== "-") break;
      i++;
      const right = parseMulDiv();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };

  const val = parseAddSub();
  return Number.isFinite(val) ? val : fallback;
}

const KEY_LABELS: Record<number, string> = {
  [-1]: "打开键盘",
  [-2]: "控制菜单",
  [-3]: "鼠标左键",
  [-4]: "鼠标右键",
  [-5]: "鼠标开关",
  [-10]: "鼠标中键",
  [-12]: "切换视角模式",
  32: "Space",
  65: "A",
  68: "D",
  69: "E",
  70: "F",
  81: "Q",
  83: "S",
  84: "T",
  87: "W",
  256: "ESC",
  257: "Enter",
  258: "Tab",
  259: "Backspace",
  290: "F1",
  291: "F2",
  292: "F3",
  293: "F4",
  294: "F5",
  295: "F6",
  340: "Left Shift",
  341: "Left Ctrl",
  342: "Left Alt",
};

export function formatKeycodes(codes?: number[]): string {
  if (!codes || codes.length === 0) return "未绑定";
  const active = codes.filter((c) => c !== 0);
  if (active.length === 0) return "未绑定";
  return active
    .map((c) => {
      if (KEY_LABELS[c]) return KEY_LABELS[c];
      if (c >= 48 && c <= 90) return String.fromCharCode(c);
      return `Key ${c}`;
    })
    .join(" + ");
}

export function isVisibleInScene(
  item: { displayInGame?: boolean; displayInMenu?: boolean },
  scene: SceneMode
): boolean {
  if (scene === "all") return true;
  if (scene === "game") return item.displayInGame !== false;
  return item.displayInMenu === true;
}

export interface ComputedLayer {
  id: string;
  label: string;
  defaultVisible: boolean;
}

export function extractLayers(layout: RawLayoutJson): ComputedLayer[] {
  const result: ComputedLayer[] = [];
  const defs = [...(layout.layers ?? []), ...(layout.controlGroups ?? [])];
  defs.forEach((d, idx) => {
    const id = d.id || d.name || `layer-${idx}`;
    if (!result.some((x) => x.id === id)) {
      result.push({
        id,
        label: d.name || d.id || `图层 ${idx + 1}`,
        defaultVisible: !d.hide,
      });
    }
  });
  // 也从按键的 groupId / layer 字段补充
  const buttons = layout.mControlDataList ?? [];
  for (const b of buttons) {
    const gid = b.groupId || b.layer;
    if (gid && !result.some((x) => x.id === gid)) {
      result.push({ id: gid, label: gid, defaultVisible: true });
    }
  }
  return result;
}

export type SelectedControl =
  | { kind: "button"; index: number; data: RawControlButton; x: number; y: number; w: number; h: number }
  | { kind: "drawer"; index: number; data: RawDrawer; x: number; y: number; w: number; h: number }
  | { kind: "joystick"; index: number; data: RawJoystick; x: number; y: number; w: number; h: number };

export function computeControlRect(
  ctrl: { width?: number; height?: number; dynamicX?: string; dynamicY?: string },
  screenW: number,
  screenH: number,
  scaleFactor = 1
): { x: number; y: number; w: number; h: number } {
  const w = (ctrl.width ?? 50) * scaleFactor;
  const h = (ctrl.height ?? 50) * scaleFactor;
  const vars: Record<string, number> = {
    margin: 2,
    width: w,
    height: h,
    screen_width: screenW,
    screen_height: screenH,
    right: screenW - w,
    bottom: screenH - h,
    preferred_scale: 1,
    dpi: 1,
  };
  const x = evalDynamicExpr(ctrl.dynamicX, vars, 0);
  const y = evalDynamicExpr(ctrl.dynamicY, vars, 0);
  return { x, y, w, h };
}

export function cornerRadiusPx(ctrl: RawControlButton, w: number, h: number): string {
  const half = Math.min(w, h) / 2;
  const toPx = (pct?: number) => `${Math.max(0, ((pct ?? 0) / 100) * half).toFixed(1)}px`;
  if (
    ctrl.cornerRadiusTL != null ||
    ctrl.cornerRadiusTR != null ||
    ctrl.cornerRadiusBR != null ||
    ctrl.cornerRadiusBL != null
  ) {
    return `${toPx(ctrl.cornerRadiusTL)} ${toPx(ctrl.cornerRadiusTR)} ${toPx(
      ctrl.cornerRadiusBR
    )} ${toPx(ctrl.cornerRadiusBL)}`;
  }
  return toPx(ctrl.cornerRadius ?? 0);
}
