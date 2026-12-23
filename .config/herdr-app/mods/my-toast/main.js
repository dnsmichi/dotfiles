// Modified copy of the toast mod shipped with Herdr (Apache License 2.0,
// https://github.com/herdrdev/herdr). Changes by Michael Friedrich: mod name my-toast;
// agent toasts stay until dismissed, the agent is looked at or gets new work, at most MAX at once,
// and say which agent, what it worked on (its terminal title),
// what it asks when it needs you (read from its screen), and where (space, tab, branch);
// status icons in GitLab colors.
//
// Herdr closes a toast when its timeout runs out, and a toast mod can't extend it, so the
// first copy of an agent toast posts itself again with timeout HOLD and closes. Open agent toasts
// list themselves in shared "my-toast.open"; one that drops off the list (a newer toast for the
// same agent, or more than MAX) closes itself.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, run, theme, notify, agents, panes, terminalRows, shared, setShared, checking } from "herdr";

const HOLD = 24 * 60 * 60 * 1000;
const MAX = 3;
const OPEN = "my-toast.open";
const open = () => (Array.isArray(shared(OPEN)) ? shared(OPEN) : []);
const DOT = { error: "blocked", warning: "working", success: "done", info: "accent" };
const MARK = {
  blocked: { icon: "status_warning", color: "#FC6D26" },
  done: { icon: "status_success", color: "#108548" },
  error: { icon: "status_failed", color: "#DD2B0E" },
};

const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}]+/u, "").trim();

// The last question on the agent's screen, such as a permission prompt, or null.
function question(terminal) {
  const head = terminalRows(terminal, 0, 0);
  if (!head) return null;
  const from = Math.max(0, head.total - 40);
  const lines = (terminalRows(terminal, from, head.total - from)?.rows ?? [])
    .map((r) => r.cells.map((c) => c.text || " ").join("").replace(/[│╭╮╰╯─┃━]/g, "").trim())
    .filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = clean(lines[i]);
    if (/\?$/.test(l) || /^(do you want|allow|approve|would you like|permission)/i.test(l)) return l;
  }
  return null;
}

function details(p) {
  const terminal = p.action?.name === "agent.focus" ? p.action.args?.terminal : null;
  const a = terminal ? agents().find((x) => x.address === terminal) : null;
  if (!a) return null;
  const pane = panes().find((x) => x.pane === a.pane);
  const blocked = a.status === "blocked";
  const what = clean(a.pane_name || a.title);
  const asks = blocked ? question(terminal) : null;
  const where = [a.space_name, a.tab_name || `Tab ${a.tab_index}`].filter(Boolean).join(" › ") + (pane?.branch ? ` · ${pane.branch}` : "");
  return {
    state: blocked ? "blocked" : "done",
    title: `${a.program?.name ?? a.app ?? "Agent"} ${blocked ? "needs you" : "finished"}`,
    lines: [asks ?? what, asks ? what : null, where].filter(Boolean).slice(0, 2),
    full: [asks, what, where].filter(Boolean).join("\n"),
  };
}

export default class Toast extends View {
  init(_props, cx) {
    const p = props() ?? {};
    const terminal = p.action?.name === "agent.focus" ? p.action.args?.terminal : null;
    if (!terminal || checking()) return;
    if (p.timeout !== HOLD) {
      this.reposted = true;
      notify({ title: p.title ?? "", body: p.body, level: p.level, icon: p.icon, action: p.action, timeout: HOLD });
      closeOverlay(p.overlay);
      return;
    }
    this.terminal = terminal;
    this.status = agents().find((a) => a.address === terminal)?.status ?? null;
    setShared(OPEN, [...open().filter((e) => e.terminal !== terminal), { id: p.overlay, terminal }].slice(-MAX));
    cx.timer.every(1000, () => this.check());
  }

  // Close when pushed off the list, or when the agent is gone, looked at, or working again.
  check() {
    const a = agents().find((x) => x.address === this.terminal);
    const listed = open().some((e) => e.id === props()?.overlay);
    if (!listed || !a || a.focused || a.status !== this.status) this.close();
  }

  close() {
    const id = props()?.overlay;
    setShared(OPEN, open().filter((e) => e.id !== id));
    closeOverlay(id);
  }

  render(cx) {
    const t = theme();
    const p = props() ?? {};
    if (this.reposted) return div();
    const d = details(p);
    const login = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    const text = (value) => p.fitHeight
      ? div().child(value)
      : div().truncate().child(typeof value === "string" ? value.split("\n", 1)[0] : value);
    const mark = MARK[d?.state ?? p.level];
    return h_flex()
      .id("toast")
      .when(p.fitHeight, (el) => el.w_full().min_h(70).flex_none().py(12))
      .when(!p.fitHeight, (el) => el.size_full())
      .when(Boolean(d), (el) => el.tooltip(d.full))
      .px(16)
      .gap(12)
      .items_center()
      .bg(t.popover)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => {
        if (p.action?.name) run(p.action.name, p.action.args ?? {});
        this.close();
      })
      .child(mark
        ? svg(`mods/my-toast/icons/${mark.icon}.svg`).size(20).flex_none().text_color(mark.color)
        : p.icon ? image(p.icon).w(18).h(18).flex_none() : div().size(8).rounded(4).flex_none().bg(t[DOT[p.level] ?? "accent"]))
      .child(d
        ? v_flex()
          .flex_1()
          .overflow_hidden()
          .child(text(d.title).font_semibold().text_size(13).text_color(t.foreground))
          .children(d.lines.map((l, i) => text(l).text_size(12).text_color(i === 0 ? t.foreground : t.muted)))
        : v_flex()
          .flex_1()
          .overflow_hidden()
          .child(text(login ? `${login[1]} needs a login: run` : p.title ?? "").font_semibold().text_size(13).text_color(t.foreground))
          .when(!login && Boolean(p.body), (el) => el.child(text(p.body).text_size(12).text_color(t.muted)))
          .when(Boolean(login), (el) => el.child(h_flex().gap(8).items_center()
            .child(div().flex_1().min_w(0).truncate().tooltip(command).text_size(12).text_color(t.muted).child(command))
            .child(div().id("toast-login-copy").flex_none().px(6).py(3).rounded(4).bg(t.raised)
              .text_size(12).text_color(t.foreground).cursor_pointer().hover(s => s.bg(t.hover))
              .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); })
              .child(this.copied ? "Copied" : "Copy")))),
      )
      .when(Boolean(this.terminal), (el) => el.child(div().id("toast-dismiss").flex_none().px(6).py(2)
        .text_size(14).text_color(t.muted).cursor_pointer().hover((s) => s.text_color(t.foreground))
        .tooltip("Dismiss")
        .on_click((_e, cx) => { cx.stop_propagation(); this.close(); })
        .child("✕")));
  }
}
