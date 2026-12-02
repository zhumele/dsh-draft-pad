# DSH 草稿纸 / Draft pad

一个 [DeepSeek Harness](https://github.com/deepseek-ai/DeepSeek-Harness) 插件：在**右侧栏**提供一个「草稿纸」标签页，让你在聊天输入框之外撰写内容，避免误按 Enter 把没写完的内容发送出去。写完点「复制」再粘贴到输入框，发送的一定是定稿。

功能：

- **语法高亮**：Markdown、纯文本、JSON、JavaScript、Python、HTML、XML、CSS、Shell、SQL
- **一键美化**：除 Markdown / 纯文本外的所有格式都有「美化」按钮，重新排版提升可读性
- **实时格式校验**：JSON、XML/HTML 的严格语法检查，以及代码语言的括号 / 引号 / 注释配对检查；出错时状态栏提示、编辑区左侧出现红色标记
- **JSON key/value 分色**：键名使用独立颜色并加粗，与字符串值区分
- **本地自动保存**：停止输入约 0.4 秒后写入浏览器 localStorage，仅保存在本机，不联网、不上传
- **中英双语**，界面跟随 DSH 语言设置

## 演示

右侧栏中的「草稿纸」标签页，支持语法高亮、美化与实时校验：

![草稿纸插件演示 1](images/demo-1.png)

![草稿纸插件演示 2](images/demo-2.png)

## 安装方式

插件以 DSH bundle 形式安装。先在终端克隆本仓库：

```bash
git clone https://github.com/zhumele/dsh-draft-pad.git
```

然后用下面任一方式安装：

1. **图形界面（推荐）**：打开 DeepSeek Harness → **插件（Plugins）** → 添加插件 / Add plugin → 选择上面克隆出来的目录（`dsh-draft-pad` 文件夹）。
2. **命令行**：在该目录执行 `dsh plugin install .`（若你的 DSH 版本提供该命令），或在插件页面按提示完成安装。

安装后在插件页启用该 bundle；新建或切换会话时，右侧栏会自动打开「草稿纸」标签页。若未自动出现，可在右侧栏的导览页点击「草稿纸」胶囊，或使用会话标题栏右角的展开按钮打开右侧栏。关闭该标签后，仍可从导览页重新打开。

## 兼容性与注意事项

- **DSH 版本**：开发与验证于 DeepSeek Harness **0.2.2-rc.5**（桌面端，Web 客户端）。该插件通过 DSH 的 Client 插件机制（`dsh.client` + Slot）实现，依赖 `@deepseek-ai/dsh-client-ui-sidebar-right`；其它版本未逐一验证，若右侧栏 API 有变化可能需要适配。
- **仅作用于 Web 客户端**：`dsh.client.platform` 为 `web`，桌面端和 Web 端内置的右侧栏均可使用。
- **安装新插件需重启**：客户端插件代码在应用启动时加载；安装或更新后请重启 DeepSeek Harness（开发模式下若开启 `pnpm run dev:web` 热重载则可自动生效）。
- **隐私**：草稿只保存在当前浏览器的 localStorage（键名 `dsh.draft-pad.` + 包名），不发送到任何服务器；清除浏览器站点数据会删除草稿。
- **限制**：为避免卡顿，超过 6 万字符或高亮片段过多时会暂停语法高亮并在状态栏提示；超过 20 万字符会跳过校验与美化。
- **校验说明**：格式校验基于轻量词法分析，适合提示常见错误，不保证覆盖语言全部语法（例如 JavaScript 正则字面量的某些边界情况）。校验有误时「美化」按钮会禁用，但「复制」始终可用。

## 贡献

欢迎提交 Issue 或 Pull Request。修改 `client.js` 后请运行 `node --check client.js` 确认语法。
