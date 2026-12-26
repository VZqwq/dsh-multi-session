*English* | [简体中文](README_zhcn.md) | [繁體中文](README_zhtw.md)

# Dispatch mode

A DeepSeek Harness (DSH) bundle that adds the `multi-session` agent preset, shown as "派单模式" (dispatch mode). A conversation opened in this mode is a read-only dispatcher: it reads files to understand the request, splits the request into independent tasks, and creates one new conversation per task with the `create_session` tool.

## Features

- Adds the `multi-session` agent preset (shown as "派单模式" in the mode selector).
- Read-only tool set: the preset mounts only `read`, `glob`, and `grep` from the official file tools, plus `create_session`. No write, edit, patch, shell, web, or subagent tool is mounted, and a tool guard denies any other inherited tool name.
- `create_session` takes two required parameters, `title` and `message`. It creates a new ordinary conversation with the default new-session settings: the configured default agent preset, the default permission preset, and the same workspace or working directory as the current conversation.
- The new conversation title is set to `[被派单]` plus `title`, for example `[被派单]修改组织描述文件`. This is an explicit user-sourced title, so automatic title generation does not replace it.
- The message becomes the first user message of the new conversation, prefixed with a note that says it was created automatically by dispatch mode.
- The dispatcher does not wait for the new conversations to finish; it returns their session ids so the user can open them from the sidebar.
- Each project (repository or workspace) gets only one new conversation; all requests for that project are merged into that conversation's message, and only different projects get separate conversations.

## Requirements

- DSH 0.3.0-rc.4 or a newer 0.3.x release.
- A Web or Desktop profile that provides the `sessionController` Host service.

## Usage

1. Install and enable this bundle in **Plugins**.
2. Create a new conversation and select 派单模式 in the mode selector.
3. Describe the work, for example several bugs in one project and feature requests in another.
4. The dispatcher reads context as needed, splits the work into independent tasks, and calls `create_session` once per task. Each new conversation starts under the default mode and permission with the task message as its first input.

## Configuration

The bundle declares no plugin configuration fields. The persona prompt, read-only tool list, and `create_session` behavior are defined in `cordis.patch.yml` and `index.js`.

## Install from source

Place the repository in a local directory, for example `D:\00FOL\dsh-multi-session`, then install it into the desktop profile with `plugin_manager` as a linked directory:

```text
install_bundle target=link:D:/00FOL/dsh-multi-session
```

You can also clone the repository anywhere and install it by absolute path or `link:`.

## Development

Run the unit tests:

```console
npm test
```
