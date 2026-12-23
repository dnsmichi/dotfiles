---
name: herdr-mods
description: Create, change, debug, and maintain Herdr desktop app mods and layouts tracked in this dotfiles repository, such as the GitLab inbox, GitLab preview, GitLab Duo sessions, and the grouped spaces sidebar. Use when asked to build or fix a Herdr mod, change the Herdr layout, add a panel, tab, or button to Herdr, debug a mod that does nothing, or prepare mods for sharing. Do not use for the Herdr TUI, Herdr settings.json or themes alone, or Claude Code hooks that only call Herdr scripts.
---

# Herdr mods

Herdr mods are JavaScript views in `~/.config/herdr-app/mods/<name>/` (`main.js`,
`mod.json`), drawn with native GPUI elements. Layouts are JSON trees in
`~/.config/herdr-app/layouts/`. This repository tracks the personal ones in
`.config/herdr-app/mods/` and `.config/herdr-app/layouts/`, and `setup.sh` copies
them file by file.

## Before you start

1. Read `~/.config/herdr-app/AGENTS.md`. It matches the installed Herdr version
   and wins over this skill when they disagree. Search it for the API you need
   (`rg -n "openOverlay|panes\(\)|link_handlers" ~/.config/herdr-app/AGENTS.md`),
   and look up signatures in a mod's `gpui-kit.d.ts`.
1. Read `hc --skill` for what herdr-core can do: terminals that stay alive,
   `run`, `send`, `wait`, `read`, templates, and `ls --json` fields such as
   `agent` and `status`. Mods reach it through `exec("hc", [...])`.
   `herdr-app --skill` covers changing what the window shows.
2. Check how a shipped mod solves the same problem before writing new code:
   `rg -n "<api>" ~/.config/herdr-app/mods/*/*.js`.
3. Never edit shipped mods or layouts. Herdr replaces them on every start.
   Clone them first:
   `herdr-app do mod.clone '{"name":"sheet-side","as":"my-sheet-side"}'`,
   `herdr-app do layout.clone '{"name":"main","as":"my-main"}'`.

## Workflow

1. Back up the file you change to `$TMPDIR` (for example
   `cp ~/.config/herdr-app/layouts/my-main.json $TMPDIR/my-main.before-<change>.json`),
   and name the backup in your reply.
2. Edit the live file in `~/.config/herdr-app/`. Herdr reloads mods and layouts on
   save. Edit layout JSON with `jq`, not by hand.
3. Verify after every change:
   ```shell
   herdr-app check ~/.config/herdr-app/mods/<name>
   herdr-app status | jq -c '{layout, errors}'
   ```
   `check` runs `init()` and renders once; guard helpers, timers, and network
   calls with `if (checking()) return;`. `status` shows runtime and layout errors
   with stack traces. Both talk to the running app, so run them outside an
   agent sandbox: `check` can hang inside one.
4. Copy the source files to this repository: `main.js`, other `.js` files,
   `mod.json`, and `icons/`. Never copy `gpui-kit.d.ts` or `jsconfig.json`
   (Herdr writes them), shipped mods, or `layouts/.state/`:
   ```shell
   rsync -a --exclude gpui-kit.d.ts --exclude jsconfig.json \
     ~/.config/herdr-app/mods/<name>/ .config/herdr-app/mods/<name>/
   ```
   Check with `diff -rq` that the repository copy matches the live files,
   because `setup.sh` refuses to replace a differing copy.
5. Update the Herdr section of `README.md` when a mod or layout is added,
   renamed, or changes what it does.
6. Ask the user to check the result in the app. You cannot see the screen, so
   say what you verified (`check`, `status`, API calls) and what you did not.
7. When the user confirms the change works, improve this skill. Look back at
   what cost time: an error message you had to decode, an API that behaved
   differently than documented, a fix the user asked for that a convention
   would have prevented. List each finding in one line, and ask the user which
   ones to add to this file. Add only what applies to future mods, not to this
   one change: a pitfall to "Known pitfalls", a rule to "Conventions", or a step
   to this workflow, including a better version of this step. Search this file
   first, and update an existing entry instead of adding a duplicate. Keep each
   entry short, and commit the skill change with the mod change.

## Conventions

1. Names describe the job (`gitlab-inbox`, `gitlab-preview`, `auto-changes`).
   Clones of shipped mods and layouts use the `my-` prefix.
2. Every mod starts with a header comment: what it does, where its source lives,
   the author, and the license. A modified copy of a shipped mod keeps Herdr's
   Apache License 2.0 and says what changed, in each changed file:
   ```javascript
   // Modified copy of the sheet-side mod shipped with Herdr (Apache License 2.0,
   // https://github.com/herdrdev/herdr). Changes by <name>: <what changed>.
   ```
3. Mods placed by the layout use `"place": "none"` in `mod.json`. Any other
   place makes Herdr add the mod to the layout by itself, next to your block.
4. Use `theme()` colors, so mods follow light and dark themes. Status colors
   that must match GitLab use GitLab's values (success `#108548`, failed
   `#dd2b0e`, running `#1f75cb`, pending `#c17d10`).
5. Icons: GitLab Pajamas icons, unchanged, from
   `packages/gitlab-svgs/sprite_icons/` in
   `gitlab-org/gitlab-services/design.gitlab.com`, copied into the mod's
   `icons/` folder and drawn with `svg("mods/<name>/icons/<icon>.svg").size(14).text_color(...)`.
   Give icon buttons a `.tooltip()`. Skip SVGs that use a `<style>` block.
   Required: every `icons/` folder has a `LICENSE.md` that lists each icon file,
   links its source, and states the copyright and license (Pajamas icons:
   `Copyright (c) 2011-present GitLab Inc.`, MIT, with the license text). Update
   it whenever you add or remove an icon.
