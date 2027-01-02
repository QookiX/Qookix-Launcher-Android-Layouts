import { useEffect, useState } from "react";
import { Download, ExternalLink, LogOut, Pencil, Trash2, X } from "lucide-react";
import {
  deleteMySubmission,
  downloadMySubmission,
  fetchMe,
  fetchMySubmissions,
  loginQookix,
  saveToken,
  verifyTwoFA,
  type MySubmission,
  type QookixUser,
} from "../lib/serviceApi";
import type { RawLayoutJson } from "../lib/types";
import { categoryLabel, formatDate } from "../lib/api";

interface AccountModalProps {
  user: QookixUser | null;
  onUserChange: (u: QookixUser | null) => void;
  onEditSubmission?: (sub: MySubmission, layout: RawLayoutJson) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
  initialTab?: "account" | "submissions";
}

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  pending: { text: "待审核", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  pr_open: { text: "已提 PR", cls: "bg-blue-50 text-blue-800 border-blue-200" },
  published: { text: "已过审", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  rejected: { text: "已拒绝", cls: "bg-red-50 text-red-800 border-red-200" },
  hidden: { text: "已隐藏", cls: "bg-slate-100 text-slate-600 border-slate-200" },
};

export function AccountModal({
  user,
  onUserChange,
  onEditSubmission,
  onClose,
  onToast,
  initialTab = "account",
}: AccountModalProps) {
  const [tab, setTab] = useState<"account" | "submissions">(initialTab);
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState("");
  const [twofaCode, setTwofaCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [subs, setSubs] = useState<MySubmission[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [busySubId, setBusySubId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");

  const loadSubs = async () => {
    if (!user) return;
    setLoadingSubs(true);
    try {
      setSubs(await fetchMySubmissions());
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取投稿列表失败");
    } finally {
      setLoadingSubs(false);
    }
  };

  useEffect(() => {
    if (user && tab === "submissions") loadSubs();
  }, [user, tab]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = challenge
        ? await verifyTwoFA(challenge, twofaCode.trim())
        : await loginQookix(login.trim(), password);
      if (
        (res.two_factor_required || res.requires_2fa) &&
        (res.challenge_token || res.challenge || res.twofa_challenge)
      ) {
        setChallenge(res.challenge_token || res.challenge || res.twofa_challenge || "");
        setSubmitting(false);
        return;
      }
      if (res.user) {
        onUserChange(res.user);
      } else {
        onUserChange(await fetchMe());
      }
      onToast("已登录 QookiX 账号");
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    saveToken("");
    onUserChange(null);
    setSubs([]);
    setChallenge("");
    onToast("已退出登录");
  };

  const handleDeleteSub = async (id: string) => {
    setBusySubId(id);
    try {
      await deleteMySubmission(id);
      setConfirmDeleteId("");
      onToast("已删除投稿");
      loadSubs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusySubId("");
    }
  };

  const handleEditSub = async (sub: MySubmission) => {
    if (!onEditSubmission) return;
    setBusySubId(sub.id);
    setError("");
    try {
      const { layout_json } = await downloadMySubmission(sub.id);
      const parsed = JSON.parse(layout_json) as RawLayoutJson;
      onEditSubmission(sub, parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载布局失败");
    } finally {
      setBusySubId("");
    }
  };

  const handleDownloadSub = async (sub: MySubmission) => {
    setBusySubId(sub.id);
    setError("");
    try {
      const { layout_json } = await downloadMySubmission(sub.id);
      const blob = new Blob([layout_json], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${sub.name || sub.id}-v${sub.revision || 1}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      onToast("已开始下载");
    } catch (err) {
      setError(err instanceof Error ? err.message : "下载失败");
    } finally {
      setBusySubId("");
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
          <div className="flex items-center gap-4 text-sm">
            <button
              type="button"
              onClick={() => setTab("account")}
              className={`border-b-2 pb-0.5 transition ${
                tab === "account"
                  ? "border-[#B45309] font-semibold text-[#1F2421]"
                  : "border-transparent text-[#5B645D]"
              }`}
            >
              QookiX 账号
            </button>
            {user && (
              <button
                type="button"
                onClick={() => setTab("submissions")}
                className={`border-b-2 pb-0.5 transition ${
                  tab === "submissions"
                    ? "border-[#B45309] font-semibold text-[#1F2421]"
                    : "border-transparent text-[#5B645D]"
                }`}
              >
                我的投稿
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#5B645D] hover:bg-[#F5F6F3] hover:text-[#1F2421]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[82dvh] overflow-y-auto p-4 text-sm sm:p-5">
          {error && (
            <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {!user ? (
            <form onSubmit={handleLogin} className="space-y-3">
              {!challenge ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs text-[#5B645D]">用户名或邮箱</label>
                    <input
                      value={login}
                      onChange={(e) => setLogin(e.target.value)}
                      required
                      className="w-full rounded-lg border border-[#DDE1DA] px-3 py-2 text-sm outline-none focus:border-[#B45309]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[#5B645D]">密码</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full rounded-lg border border-[#DDE1DA] px-3 py-2 text-sm outline-none focus:border-[#B45309]"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="mb-1 block text-xs text-[#5B645D]">两步验证码（6 位）</label>
                  <input
                    value={twofaCode}
                    onChange={(e) => setTwofaCode(e.target.value)}
                    required
                    className="w-full rounded-lg border border-[#DDE1DA] px-3 py-2 text-sm outline-none focus:border-[#B45309]"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#B45309] py-2 text-sm font-medium text-white transition hover:bg-[#92400E] disabled:opacity-50"
              >
                {submitting ? "登录中…" : challenge ? "验证并登录" : "登录"}
              </button>
              <div className="pt-1 text-center text-xs text-[#5B645D]">
                没有账号？
                <a
                  href="https://service.qookix.cn/register.html"
                  target="_blank"
                  rel="noreferrer"
                  className="ml-1 text-[#B45309] hover:underline"
                >
                  前往注册
                </a>
              </div>
            </form>
          ) : tab === "account" ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#DDE1DA] bg-[#F5F6F3] p-4">
                <div className="text-base font-semibold text-[#1F2421]">
                  {user.nickname || user.username}
                </div>
                <div className="mt-0.5 text-xs text-[#5B645D]">用户名：{user.username}</div>
                <div className="mt-3 flex items-center justify-between border-t border-[#DDE1DA] pt-3 text-xs">
                  <span className="text-[#5B645D]">GitHub 绑定状态</span>
                  {user.github_login ? (
                    <a
                      href={`https://github.com/${user.github_login}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#15803D] hover:underline"
                    >
                      已绑定 @{user.github_login}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="font-medium text-[#B45309]">
                      未绑定（请在 QookiX 启动器账号页绑定）
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE1DA] px-3 py-1.5 text-xs text-[#1F2421] hover:bg-[#F5F6F3]"
              >
                <LogOut className="h-3.5 w-3.5" />
                退出登录
              </button>
            </div>
          ) : loadingSubs ? (
            <div className="py-8 text-center text-xs text-[#5B645D]">正在加载投稿记录…</div>
          ) : subs.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5B645D]">暂无投稿记录</div>
          ) : (
            <div className="space-y-2">
              {subs.map((s) => {
                const st = STATUS_LABEL[s.status] ?? {
                  text: s.status,
                  cls: "bg-slate-100 text-slate-600 border-slate-200",
                };
                return (
                  <div
                    key={s.id}
                    className="rounded-lg border border-[#DDE1DA] bg-white p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#1F2421]">{s.name}</span>
                        <span className="ml-2 text-[#5B645D]">
                          v{s.revision || 1} · {categoryLabel(s.category)}
                        </span>
                      </div>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] ${st.cls}`}>
                        {st.text}
                      </span>
                    </div>
                    {s.reject_reason && (
                      <div className="mt-1 text-red-700">原因：{s.reject_reason}</div>
                    )}
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#5B645D]">
                      <span>
                        {s.buttons} 键，{formatDate(s.updated_at)}
                      </span>
                      <div className="flex items-center gap-2.5">
                        {s.pr_url && (
                          <a
                            href={s.pr_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#B45309] hover:underline"
                          >
                            PR #{s.pr_number || ""}
                          </a>
                        )}
                        {onEditSubmission && (
                          <button
                            type="button"
                            disabled={busySubId === s.id}
                            onClick={() => handleEditSub(s)}
                            className="inline-flex items-center gap-0.5 font-medium text-[#B45309] hover:underline disabled:opacity-50"
                          >
                            <Pencil className="h-3 w-3" />
                            更新
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busySubId === s.id}
                          onClick={() => handleDownloadSub(s)}
                          className="inline-flex items-center gap-0.5 text-[#1F2421] hover:underline disabled:opacity-50"
                        >
                          <Download className="h-3 w-3" />
                          下载
                        </button>
                        {confirmDeleteId === s.id ? (
                          <span className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busySubId === s.id}
                              onClick={() => handleDeleteSub(s.id)}
                              className="font-medium text-red-600 hover:underline disabled:opacity-50"
                            >
                              确认删除
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId("")}
                              className="text-[#5B645D] hover:underline"
                            >
                              取消
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busySubId === s.id}
                            onClick={() => setConfirmDeleteId(s.id)}
                            className="inline-flex items-center gap-0.5 text-red-600 hover:underline disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            删除
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
