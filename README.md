# Macbook Pro dotfiles and setup at work (GitLab)

1. **Focus**: Developer Advocacy with agentic AI, engineering, docs, tutorials and recordings.
1. **Software**: New and old productivity tools, AI agents, and frameworks, e.g. Ghostty, Starship, neovim, Mise, etc.
1. **Hardware**: Macbook Pro 14", M4 Max, 64 GB RAM, 1 TB (performance model).
1. **Remote office**: The Macbook is connected to @dnsmichi's remote office setup
with CalDigit TS5 Plus, Magic Keyboard, Apple Trackpad, Samsung Odyssey 49",
Razer soundbar, and more, described in the [all-remote workspace setup](https://dnsmichi.com/all-remote-workspace/).
1. **Security:** No credentials and keys in .env, .gitconfig, or other config files.

This is an opinionated setup, optimized for efficiency and productivity. Fork it and modify it for your own needs.

![Ghostty with Neovim and LazyVim editing repo-sync.sh on the left, and the Starship prompt with git log and eza output on the right](docs/images/ghostty-starship-neovim.png)

<details><summary>Archive:</summary>

- 2026-09: The setup with Oh-My-ZSH and Powerlevel10k on the previous M1 model is documented in [this blog post](https://dnsmichi.at/2022/03/11/new-zsh-theme-on-macos-powerlevel10k/) at [this commit](https://gitlab.com/dnsmichi/dotfiles/-/tree/701851b5cb36dc3fc2796e2e0f7fa3038fbd611a)
- 2023-05: The setup for the previous 16", 2019 Intel model can be found [at this commit](https://gitlab.com/dnsmichi/dotfiles/-/tree/4bd8993aad5e798fff3e67365f81407bb65e5b87). The setup is explained in-depth in [dotfiles - Document and automate your Macbook setup](https://about.gitlab.com/blog/2020/04/17/dotfiles-document-and-automate-your-macbook-setup/).

</details>

---

## What's inside

A quick overview to pick what is interesting for your own setup. Each area links to its details.

- **One switch for light and dark**: Ghostty, Starship, Neovim, and VS Code all follow
  the macOS appearance setting with matching themes. Switching macOS between light
  and dark mode switches every tool at once, which keeps maintenance simple and
  makes demos and screenshots easy to control.
- **One setup script**: [setup.sh](#run-setupsh) installs Homebrew and the Brewfile
  packages, and links the tracked configuration into your home folder, so edits
  land in this repository. Rerun it any time to update packages and restore links;
  it never overwrites local changes, and shows a diff instead.
- **Terminal**: [Ghostty](#terminal-and-shell) with tmux, and plain Zsh with a few
  small configuration files instead of a framework. [Herdr](#install-herdr) runs
  coding agents side by side. The Starship prompt, Atuin shell
  history, and zoxide keep it keyboard-driven and fast.
- **Editors**: [Neovim with LazyVim](#neovim-with-lazyvim) for the terminal, and
  [VS Code](#vs-code) with a tracked extension list.
- **Credentials**: [1Password](#1password-ssh-agent-and-cli) for SSH keys, commit
  signing, and API keys, so no secrets live on disk.
- **GitLab workflow**: the GitLab CLI and [repo-sync.sh](#gitlab-cli-and-repositories),
  which clones your groups and projects in one go.
- **Agentic AI**: [GitLab Duo, Claude, and Glean](#agentic-ai). Shared [agent skills](#agent-skills) and
  [global agent instructions](#global-agent-instructions) are linked into each tool,
  and [AGENTS.md](AGENTS.md) documents this repository's rules
  for coding agents.
- **Languages and tools**: [mise](#install-languages-with-mise) for Node.js, Python,
  Ruby, Go, Rust, and Java with Maven, and Homebrew for everything else in the [Brewfile](Brewfile).
- **macOS**: [opt-in preferences](#macos-preferences-for-efficiency) for keyboard,
  trackpad, Finder, and screenshots.

## Setup checklist

Follow the steps top down on a new Macbook. Each step builds on the previous one.
To track progress, [create an issue from the `new-macbook-setup` template](https://gitlab.com/dnsmichi/dotfiles/-/issues/new?issuable_template=new-macbook-setup),
which lists every step and sub-section as a tickable checklist.

1. [Base system](#base-system)
   1. [Endpoint management and apps](#endpoint-management-and-apps)
   1. [Command Line Tools](#command-line-tools)
   1. [Clone this repository](#clone-this-repository)
   1. [Install mise](#install-mise)
   1. [Run setup.sh](#run-setupsh)
   1. [Install languages with mise](#install-languages-with-mise)
1. [Credentials and GitLab](#credentials-and-gitlab)
   1. [1Password SSH agent and CLI](#1password-ssh-agent-and-cli)
   1. [GitLab CLI and repositories](#gitlab-cli-and-repositories)
1. [Agentic AI](#agentic-ai)
   1. [GitLab Duo Agent Platform](#gitlab-duo-agent-platform)
   1. [GitLab Duo CLI](#gitlab-duo-cli)
   1. [Claude](#claude)
   1. [Install Herdr](#install-herdr)
   1. [Glean](#glean)
   1. [Other agentic AI tools for integration guides](#other-agentic-ai-tools-for-integration-guides)
1. [Personal settings](#personal-settings)
   1. [macOS preferences for efficiency](#macos-preferences-for-efficiency)
   1. [App settings](#app-settings)
   1. [Bring back shell history and AI settings](#bring-back-shell-history-and-ai-settings)

## Setup

Step-by-step instructions for a new Macbook, grouped into four phases. Each phase
builds on the previous one, from a fresh macOS install to a fully configured workstation.

### Base system

Install the apps, compilers, and package managers, then link the tracked
configuration from this repository into the home directory.

#### Endpoint management and apps

The GitLab work environment uses endpoint management for Macbooks. Follow the [laptop management instructions](https://handbook.gitlab.com/handbook/eta/corporate-it/end-user-services/laptop-management/) to set up Okta, FileVault encryption, security profiles, and required packages (1Password, Chrome, Zoom, etc.) automatically.

Install the remaining apps manually. Their configuration is linked by `setup.sh` in a later step.

| Type            | Tools |
|-----------------|-------|
| Credentials     | [1Password](https://1password.com/product/mac/), [1Password for Safari/Chrome](https://apps.apple.com/us/app/1password-for-safari/id1569813296?) |
| Terminal        | [Ghostty](https://ghostty.org/download): enable automatic updates when asked |
| Editor          | [VS Code](https://code.visualstudio.com/download): its own updater controls the release cycle. [JetBrains IDE Toolbox](https://www.jetbrains.com/toolbox-app/) ([license required](https://handbook.gitlab.com/handbook/tools-and-tips/editors-and-ides/jetbrains-ides/licenses/) for IntelliJ IDEA, PyCharm, GoLand, RubyMine, CLion, RustRover, Rider, DataGrip, etc.) |
| Backup          | [Google Drive for Desktop](https://support.google.com/a/users/answer/13022292#drive_desktop_install) |
| Containers      | [Rancher Desktop](https://rancherdesktop.io/) |
| Browser         | [Google Chrome](https://www.google.com/chrome/), Safari |
| DevRel          | [Adobe Creative Cloud](https://www.adobe.com/apps/all/all-platforms/pdp/creative-cloud?source=apps) (Premiere Pro, etc.) - enterprise license, [Screen Studio](https://screen.studio/download) (approved license) - [handbook](https://handbook.gitlab.com/handbook/marketing/product-and-technical-marketing/developer-advocacy/content/#recording-with-screen-studio) |

Agentic AI tools are set up in [Agentic AI](#agentic-ai).

#### Command Line Tools

Install Git, compilers, and the macOS SDK with the Xcode Command Line Tools.
Open Ghostty and run:

```shell
xcode-select --install
```

The Command Line Tools are enough for all compilers used here, including
Neovim's treesitter parsers. Full Xcode is not needed: it requires an Apple
account login, which the GitLab-managed profile does not use.

#### Clone this repository

Clone this repository over HTTPS, which needs no credentials because the repository
is public.

```shell
mkdir -p ~/dev/work
cd ~/dev/work

git clone https://gitlab.com/dnsmichi/dotfiles.git
cd dotfiles
```

#### Install mise

Languages and frameworks are managed with [mise](https://mise.jdx.dev/getting-started.html),
for example, Node.js, Ruby, Python, etc. Install it before running `setup.sh`,
because the linked `.zshrc` activates mise in every new shell.

```shell
curl https://mise.run | sh
~/.local/bin/mise --version
```

#### Run setup.sh

```shell
./setup.sh
```

The script:

1. Checks for the Xcode Command Line Tools.
1. Installs [Homebrew](https://brew.sh/) when it is missing.
1. Installs and updates the packages in [Brewfile](Brewfile).
1. Links the tracked configuration into the home directory `~`, with the same
   paths as in this repository, e.g. `.config/starship.toml`.
1. Links each agentic skill under [skills/](skills/) into `~/.claude/skills/`,
   `~/.agents/skills/`, and `~/.gitlab/duo/skills/` for Claude Code, Codex, and
   GitLab Duo.
1. Clones the public [gitlab-org/ai/skills](https://gitlab.com/gitlab-org/ai/skills)
   into `~/dev/work/gitlab-org/ai/skills` when it is missing, and links the
   [selected upstream skills](#agent-skills) into the same three directories.
1. Links the [global agent instructions](#global-agent-instructions) in
   [.agents/AGENTS.md](.agents/AGENTS.md) into `~/.agents/AGENTS.md`,
   `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, and `~/.gitlab/duo/AGENTS.md`.

`setup.sh` is safe to rerun. It does not modify macOS defaults. If a link has
been replaced with a regular file, the script stops and shows a recursive diff
instead of overwriting local changes. Merge any wanted changes into this
repository, remove the local file, and rerun the script.

Open a new Ghostty window afterwards, so the linked shell configuration is loaded.

#### Install languages with mise

Globally installed languages are configured in [.config/mise/config.toml](.config/mise/config.toml).
Navigate into this repository and run:

```shell
mise install
```

### Credentials and GitLab

Connect 1Password for SSH keys, commit signing, and secrets, then authenticate
with GitLab.com and clone the repositories used for work.

#### 1Password SSH agent and CLI

Store private SSH keys in 1Password only, and never on disk.

Open 1Password `Settings > Developer`:

1. Tick `Use the SSH Agent`.
1. Select `Show title` for SSH keys, and `Open SSH URLs with Ghostty`.
1. In `Developer Integrations`, tick `Integrate with 1Password CLI`. The
   1Password CLI `op` is installed by the Brewfile, and unlocks with Touch ID.

`setup.sh` already linked the matching configuration:

- [.ssh/config](.ssh/config) uses the 1Password SSH agent and selects the public
  key [.ssh/gitlab_work.pub](.ssh/gitlab_work.pub) for gitlab.com. 1Password
  provides the private key.
- [.gitconfig](.gitconfig) signs commits with the same key through 1Password.

To retrieve other secrets on the terminal, see [Retrieve secrets with 1Password CLI](#retrieve-secrets-with-1password-cli).

##### Test the SSH key and commit signing

This repository keeps its HTTPS remote. The SSH key from 1Password still signs
commits and serves SSH connections to gitlab.com, so test both:

```shell
ssh -T git@gitlab.com
git commit --allow-empty -m "Test commit signing" && git log --show-signature -1
```

Remove the empty test commit with `git reset --soft HEAD~1` when it is not needed.

#### GitLab CLI and repositories

The GitLab CLI `glab` is installed by the [Brewfile](Brewfile). Authenticate against GitLab.com:

```shell
glab auth login --hostname gitlab.com --git-protocol https
```

Select `Web` and follow the OAuth browser popup to approve.

Git uses this login for HTTPS remotes on gitlab.com: [.gitconfig](.gitconfig) sets
`glab auth git-credential` as the credential helper, so no token is stored separately.
HTTPS also works for coding agents in a sandbox that cannot reach the 1Password SSH agent.

Then clone the GitLab groups and projects:

```shell
./repo-sync.sh
```

[repo-sync.sh](repo-sync.sh) clones repositories into
`~/dev/work/<group>/<subgroup>/<project>`, based on two inventories:

- [repos/groups.txt](repos/groups.txt): groups cloned recursively,
  including subgroups. Archived projects and projects shared from other groups are skipped.
- [repos/projects.txt](repos/projects.txt): individually selected projects.

Selected GitHub projects in [repos/github.txt](repos/github.txt), such as Herdr,
go into `~/dev/github/<owner>/<repository>` over HTTPS. Set
`GITHUB_REPOSITORIES_DIR` to clone them somewhere else.

For fast typing, the script also links `~/dev/da` to `~/dev/work/gitlab-da`
for Developer Advocacy work. Shortcuts are listed in `SHORTCUTS` at the top
of the script; existing folders or other links at that path are reported, never replaced.

The script is safe to rerun. Existing clones are fetched and fast-forwarded when
their working tree is clean; repositories with local changes or diverged branches
are reported and left alone. Set `REPOSITORIES_DIR` to clone somewhere else.

Private projects whose paths are already publicly known can stay in the tracked
lists. Keep other private or confidential paths in `repos/groups.local.txt`,
`repos/projects.local.txt`, and `repos/github.local.txt`, which use the same
format and are not tracked.

### Agentic AI

Agentic AI tools for daily work, demos, and integration guides.
`setup.sh` already linked the agentic skills from [skills/](skills/) for all tools below.

#### GitLab Duo Agent Platform

Provisioned access as team member, and Developer Advocate in [gitlab.com/gitlab-da](https://gitlab.com/gitlab-da).
See the [GitLab Duo Agent Platform docs](https://docs.gitlab.com/user/duo_agent_platform/).

#### GitLab Duo CLI

Included in `glab`. The [ZSH alias](.config/zsh/aliases.zsh) `duo` runs `glab duo cli`.
See [GitLab Duo CLI in the Dev Advocacy Handbook](https://handbook.gitlab.com/handbook/marketing/product-and-technical-marketing/developer-advocacy/dev-environments/#gitlab-duo-cli).

#### Claude

Follow the [Developer Advocacy handbook](https://handbook.gitlab.com/handbook/marketing/product-and-technical-marketing/developer-advocacy/dev-environments/#claude-code),
and the [Claude handbook page](https://handbook.gitlab.com/handbook/tools-and-tips/ai/claude/) for Claude Desktop.

```shell
curl -fsSL https://claude.ai/install.sh | bash
```

Run `claude` and set the following:

1. Theme / text style: `Auto` to follow Ghostty and Starship defaults.
1. Login method: Account with subscription. Follow the OAuth login popup.

See [Claude Code settings](docs/claude-settings.md) for the permissions, model, and sandbox
settings in `~/.claude/settings.json`.

#### Install Herdr

[Herdr](https://herdr.dev/) is a desktop app for coding agents, with spaces,
tabs, and an agents list that shows which agent is waiting for you. Start with
Herdr when learning to run agents in parallel.

Download the DMG from [herdr.dev/download](https://herdr.dev/download/) and drag
Herdr to `Applications`. Open it once: it installs herdr-core (`hc`), links
`herdr-app` and `hc` into `~/.local/bin`, and creates `~/.config/herdr-app`.
It updates itself and herdr-core automatically.

Herdr creates its own `settings.json`, so move it aside and rerun `setup.sh` to
link the tracked one:

```shell
mv ~/.config/herdr-app/settings.json ~/.config/herdr-app/settings.json.orig
./setup.sh
```

[Rex](https://www.superlogical.com/rex) by Superlogical is a candidate to evaluate
as an alternative agent workspace. It defines the OSC 7501 status protocol that
Herdr reads. Not installed or configured here yet.

#### Glean

Follow the [handbook](https://handbook.gitlab.com/handbook/eta/ai/tools/glean/) for access and setup.
Install the [Glean Desktop app](https://www.glean.com/download) for local work.

Open Glean settings in `Desktop` and disable `Show in menu bar`. It might accidentally show internal
docs/calendar invites in a screenshare. For the Chrome plugin, disable Glean as default new tab page
for the same reasons.

#### Other agentic AI tools for integration guides

Follow the [Developer Advocacy handbook](https://handbook.gitlab.com/handbook/marketing/product-and-technical-marketing/developer-advocacy/dev-environments/#codex).
Codex is installed with the Node.js version managed by mise, so reinstall it after
Node.js upgrades.

```shell
npm install -g @openai/codex
```

Cursor, Kiro, Devin, etc. are installed manually when required, e.g. for testing [GitLab MCP Server](https://docs.gitlab.com/user/model_context_protocol/mcp_server/) client tools.

### Personal settings

Personal preferences for macOS and apps, and restoring data from the previous Macbook.
None of these steps are required for the tools above to work.

#### macOS preferences for efficiency

macOS preferences live in [.macos](.macos). Review the script before
applying it, then run:

```shell
zsh .macos
```

It covers keyboard and trackpad behavior, Finder paths and extensions, Dock
visibility, immediate authentication after sleep, screenshots, muted system
UI sounds, and the macOS application firewall. It does not change shell
startup files, power settings, hostnames, hidden system directories, or
application-specific preferences. Log out and back in to apply all changes.

##### Passwordless sudo (optional)

Use `visudo`, which checks the syntax before saving. A broken sudoers file
locks you out of `sudo`.

```shell
sudo visudo -f /private/etc/sudoers.d/michael
```

```text
michael ALL=(ALL) NOPASSWD: ALL
```

#### App settings

##### TinyCast: Launcher and emoji picker

[TinyCast](https://tinycast.dev/) is installed by the [Brewfile](Brewfile). It provides app
launcher, search and emoji picker as a Spotlight alternative. The current shortcuts are:

- `Cmd+Space` launches TinyCast.
- `Option+2` opens the emoji picker.

On a fresh macOS setup:

1. Open `Settings > Keyboard > Keyboard Shortcuts`.
1. Disable the Spotlight shortcuts so `Cmd+Space` can launch TinyCast.
1. Start TinyCast and confirm its launcher shortcut is `Cmd+Space`.
1. Open TinyCast, search for **Settings**, and open it.
1. Select **Emoji & Symbols**.
1. Enable **Search Emoji & Symbols**, click its shortcut field, and press `Option+2`.

##### VS Code extensions

Enable the VS Code CLI `code` first. Open VS Code:
`Command Palette → Shell Command: Install 'code' command in PATH`

Install the tracked extension inventory from [vscode/extensions.txt](vscode/extensions.txt):

```shell
bash ./vscode-extensions-install.sh
```

##### 1Password keyboard collision

**1Password** overrides the screenshot shortcut `cmd+shift+4+space` by default with `shift+cmd+space`.
Clear it in `1Password → Settings → General → Global keyboard shortcuts → Show Quick Access`.

##### Finder sidebar

Open Finder and navigate into `Settings > Sidebar` to add

- User home (user name)
- System root (Macbook name)

##### Zoom settings and permissions

Follow the [tools and tips handbook for Zoom](https://handbook.gitlab.com/handbook/tools-and-tips/zoom/),
and apply these additional settings:

1. `Settings > Meetings & webinars`: Untick `Ask me to confirm when leaving`.
1. `Settings > Meetings & webinars`: Tick `Keep my microphone muted`.
1. `Settings > Keyboard Shortcuts`: Mute/Unmute my audio: `option 1`.

Grant the macOS permissions from inside Zoom, so macOS prompts for each one when it is needed:

1. Start Zoom and open a new meeting.
1. Allow microphone input and audio output when asked.
1. Share your screen. Zoom asks for screen recording access; click through to
   `System Settings > Privacy & Security > Screen & System Audio Recording`,
   enable Zoom, and restart Zoom when asked.

##### Rancher Desktop startup

Start Rancher Desktop with macOS login, so containers are ready without opening the app.
Open `Preferences > Application > Behavior` and set:

1. `Startup`: Tick `Automatically start at login`.
1. `Background`: Tick `Start in the background`.

##### Elgato Key Lights, Facecam, and Prompter

Install [Elgato Control Center](https://www.elgato.com/ww/en/s/downloads) for the
Key Lights, and Elgato Camera Hub for the Facecam and Prompter, from the Elgato downloads page.

Open Elgato Control Center from the menu bar and let it search for lights. Lights on
the same network are found automatically and flash when they are found.

If a light is not found:

1. Keep the Mac on the same router as the lights, not a guest network.
1. Pair new or reset lights from the macOS Wi-Fi menu under `New Accessory`.
   Key Light MK.I only supports 2.4 GHz Wi-Fi.
1. Reset a light as a last resort: hold the power button for 10 seconds until it
   blinks 3 times, then pair it again.

The Prompter is not a native macOS display. It needs the DisplayLink software, which
Camera Hub points to during setup. Grant it the permissions it asks for, such as
screen recording, so the Prompter shows up as a second display.

#### Bring back shell history and AI settings

Download the latest encrypted backup from Google Drive and follow
[Restore an encrypted backup](#restore-an-encrypted-backup). Copy back only what is needed, for example
`.zsh_history` and personal AI tool configuration, then import the shell history
into Atuin:

```shell
atuin import auto
```

## Contributing to GitLab

Tools and setup for contributing to GitLab itself.
They build on [mise](#install-mise) and the [`gitlab-org/gitlab` clone](#gitlab-cli-and-repositories)
from the Setup steps.

### Caproni for GitLab Development

Follow the [Getting started guide](https://gitlab-org.gitlab.io/caproni/getting-started/).

Install `copier` and Rosetta for edit mode.

```shell
softwareupdate --install-rosetta --agree-to-license
```

Then continue the [Caproni for GitLab guide](https://gitlab-org.gitlab.io/caproni/gitlab/).



### GitLab Development Kit (GDK)

Follow the [one-line installation](https://gitlab.com/gitlab-org/gitlab-development-kit/-/tree/main/doc?ref_type=heads#one-line-installation) and use [mise](https://gitlab.com/gitlab-org/gitlab-development-kit/-/blob/main/doc/howto/mise.md).

Alternatively, use [GDK-in-a-box](https://docs.gitlab.com/development/contributing/first_contribution/configure-dev-env-gdk-in-a-box/) with Docker containers.

TODO: Use [Caproni for GitLab](https://gitlab-org.gitlab.io/caproni/gitlab/) to develop GitLab locally in a Kubernetes cluster with edit mode.

### GitLab Docs

The CI/CD pipelines for GitLab docs use [linting](https://docs.gitlab.com/ee/development/documentation/testing.html#install-linters) which can be installed locally to test problems faster.

```shell
yarn global add markdownlint-cli2
yarn global add markdownlint-cli

mise plugin add vale && mise install vale
```

The [VS Code editor integration](https://docs.gitlab.com/ee/development/documentation/testing.html#configure-editors) is managed through [vscode-extensions-install.sh](vscode-extensions-install.sh).

```shell
cd ~/dev/work/gitlab-org/gitlab

yarn install

./scripts/lint-doc.sh
```

## Reference

What is configured, where the configuration lives, and how to use it after setup.

### Terminal and shell

The terminal, shell, and prompt tools used every day, and their tracked configuration.

| Type            | Tools |
|-----------------|-------|
| Terminal app    | [Ghostty](https://ghostty.org/) |
| Multiplexer     | [tmux](https://github.com/tmux/tmux) |
| Agent workspace | [Herdr](https://herdr.dev/) |
| Shell           | ZSH and [Starship](https://starship.rs/) |
| Shell history   | [Atuin](https://atuin.sh/) (`Ctrl-R`) in addition to ZSH history (`cursor up/down`) |
| Navigation      | [zoxide](https://github.com/ajeetdsouza/zoxide) (`z <dir>`) and [fzf](https://github.com/junegunn/fzf) |
| Editor          | [Neovim](https://neovim.io/) aliased to `vim` |

The [Brewfile](Brewfile) installs `JetBrainsMono Nerd Font`, which provides the optional
symbols used by Starship and Ghostty.

#### Ghostty

Ghostty's tracked configuration lives in [.config/ghostty](.config/ghostty)
and uses matching light and dark themes based on the macOS appearance setting.

#### Herdr

![Herdr with the Gruvbox light theme: spaces and the agents list on the left, and Claude Code running in the dotfiles space](docs/images/herdr-agents-claude-code.png)

Herdr does not read the Ghostty configuration. Its tracked settings live in
[.config/herdr-app/settings.json](.config/herdr-app/settings.json): no usage
analytics, and a larger zoom for the panels, with the JetBrains Mono Nerd Font at a
smaller size so the terminal text matches Ghostty.
The Gruvbox Hard themes in [.config/herdr-app/themes](.config/herdr-app/themes)
are converted from Ghostty's, and follow the macOS appearance setting like Ghostty.
One color differs: Herdr cannot change the text color of a selection, so the light
theme highlights selections in light beige (`#d5c4a1`) instead of Ghostty's dark
highlight, which would hide the dark text. Changes apply live.
[.config/herdr-app/programs.json](.config/herdr-app/programs.json) adds GitLab Duo
CLI to the `+` menu as `glab duo cli`, because the launcher does not expand the
`duo` alias. Its icon is the `tanuki-ai` icon from GitLab's Pajamas icon set,
unchanged, in [.config/herdr-app/my-icons](.config/herdr-app/my-icons), because
Herdr rewrites its own `icons/` folder. To pick another GitLab icon, see the
[Pajamas iconography guide](https://design.gitlab.com/product-foundations/iconography)
and fetch the SVG from [`packages/gitlab-svgs/sprite_icons/` in design.gitlab.com](https://gitlab.com/gitlab-org/gitlab-services/design.gitlab.com/-/tree/main/packages/gitlab-svgs/sprite_icons),
for example:

```shell
glab api "projects/gitlab-org%2Fgitlab-services%2Fdesign.gitlab.com/repository/files/packages%2Fgitlab-svgs%2Fsprite_icons%2Ftanuki-ai.svg/raw?ref=main" \
  > .config/herdr-app/my-icons/gitlab-duo.svg
```

Pajamas icons are one-colour glyphs, so use `"tint": true` with a `tile` in
`programs.json`. Herdr does not load icons through symlinks, so `setup.sh`
copies them instead of linking. The other files in `~/.config/herdr-app` are written by Herdr and stay untracked.

Agents appear in the agents list when they report their status with
[OSC 7501, the Program Status Protocol](https://www.superlogical.com/rex/docs/build/program-status);
Herdr does not guess it from the screen. Claude Code reports it natively. GitLab Duo
CLI reports it as `gitlab-duo` once [gitlab-lsp!4587](https://gitlab.com/gitlab-org/editor-extensions/gitlab-lsp/-/merge_requests/4587)
ships. To check what a terminal reports, run `hc ls` and `hc get <terminal>`.
`herdr-app --skill` and `hc --skill` print manuals for coding agents.

##### Mods and layout

Personal mods and the layout live in [.config/herdr-app/mods](.config/herdr-app/mods)
and [.config/herdr-app/layouts](.config/herdr-app/layouts). `setup.sh` copies
them, like the icons, until it is tested whether Herdr loads them through symlinks:

| Name | Why | How |
| --- | --- | --- |
| `my-sheet-side` | Find spaces and their agents by project folder. | Clone of the shipped `sheet-side` sidebar. Groups spaces by their folder below `~/dev/work/`, lists each space's agents with GitLab status icons, and has foldable and pinnable groups. Local and remote machines get their own panels. Stays under Herdr's [Apache License 2.0](https://github.com/herdrdev/herdr); the changed files say what changed. |
| `my-sheet-tabs`, `my-sheet-pane` | See agent status at a glance in tabs and pane headers. | Clones of the shipped tab bar and pane header with 16px status icons in GitLab colors. The pane header keeps its split, zoom, and close actions visible. |
| `my-status-strip` | Machine load and running work in one line. | CPU, RAM, and disk use from the shipped `machine-stats` mod, and counts of Git worktrees, Docker containers, and agents. |
| `my-toast` | Know which agent finished or needs you, and why. | Notifications with the agent's task or question and where it runs. Agent notifications stay open until dismissed, looked at, or the agent continues, with at most 3 at once. |
| `gitlab-inbox` | Work on merge requests, issues, and to-do items without leaving Herdr. | Tabs from `glab api`, grouped by what you do next (review, fix, respond, merge). One pipeline icon per merge request shows stages and jobs on hover. Actions open an item or ask GitLab Duo CLI or Claude Code about it in a new tab, in the project's local clone under `~/dev/work/<project path>` when it exists. Opens on the items that need you, with a filter to show all. |
| `gitlab-preview` | Read a merge request, issue, pipeline, job, or GitLab Duo session without a browser. | A native window laid out like the GitLab page: state, description, comment threads with indented replies, and a sidebar with people, labels, and details. Opens from GitLab links in terminals. Esc or the close button closes it; HTML comments stay hidden, and text is selectable. |
| `dap-sessions` | See which GitLab Duo Agent Platform sessions wait for you. | The GitLab Duo sessions panel from `glab api graphql`: agent name, status, where each session started (Duo CLI, web chat, a trigger, or another flow), a count of sessions waiting for input, and a link to each. Opens on the sessions that need you. Session goals stay hidden until you toggle them, because they show work content. |
| `auto-changes` | Review what an agent changes while it works. | Opens the tab's diff pane (Herdr's `git-diff`) when an agent starts changing files, once per working stretch. Draws nothing; placed as a 0px block in the layout. |
| `my-stack-tabs` | Labeled tabs for a layout stack. | Replaces Herdr's built-in strip, which shows numbers. |
| `my-main.json` | One layout for agents, GitLab work, and files. | Clone of the `main` layout: spaces, files, and Git as tabs on the left; the status strip, GitLab inbox, and GitLab Duo sessions on the right. |

Example: a merge request opened from a terminal link in the `gitlab-preview` window, with the GitLab inbox and the GitLab Duo sessions panel on the right.

![The gitlab-preview window with a merge request: pipeline stages, comment threads, and close, refresh, and open-in-browser buttons, next to the GitLab inbox and the GitLab Duo sessions panel](docs/images/herdr-gitlab-preview.png)

Each mod's `icons/` folder has a `LICENSE.md` with the source, copyright, and license
of its icons.

Edit a mod in the repository, rerun `setup.sh`, and run `herdr-app check <mod folder>`.
Herdr writes `gpui-kit.d.ts` and `jsconfig.json` into each mod folder; they stay untracked.

##### Scripts

Scripts for agent hooks live in [.local/bin](.local/bin), linked into
`~/.local/bin`, so they stay outside the folder Herdr owns:

| Name | Why | How |
| --- | --- | --- |
| `my-herdr-tab-mr-name` | Name tabs after the merge request you work on. | Renames the current tab to `Review <iid>` or `MR <iid>` when a prompt references a merge request. Port of the [herdr auto rename hook](https://gitlab.com/jessieay/jessieay/-/snippets/6073662) by Jessie Young. Not hooked up by default, because the renames were distracting; to use it, add a `UserPromptSubmit` hook that runs it to the plugin's `hooks.json`. |
| `my-herdr-resume` | Bring Claude Code and GitLab Duo CLI sessions back after a reboot. | Neither reports a resume command yet ([anthropics/claude-code#112408](https://github.com/anthropics/claude-code/issues/112408), [gitlab-lsp#4022](https://gitlab.com/gitlab-org/editor-extensions/gitlab-lsp/-/work_items/4022)), so the hooks report `claude --resume <session>` or `glab duo cli --existing-session-id <session>` with [OSC 7577](https://www.superlogical.com/rex/docs/build/program-resume), and herdr-core runs it when it recovers the terminal. Quitting the agent clears it. |
| `my-herdr-review-split` | Review a change with editor, diff, and terminal in one tab. | Arranges the tab with Herdr's `file-editor` and `git-diff` side by side on top and the terminal below. The Files and Git panels reuse these panes instead of splitting new ones. |

##### Hooks

Agent hooks call the scripts above, so Herdr knows how to resume each session:

| Name | Why | How |
| --- | --- | --- |
| Claude Code `SessionStart`, `UserPromptSubmit` | Report the resume command of the current session. | Runs `my-herdr-resume save`. Comes from the `herdr-hooks` plugin below, so `~/.claude/settings.json` stays a local file. |
| Claude Code `SessionEnd` | Quitting the agent does not bring it back after a reboot. | Runs `my-herdr-resume forget`. |
| GitLab Duo CLI `SessionStart` | Report the resume command right away, because Duo CLI has no prompt hook. | Runs `my-herdr-resume save` from `~/.gitlab/duo/hooks.json`, which `setup.sh` links to [.gitlab/duo/hooks.json](.gitlab/duo/hooks.json). Duo CLI creates the session on start, and an empty session resumes fine. |
| GitLab Duo CLI `SessionEnd` | Quitting the agent does not bring it back after a reboot. | Runs `my-herdr-resume forget`. |

##### Plugins

| Name | Why | How |
| --- | --- | --- |
| `herdr-hooks` | Keep the Claude Code hooks tracked, without tracking `~/.claude/settings.json`. | Claude Code plugin in [claude-plugins/herdr-hooks](claude-plugins/herdr-hooks), listed in the local marketplace [.claude-plugin/marketplace.json](.claude-plugin/marketplace.json). Claude Code loads it from the repository folder, so edits apply in the next session, or after `/reload-plugins`, without reinstalling. |

Install it once from the local marketplace in this repository:

```shell
claude plugin marketplace add ~/dev/work/dotfiles
claude plugin install herdr-hooks@dotfiles --scope user
```

Only sessions that ran the hook report a resume command: a session started before
the hook was installed or changed needs `/reload-plugins` or a restart first. After
the first reboot with the hook, Claude Code and Codex tabs came back on their own
(Codex reports its own resume command), and older sessions came back as a shell.
For those, `my-herdr-resume restore` types the saved `cd <folder> && <resume command>` into
each terminal that is back at a shell and has a saved session. When that session is
already open in another terminal, it prints a warning with the resume command in the
shell instead, so you can run it there if you want a second copy.

#### Starship

Starship's configuration lives in [.config/starship.toml](.config/starship.toml).
It uses the same colors as Ghostty, supports light and dark themes, and is
configured to match a GitLab work profile.

#### ZSH history with Atuin

Press `Ctrl-R` to search history with Atuin. Up and Down keep Zsh's native
history navigation. [Native history settings](.config/zsh/history.zsh) save
commands incrementally to `~/.zsh_history`, without importing commands from
other active terminal sessions into the current shell.

#### ZSH completion and editor

[Completion settings](.config/zsh/completions.zsh) load Homebrew completions
and initialize Zsh's completion system. Tab offers case-insensitive matching,
then partial and substring matching, with selectable, grouped results.
The completion cache lives under `${XDG_CACHE_HOME:-$HOME/.cache}/zsh`.

`.zshrc` loads history, key bindings, completion, aliases, and functions explicitly,
followed by tool integrations. Syntax highlighting loads last. `EDITOR` and `VISUAL`
are both set to `nvim` for commands that open an external editor.

[Key bindings](.config/zsh/keybindings.zsh) select emacs-style line editing.
Otherwise Zsh switches to vi mode because `EDITOR` is `nvim`, and `Cmd+Left/Right`
stop working: Ghostty sends them as `Ctrl-A` and `Ctrl-E`. The file also maps
Home and End (`Fn+Left/Right`) to the line start and end, and forward delete
(`Fn+Backspace`) to delete the character under the cursor. Plain Zsh does not
bind these keys.

### Editors

Neovim and VS Code configuration, both following the macOS light and dark appearance.

#### Neovim with LazyVim

The setup started off a fresh git clone following the [LazyVim docs](https://www.lazyvim.org/installation).
[.config/nvim](.config/nvim) is modified and linked into the home directory. The editor uses the
Gruvbox hard-contrast theme and follows the macOS light/dark appearance setting,
matching the Ghostty themes.

LazyVim compiles treesitter parsers with the Command Line Tools. If compiling
fails, see [treesitter troubleshooting](#neovim-lazyvim-fails-to-compile-treesitter-plugins).

#### VS Code

VS Code user settings are tracked in [.config/vscode/settings.json](.config/vscode/settings.json).
`setup.sh` links that file to VS Code's macOS user-settings location.
The editor follows macOS light and dark appearance automatically, using the built-in
Light Modern and Dark Modern themes.

### Global agent instructions

[.agents/AGENTS.md](.agents/AGENTS.md) holds the working preferences that every
coding agent follows in every project, such as asking before remote mutations.

The file is linked to `~/.agents/AGENTS.md`, the shared location that
already holds the linked skills, and to each tool's global instructions file:

| Tool | Global instructions |
|------|---------------------|
| Claude Code | `~/.claude/CLAUDE.md` |
| Codex | [`~/.codex/AGENTS.md`](https://learn.chatgpt.com/docs/agent-configuration/agents-md), unless `CODEX_HOME` is set; `AGENTS.override.md` takes precedence |
| GitLab Duo CLI | [`~/.gitlab/duo/AGENTS.md`](https://docs.gitlab.com/user/duo_agent_platform/customize/agents_md/), unless `GLAB_CONFIG_DIR` or `XDG_CONFIG_HOME` is set |

Edit the file in this repository, not through a link; every tool picks up the
change in its next session. Keep it public-safe and general: project rules
belong in each project's `AGENTS.md`, like [AGENTS.md](AGENTS.md) for this
repository.

### Agent skills

[skills/](skills/) holds public, reusable agent skills. `setup.sh` links each one
for Claude Code, Codex, and GitLab Duo.

| Skill | Purpose |
|-------|---------|
| [correctness-guard](skills/correctness-guard/SKILL.md) | Fact-first, uncertainty-aware answers for evidence-sensitive tasks |
| [herdr-mods](skills/herdr-mods/SKILL.md) | Create, debug, and maintain the Herdr mods and layouts tracked in this repository |
| [screenshot-redaction](skills/screenshot-redaction/SKILL.md) | Cover personal data in screenshots with solid ImageMagick boxes before sharing |
| [tone-of-voice](skills/tone-of-voice/SKILL.md) | Michael's writing voice for posts, talks, and documentation |
| [worktree-cleanup](skills/worktree-cleanup/SKILL.md) | Remove worktrees whose merge requests are merged or closed, with their Docker Compose containers and networks, and list the ones to keep |

`setup.sh` also links these skills unchanged from the
[gitlab-org/ai/skills](https://gitlab.com/gitlab-org/ai/skills) clone, listed in
`GITLAB_AI_SKILLS` at the top of the script. [repo-sync.sh](#gitlab-cli-and-repositories)
keeps the clone up to date, so the skills update with it:

| Skill | Purpose |
|-------|---------|
| [glab](https://gitlab.com/gitlab-org/ai/skills/-/tree/main/skills/glab) | GitLab CLI workflows for merge requests, issues, pipelines, and the API |
| [gitlab-pipeline-watch](https://gitlab.com/gitlab-org/ai/skills/-/tree/main/skills/gitlab-pipeline-watch) | Watch merge request pipelines and react to state changes |
| [gitlab-babysit-mr](https://gitlab.com/gitlab-org/ai/skills/-/tree/main/skills/gitlab-babysit-mr) | Keep a merge request pipeline green: classify failures, retry, and light fixes |
| [handoff](https://gitlab.com/gitlab-org/ai/skills/-/tree/main/skills/handoff) | Compact a session into a handoff document for a fresh agent |
| [gitlab-docs-change](https://gitlab.com/gitlab-org/ai/skills/-/tree/main/skills/gitlab-docs-change) | Plan, write, and open a GitLab documentation change |
| [gitlab-docs-review](https://gitlab.com/gitlab-org/ai/skills/-/tree/main/skills/gitlab-docs-review) | Review a GitLab documentation change like a technical writer |

To adapt an upstream skill, copy it into [skills/](skills/), remove it from
`GITLAB_AI_SKILLS`, delete its three old links, and rerun `setup.sh`.

### Retrieve secrets with 1Password CLI

Secrets are addressed with references in the format `op://<vault>/<item>/<field>`.
Short item names without spaces are easier to type.

Find the vault and item name:

```shell
op item list --format json | jq -r '.[] | select(.title | test("example"; "i")) | "\(.vault.name)\t\(.title)"'
```

List the field names of an item, without printing their values:

```shell
op item get example-api-key --vault <vault> --format json | jq -r '.fields[].label'
```

Pipe a secret into a command, so it never shows on screen or in shell history:

```shell
op read "op://<vault>/example-api-key/password" | some-cli login --with-api-key
```

## Maintenance

Recurring tasks to keep this repository and the backups up to date.

### Update the VS Code extension inventory

After installing extensions manually, discover what is present with:

```shell
bash ./vscode-extensions-install.sh --discover
```

Review the result, then update the tracked inventory from the installed set with:

```shell
bash ./vscode-extensions-install.sh --update-inventory
```

Review the generated inventory before committing it; manually installed extensions
can be adopted later without changing the script.

### Backup

Use [Google Drive for Desktop](https://support.google.com/a/users/answer/13022292),
[Chrome profile sync](https://support.google.com/chrome/answer/165139),
and [1Password for credentials/SSH keys](https://www.1password.dev/ssh/manage-keys).

Keep personal `.codex`, `.claude`, etc. agentic AI tools configuration in the home
directory and private backups. Do not symlink these configurations into this
public repository. Public, reusable skills can be linked from `skills/`, and the
public-safe [global agent instructions](#global-agent-instructions) from `.agents/AGENTS.md`.

Close applications that write to these directories before copying. Run this
from the home directory, adjusting the source list for files that exist on the
machine. Each backup gets a new directory outside the repository:

```shell
cd "$HOME"
umask 077
backup_dir="$HOME/backup/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$backup_dir/home"
cp -RL .ssh .env .claude .codex .agents .config \
  .zsh_history .claude.json .ansible "$backup_dir/home/"
```

`cp -RL` copies the files behind symlinks, including linked dotfiles and skills.
Review any copy errors before continuing; running applications can leave sockets
that cannot be copied. This is a backup of the selected paths, not the whole home
directory.

Create a tarball, then encrypt it with `7z` from the Brewfile's `p7zip` package:

```shell
tar -czf "$backup_dir/home.tar.gz" -C "$backup_dir" home
7z a -t7z -mhe=on -p "$backup_dir/home.tar.gz.7z" "$backup_dir/home.tar.gz"
7z t "$backup_dir/home.tar.gz.7z"
```

Enter a strong password at the prompt and save it in 1Password. Upload only
`home.tar.gz.7z` to Google Drive after verification succeeds.

### Restore an encrypted backup

Download the encrypted archive and extract it into a new local directory.
Replace the archive path below with the downloaded file:

```shell
mkdir -p "$HOME/backup"
restore_dir="$(mktemp -d "$HOME/backup/restore.XXXXXX")"
7z x /path/to/home.tar.gz.7z -o"$restore_dir"
tar -xzf "$restore_dir/home.tar.gz" -C "$restore_dir"
```

Inspect the restored files in `"$restore_dir/home"` before copying anything back
into the home directory. Do not copy back files that `setup.sh` manages as links,
such as `.zshrc` or `.config/starship.toml`.

## Troubleshooting

Problems seen on this and previous Macbooks, with their causes and fixes.

### Zsh warns about insecure completion directories

When opening Ghostty, Zsh may prompt:

```text
zsh compinit: insecure directories, run compaudit for list.
Ignore insecure directories and continue [y] or abort compinit [n]?
```

Run the following to identify the affected directories:

```shell
autoload -Uz compaudit
compaudit
```

`/opt/homebrew/share` is owned by the current user but
group-writable. Check its permissions and remove group write access:

```shell
ls -ld /opt/homebrew/share
chmod g-w /opt/homebrew/share
```

Run `compaudit` again; no output means the check passed. Open a new Ghostty
tab to confirm completion initializes without prompting. This fix needs no
`sudo`, recursive permission changes, or completion-cache deletion.

If the audit lists different paths, inspect their ownership and permissions
before changing them. Keep the normal `compinit` security checks enabled.
See [Homebrew's Zsh completion guidance](https://docs.brew.sh/Shell-Completion#zsh).

### neovim lazyvim fails to compile treesitter plugins

macOS SDK mismatches can cause the treesitter plugins to fail to compile
against the current macOS version:

```text
/Library/Developer/CommandLineTools/SDKs/MacOSX27.0.sdk/usr/lib/libSystem.B.tbd:4:20: error: unknown architecture
                   arm64e.x1-macos, arm64e.x1-maccatalyst ]
                   ^~~~~~~~~~~~~~~
 in '/Library/Developer/CommandLineTools/SDKs/MacOSX27.0.sdk/usr/lib/libSystem.tbd'
clang: error: linker command failed with exit code 1 (use -v to see invocation)
```

**Cause:** `/Library/Developer/CommandLineTools/SDKs/` holds a leftover `MacOSX27.0.sdk`.
The Command Line Tools 26.6 update added `MacOSX26.5.sdk` but left the old one in place.
`xcrun` always picks the newest SDK, so `clang` uses the 27.0 SDK.
The installed linker is older and can't read it. That's the unknown architecture `arm64e.x1-macos` error.

**Workaround:** [.zshrc](.zshrc) points the compiler at the matching SDK with
`export SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk`.
Update the path there when the SDK version changes. Open a new terminal, start `nvim`,
and run `:TSUpdate`, or `:TSInstall! yaml` for just the parser that failed.

**Permanent fix:** remove the leftover SDK, then remove the `SDKROOT` workaround from `.zshrc`:

```shell
sudo rm -rf /Library/Developer/CommandLineTools/SDKs/MacOSX27.0.sdk /Library/Developer/CommandLineTools/SDKs/MacOSX27.sdk
```

### Ghostty cannot remove protected files

If Ghostty needs to remove protected application data, such as leftover
files under `~/Library/`, grant it access in:

`System Settings > Privacy & Security > Full Disk Access`

Enable Ghostty, restart it, and rerun the cleanup command. `sudo` alone cannot
bypass macOS privacy protection for these directories.

### Microphone stops working in Zoom

A USB audio device can stop sending input after another app restarts or reconnects
devices, for example Elgato Camera Hub. The setup here uses a Shure SM7B with a
Cloudlifter CL-1 and a PreSonus Studio 24c USB audio interface. Zoom still shows the
microphone, but the input level in `System Settings > Sound > Input` stays flat.

Restart the macOS audio service. macOS starts it again immediately:

```shell
sudo killall coreaudiod
```

Then rejoin the Zoom meeting, and check that the microphone is still selected
next to the **Mute** button.

### Notifications only show in Notification Center

Chrome notifications, for example from Google Calendar, fire but no banner appears.
They pile up in Notification Center, and are only visible after clicking the date
in the menu bar. Slack and other apps behave the same way.

**Cause:** DisplayLink Manager drives the Elgato Prompter. While it is active, macOS
treats the Mac as mirroring or sharing its display, and suppresses banners. The
DisplayLink Manager icon in the menu bar looks like a screen sharing indicator.

**Fix:** Allow notifications while mirroring:

`System Settings > Notifications > Show Notifications > when mirroring or sharing the display > Allow Notifications`

The setting is global and applies to all apps. If banners are still missing,
check these as well:

- The Chrome alert style in `System Settings > Notifications > Google Chrome` is Banners or Alerts, not None.
- No Focus mode is active in Control Center.
- The Google Calendar event uses the **Notification** type, not **Email**.

**Caveat:** With this setting enabled, notification previews appear on every
mirrored or shared display, including the Prompter, a projector, or a screen share.
Before talks and recordings that mirror the screen, turn on a Focus mode. To still
get Calendar reminders, add Chrome under `System Settings > Focus > Allowed Apps`.

### DNS troubleshooting

If DNS causes problems on macOS:

```shell
sudo dscacheutil -flushcache
sudo killall -HUP mDNSResponder
sudo killall -9 mDNSResponder
```

### Homebrew binary incompatibilities after macOS upgrades

On major version upgrades, binaries might be incompatible or need a local rebuild.
You can enforce a reinstall by running the two commands below, the second command
only reinstalls all application casks.

```shell
brew reinstall $(brew list)

brew reinstall $(brew list --cask)
```

When compilers break, reinstall the Command Line Tools.

```shell
sudo rm -rf /Library/Developer/CommandLineTools
sudo xcode-select --install
```

### Git xcrun errors on macOS upgrades

After macOS upgrades, Git and other developer tools may fail with:

```text
xcrun: error: invalid active developer path
```

Reinstall the Command Line Tools and explicitly agree to their terms of service:

```shell
xcode-select --install
```

### Settings do not work after upgrades

The settings in [.macos](.macos) use macOS internal APIs on the command line. Sometimes the configuration settings change, for example with the Trackpad on macOS Ventura. To debug and capture which settings are in effect, create a new Git repository somewhere, and persist the system settings output.

```shell
mkdir -p $HOME/dev/work/system-settings
cd $HOME/dev/work/system-settings
git init

defaults read > settings.txt

git add settings.txt
git commit -av -m "Initial settings"
```

Then navigate into the Systems settings GUI, change parameters, export the system settings into the same file, and analyze the Git diff to figure out the correct parameter names and values.

```shell
defaults read > settings.txt

git diff
```

Example from [June 2023](https://gitlab.com/dnsmichi/dotfiles/-/commit/f16809989ba2d65fc73e1274356b6f2c6cfde1db)

## Thanks

- Starship Gruvbox Rainbow preset https://starship.rs/presets/gruvbox-rainbow
- [.macos](.macos) inspiration
  - [Setting examples](https://github.com/mathiasbynens/dotfiles/blob/master/.macos)
  - [macos Ventura settings](https://github.com/gretzky/dotfiles/blob/main/macos/.macos)
  - [command overview](https://github.com/herrbischoff/awesome-macos-command-line).
- [Jessie Young](https://gitlab.com/jessieay) for the Herdr tab rename hook in [experiments/herdr](experiments/herdr/README.md)

## Contributing to these dotfiles

The main repository is hosted on GitLab.com, mirrored to GitHub.com: https://gitlab.com/dnsmichi/dotfiles

To add a tool that needs more than a `Brewfile` line, [create an issue from the `new-tool` template](https://gitlab.com/dnsmichi/dotfiles/-/issues/new?issuable_template=new-tool),
and use the `new-tool` merge request template for the changes.
