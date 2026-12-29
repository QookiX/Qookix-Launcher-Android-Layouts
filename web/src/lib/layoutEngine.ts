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
    // 支持 Pojav 的内置函数：dp(x), px(x), min(a,b), max(a,b), abs(x)
    if (/[a-zA-Z_]/.test(s[i] ?? "")) {
      const fnStart = i;
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) i++;
      const fn = s.slice(fnStart, i).toLowerCase();
      skipWs();
      if (s[i] === "(") {
        i++;
        const args: number[] = [];
        skipWs();
        if (s[i] !== ")") {
          while (true) {
            args.push(parseAddSub());
            skipWs();
            if (s[i] === ",") {
              i++;
              continue;
            }
            break;
          }
        }
        if (s[i] === ")") i++;
        if (fn === "dp" || fn === "px") return args[0] ?? 0;
        if (fn === "min") return args.length ? Math.min(...args) : 0;
        if (fn === "max") return args.length ? Math.max(...args) : 0;
        if (fn === "abs") return Math.abs(args[0] ?? 0);
        return args[0] ?? 0;
      }
      return vars[fn] ?? 0;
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
  [-2]: "显隐控件",
  [-3]: "鼠标左键",
  [-4]: "鼠标右键",
  [-5]: "虚拟鼠标",
  [-6]: "鼠标中键",
  [-7]: "滚轮向上",
  [-8]: "滚轮向下",
  [-9]: "游戏菜单",
  [-10]: "滚轮手势",
  [-11]: "切游玩层",
  [-12]: "切菜单层",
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
  ctrl: {
    width?: number;
    height?: number;
    widthFraction?: number;
    heightFraction?: number;
    widthRelativeToHeight?: boolean;
    heightRelativeToHeight?: boolean;
    dynamicX?: string;
    dynamicY?: string;
  },
  screenW: number,
  screenH: number
): { x: number; y: number; w: number; h: number } {
  const resolveSize = (dp: number | undefined, frac: number | undefined, relToH?: boolean) => {
    const ref = relToH ? screenH : screenW;
    if (ref > 0 && frac != null && frac > 0 && frac <= 1) {
      return Math.max(1, ref * frac);
    }
    return dp ?? 50;
  };
  const w = resolveSize(ctrl.width, ctrl.widthFraction, ctrl.widthRelativeToHeight);
  const h = resolveSize(ctrl.height, ctrl.heightFraction, ctrl.heightRelativeToHeight);
  const vars: Record<string, number> = {
    margin: 2,
    width: w,
    height: h,
    screen_width: screenW,
    screen_height: screenH,
    right: screenW - w,
    bottom: screenH - h,
    preferred_scale: 100,
    dpi: 1,
  };
  const x = evalDynamicExpr(ctrl.dynamicX, vars, 0);
  const y = evalDynamicExpr(ctrl.dynamicY, vars, 0);
  return { x, y, w, h };
}

export interface ResolvedControlStyle {
  bgColor?: number;
  strokeColor?: number;
  strokeWidth: number;
  textColor?: number;
  corners: [number, number, number, number];
}

/** 合并旧字段与导入的 appearance / darkAppearance / styles（对齐 ControlData.appearanceToLegacy） */
export function resolveControlStyle(
  ctrl: RawControlButton,
  styles?: RawLayoutJson["styles"]
): ResolvedControlStyle {
  const shared = ctrl.styleId && styles ? styles[ctrl.styleId] : undefined;
  const sharedNormal =
    shared && "normal" in shared ? shared.normal : (shared as { fill?: number; outline?: number; strokeDp?: number; cornerPercent?: number[]; textColor?: number } | undefined);
  const app = ctrl.appearance?.normal ?? ctrl.darkAppearance?.normal ?? sharedNormal;

  const baseCorner = ctrl.cornerRadius ?? 0;
  const rawCorners = app?.cornerPercent;
  const corners: [number, number, number, number] =
    rawCorners && rawCorners.length === 4
      ? [rawCorners[0] ?? 0, rawCorners[1] ?? 0, rawCorners[2] ?? 0, rawCorners[3] ?? 0]
      : [
          ctrl.cornerRadiusTL ?? baseCorner,
          ctrl.cornerRadiusTR ?? baseCorner,
          ctrl.cornerRadiusBR ?? baseCorner,
          ctrl.cornerRadiusBL ?? baseCorner,
        ];

  return {
    bgColor: app?.fill ?? ctrl.bgColor,
    strokeColor: app?.outline ?? ctrl.strokeColor,
    strokeWidth: app?.strokeDp ?? ctrl.strokeWidth ?? 1,
    textColor: app?.textColor ?? ctrl.textColor,
    corners,
  };
}

export function cornerRadiusPx(
  corners: [number, number, number, number],
  w: number,
  h: number,
  pxScale = 1
): string {
  const half = (Math.min(w, h) / 2) * pxScale;
  return corners.map((pct) => `${Math.max(0, (pct / 100) * half).toFixed(2)}px`).join(" ");
}
