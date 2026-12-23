// my-status-strip: a one-line strip with this computer's CPU, RAM, and disk (from the shipped
// machine-stats mod, which must run in the layout, for example as a headless 0px block), small
// CPU and RAM graphs, and counts of Git worktrees, running Docker containers, and agents.
// Author: Michael Friedrich. License: MIT.
//
// Props:
//   interval: s   seconds between count reads (default 15, at least 5)
import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, exec, home, panes, props, shared, theme, window, checking } from "herdr";

const MOD = "mods/my-status-strip";
const HISTORY = 16;
const ORANGE = "#FC6D26";
const DOCKER = ["/.rd/bin/docker", "/.docker/bin/docker"];
const SYSTEM_DOCKER = ["/opt/homebrew/bin/docker", "/usr/local/bin/docker", "/usr/bin/docker"];

// One shell call for all folders: the Git common dir and the worktree count of each repository.
const WORKTREES = String.raw`for d in "$@"; do
  c=$(git -C "$d" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) || continue
  n=$(git -C "$d" worktree list --porcelain 2>/dev/null | grep -c '^worktree ')
  printf '%s\t%s\n' "$c" "$n"
done`;

export default class StatusStrip extends View {
  init(_p, cx) {
    this.cpu = [];
    this.ram = [];
    this.worktrees = null;
    this.containers = null;
    this.docker = null;
    if (checking()) return;
    const sec = Math.max(5, Number(props()?.interval) || 15);
    this.count(cx);
    cx.timer.every(sec * 1000, cx => { if (window()?.visible) this.count(cx); });
    cx.timer.every(5000, cx => this.sample(cx));
  }

  // The latest machine-stats figures for this computer, or null when they are missing or old.
  local() {
    const s = shared("machine-stats")?.machines?.[""];
    return s && typeof s.at === "number" && Date.now() - s.at < 180000 ? s : null;
  }

  sample(cx) {
    const s = this.local();
    if (!s) return;
    for (const [list, value] of [[this.cpu, s.cpu], [this.ram, s.ram]]) {
      if (typeof value !== "number") continue;
      list.push(value);
      if (list.length > HISTORY) list.shift();
    }
    cx.notify();
  }

  count(cx) {
    cx.spawn(async cx => {
      const dirs = [...new Set(panes().filter(p => p.cwd && !p.machine).map(p => p.cwd))];
      if (dirs.length) {
        try {
          const r = await exec("/bin/sh", ["-c", WORKTREES, "sh", ...dirs], { timeout: 10000 });
          const repos = new Map(r.stdout.trim().split("\n").filter(Boolean).map(line => line.split("\t")));
          this.worktrees = [...repos.values()].reduce((sum, n) => sum + Math.max(0, Number(n) - 1), 0);
        } catch { this.worktrees = null; }
      }
      this.containers = await this.dockerCount();
      cx.notify();
    });
  }

  async dockerCount() {
    const candidates = this.docker ? [this.docker] : [...DOCKER.map(p => home() + p), ...SYSTEM_DOCKER];
    for (const bin of candidates) {
      try {
        const r = await exec(bin, ["ps", "-q"], { timeout: 5000 });
        if (r.code !== 0) continue;
        this.docker = bin;
        return r.stdout.split("\n").filter(Boolean).length;
      } catch {}
    }
    return null;
  }

  graph(t, values) {
    return h_flex().h(16).gap(1).items_end().flex_none().children(
      Array.from({ length: HISTORY }, (_, i) => {
        const v = values[values.length - HISTORY + i];
        return div().w(2).flex_none().h(v == null ? 1 : Math.max(1, Math.round(v * 16 / 100)))
          .bg(v == null ? t.border : v >= 85 ? ORANGE : t.dim);
      }));
  }

  metric(t, id, icon, label, value, history, tip) {
    return h_flex().id(id).gap(5).items_center().flex_none().tooltip(tip)
      .child(svg(icon).size(13).flex_none().text_color(t.dim))
      .child(div().min_w(30).text_size(12).font_semibold().text_color(t.foreground).child(value == null ? "–" : `${Math.round(value)}%`))
      .when(Boolean(history), el => el.child(this.graph(t, history)));
  }

  counter(t, id, icon, value, tip) {
    return h_flex().id(id).gap(5).items_center().flex_none().tooltip(tip)
      .child(svg(`${MOD}/icons/${icon}.svg`).size(14).flex_none().text_color(t.dim))
      .child(div().text_size(12).font_semibold().text_color(value ? t.foreground : t.dim).child(value == null ? "–" : String(value)));
  }

  render() {
    const t = theme();
    const s = this.local();
    const list = agents();
    const working = list.filter(a => a.status === "working").length;
    const needs = list.filter(a => a.status === "blocked").length;
    const divider = () => div().w(1).h(18).flex_none().bg(t.border);
    return h_flex().size_full().px(12).gap(10).items_center().overflow_hidden().border_b(1).border_color(t.border)
      .child(this.metric(t, "strip-cpu", "mods/machine-stats/stat-cpu.svg", "CPU", s?.cpu, this.cpu, "CPU use, last 80 seconds"))
      .child(this.metric(t, "strip-ram", "mods/machine-stats/stat-ram.svg", "RAM", s?.ram, this.ram, "Memory use, last 80 seconds"))
      .child(this.metric(t, "strip-disk", "mods/machine-stats/stat-disk.svg", "Disk", s?.disk, null, "Disk use of the data volume"))
      .child(divider())
      .child(div().text_size(11).text_color(t.dim).flex_none().child("Agents:"))
      .child(this.counter(t, "strip-worktrees", "branch", this.worktrees, "Git worktrees of the repositories open in Herdr"))
      .child(this.counter(t, "strip-docker", "container-image", this.containers,
        this.containers == null ? "Docker is not running, or not found" : "Running Docker containers"))
      .child(this.counter(t, "strip-agents", "status_running", working, "Agents working"))
      .when(needs > 0, el => el.child(h_flex().h(20).px(7).gap(4).items_center().flex_none().rounded(5).bg(ORANGE)
        .text_color("#18171D").text_size(11.5).font_semibold().child(`${needs} need you`)));
  }
}
