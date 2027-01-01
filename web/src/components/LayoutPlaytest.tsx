import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, RotateCcw } from "lucide-react";
import {
  ASPECT_PRESETS,
  argbToCss,
  computeControlRect,
  cornerRadiusPx,
  formatKeycodes,
  isVisibleInScene,
  resolveControlStyle,
} from "../lib/layoutEngine";
import type { RawControlButton, RawLayoutJson, SceneMode } from "../lib/types";

interface LayoutPlaytestProps {
  layout: RawLayoutJson;
  title: string;
  onExit: () => void;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Block {
  x: number;
  y: number;
  z: number;
  color: number;
}

const HOTBAR_COLORS = [
  { name: "草方块", top: "#68a852", side: "#7a5b3e" },
  { name: "石砖", top: "#9aa0a6", side: "#7d8389" },
  { name: "原木", top: "#8c6239", side: "#5c3d22" },
  { name: "橡木板", top: "#c79e63", side: "#a98149" },
  { name: "红砖", top: "#b85c4b", side: "#994536" },
  { name: "砂岩", top: "#dfd09e", side: "#ccb982" },
  { name: "玻璃", top: "#a9d6e5", side: "#86bcd0" },
  { name: "饼干金", top: "#e09f3e", side: "#b45309" },
  { name: "深石", top: "#383e42", side: "#262b2e" },
];

function createDemoBlocks(): Block[] {
  const blocks: Block[] = [];
  const add = (x: number, y: number, z: number, color: number) =>
    blocks.push({ x, y, z, color });

  // 少量示范方块放在远处地面，不遮挡天空中的 QookiX 图标
  for (let x = -2; x <= 2; x++) {
    add(x, 0, -5, 3);
  }
  add(-3, 0, -5, 4);
  add(3, 0, -5, 4);
  add(0, 1, -5, 7);
  add(-2, 0, -4, 6);
  add(2, 0, -4, 6);

  return blocks;
}

export function LayoutPlaytest({ layout, title, onExit }: LayoutPlaytestProps) {
  const [scene, setScene] = useState<SceneMode>("game");
  const [presetId, setPresetId] = useState("20:9");
  const [pressedKeys, setPressedKeys] = useState<Set<number>>(new Set());
  const [toggledBtns, setToggledBtns] = useState<Set<string>>(new Set());
  const [openDrawers, setOpenDrawers] = useState<Set<number>>(new Set());
  const [hotbarIdx, setHotbarIdx] = useState(7); // 默认饼干金
  const [events, setEvents] = useState<string[]>([]);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMsgs, setChatMsgs] = useState<string[]>([]);
  const [tabOpen, setTabOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const [debugInfo, setDebugInfo] = useState({ fps: 60, x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  const [cameraMode, setCameraMode] = useState<0 | 1>(0); // 0=第一人称, 1=第三人称
  const [controlsHidden, setControlsHidden] = useState(false);
  const [virtualMouse, setVirtualMouse] = useState(false);

  const preset = ASPECT_PRESETS.find((p) => p.id === presetId) ?? ASPECT_PRESETS[0];
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const [renderedW, setRenderedW] = useState(880);
  const pxScale = renderedW / preset.width;

  const playerRef = useRef({
    x: 0,
    y: 0,
    z: 3.5,
    vy: 0,
    yaw: 0,
    pitch: 0.04,
    onGround: true,
    sneaking: false,
  });
  const blocksRef = useRef<Block[]>(createDemoBlocks());
  const logoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<number>>(new Set());
  const joyVecRef = useRef({ x: 0, y: 0 });
  const lookDragRef = useRef<{ lastX: number; lastY: number } | null>(null);
  const joyDragRef = useRef<{ cx: number; cy: number; maxR: number } | null>(null);
  const hotbarRef = useRef(hotbarIdx);
  hotbarRef.current = hotbarIdx;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;

  const pushEvent = (msg: string) => {
    setEvents((prev) => [msg, ...prev.slice(0, 3)]);
  };

  useEffect(() => {
    const img = new Image();
    img.src = "/qookix-icon.png";
    img.onload = () => {
      const off = document.createElement("canvas");
      off.width = 640;
      off.height = 180;
      const octx = off.getContext("2d");
      if (!octx) return;
      const iconSize = 148;
      const fontSize = 112;
      const gap = 30;
      octx.font = `800 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const label = "QookiX";
      const textW = octx.measureText(label).width;
      const totalW = iconSize + gap + textW;
      const startX = (off.width - totalW) / 2;
      const centerY = off.height / 2;
      octx.imageSmoothingEnabled = false;
      octx.drawImage(img, startX, centerY - iconSize / 2, iconSize, iconSize);
      octx.imageSmoothingEnabled = true;
      octx.textBaseline = "middle";
      octx.textAlign = "left";
      octx.lineWidth = 12;
      octx.lineJoin = "round";
      octx.strokeStyle = "rgba(31, 36, 33, 0.38)";
      octx.strokeText(label, startX + iconSize + gap, centerY + 3);
      octx.fillStyle = "#ffffff";
      octx.fillText(label, startX + iconSize + gap, centerY + 3);
      logoCanvasRef.current = off;
    };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => el.clientWidth > 0 && setRenderedW(el.clientWidth);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (chatOpen) setTimeout(() => chatInputRef.current?.focus(), 30);
  }, [chatOpen]);

  const getLookTarget = (): { hit: Block; place: Vec3 } | null => {
    const p = playerRef.current;
    const eyeY = p.y + (p.sneaking ? 1.25 : 1.62);
    const dx = -Math.sin(p.yaw) * Math.cos(p.pitch);
    const dy = Math.sin(p.pitch);
    const dz = -Math.cos(p.yaw) * Math.cos(p.pitch);

    const map = new Map<string, Block>();
    for (const b of blocksRef.current) map.set(`${b.x},${b.y},${b.z}`, b);

    let prevCell: Vec3 = { x: Math.round(p.x), y: Math.round(eyeY), z: Math.round(p.z) };
    for (let t = 0.5; t <= 9.0; t += 0.14) {
      const rx = p.x + dx * t;
      const ry = eyeY + dy * t;
      const rz = p.z + dz * t;
      const cx = Math.round(rx);
      const cy = Math.round(ry);
      const cz = Math.round(rz);
      const hit = map.get(`${cx},${cy},${cz}`);
      if (hit) return { hit, place: prevCell };
      if (cy === -1) {
        return { hit: { x: cx, y: -1, z: cz, color: 0 }, place: { x: cx, y: 0, z: cz } };
      }
      prevCell = { x: cx, y: cy, z: cz };
    }
    return null;
  };

  const triggerCodes = (codes: number[] | undefined, down: boolean) => {
    if (!codes) return;
    for (const code of codes) {
      if (!code) continue;
      if (down) {
        if (code === -1) {
          setChatOpen((v) => !v);
          pushEvent("打开键盘 / 聊天框");
          continue;
        }
        if (code === -2) {
          setControlsHidden((v) => !v);
          pushEvent("切换显隐控件");
          continue;
        }
        if (code === -3) {
          const t = getLookTarget();
          if (t && t.hit.y >= 0) {
            blocksRef.current = blocksRef.current.filter(
              (b) => !(b.x === t.hit.x && b.y === t.hit.y && b.z === t.hit.z)
            );
            pushEvent("左键：破坏方块");
          } else {
            pushEvent("左键");
          }
          continue;
        }
        if (code === -4) {
          const t = getLookTarget();
          if (t && t.place.y >= 0 && t.place.y <= 10) {
            const p = playerRef.current;
            const pHW = 0.28;
            const pH = p.sneaking ? 1.5 : 1.8;
            const feetY = p.y - 0.5;
            const insidePlayer =
              p.x + pHW > t.place.x - 0.5 &&
              p.x - pHW < t.place.x + 0.5 &&
              p.z + pHW > t.place.z - 0.5 &&
              p.z - pHW < t.place.z + 0.5 &&
              feetY + pH > t.place.y - 0.5 &&
              feetY < t.place.y + 0.5;
            const exists = blocksRef.current.some(
              (b) => b.x === t.place.x && b.y === t.place.y && b.z === t.place.z
            );
            if (!exists && !insidePlayer) {
              blocksRef.current.push({
                x: t.place.x,
                y: t.place.y,
                z: t.place.z,
                color: hotbarRef.current,
              });
              pushEvent(`右键：放置 ${HOTBAR_COLORS[hotbarRef.current].name}`);
            }
          }
          continue;
        }
        if (code === -5) {
          setVirtualMouse((v) => !v);
          pushEvent("切换虚拟鼠标");
          continue;
        }
        if (code === -6) {
          const t = getLookTarget();
          if (t && t.hit.y >= 0) {
            setHotbarIdx(t.hit.color);
            pushEvent(`中键拾取：${HOTBAR_COLORS[t.hit.color].name}`);
          } else {
            pushEvent("鼠标中键");
          }
          continue;
        }
        if (code === -7) {
          setHotbarIdx((i) => (i + 8) % 9);
          pushEvent("滚轮向上");
          continue;
        }
        if (code === -8) {
          setHotbarIdx((i) => (i + 1) % 9);
          pushEvent("滚轮向下");
          continue;
        }
        if (code === -11) {
          setScene("game");
          setMenuOpen(false);
          pushEvent("切到游玩层");
          continue;
        }
        if (code === -12) {
          setScene("menu");
          setMenuOpen(true);
          pushEvent("切到菜单层");
          continue;
        }
        if (code === -9 || code === 256) {
          if (chatOpen) {
            setChatOpen(false);
            continue;
          }
          setMenuOpen((m) => {
            const next = !m;
            setScene(next ? "menu" : "game");
            return next;
          });
          pushEvent("ESC / 菜单");
          continue;
        }
        if (code === 84) {
          // T: 聊天
          setChatOpen(true);
          pushEvent("T：打开聊天");
          continue;
        }
        if (code === 258) {
          // Tab: 玩家列表
          setTabOpen(true);
          pushEvent("Tab：玩家列表");
          continue;
        }
        if (code === 292) {
          // F3: 调试 HUD
          setDebugOpen((v) => !v);
          pushEvent("F3：切换调试信息");
          continue;
        }
        if (code === 294) {
          // F5: 视角切换
          setCameraMode((m) => (m === 0 ? 1 : 0));
          pushEvent("F5：切换视角");
          continue;
        }
        if (code === 69) {
          setMenuOpen((m) => {
            const next = !m;
            setScene(next ? "menu" : "game");
            return next;
          });
          pushEvent("E：打开背包");
          continue;
        }
        if (code === 81) {
          pushEvent(`Q：丢弃 ${HOTBAR_COLORS[hotbarRef.current].name}`);
          continue;
        }
        if (code === 70) {
          pushEvent("F：切换副手");
          continue;
        }
        if (code >= 49 && code <= 57) {
          setHotbarIdx(code - 49);
          pushEvent(`快捷栏 ${code - 48}`);
          continue;
        }
        if (code === 32 && playerRef.current.onGround) {
          playerRef.current.vy = 6.2;
          playerRef.current.onGround = false;
        }
        if (code === 340) playerRef.current.sneaking = true;
        keysRef.current.add(code);
        setPressedKeys(new Set(keysRef.current));
      } else {
        if (code === 258) setTabOpen(false);
        if (code === 340) playerRef.current.sneaking = false;
        keysRef.current.delete(code);
        setPressedKeys(new Set(keysRef.current));
      }
    }
  };

  const handleButtonDown = (id: string, b: RawControlButton) => {
    if (b.isToggle) {
      setToggledBtns((prev) => {
        const next = new Set(prev);
        const nowOn = !next.has(id);
        if (nowOn) next.add(id);
        else next.delete(id);
        triggerCodes(b.keycodes, nowOn);
        return next;
      });
    } else {
      triggerCodes(b.keycodes, true);
    }
  };

  const handleButtonUp = (b: RawControlButton) => {
    if (!b.isToggle) triggerCodes(b.keycodes, false);
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = chatInput.trim();
    if (txt) {
      setChatMsgs((prev) => [...prev.slice(-4), `<玩家> ${txt}`]);
      pushEvent(`发送：${txt}`);
    }
    setChatInput("");
    setChatOpen(false);
  };

  // 3D 渲染循环（正确俯仰符号 + 近平面裁剪 + 逐面深度排序）
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let frameCount = 0;
    let fpsTimer = performance.now();

    const getCamPos = (p: typeof playerRef.current) => {
      const eyeY = p.y + (p.sneaking ? 1.25 : 1.62);
      if (cameraModeRef.current === 0) return { x: p.x, y: eyeY, z: p.z };
      const dist = 3.6;
      return {
        x: p.x + Math.sin(p.yaw) * dist,
        y: eyeY + 0.9,
        z: p.z + Math.cos(p.yaw) * dist,
      };
    };

    const toCamera = (wx: number, wy: number, wz: number, p: typeof playerRef.current, cpPos: Vec3): Vec3 => {
      const x = wx - cpPos.x;
      const y = wy - cpPos.y;
      const z = wz - cpPos.z;
      const cy = Math.cos(p.yaw);
      const sy = Math.sin(p.yaw);
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const cp = Math.cos(p.pitch);
      const sp = Math.sin(p.pitch);
      const y2 = y * cp + z1 * sp;
      const z2 = -y * sp + z1 * cp;
      return { x: x1, y: y2, z: z2 };
    };

    const projectCam = (c: Vec3, cw: number, ch: number): [number, number] | null => {
      if (c.z > -0.03) return null;
      const fov = ch * 0.9;
      const scale = fov / -c.z;
      return [cw / 2 + c.x * scale, ch / 2 - c.y * scale];
    };

    // Sutherland-Hodgman 近平面裁剪：避免靠近方块时单个顶点越过裁剪面导致整面消失/透视
    const clipPolygonToNear = (verts: Vec3[], near = -0.04): Vec3[] => {
      const out: Vec3[] = [];
      for (let i = 0; i < verts.length; i++) {
        const curr = verts[i];
        const next = verts[(i + 1) % verts.length];
        const currIn = curr.z <= near;
        const nextIn = next.z <= near;
        if (currIn) out.push(curr);
        if (currIn !== nextIn) {
          const t = (near - curr.z) / (next.z - curr.z);
          out.push({
            x: curr.x + (next.x - curr.x) * t,
            y: curr.y + (next.y - curr.y) * t,
            z: near,
          });
        }
      }
      return out;
    };

    const drawClippedLine = (
      ctx: CanvasRenderingContext2D,
      aW: Vec3,
      bW: Vec3,
      p: typeof playerRef.current,
      cpPos: Vec3,
      cw: number,
      ch: number
    ) => {
      const near = -0.3;
      let a = toCamera(aW.x, aW.y, aW.z, p, cpPos);
      let b = toCamera(bW.x, bW.y, bW.z, p, cpPos);
      if (a.z >= near && b.z >= near) return;
      if (a.z >= near) {
        const t = (near - a.z) / (b.z - a.z);
        a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: near };
      } else if (b.z >= near) {
        const t = (near - b.z) / (a.z - b.z);
        b = { x: b.x + (a.x - b.x) * t, y: b.y + (a.y - b.y) * t, z: near };
      }
      const pa = projectCam(a, cw, ch);
      const pb = projectCam(b, cw, ch);
      if (!pa || !pb) return;
      ctx.beginPath();
      ctx.moveTo(pa[0], pa[1]);
      ctx.lineTo(pb[0], pb[1]);
      ctx.stroke();
    };

    const drawQuad = (
      ctx: CanvasRenderingContext2D,
      pts: [number, number][],
      fill: string,
      stroke?: string
    ) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.lineJoin = "round";
        ctx.stroke();
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      frameCount++;

      const p = playerRef.current;
      let forward = 0;
      let strafe = 0;
      if (keysRef.current.has(87)) forward += 1;
      if (keysRef.current.has(83)) forward -= 1;
      if (keysRef.current.has(68)) strafe += 1;
      if (keysRef.current.has(65)) strafe -= 1;
      forward -= joyVecRef.current.y;
      strafe += joyVecRef.current.x;

      const speed = p.sneaking ? 2.4 : 5.0;
      const len = Math.hypot(forward, strafe);
      const pHW = 0.28;
      const pH = p.sneaking ? 1.5 : 1.8;
      const eps = 1e-4;
      const overlaps = (px: number, feetY: number, pz: number, b: Block) =>
        px + pHW > b.x - 0.5 + eps &&
        px - pHW < b.x + 0.5 - eps &&
        pz + pHW > b.z - 0.5 + eps &&
        pz - pHW < b.z + 0.5 - eps &&
        feetY + pH > b.y - 0.5 + eps &&
        feetY < b.y + 0.5 - eps;

      if (len > 0.05) {
        const nf = forward / Math.max(1, len);
        const ns = strafe / Math.max(1, len);
        const moveX = (-Math.sin(p.yaw) * nf + Math.cos(p.yaw) * ns) * speed * dt;
        const moveZ = (-Math.cos(p.yaw) * nf - Math.sin(p.yaw) * ns) * speed * dt;
        const feetY = p.y - 0.5;

        // X 轴碰撞
        let nextX = p.x + moveX;
        for (const b of blocksRef.current) {
          if (overlaps(nextX, feetY, p.z, b)) {
            if (moveX > 0) nextX = Math.min(nextX, b.x - 0.5 - pHW);
            else if (moveX < 0) nextX = Math.max(nextX, b.x + 0.5 + pHW);
          }
        }
        p.x = nextX;

        // Z 轴碰撞
        let nextZ = p.z + moveZ;
        for (const b of blocksRef.current) {
          if (overlaps(p.x, feetY, nextZ, b)) {
            if (moveZ > 0) nextZ = Math.min(nextZ, b.z - 0.5 - pHW);
            else if (moveZ < 0) nextZ = Math.max(nextZ, b.z + 0.5 + pHW);
          }
        }
        p.z = nextZ;
      }

      // Y 轴重力与方块顶/底碰撞（地面在 y = -0.5，对应 p.y = 0）
      p.vy -= 18 * dt;
      let nextFeetY = p.y - 0.5 + p.vy * dt;
      let grounded = false;
      for (const b of blocksRef.current) {
        if (overlaps(p.x, nextFeetY, p.z, b)) {
          if (p.vy <= 0) {
            nextFeetY = Math.max(nextFeetY, b.y + 0.5);
            p.vy = 0;
            grounded = true;
          } else {
            nextFeetY = Math.min(nextFeetY, b.y - 0.5 - pH);
            p.vy = 0;
          }
        }
      }
      if (nextFeetY <= -0.5) {
        nextFeetY = -0.5;
        p.vy = 0;
        grounded = true;
      }
      p.y = nextFeetY + 0.5;
      p.onGround = grounded;

      if (now - fpsTimer >= 400) {
        setDebugInfo({
          fps: Math.round((frameCount * 1000) / (now - fpsTimer)),
          x: Math.round(p.x * 10) / 10,
          y: Math.round(p.y * 10) / 10,
          z: Math.round(p.z * 10) / 10,
          yaw: Math.round((p.yaw * 180) / Math.PI),
          pitch: Math.round((p.pitch * 180) / Math.PI),
        });
        frameCount = 0;
        fpsTimer = now;
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const cw = canvas.width;
        const ch = canvas.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const fov = ch * 0.9;
          const horizonY = Math.max(0, Math.min(ch, ch / 2 + Math.tan(p.pitch) * fov));
          const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizonY));
          sky.addColorStop(0, "#4a86c8");
          sky.addColorStop(1, "#c7e2f7");
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, cw, horizonY);

          const ground = ctx.createLinearGradient(0, horizonY, 0, ch);
          ground.addColorStop(0, "#75a35f");
          ground.addColorStop(1, "#4b703b");
          ctx.fillStyle = ground;
          ctx.fillRect(0, horizonY, cw, ch - horizonY);

          const cpPos = getCamPos(p);
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, horizonY, cw, ch - horizonY);
          ctx.clip();
          ctx.strokeStyle = "rgba(28, 52, 22, 0.25)";
          ctx.lineWidth = 1;
          for (let g = -14.5; g <= 14.5; g += 1) {
            drawClippedLine(ctx, { x: g, y: -0.5, z: -14.5 }, { x: g, y: -0.5, z: 14.5 }, p, cpPos, cw, ch);
            drawClippedLine(ctx, { x: -14.5, y: -0.5, z: g }, { x: 14.5, y: -0.5, z: g }, p, cpPos, cw, ch);
          }
          ctx.restore();

          // 固定在出生点正前方 3D 平面 (z = -11) 的 QookiX 海报，按 48 条透视切片双侧重叠渲染，正反看均无缝隙
          const logoOff = logoCanvasRef.current;
          if (logoOff) {
            const halfW = 5.4;
            const halfH = halfW * (logoOff.height / logoOff.width);
            const cy = 4.2;
            const cz = -11;
            const strips = 48;
            const cL = toCamera(-halfW, cy, cz, p, cpPos);
            const cR = toCamera(halfW, cy, cz, p, cpPos);
            const near = -0.35;

            if (cL.z < near || cR.z < near) {
              const fovP = ch * 0.9;
              for (let i = 0; i < strips; i++) {
                const u0 = i / strips;
                const u1 = (i + 1) / strips;
                const wx0 = -halfW + u0 * (halfW * 2);
                const wx1 = -halfW + u1 * (halfW * 2);
                const t0 = toCamera(wx0, cy + halfH, cz, p, cpPos);
                const b0 = toCamera(wx0, cy - halfH, cz, p, cpPos);
                const t1 = toCamera(wx1, cy + halfH, cz, p, cpPos);
                const b1 = toCamera(wx1, cy - halfH, cz, p, cpPos);
                if (t0.z >= near || t1.z >= near || b0.z >= near || b1.z >= near) continue;

                const st0 = [cw / 2 + (t0.x * fovP) / -t0.z, ch / 2 - (t0.y * fovP) / -t0.z];
                const sb0 = [cw / 2 + (b0.x * fovP) / -b0.z, ch / 2 - (b0.y * fovP) / -b0.z];
                const st1 = [cw / 2 + (t1.x * fovP) / -t1.z, ch / 2 - (t1.y * fovP) / -t1.z];

                const sx = u0 * logoOff.width;
                const sw = (u1 - u0) * logoOff.width;
                const pad = 1.0;
                const drawX = Math.max(0, sx - pad);
                const drawW = Math.min(logoOff.width - drawX, sx + sw + pad - drawX);
                const dx = st1[0] - st0[0];
                const dy = st1[1] - st0[1];
                const vx = sb0[0] - st0[0];
                const vy = sb0[1] - st0[1];
                if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) continue;

                ctx.save();
                ctx.transform(
                  dx / sw,
                  dy / sw,
                  vx / logoOff.height,
                  vy / logoOff.height,
                  st0[0] - (dx / sw) * sx,
                  st0[1] - (dy / sw) * sx
                );
                ctx.drawImage(logoOff, drawX, 0, drawW, logoOff.height, drawX, 0, drawW, logoOff.height);
                ctx.restore();
              }
            }
          }

          const target = getLookTarget()?.hit;
          const cubeList: {
            dist2: number;
            faces: { depth: number; pts: [number, number][]; fill: string; stroke: string }[];
          }[] = [];

          const pushCube = (bx: number, by: number, bz: number, hw: number, hh: number, top: string, side: string, stroke: string) => {
            const camPts = [
              toCamera(bx - hw, by - hh, bz - hw, p, cpPos),
              toCamera(bx + hw, by - hh, bz - hw, p, cpPos),
              toCamera(bx + hw, by + hh, bz - hw, p, cpPos),
              toCamera(bx - hw, by + hh, bz - hw, p, cpPos),
              toCamera(bx - hw, by - hh, bz + hw, p, cpPos),
              toCamera(bx + hw, by - hh, bz + hw, p, cpPos),
              toCamera(bx + hw, by + hh, bz + hw, p, cpPos),
              toCamera(bx - hw, by + hh, bz + hw, p, cpPos),
            ];
            const candidates: [boolean, number, number, number, number, string][] = [
              [cpPos.y > by + hh, 3, 2, 6, 7, top],
              [cpPos.y < by - hh, 0, 1, 5, 4, side],
              [cpPos.z > bz + hw, 4, 5, 6, 7, side],
              [cpPos.z < bz - hw, 1, 0, 3, 2, side],
              [cpPos.x < bx - hw, 0, 4, 7, 3, side],
              [cpPos.x > bx + hw, 5, 1, 2, 6, side],
            ];
            const faces: { depth: number; pts: [number, number][]; fill: string; stroke: string }[] = [];
            for (const [visible, i0, i1, i2, i3, col] of candidates) {
              if (!visible) continue;
              const clipped = clipPolygonToNear(
                [camPts[i0], camPts[i1], camPts[i2], camPts[i3]],
                -0.04
              );
              if (clipped.length < 3) continue;
              const pts: [number, number][] = [];
              let zSum = 0;
              for (const v of clipped) {
                const pv = projectCam(v, cw, ch);
                if (!pv) continue;
                pts.push(pv);
                zSum += v.z;
              }
              if (pts.length < 3) continue;
              faces.push({ depth: zSum / pts.length, pts, fill: col, stroke });
            }
            if (faces.length === 0) return;
            faces.sort((a, b) => a.depth - b.depth);
            const dx = bx - cpPos.x;
            const dy = by - cpPos.y;
            const dz = bz - cpPos.z;
            cubeList.push({ dist2: dx * dx + dy * dy + dz * dz, faces });
          };

          for (const blk of blocksRef.current) {
            const pal = HOTBAR_COLORS[blk.color] ?? HOTBAR_COLORS[0];
            const isTarget =
              target && target.x === blk.x && target.y === blk.y && target.z === blk.z;
            pushCube(blk.x, blk.y, blk.z, 0.5, 0.5, pal.top, pal.side, isTarget ? "#111" : "rgba(0,0,0,0.22)");
          }

          // 第三人称时渲染简易小人
          if (cameraModeRef.current === 1) {
            const hOff = p.sneaking ? -0.25 : 0;
            pushCube(p.x, p.y + 0.5 + hOff, p.z, 0.28, 0.5, "#3b82f6", "#2563eb", "rgba(0,0,0,0.35)");
            pushCube(p.x, p.y + 1.28 + hOff, p.z, 0.24, 0.24, "#f0c8a0", "#e2b487", "rgba(0,0,0,0.35)");
          }

          cubeList.sort((a, b) => b.dist2 - a.dist2);
          for (const c of cubeList) {
            for (const f of c.faces) {
              drawQuad(ctx, f.pts, f.fill, f.stroke);
            }
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const resetWorld = () => {
    playerRef.current = { x: 0, y: 0, z: 3.5, vy: 0, yaw: 0, pitch: 0.04, onGround: true, sneaking: false };
    blocksRef.current = createDemoBlocks();
    setScene("game");
    setMenuOpen(false);
    setChatOpen(false);
    setTabOpen(false);
    setControlsHidden(false);
    setToggledBtns(new Set());
    setOpenDrawers(new Set());
    pushEvent("已重置试玩房间");
  };

  return (
    <section className="rounded-xl border border-[#DDE1DA] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDE1DA] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDE1DA] px-2.5 py-1.5 text-xs text-[#1F2421] hover:bg-[#F5F6F3]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            退出试玩
          </button>
          <span className="text-sm font-semibold text-[#1F2421]">试玩测试：{title}</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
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
          <button
            type="button"
            onClick={resetWorld}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DDE1DA] px-2.5 py-1 text-[#1F2421] hover:bg-[#F5F6F3]"
          >
            <RotateCcw className="h-3 w-3" />
            重置
          </button>
        </div>
      </div>

      <div className="p-2.5 sm:p-4">
        <div
          ref={stageRef}
          style={{ aspectRatio: `${preset.width} / ${preset.height}` }}
          onPointerDown={(e) => {
            lookDragRef.current = { lastX: e.clientX, lastY: e.clientY };
          }}
          onPointerMove={(e) => {
            if (joyDragRef.current) {
              const jd = joyDragRef.current;
              const dx = e.clientX - jd.cx;
              const dy = e.clientY - jd.cy;
              const dist = Math.hypot(dx, dy);
              const clamped = Math.min(jd.maxR, dist);
              const nx = dist > 0 ? (dx / dist) * clamped : 0;
              const ny = dist > 0 ? (dy / dist) * clamped : 0;
              setJoyKnob({ x: nx, y: ny });
              joyVecRef.current = { x: nx / jd.maxR, y: ny / jd.maxR };
              return;
            }
            if (!lookDragRef.current) return;
            const dx = e.clientX - lookDragRef.current.lastX;
            const dy = e.clientY - lookDragRef.current.lastY;
            lookDragRef.current = { lastX: e.clientX, lastY: e.clientY };
            playerRef.current.yaw -= dx * 0.0055;
            playerRef.current.pitch = Math.max(
              -1.1,
              Math.min(1.1, playerRef.current.pitch - dy * 0.0045)
            );
          }}
          onPointerUp={() => {
            lookDragRef.current = null;
            if (joyDragRef.current) {
              joyDragRef.current = null;
              setJoyKnob({ x: 0, y: 0 });
              joyVecRef.current = { x: 0, y: 0 };
            }
          }}
          onPointerCancel={() => {
            lookDragRef.current = null;
            joyDragRef.current = null;
            setJoyKnob({ x: 0, y: 0 });
            joyVecRef.current = { x: 0, y: 0 };
          }}
          className="relative w-full select-none overflow-hidden rounded-lg bg-[#4a86c8] touch-none"
        >
          <canvas
            ref={canvasRef}
            width={880}
            height={Math.round(880 * (preset.height / preset.width))}
            className="h-full w-full"
          />

          {/* Crosshair */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-[2px] w-4 bg-white/95" />
            <div className="absolute h-4 w-[2px] bg-white/95" />
            {virtualMouse && (
              <div className="absolute h-5 w-5 rounded-full border-2 border-[#B45309]" />
            )}
          </div>

          {/* F3 调试信息 */}
          {debugOpen && (
            <div className="pointer-events-none absolute left-3 top-3 rounded border border-[#1F2421]/30 bg-[#F5F6F3]/90 px-2.5 py-1.5 text-[11px] leading-relaxed text-[#1F2421]">
              <div>QookiX 试玩房间（{debugInfo.fps} FPS）</div>
              <div>坐标 XYZ：{debugInfo.x} / {debugInfo.y} / {debugInfo.z}</div>
              <div>朝向 Yaw/Pitch：{debugInfo.yaw}° / {debugInfo.pitch}°</div>
              <div>视角：{cameraMode === 0 ? "第一人称" : "第三人称"}</div>
            </div>
          )}

          {/* Tab 玩家列表 */}
          {tabOpen && (
            <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-md border border-[#1F2421] bg-[#EAECE6] p-2.5 text-xs text-[#1F2421] shadow-md">
              <div className="mb-1.5 border-b border-[#C5CBC2] pb-1 font-semibold">在线玩家 (3)</div>
              <div className="space-y-1 min-w-[160px]">
                <div className="flex justify-between"><span>玩家（你）</span><span className="text-[#15803D]">12ms</span></div>
                <div className="flex justify-between"><span>Steve</span><span className="text-[#5B645D]">28ms</span></div>
                <div className="flex justify-between"><span>QookiX_Bot</span><span className="text-[#5B645D]">19ms</span></div>
              </div>
            </div>
          )}

          {/* 聊天消息记录 + 输入框 */}
          <div className="absolute bottom-[13%] left-3 z-20 flex max-w-[46%] flex-col gap-1">
            {(chatOpen || chatMsgs.length > 0) && (
              <div className="pointer-events-none flex flex-col gap-0.5">
                {chatMsgs.slice(-3).map((m, i) => (
                  <div key={i} className="w-fit rounded-sm bg-[#1F2421]/70 px-2 py-0.5 text-[11px] text-white">
                    {m}
                  </div>
                ))}
              </div>
            )}
            {chatOpen && (
              <form
                onSubmit={sendChat}
                onPointerDown={(e) => e.stopPropagation()}
                className="flex gap-1"
              >
                <input
                  ref={chatInputRef}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setChatOpen(false);
                  }}
                  placeholder="输入聊天内容并回车…"
                  className="w-56 rounded border border-[#1F2421] bg-white px-2 py-1 text-xs text-[#1F2421] outline-none"
                />
                <button
                  type="submit"
                  className="rounded bg-[#B45309] px-2.5 py-1 text-xs font-medium text-white"
                >
                  发送
                </button>
              </form>
            )}
          </div>

          {/* 操作回显（放在顶栏下方居中，避免遮挡右上角按钮） */}
          {!debugOpen && !tabOpen && events.length > 0 && (
            <div className="pointer-events-none absolute left-1/2 top-[18%] flex -translate-x-1/2 flex-col items-center gap-1">
              {events.slice(0, 2).map((ev, i) => (
                <div
                  key={`${ev}-${i}`}
                  style={{ opacity: Math.max(0.45, 1 - i * 0.3) }}
                  className="rounded-sm bg-[#1F2421]/75 px-2 py-0.5 text-[11px] text-white"
                >
                  {ev}
                </div>
              ))}
            </div>
          )}

          {/* 快捷栏 */}
          <div className="absolute bottom-[2%] left-1/2 flex -translate-x-1/2 gap-0.5 rounded-sm border-2 border-[#1F2421] bg-[#EAECE6]/90 p-1">
            {HOTBAR_COLORS.map((hb, idx) => (
              <button
                key={hb.name}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setHotbarIdx(idx);
                  pushEvent(`手持：${hb.name}`);
                }}
                style={{
                  width: `${Math.max(18, Math.round(28 * pxScale))}px`,
                  height: `${Math.max(18, Math.round(28 * pxScale))}px`,
                  backgroundColor: hb.top,
                }}
                className={`rounded-[2px] border-2 ${
                  hotbarIdx === idx ? "border-[#B45309]" : "border-[#1F2421]/30"
                }`}
                title={hb.name}
              />
            ))}
          </div>

          {/* 被「显隐控件」隐藏时的恢复按钮 */}
          {controlsHidden && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                setControlsHidden(false);
              }}
              className="absolute bottom-3 left-3 z-30 inline-flex items-center gap-1 rounded border border-[#1F2421] bg-[#EAECE6] px-2.5 py-1 text-xs font-medium text-[#1F2421]"
            >
              <Eye className="h-3.5 w-3.5" />
              显示控件
            </button>
          )}

          {/* 虚拟按键 */}
          {!controlsHidden &&
            (layout.mControlDataList ?? []).map((b, idx) => {
              if (!isVisibleInScene(b, scene)) return null;
              const id = `b-${idx}`;
              const r = computeControlRect(b, preset.width, preset.height);
              const st = resolveControlStyle(b, layout.styles);
              const active =
                toggledBtns.has(id) ||
                (b.keycodes ?? []).some((c) => c > 0 && pressedKeys.has(c));
              return (
                <button
                  key={id}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    handleButtonDown(id, b);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    handleButtonUp(b);
                  }}
                  onPointerLeave={() => handleButtonUp(b)}
                  style={{
                    left: `${(r.x / preset.width) * 100}%`,
                    top: `${(r.y / preset.height) * 100}%`,
                    width: `${(r.w / preset.width) * 100}%`,
                    height: `${(r.h / preset.height) * 100}%`,
                    backgroundColor: active ? "rgba(180,83,9,0.75)" : argbToCss(st.bgColor),
                    borderColor: active
                      ? "#f59e0b"
                      : argbToCss(st.strokeColor, "rgba(255,255,255,0.4)"),
                    borderWidth: `${Math.max(0.75, st.strokeWidth * pxScale).toFixed(2)}px`,
                    borderStyle: "solid",
                    borderRadius: cornerRadiusPx(st.corners, r.w, r.h, pxScale),
                    opacity: b.opacity ?? 1,
                    color: st.textColor != null ? argbToCss(st.textColor, "#fff") : "#fff",
                  }}
                  className="absolute z-20 flex items-center justify-center font-medium active:scale-95"
                >
                  <span
                    className="truncate px-0.5"
                    style={{ fontSize: `${Math.max(8, Math.min(14, 12 * pxScale)).toFixed(1)}px` }}
                  >
                    {b.name || ""}
                  </span>
                </button>
              );
            })}

          {/* 抽屉 */}
          {!controlsHidden &&
            (layout.mDrawerDataList ?? []).map((d, idx) => {
              const p = d.properties ?? {};
              if (!isVisibleInScene(p, scene)) return null;
              const r = computeControlRect(p, preset.width, preset.height);
              const st = resolveControlStyle(p, layout.styles);
              const isOpen = openDrawers.has(idx);
              const orient = (d.orientation || "DOWN").toUpperCase();
              const dirCls =
                orient === "UP"
                  ? "bottom-full mb-1 flex-col-reverse"
                  : orient === "LEFT"
                    ? "right-full mr-1 flex-row-reverse"
                    : orient === "RIGHT"
                      ? "left-full ml-1 flex-row"
                      : "top-full mt-1 flex-col";
              return (
                <div
                  key={`pd-${idx}`}
                  style={{
                    left: `${(r.x / preset.width) * 100}%`,
                    top: `${(r.y / preset.height) * 100}%`,
                    width: `${(r.w / preset.width) * 100}%`,
                    height: `${(r.h / preset.height) * 100}%`,
                  }}
                  className="absolute z-20"
                >
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setOpenDrawers((prev) => {
                        const next = new Set(prev);
                        if (next.has(idx)) next.delete(idx);
                        else next.add(idx);
                        return next;
                      });
                      pushEvent(`${isOpen ? "收起" : "展开"}抽屉`);
                    }}
                    style={{
                      backgroundColor: argbToCss(st.bgColor, "rgba(180,83,9,0.5)"),
                      borderColor: argbToCss(st.strokeColor, "rgba(245,158,11,0.85)"),
                      borderWidth: "1px",
                      borderStyle: "dashed",
                      borderRadius: cornerRadiusPx(st.corners, r.w, r.h, pxScale),
                    }}
                    className="flex h-full w-full items-center justify-center text-[11px] font-medium text-white"
                  >
                    {p.name || "抽屉"}
                  </button>
                  {isOpen && (
                    <div className={`absolute flex gap-1 ${dirCls}`}>
                      {(d.buttonProperties ?? []).map((sb, sIdx) => (
                        <button
                          key={sIdx}
                          type="button"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            triggerCodes(sb.keycodes, true);
                          }}
                          onPointerUp={(e) => {
                            e.stopPropagation();
                            triggerCodes(sb.keycodes, false);
                          }}
                          className="whitespace-nowrap rounded border border-[#1F2421] bg-[#EAECE6] px-2 py-1 text-[10px] font-medium text-[#1F2421]"
                        >
                          {sb.name || `子键 ${sIdx + 1}`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

          {/* 摇杆 */}
          {!controlsHidden &&
            (layout.mJoystickDataList ?? []).map((j, idx) => {
              if (!isVisibleInScene(j, scene)) return null;
              const r = computeControlRect(j, preset.width, preset.height);
              return (
                <div
                  key={`pj-${idx}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    joyDragRef.current = {
                      cx: rect.left + rect.width / 2,
                      cy: rect.top + rect.height / 2,
                      maxR: rect.width * 0.36,
                    };
                  }}
                  style={{
                    left: `${(r.x / preset.width) * 100}%`,
                    top: `${(r.y / preset.height) * 100}%`,
                    width: `${(r.w / preset.width) * 100}%`,
                    height: `${(r.h / preset.height) * 100}%`,
                    backgroundColor: argbToCss(j.bgColor, "rgba(255,255,255,0.16)"),
                    borderColor: argbToCss(j.strokeColor, "rgba(255,255,255,0.5)"),
                    borderWidth: "1.5px",
                    borderStyle: "solid",
                  }}
                  className="absolute z-20 flex items-center justify-center rounded-full"
                >
                  <div
                    style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                    className="h-[36%] w-[36%] rounded-full border border-white/70 bg-white/40"
                  />
                </div>
              );
            })}
        </div>
      </div>
    </section>
  );
}
