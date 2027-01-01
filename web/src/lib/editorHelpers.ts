import type { RawControlButton, RawDrawer, RawJoystick, RawLayoutJson } from "./types";

export function argbToHexAndAlpha(color: number | undefined, fallbackHex = "#121620", fallbackAlpha = 0.65): {
  hex: string;
  alpha: number;
} {
  if (typeof color !== "number" || !Number.isFinite(color)) {
    return { hex: fallbackHex, alpha: fallbackAlpha };
  }
  const u = color >>> 0;
  const a = ((u >>> 24) & 0xff) / 255;
  const r = (u >>> 16) & 0xff;
  const g = (u >>> 8) & 0xff;
  const b = u & 0xff;
  const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  return { hex, alpha: Math.round(a * 100) / 100 };
}

export function hexAndAlphaToArgb(hex: string, alpha: number): number {
  const clean = hex.replace("#", "").padEnd(6, "0").slice(0, 6);
  const r = parseInt(clean.slice(0, 2), 16) & 0xff;
  const g = parseInt(clean.slice(2, 4), 16) & 0xff;
  const b = parseInt(clean.slice(4, 6), 16) & 0xff;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255) & 0xff;
  // Java 有符号 32 位 int
  return ((a << 24) | (r << 16) | (g << 8) | b) | 0;
}

/** 根据拖拽后的坐标自动生成自适应锚点公式（靠左/右、靠上/下） */
export function smartAnchorFormulas(
  x: number,
  y: number,
  w: number,
  h: number,
  screenW: number,
  screenH: number
): { dynamicX: string; dynamicY: string } {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const round = (n: number) => Math.round(n * 10) / 10;

  let dynamicX: string;
  if (cx < screenW * 0.45) {
    dynamicX = `${round(Math.max(0, x))}`;
  } else if (cx > screenW * 0.55) {
    const rightOffset = Math.max(0, screenW - w - x);
    dynamicX = rightOffset === 0 ? "${right}" : `\${right} - ${round(rightOffset)}`;
  } else {
    const delta = round(cx - screenW / 2);
    dynamicX =
      delta === 0
        ? `\${screen_width} / 2 - \${width} / 2`
        : `\${screen_width} / 2 - \${width} / 2 ${delta > 0 ? "+" : "-"} ${Math.abs(delta)}`;
  }

  let dynamicY: string;
  if (cy < screenH * 0.45) {
    dynamicY = `${round(Math.max(0, y))}`;
  } else if (cy > screenH * 0.55) {
    const bottomOffset = Math.max(0, screenH - h - y);
    dynamicY = bottomOffset === 0 ? "${bottom}" : `\${bottom} - ${round(bottomOffset)}`;
  } else {
    const delta = round(cy - screenH / 2);
    dynamicY =
      delta === 0
        ? `\${screen_height} / 2 - \${height} / 2`
        : `\${screen_height} / 2 - \${height} / 2 ${delta > 0 ? "+" : "-"} ${Math.abs(delta)}`;
  }

  return { dynamicX, dynamicY };
}

/** 双向同步旧字段与 appearance.normal，同时保留未知字段 */
export function syncAppearanceFields(ctrl: RawControlButton): RawControlButton {
  const next: RawControlButton = { ...ctrl };
  if (next.appearance?.normal) {
    const cr = next.cornerRadius ?? 0;
    next.appearance = {
      ...next.appearance,
      normal: {
        ...next.appearance.normal,
        fill: next.bgColor,
        outline: next.strokeColor,
        strokeDp: next.strokeWidth,
        cornerPercent: [cr, cr, cr, cr],
      },
    };
  }
  return next;
}

/** 浏览器 KeyboardEvent.code → GLFW keycode */
export function domEventToGlfwKeycode(e: KeyboardEvent): number | null {
  const code = e.code;
  if (code.startsWith("Key") && code.length === 4) {
    return code.charCodeAt(3); // A-Z => 65-90
  }
  if (code.startsWith("Digit") && code.length === 6) {
    return code.charCodeAt(5); // 0-9 => 48-57
  }
  if (code.startsWith("F")) {
    const n = Number(code.slice(1));
    if (n >= 1 && n <= 12) return 289 + n; // F1=290..F12=301
  }
  const map: Record<string, number> = {
    Space: 32,
    Escape: 256,
    Enter: 257,
    Tab: 258,
    Backspace: 259,
    ShiftLeft: 340,
    ControlLeft: 341,
    AltLeft: 342,
    ShiftRight: 344,
    ControlRight: 345,
    AltRight: 346,
    ArrowRight: 262,
    ArrowLeft: 263,
    ArrowDown: 264,
    ArrowUp: 265,
  };
  return map[code] ?? null;
}

