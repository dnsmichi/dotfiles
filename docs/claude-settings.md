# Claude Code settings

Non-default settings from `~/.claude/settings.json`, grouped by topic. Each example is
sanitized: paths use `~` and `<dotfiles>` placeholders. Plugins, marketplaces, and
generated blocks such as `autoMode` are left out.

Settings load in this order: user (`~/.claude/settings.json`), project
(`.claude/settings.json`), local (`.claude/settings.local.json`). Later files override
earlier ones.

## Permissions

Start every session in auto mode, block bypass mode, and always ask before destructive
or remote-mutating commands. Read-only commands are allowed without prompts.

```json
{
  "permissions": {
    "defaultMode": "auto",
    "disableBypassPermissionsMode": "disable",
    "allow": [
      "Bash(ls *)",
      "Bash(rg *)",
      "Bash(git status *)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Bash(glab mr view *)",
      "Bash(glab issue view *)",
      "Bash(glab api GET *)",
      "Bash(make *)",
      "Bash(cargo test *)",
      "mcp__GitLab__get_merge_request",
      "mcp__GitLab__list_work_items",
      "mcp__GitLab__search"
    ],
    "ask": [
      "Bash(git reset *)",
      "Bash(git push --force *)",
      "Bash(git push -f *)",
      "Bash(glab api POST *)",
      "Bash(glab api DELETE *)"
    ]
  }
}
```

1. `defaultMode: "auto"` starts new sessions in auto mode. It needs the one-time opt-in
   dialog; cycle to it with `Shift+Tab` once. `claude --permission-mode auto` sets it
   for one launch.
1. `disableBypassPermissionsMode: "disable"` removes the bypass-permissions mode.
1. `allow` holds read-only inspection commands, local build and test commands, and the
   read-only tools of the GitLab MCP server. Keep write tools out of this list.
1. `ask` forces a prompt even when a broader rule would allow the command.

## Model and interface

```json
{
  "model": "opus",
  "outputStyle": "Concise",
  "theme": "auto",
  "autoUpdatesChannel": "stable"
}
```

1. `model` takes an alias such as `opus`, `sonnet`, or `haiku`, or a full model ID.
1. `outputStyle` switches to a shorter response style. Define custom styles in
   `~/.claude/output-styles/`.
1. `autoUpdatesChannel: "stable"` follows the stable release channel instead of `latest`.

## Sandbox

Run Bash commands in the macOS sandbox, and allow the network and file access that the
workflow needs.

```json
{
  "sandbox": {
    "enabled": true,
    "failIfUnavailable": true,
    "autoAllowBashIfSandboxed": true,
    "allowUnsandboxedCommands": true,
    "network": {
      "allowedDomains": [
        "gitlab.com",
        "proxy.golang.org",
        "sum.golang.org"
      ],
      "allowUnixSockets": [
        "~/Library/Group Containers/<team-id>.com.1password/t/agent.sock",
        "~/.rd/docker.sock"
      ]
    },
    "filesystem": {
      "allowWrite": [
        "<dotfiles>"
      ]
    },
    "excludedCommands": [
      "git *",
      "glab *",
      "docker *",
      "op run *"
    ]
  }
}
```

1. `failIfUnavailable` refuses to run commands when the sandbox cannot start, instead of
   silently running them unsandboxed.
1. `autoAllowBashIfSandboxed` skips Bash permission prompts for sandboxed commands.
1. `allowUnsandboxedCommands` lets Claude retry a failed command outside the sandbox,
   which still goes through the permission gate.
1. `network.allowedDomains` lists hosts that sandboxed commands may reach, such as
   package proxies.
1. `allowUnixSockets` exposes the 1Password SSH agent and the container runtime socket.
   Use the real socket paths for your machine.
1. `filesystem.allowWrite` adds directories outside the working folder where commands may
   write.
1. `excludedCommands` runs matching commands outside the sandbox. `git` and `glab` need
   SSH keys and credentials, `docker` needs its socket, and `op run` needs 1Password.

## Environment

```json
{
  "env": {
    "SSL_CERT_FILE": "/etc/ssl/cert.pem"
  }
}
```

`SSL_CERT_FILE` points sandboxed tools to the macOS certificate bundle.

## Sessions

```json
{
  "crossSessionInbound": "hold"
}
```

`crossSessionInbound: "hold"` queues messages from other local sessions instead of
delivering them automatically.