6. GitLab data comes from `glab api` (REST or `graphql`), with the mise shim as
   fallback, because the app's PATH may not include mise:
   `exec("glab", args)`, then `exec(\`${home()}/.local/share/mise/shims/glab\`, args)`.
   Prefer one GraphQL query over many REST calls.
7. Hide content that can be confidential by default (session goals, work item
   text) behind a toggle, and use a demo account for screenshots.

## GitLab features

Mods that show or act on GitLab data need two tools:

1. The [GitLab MCP server](https://docs.gitlab.com/user/model_context_protocol/mcp_server/),
   to look up projects, work items, merge requests, pipelines, and Duo sessions
   while you design the mod.
2. The `glab` CLI, signed in with `glab auth status`. The mod itself calls
   `glab api`, so test each query with `glab api graphql -f query='...'` before
   you put it in `main.js`.

Before you build on a GitLab API, check that it exists and behaves the way you
expect:

1. Search the [GitLab documentation](https://docs.gitlab.com/) and the
   [GraphQL API reference](https://docs.gitlab.com/api/graphql/reference/) for
   the fields, mutations, and endpoints you need.
2. Search the source code in the [gitlab-org](https://gitlab.com/gitlab-org)
   group, because the docs can lag behind or leave out a field: GraphQL types
   and mutations in `gitlab-org/gitlab` (`app/graphql/`, `ee/app/graphql/`),
   REST endpoints in `lib/api/` and `ee/lib/api/`, and GitLab Duo CLI in
   `gitlab-org/editor-extensions/gitlab-lsp`. Use local clones under
   `~/dev/work/gitlab-org/` when they exist (`git pull` first), or search with
   the GitLab MCP server.
3. Note whether a field or endpoint is behind a feature flag, experimental, or
   internal (for example, REST endpoints meant for the Duo Workflow service),
   and say so in your reply.

## Debug a mod that does nothing

1. Run `herdr-app check` and `herdr-app status | jq .errors` first.
2. When both are clean, add a debug log. Mods cannot append to files
   (`fs.appendFile` does not exist, `writeTextFile` needs the expected old
   content), so append through a shell:
   ```javascript
   import { exec, appHome } from "herdr";
   const log = (msg) => exec("/bin/sh", ["-c", 'printf "%s\\n" "$1" >> "$2"', "sh",
     `${new Date().toISOString()} ${msg}`, `${appHome()}/<name>.log`]).catch(() => {});
   ```
   In code that runs on every render, log only when the value changes. Follow
   the log with `tail -f ~/.config/herdr-app/<name>.log`.
3. Log at each decision, reproduce the problem, read the log, then remove the
   logging or keep it behind a clear comment.

## Known pitfalls

1. A block that is not shown (a hidden node, an inactive stack child) does not
   render, so its `init()` and `render()` do not run.
2. Layout `options` reference node IDs in their `set` blocks. Removing a node
   breaks the layout until those references go too; only edit options that
   have a `set` key.
3. A stack header is `{"content": "tabs", "height": 30}`, not the string
   `"tabs"`, and the built-in strip shows numbers. Use the `my-stack-tabs` mod
   for labeled tabs.
4. `run()` returns nothing. When you need the new tab or terminal ID, call
   `exec(\`${home()}/.local/bin/herdr-app\`, ["do", "tab.new", JSON.stringify(args)])`
   and parse its output.
5. `tab.new` passes `task` to the program as a command-line argument. Programs
   without a prompt argument, such as GitLab Duo CLI, fail; start them without
   `task`, wait until `hc ls --json` reports the agent `idle`, and use `hc send`.
6. `pane.split` only splits `right` or `down`. Use `pane.swap` with `target` to
   move a pane up. `pane.resize` and `pane.swap` with `direction` need the tab
   on screen.
7. Herdr does not load icons through symlinks; this repository copies them.
8. Mods cannot use HTML, CSS, or a web view. Render Markdown with
   `TextView.markdown(id, text).raw_html(false)`, and open URLs with
   `cx.open_url(url)`. `raw_html(false)` shows HTML comments as literal text,
   so strip `<!-- ... -->` from GitLab Markdown first, outside fenced code
   blocks.
9. A `kind: "window"` overlay has no frame and no close button, and Esc goes
   to the mod. Draw a close button that calls `closeOverlay(props().overlay)`,
   and close on Esc: create `cx.focus_handle()` in `init()`, call `.focus()`
   on it, and add `.track_focus(handle).on_key_down(...)` to the root. Both
   must be in the first render too, such as the loading state: when a later
   render fails, Herdr keeps showing the last frame that worked.
10. To close a stuck window, press `ctrl-shift-l` twice: a layout switch closes
    all windows. `ctrl-alt-shift-escape` also works, but it sets the layout and
    `keys.json` aside.
11. "Conversion from string failed: invalid utf-8" drops the whole render: a
    string holds half a character (a lone UTF-16 surrogate). Clean API data
    with `toWellFormed()`, and never cut text by UTF-16 index (`name[0]`,
    `slice()` in the middle of an emoji); use `Array.from(text)`.
12. A try/catch around `render()` with a fallback view (error text and a close
    button) catches JavaScript errors, but probably not native errors that
    happen after `render()` returns. Pitfall 9 covers those.
13. Only `TextView` text is selectable; plain `div` text is not. For titles and
    values, use `TextView.html(id, escapedText).selectable(true)`. A selection
    cannot span two views.
