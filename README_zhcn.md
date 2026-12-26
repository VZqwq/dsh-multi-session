[English](README.md) | *简体中文* | [繁体中文](README_zhtw.md)

# 派单模式

一个 DeepSeek Harness（DSH）bundle，新增 `multi-session` 模式预设，菜单显示为「派单模式」。用这个模式开的对话是只读的调度会话：它读取文件了解需求，把需求拆成相互独立的任务，再用 `create_session` 工具为每个任务创建一个新对话。

## 功能

- 新增 `multi-session` 模式预设（模式选择器里显示为「派单模式」）。
- 只读工具集：预设只挂官方文件工具里的 `read`、`glob`、`grep`，外加 `create_session`。不挂写入、编辑、补丁、命令执行、联网、子代理这些工具，并用工具守卫拒绝其他继承来的工具名。
- `create_session` 有两个必填参数 `title` 和 `message`。它按新会话默认设置创建一个普通对话：使用配置的默认模式、默认权限预设，并与当前对话使用同一个工作区或工作目录。
- 新对话的标题会设为 `[被派单]` 加 `title`，例如 `[被派单]修改组织描述文件`。这是显式设置的用户标题，自动标题生成不会把它覆盖掉。
- `message` 作为新对话的第一条用户消息发进去，开头带一行来源说明，告诉新会话它是由派单模式自动创建的。
- 调度会话不等待新对话做完，只返回新会话的 session id，方便你在侧栏打开。
- 同一个项目（同一个仓库或工作区）只创建一个新会话，该项目的所有需求合并进同一条消息；不同项目才分开建会话。

## 前置条件

- DSH 0.3.0-rc.4 或 0.3.x 更新版本。
- 提供 `sessionController` Host 服务的 Web 或 Desktop profile。

## 用法

1. 在**插件**页面安装并启用本 bundle。
2. 新建对话，在模式选择器里选择派单模式。
3. 描述要做的事，例如某个项目有 3 个 bug、另一个项目有 3 个新功能需求。
4. 调度会话按需读取上下文，把工作拆成独立任务，每个任务调用一次 `create_session`。每个新对话都按默认模式和默认权限启动，第一条消息就是分配的任务。

## 配置

本 bundle 没有插件配置项。人格提示词、只读工具列表与 `create_session` 行为写在 `cordis.patch.yml` 和 `index.js` 里。

## 从源码安装

把仓库放到本地目录，例如 `D:\00FOL\dsh-multi-session`，然后在 DSH 的 desktop profile 用 plugin_manager 按 link 安装：

```text
install_bundle target=link:D:/00FOL/dsh-multi-session
```

也可以把仓库克隆到任意目录后用绝对路径或 `link:` 安装。

## 开发

运行单元测试：

```console
npm test
```
