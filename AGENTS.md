# Workstation dotfiles

This repository defines Michael Friedrich's macOS workstation environment for
work at GitLab and is hosted at `dnsmichi/dotfiles`.

## Project navigation

- `README.md` describes the current workstation and the step-by-step setup of a new Macbook.
  Its images live in `docs/images/`; keep screenshots public-safe, without
  private repositories, shell history, or internal documents on screen.
- `Brewfile` is the source of truth for Homebrew-managed command-line tools.
- `setup.sh` installs missing Brewfile dependencies and maintains links on macOS.
- `.config/vscode/settings.json` contains the tracked VS Code user settings; `vscode/extensions.txt`
  and `vscode-extensions-install.sh` maintain the manually reviewable extension inventory.
- `.agents/AGENTS.md` holds the global instructions for coding agents on this
  workstation. `setup.sh` links it to `~/.agents/AGENTS.md`,
  `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, and `~/.gitlab/duo/AGENTS.md`.
  It is not this repository's instructions; those are in this file.
- `skills/` holds this repository's agent skills. `setup.sh` also clones the
  public `gitlab-org/ai/skills` and links the skills in `GITLAB_AI_SKILLS`
  unchanged; adapt one by copying it into `skills/` instead of editing the clone.
- `experiments/` holds untested ideas, such as Claude Code hooks for Herdr.
  Nothing there is linked by `setup.sh` until the user promotes it.
- `repos/groups.txt` (recursive) and `repos/projects.txt` (selected) list the
  GitLab repositories that `repo-sync.sh` clones and updates under `~/dev/work/`.
  Private projects whose paths are already publicly known, such as
  `gitlab-com/content-sites/internal-handbook`, may be tracked. Other private
  paths go in the untracked `repos/*.local.txt` files; ask before tracking them.
  `repos/github.txt` lists selected GitHub projects, cloned under
  `~/dev/github/<owner>/<repository>`.

## Working rules

- Keep the repository public-safe. Never commit secrets, credentials, private
  hostnames, internal infrastructure details, or personal/work context that is
  not intended for public sharing.
- Use local, untracked configuration for machine-specific or confidential
  values. Commit sanitized examples only when they are useful.
- Keep `.agents/AGENTS.md` to public-safe, general working preferences that
  apply to every project. Project rules belong in that project's `AGENTS.md`.
  Keep it plain Markdown without tool-specific syntax, because every agent
  reads it. Change it only when the user asks, edit the repository file rather
  than the link, and show the diff.
- Keep the setup small. Add a dependency, configuration layer, or automation
  only for a demonstrated need, and document why it exists.
- Preserve the current learning sequence: Ghostty and tmux, then Starship,
  then Neovim. Herdr belongs to the Agentic AI phase, as the workspace for
  coding agents rather than a replacement for Ghostty or tmux. Rex is a
  candidate to evaluate as an alternative; do not add its configuration until
  the user decides to adopt it.
- Herdr is installed from its DMG and updates itself and herdr-core; do not add
  it to `Brewfile` unless the user changes that decision. It does not read the
  Ghostty configuration. `~/.config/herdr-app/` mixes user files with files the
  app writes or replaces on every start, so link individual user-owned files
  such as `.config/herdr-app/settings.json` and the Gruvbox files in
  `.config/herdr-app/themes/`, never a whole directory. Keep the themes'
  colors in sync with the Ghostty themes. Keep custom icons in
  `.config/herdr-app/my-icons/`; for GitLab, use the official Pajamas icons
  unchanged, never a third-party icon set. Pick them from the
  [Pajamas iconography guide](https://design.gitlab.com/product-foundations/iconography)
  and fetch them from
  [`packages/gitlab-svgs/sprite_icons/` in design.gitlab.com](https://gitlab.com/gitlab-org/gitlab-services/design.gitlab.com/-/tree/main/packages/gitlab-svgs/sprite_icons)
  (the old `gitlab-org/gitlab-svgs` project is archived),
  as the README Herdr section shows. Herdr does
  not load icons through symlinks, so `setup.sh` copies them. Put a new icon in
  place before `programs.json` references it: Herdr caches a missing icon for
  that path until it restarts. Herdr also fails to draw SVGs that style paths
  with a `<style>` block, such as the press kit logos.
- When changing Herdr settings, edit the tracked file in place: keep the app's
  format, key order, and filled-in defaults, and insert or change only the keys
  the task needs, because Herdr rewrites `settings.json` through the link.
  Afterwards, check `~/.config/herdr-app/` for `*.error` files, ask the user to
  verify the change in the app, then check the file and its symlink again.
- Personal Herdr mods and layouts live in `.config/herdr-app/mods/` and
  `.config/herdr-app/layouts/`, and `setup.sh` copies them file by file. Track
  only the source files, not the `gpui-kit.d.ts` and `jsconfig.json` that Herdr
  writes. Never track shipped mods or layouts, or `layouts/.state/`. For mod and
  layout work, load the `skills/herdr-mods` skill: it holds the workflow,
  checks, and pitfalls, and improves itself after each session. Keep mod
  details there, not here.
- Before committing a mod, compare the live folder with the repository copy
  (`diff -rq ~/.config/herdr-app/mods/<name> .config/herdr-app/mods/<name>`).
  Changes from earlier sessions can sit in the live folder only: name any
  change this session did not make in the commit message and in your reply.
- Scripts that Claude Code hooks call live in `.local/bin/` with a `my-herdr-`
  prefix, not in `~/.config/herdr-app/`, which Herdr owns. The `my-` prefix
  avoids clashes with commands Herdr may ship in `~/.local/bin`.
- Ghostty is installed and updated directly from ghostty.org; do not add it to
  `Brewfile` unless the user changes that decision. Track its configuration in
  `.config/ghostty/` to mirror its target location under the home directory.
- Keep Homebrew package declarations grouped by purpose in `Brewfile`.
- Keep `.macos` opt-in and limited to public-safe, personal macOS preferences;
  do not invoke it from `setup.sh` automatically.
- Keep privacy and telemetry changes tool-specific. Reviewed command-line opt-outs
  may run during setup; macOS preference changes remain opt-in.
- Make `setup.sh` safe to rerun. It may install and upgrade Brewfile packages,
  but must not change macOS defaults or modify shell startup files without
  explicit user direction.

## README structure

- Keep the top-level parts in this order: What's inside, Setup checklist,
  Setup, Contributing to GitLab, Reference, Maintenance, Troubleshooting.
  "Contributing to GitLab" covers optional tools for GitLab itself (GDK, docs
  linting), not this repository.
- Setup steps follow the order a new Macbook needs them. A step may only depend
  on earlier steps; move a step up rather than referencing a later one.
- The README has no `[TOC]`. The Setup checklist is the navigation for the
  setup order. It is a Markdown ordered list using `1.` for every item, with
  one link per heading and no checkboxes, because checkboxes cannot be ticked
  in a rendered README. It is two levels deep: `###` phases (Base system,
  Credentials and GitLab, Agentic AI, Personal settings) as top-level items, and
  `####` steps nested with three spaces. `#####` sub-sections are not listed.
  Add new steps to the phase whose earlier steps they depend on.
- `.gitlab/issue_templates/new-tool.md` and
  `.gitlab/merge_request_templates/new-tool.md` plan and review adding a tool
  that needs more than a `Brewfile` line, such as tracked configuration, a
  Setup step, or a README Reference section. Keep internal discussions and
  links out of issues and merge requests, because the project is public.
- `.gitlab/issue_templates/new-macbook-setup.md` is the tickable checklist for
  tracking a setup in an issue. It lists all heading levels under Setup,
  including `#####` sub-sections, indented by three spaces per level. It adds
  `[ ] ` to every item and uses absolute links of the form
  `https://gitlab.com/dnsmichi/dotfiles/-/blob/main/README.md#<anchor>`,
  because relative anchors do not resolve in issues.
- Keep both lists in sync with the Setup headings. The README list equals the
  first two levels of the template, with the same items, order, and nesting.
- Issues created from the template keep a copy of its checklist, so renamed
  or removed Setup headings leave stale links there. After changing Setup
  headings, find those issues with
  `glab issue list --repo dnsmichi/dotfiles --search "New Macbook setup" --all`
  and update their descriptions to match the template: fix link texts and
  anchors, and add or remove items. Preserve every ticked `[x]` checkbox and any
  text the user added, such as the Notes section. Show the planned changes and
  ask before editing an issue, because it changes a remote resource.
- Do not put numbers in headings, and do not refer to steps by number such as
  "step 7". Link to the section by its heading name instead, so renaming or
  inserting a step does not break references.
- When adding, renaming, or removing a setup step, update its checklist entry
  and every link to its heading.
- Keep heading anchors unique. When two headings would produce the same or a
  confusingly similar anchor, rename them to describe what the section does,
  for example "Restore an encrypted backup" instead of a second "Backup".
- Setup explains what to do; Reference explains what is configured and where it
  lives; Maintenance covers recurring tasks such as backups and inventory updates.
- "What's inside" is a short overview for new readers: one bullet per area,
  saying what it offers and linking to its details. Name only the key tools;
  `Brewfile` and `.config/mise/config.toml` stay the complete lists. Update it
  when an area's main tool changes. Keep Codex and other integration-guide
  tools out of it.
- Mention automated behavior once, in the step that triggers it, for example the
  skills and configuration links created by `setup.sh`.
- Start every `##` part and `###` section with a one- or two-sentence intro that
  says what it covers, before any sub-heading, list, or code block.

## Commits

- Write the subject as `Area: Summary`, for example `Zsh: Fix line navigation
  keys without Oh-My-Zsh` or `Settings: Fix trackpad secondary click`. The area
  names the part of the workstation that changed, such as `Brew`, `Git`, `Zsh`,
  `Settings`, `README`, `Repos`, `SSH/Git`, or a script like `Setup.sh`. Nest a
  second area when it makes the change clearer, as in `Settings: Rancher
  Desktop: Run at login`.
- Keep the summary in the imperative mood and under roughly 72 characters, so
  the log stays readable at a glance.
- Explain in the body why the change was needed, not what the diff already
  shows. A preference change should say which System Settings behavior it
  reproduces, because the key names alone rarely make that obvious.
- Commits are signed with the SSH key from 1Password. `commit.gpgsign` is
  enabled, so signing must succeed rather than be bypassed with `--no-gpg-sign`.
- Commit only the files the current task changed, and leave unrelated working
  tree changes unstaged.
- Do not push without being asked.

## Validation

- For shell-script changes, run `bash -n` on each changed script, for example
  `bash -n setup.sh repo-sync.sh`.
- For `.macos` changes, run `zsh -n .macos` without applying the preferences.
- Run `git diff --check` after edits.
- For `README.md` changes, check that every in-page link `](#...)` matches a
  heading, no two headings produce the same anchor, and every relative file
  link points to an existing file.
- For Setup checklist or setup heading changes, check that the README list
  matches the first two levels of the issue template, and that the template
  covers every `###`, `####`, and `#####` heading under Setup. Compare with
  `diff` after normalizing the template: drop items indented by six or more
  spaces, remove `[ ] `, and strip the absolute README URL down to `#<anchor>`.
- Do not run `./setup.sh` as a validation step: it changes the machine by
  installing packages. Run it only when explicitly requested.
- Do not run `./repo-sync.sh` with the tracked inventory as a validation step:
  it clones many gigabytes into `~/dev/work/`. Test it from a copy with a small
  `repos/` inventory, and `REPOSITORIES_DIR` and `GITHUB_REPOSITORIES_DIR` set
  to temporary directories.

## Local conventions

- The checkout lives at `~/dev/work/dotfiles`.
- Keep work repositories under `~/dev/work/`. `repo-sync.sh` mirrors the GitLab
  namespace, for example `~/dev/work/gitlab-org/cli`, and links `~/dev/da` to
  `~/dev/work/gitlab-da` for fast access. This checkout stays at
  `~/dev/work/dotfiles`, so do not add `dnsmichi/dotfiles` to the inventory.
- Track public-safe work identity settings, including the Git author name,
  work email address, and public signing key. Keep credentials, private keys,
  and confidential work configuration local and untracked.
