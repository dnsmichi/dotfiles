// Opens a tab's diff pane (Herdr's git-diff) when an agent in it starts changing files, once per
// working stretch. Any agent that reports its status to Herdr counts: Claude Code, Codex, Duo CLI.
// It draws nothing; place it as a 0px block in the layout.
import { View, div } from "gpui-kit";
import { panes, exec, run, setShared, checking, appHome } from "herdr";

const log = (msg) => exec("/bin/sh", ["-c", `printf "%s\\n" "$1" >> "$2"`, "sh", `${new Date().toISOString()} ${msg}`, `${appHome()}/auto-changes.log`]).catch(() => {});

const POLL_MS = 3000;
const DIFF = "git-diff";

export default class AutoChanges extends View {
  init(_props, cx) {
    // terminal -> { baseline, opened } while its agent works
    this.watch = new Map();
    if (checking()) return;
    log("init");
    cx.timer.every(POLL_MS, (cx) => cx.spawn(async () => this.tick()));
  }

  async diffOf(cwd) {
    try {
      const r = await exec("git", ["--no-optional-locks", "diff", "--numstat", "HEAD"], { cwd, timeout: 5000 });
      return r.code === 0 ? r.stdout : null;
    } catch {
      return null;
    }
  }

  async tick() {
    const all = panes();
    for (const p of all) {
      if (!p.terminal || !p.cwd) continue;
      const busy = p.status === "working" || p.status === "blocked";
      let w = this.watch.get(p.terminal);
      if (!busy) {
        if (p.status !== "blocked") this.watch.delete(p.terminal);
        continue;
      }
      if (!w) {
        const baseline = await this.diffOf(p.cwd);
        if (baseline === null) continue;
        this.watch.set(p.terminal, { baseline, opened: false });
        log(`baseline ${p.terminal} ${baseline.length}`);
        continue;
      }
      if (w.opened || p.status !== "working") continue;
      if (all.some((x) => x.tab === p.tab && x.mod === DIFF)) {
        w.opened = true;
        continue;
      }
      const now = await this.diffOf(p.cwd);
      if (now === null || now === w.baseline) continue;
      w.opened = true;
      log(`open ${p.terminal} ${p.cwd}`);
      setShared(`${DIFF}.open`, { tab: p.tab, root: p.cwd, on: null, source: { kind: "work" }, path: null, group: null, at: Date.now() });
      run("pane.split", { pane: p.pane, direction: "right", mod: DIFF, props: { tab: p.tab } });
      if (p.focused) run("pane.focus", { pane: p.pane });
    }
  }

  render() {
    return div();
  }
}