export const SPECIAL_KEYS: { label: string; code: number }[] = [
  { label: "键盘", code: -1 },
  { label: "显隐", code: -2 },
  { label: "左键", code: -3 },
  { label: "右键", code: -4 },
  { label: "鼠标", code: -5 },
  { label: "中键", code: -6 },
  { label: "滚轮上", code: -7 },
  { label: "滚轮下", code: -8 },
  { label: "菜单", code: -9 },
  { label: "滚轮手势", code: -10 },
  { label: "游玩层", code: -11 },
  { label: "菜单层", code: -12 },
];

export function createDefaultDrawer(idx: number): RawDrawer {
  return {
    orientation: "DOWN",
    properties: {
      name: `抽屉${idx + 1}`,
      width: 52,
      height: 52,
      dynamicX: "${screen_width} / 2 - ${width} / 2",
      dynamicY: "24",
      bgColor: 0x66b45309 | 0,
      strokeColor: 0xaaf59e0b | 0,
      strokeWidth: 1.2,
      cornerRadius: 30,
      opacity: 1,
      displayInGame: true,
      displayInMenu: false,
    },
    buttonProperties: [
      {
        ...createDefaultButton(0),
        name: "F3",
        keycodes: [292, 0, 0, 0],
      },
      {
        ...createDefaultButton(1),
        name: "F5",
        keycodes: [294, 0, 0, 0],
      },
    ],
  };
}

export function createDefaultButton(idx: number): RawControlButton {
  return {
    name: `按键${idx + 1}`,
    width: 52,
    height: 52,
    dynamicX: "${screen_width} / 2 - ${width} / 2",
    dynamicY: "${screen_height} / 2 - ${height} / 2",
    bgColor: 0x66121620 | 0,
    strokeColor: 0x66ffffff | 0,
    strokeWidth: 1.2,
    cornerRadius: 34,
    opacity: 1,
    displayInGame: true,
    displayInMenu: false,
    keycodes: [32, 0, 0, 0],
    isToggle: false,
    isSwipeable: false,
    passThruEnabled: false,
  };
}

export function createDefaultJoystick(): RawJoystick {
  return {
    name: "摇杆",
    width: 112,
    height: 112,
    dynamicX: "24",
    dynamicY: "${bottom} - 24",
    bgColor: 0x33ffffff | 0,
    strokeColor: 0x66ffffff | 0,
    strokeWidth: 1.5,
    opacity: 1,
    displayInGame: true,
    displayInMenu: false,
  };
}

export function createBlankLayout(): RawLayoutJson {
  return {
    version: 8,
    scaledAt: 100,
    hideTouchControlsWithExternalInput: true,
    mControlDataList: [
      { ...createDefaultButton(0), name: "跳跃", keycodes: [32, 0, 0, 0], dynamicX: "${right} - 36", dynamicY: "${bottom} - 36" },
      { ...createDefaultButton(1), name: "潜行", keycodes: [340, 0, 0, 0], isToggle: true, dynamicX: "${right} - 104", dynamicY: "${bottom} - 36" },
    ],
    mDrawerDataList: [],
    mJoystickDataList: [],
  };
}

/** 校验导入的 JSON 是否为有效的 QookiX / Pojav 按键布局文件 */
export function validateLayoutJson(
  raw: unknown
): { ok: true; layout: RawLayoutJson } | { ok: false; reason: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, reason: "不是有效的布局文件（根节点必须是 JSON 对象）" };
  }
  const obj = raw as Record<string, unknown>;
  const hasBtnKey = "mControlDataList" in obj;
  const hasDrwKey = "mDrawerDataList" in obj;
  const hasJoyKey = "mJoystickDataList" in obj;

  if (!hasBtnKey && !hasDrwKey && !hasJoyKey) {
    return { ok: false, reason: "不是有效的布局文件（缺少按键/抽屉/摇杆字段）" };
  }
  if (hasBtnKey && !Array.isArray(obj.mControlDataList)) {
    return { ok: false, reason: "mControlDataList 字段格式错误" };
  }
  if (hasDrwKey && !Array.isArray(obj.mDrawerDataList)) {
    return { ok: false, reason: "mDrawerDataList 字段格式错误" };
  }
  if (hasJoyKey && !Array.isArray(obj.mJoystickDataList)) {
    return { ok: false, reason: "mJoystickDataList 字段格式错误" };
  }

  const btns = (obj.mControlDataList as unknown[] | undefined) ?? [];
  const drws = (obj.mDrawerDataList as unknown[] | undefined) ?? [];
  const joys = (obj.mJoystickDataList as unknown[] | undefined) ?? [];
  if (btns.length === 0 && drws.length === 0 && joys.length === 0) {
    return { ok: false, reason: "布局文件中没有任何按键、抽屉或摇杆" };
  }

  return { ok: true, layout: obj as RawLayoutJson };
}
