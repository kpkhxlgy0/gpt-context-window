# Claude++ GPT Context Window

[English](README.md)

当 Claude Desktop 通过 CC-Switch 等服务把模型请求路由到 GPT 时，用这个 Tweak 配置 Claude 客户端的上下文窗口
和自动压缩阈值。

## 环境要求

- Windows 10 或更新版本。
- 已安装 Claude Code Desktop 和 [Claude++](https://github.com/kpkhxlgy0/ClaudePlusPlus) v0.2.4 或更新版本。

普通用户不需要 Node.js。只有开发和兼容性测试需要 Node.js 24 或更新版本。

## 安装

只创建 Claude++ Tweak Junction：

```powershell
pwsh -NoProfile -File .\Inject-ClaudePlusPlus.ps1 -CheckOnly
pwsh -NoProfile -File .\Inject-ClaudePlusPlus.ps1
```

重启 Claude，进入 **设置 > TWEAKS > GPT Context Window**，启用配置、编辑数值并点击 **保存**。保存不会修改
正在运行的 Claude 进程；请使用 **退出并重启 Claude**，或手动完整退出后重新打开。

只移除本 Tweak Junction：

```powershell
pwsh -NoProfile -File .\Uninject-ClaudePlusPlus.ps1 -CheckOnly
pwsh -NoProfile -File .\Uninject-ClaudePlusPlus.ps1
```

移除 Junction 后也需要重启 Claude。

## 设置

内部启用开关默认关闭，三个输入框预填：

| 设置 | 环境变量 | 默认值 | 校验规则 |
| --- | --- | ---: | --- |
| 最大上下文 Token | `CLAUDE_CODE_MAX_CONTEXT_TOKENS` | `272000` | 大于 `100000` 的整数 |
| 自动压缩窗口 Token | `CLAUDE_CODE_AUTO_COMPACT_WINDOW` | `250000` | 不小于 `100000` 且小于最大值的整数 |
| 自动压缩阈值百分比 | `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` | `85` | `1` 到 `100` 的整数 |

三个值是一个原子配置组；任何字段无效或缺失时，整组都不会保存或应用。

## 作用范围

- 数值在完整重启后的 Claude 进程中生效，并由本次启动中的所有 Code 和 Cowork 会话继承；切换供应商或模型后
  也使用同一组进程配置。
- Tweak 不提供按模型或按会话隔离。
- 只修改受管 Claude 进程的环境，不修改 Windows 用户/系统环境变量、注册表、`~/.claude/settings.json`
  或 Claude 账号设置。
- 不支持 CC-Switch GPT 服务端压缩；本 Tweak 只配置 Claude 客户端自动压缩。

## 恢复方式

选择以下任一方式，然后完整重启 Claude：

1. 关闭 **启用 GPT 上下文配置** 并保存。
2. 在 Claude++ 中全局禁用该 Tweak。
3. 运行 `Uninject-ClaudePlusPlus.ps1`。

通过 Tweak 请求重启时，Claude++ 会先恢复启动前的原始进程环境；下一次启动不会应用已禁用的覆盖。

## 开发

运行独立测试和 Junction 安全测试：

```powershell
npm test
pwsh -NoProfile -File .\scripts\test\TweakLink.Tests.ps1
```

使用 Claude++ 源码 checkout 做兼容性验证：

```powershell
Set-Location D:\Unity\ClaudePlusPlus
node --import tsx `
  D:\workspace\sgproj\FilePackages\gpt-context-window\scripts\compatibility\validate-claudeplusplus.mjs `
  D:\Unity\ClaudePlusPlus D:\workspace\sgproj\FilePackages\gpt-context-window
```

预期输出：

```text
claudeplusplus-compatibility=passed runtime=0.2.4 tweak=0.1.0
```

## 开源协议

[MIT License](LICENSE)
