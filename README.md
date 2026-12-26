# Qookix-Launcher-Android-Layouts

QookiX Launcher Android 社区按键布局静态分发仓库。

## 目录结构

- `layouts/<id>.json`：压缩瘦身后的按键布局正文
- `meta/<id>.json`：布局元数据（名称、简介、原创/转载声明、QookiX 与 GitHub 实名信息、AI 风险评估摘要）
- `index.json`：由 GitHub Actions 在每次 PR 合并到 `main` 后自动聚合生成，供客户端通过 jsDelivr / GitHub Raw 直接拉取

## 投稿流程

1. 在 QookiX 启动器内登录 QookiX 账号并绑定 GitHub 账号；
2. 提交本地按键布局并填写原创/转载声明（转载须附原文链接）；
3. 服务端经由 AI 审核（低置信度或可疑项回退人工审核）通过后，自动向本仓库发起 Pull Request；
4. 仓库管理员人工复核后合并 PR，GitHub Actions 自动刷新 `index.json`，客户端即可浏览与导入。