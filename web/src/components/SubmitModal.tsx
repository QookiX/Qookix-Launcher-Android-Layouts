import { useState } from "react";
import { X } from "lucide-react";
import { submitLayout, type QookixUser } from "../lib/serviceApi";
import type { RawLayoutJson } from "../lib/types";

export interface SubmitExistingMeta {
  existingId: string;
  revision?: number;
  category?: string;
  deviceModel?: string;
  screenRes?: string;
  aspectRatio?: string;
  sourceType?: "original" | "repost";
  sourceUrl?: string;
}

interface SubmitModalProps {
  layout: RawLayoutJson;
  initialName?: string;
  initialDesc?: string;
  existingMeta?: SubmitExistingMeta | null;
  user: QookixUser | null;
  onOpenLogin: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const CATEGORIES = [
  { id: "general", label: "综合" },
  { id: "survival", label: "生存" },
  { id: "pvp", label: "PVP" },
  { id: "modpack", label: "整合包" },
  { id: "build", label: "建筑" },
  { id: "parkour", label: "跑酷" },
];

export function SubmitModal({
  layout,
  initialName = "",
  initialDesc = "",
  existingMeta,
  user,
  onOpenLogin,
  onClose,
  onToast,
}: SubmitModalProps) {
  const isUpdate = Boolean(existingMeta?.existingId);
  const [name, setName] = useState(initialName || "我的自定义布局");
  const [description, setDescription] = useState(initialDesc);
  const [category, setCategory] = useState(existingMeta?.category || "general");
  const [sourceType, setSourceType] = useState<"original" | "repost">(
    existingMeta?.sourceType === "repost" ? "repost" : "original"
  );
  const [sourceUrl, setSourceUrl] = useState(existingMeta?.sourceUrl || "");
  const [deviceModel, setDeviceModel] = useState(existingMeta?.deviceModel || "");
  const [screenRes, setScreenRes] = useState(existingMeta?.screenRes || "");
  const [aspectRatio, setAspectRatio] = useState(existingMeta?.aspectRatio || "20:9");
  const [changelog, setChangelog] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenLogin();
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await submitLayout({
        ...(existingMeta?.existingId ? { id: existingMeta.existingId } : {}),
        name: name.trim(),
        description: description.trim(),
        category,
        device_model: deviceModel.trim(),
        screen_res: screenRes.trim(),
        aspect_ratio: aspectRatio,
        changelog: changelog.trim(),
        source_type: sourceType,
        source_url: sourceType === "repost" ? sourceUrl.trim() : "",
        layout_json: JSON.stringify(layout),
      });
      onToast(isUpdate ? "已提交更新，等待审核" : "已提交，等待审核");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="qx-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:p-4"
      onClick={onClose}
    >
      <div
        className="qx-modal-in w-full max-w-lg overflow-hidden rounded-xl border border-[#DDE1DA] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#DDE1DA] px-4 py-3 sm:px-5 sm:py-3.5">
          <h2 className="text-sm font-semibold text-[#1F2421]">
            {isUpdate
              ? `更新布局${existingMeta?.revision ? `（v${existingMeta.revision} → v${existingMeta.revision + 1}）` : ""}`
              : "投稿到布局市场"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#5B645D] hover:bg-[#F5F6F3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[82dvh] space-y-3 overflow-y-auto p-4 text-xs sm:p-5">
          {!user ? (
            <div className="rounded-lg border border-[#B45309]/30 bg-[#FEF3E2] p-3 text-[#92400E]">
              投稿前请先登录 QookiX 账号。
              <button
                type="button"
                onClick={onOpenLogin}
                className="ml-2 font-semibold underline"
              >
                去登录
              </button>
            </div>
          ) : !user.github_login ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
              当前账号尚未绑定 GitHub，服务端要求绑定后才能投稿（请在启动器「我的 → QookiX 账号」完成绑定）。
            </div>
          ) : null}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-[#5B645D]">布局名称 *</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={40}
              className="w-full rounded-lg border border-[#DDE1DA] px-3 py-2 text-sm outline-none focus:border-[#B45309]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[#5B645D]">玩法分类</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#DDE1DA] bg-white px-2.5 py-2 outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[#5B645D]">屏幕比例</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="w-full rounded-lg border border-[#DDE1DA] bg-white px-2.5 py-2 outline-none"
              >
                {["20:9", "19.5:9", "16:9", "21:9", "4:3", "16:10"].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[#5B645D]">简介</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="简要说明操作习惯或适合场景…"
              className="w-full rounded-lg border border-[#DDE1DA] px-3 py-2 outline-none focus:border-[#B45309]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[#5B645D]">来源</label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value as "original" | "repost")}
                className="w-full rounded-lg border border-[#DDE1DA] bg-white px-2.5 py-2 outline-none"
              >
                <option value="original">原创</option>
                <option value="repost">转载</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[#5B645D]">机型（可选）</label>
              <input
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                placeholder="如 Xiaomi / Pixel"
                className="w-full rounded-lg border border-[#DDE1DA] px-3 py-2 outline-none focus:border-[#B45309]"
              />
            </div>
          </div>

          {sourceType === "repost" && (
            <div>
              <label className="mb-1 block text-[#5B645D]">原始出处链接 *</label>
              <input
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                required
                placeholder="https://..."
                className="w-full rounded-lg border border-[#DDE1DA] px-3 py-2 outline-none focus:border-[#B45309]"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-[#5B645D]">分辨率（可选）</label>
              <input
                value={screenRes}
                onChange={(e) => setScreenRes(e.target.value)}
                placeholder="如 2400x1080"
                className="w-full rounded-lg border border-[#DDE1DA] px-3 py-2 outline-none focus:border-[#B45309]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[#5B645D]">更新说明（可选）</label>
              <input
                value={changelog}
                onChange={(e) => setChangelog(e.target.value)}
                placeholder="如 优化右侧按键位置"
                className="w-full rounded-lg border border-[#DDE1DA] px-3 py-2 outline-none focus:border-[#B45309]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#DDE1DA] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#DDE1DA] px-3 py-1.5 text-[#1F2421] hover:bg-[#F5F6F3]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#B45309] px-4 py-1.5 font-medium text-white transition hover:bg-[#92400E] disabled:opacity-50"
            >
              {submitting ? "提交中…" : "提交审核"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
