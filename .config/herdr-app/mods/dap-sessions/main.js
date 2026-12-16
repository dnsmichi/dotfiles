import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, checking, home } from "herdr";

const REFRESH_MS = 60000;
const QUERY = `{ duoWorkflowWorkflows(first: 30) { nodes {
  id status humanStatus workflowDefinition goal webUrl updatedAt archived
  project { fullPath } } } }`;

// GitLab Duo Agent Platform session status, mapped to Herdr's agent states.
const STATE = {
  INPUT_REQUIRED: "blocked", PLAN_APPROVAL_REQUIRED: "blocked", TOOL_CALL_APPROVAL_REQUIRED: "blocked",
  RUNNING: "working", CREATED: "working", PAUSED: "idle",
  FINISHED: "done", STOPPED: "idle", FAILED: "error",
};
const ACTIVE = new Set(["blocked", "working"]);

const ago = (iso) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
};

const flowName = (def) => def === "chat" ? "Agentic Chat" : (def ?? "flow").replace(/\/v\d+$/, "").replace(/_/g, " ");

export default class DapSessions extends View {
  init(_props, cx) {
    this.sessions = [];
    this.filter = localStorage.getItem("dap-sessions.filter") ?? "active";
    this.goals = localStorage.getItem("dap-sessions.goals") === "1";
    this.error = null;
    this.loading = false;
    if (checking()) return;
    cx.timer.every(REFRESH_MS, (cx) => this.refresh(cx));
    this.refresh(cx);
  }

  async graphql() {
    const args = ["api", "graphql", "-f", `query=${QUERY}`];
    let r;
    try {
      r = await exec("glab", args);
    } catch {
      r = await exec(`${home()}/.local/share/mise/shims/glab`, args);
    }
    if (r.code !== 0) throw new Error((r.stderr || "glab failed").trim());
    const json = JSON.parse(r.stdout);
    if (json.errors) throw new Error(json.errors[0].message);
    return json.data.duoWorkflowWorkflows.nodes;
  }

  refresh(cx) {
    this.loading = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const nodes = await this.graphql();
        this.sessions = nodes.filter((n) => !n.archived).map((n) => ({
          id: n.id.split("/").pop(),
          state: STATE[n.status] ?? "idle",
          status: n.humanStatus,
          flow: flowName(n.workflowDefinition),
          project: n.project?.fullPath ?? "",
          goal: n.goal ?? "",
          url: n.webUrl,
          updated: ago(n.updatedAt),
        }));
        this.error = null;
      } catch (e) {
        this.error = String(e.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  color(state, t) {
    return { blocked: t.blocked, working: t.working, done: t.done, error: t.blocked }[state] ?? t.dim;
  }

  row(s, t) {
    return h_flex().id(`dap-${s.id}`).gap(8).px(8).py(4).rounded(4).items_center()
      .hover((st) => st.bg(t.raised))
      .child(div().size(8).rounded(4).bg(this.color(s.state, t)))
      .child(
        v_flex().flex_1().overflow_hidden()
          .child(h_flex().gap(6)
            .child(div().truncate().text_color(t.foreground).child(s.flow))
            .child(div().text_size(11).text_color(this.color(s.state, t)).child(s.status)))
          .child(div().truncate().text_size(11).text_color(t.dim).child(`${s.project} · ${s.updated}`))
          .when(this.goals && !!s.goal, (el) => el.child(div().truncate().text_size(11).text_color(t.muted).child(s.goal.replace(/\s+/g, " ")))))
      .child(
        div().id(`dap-${s.id}-open`).px(6).rounded(4).text_size(11).text_color(t.muted)
          .hover((st) => st.bg(t.hover))
          .on_click(() => exec("open", [s.url]))
          .child("Open"));
  }

  toggle(id, label, on, onClick, t) {
    return div().id(id).px(6).rounded(4).text_size(11).cursor_pointer()
      .text_color(on ? t.foreground : t.muted)
      .hover((s) => s.bg(t.hover))
      .on_click(onClick)
      .child(label);
  }

  render(cx) {
    const t = theme();
    const list = this.filter === "active" ? this.sessions.filter((s) => ACTIVE.has(s.state)) : this.sessions;
    const waiting = this.sessions.filter((s) => s.state === "blocked").length;
    return v_flex().size_full().bg(t.surface).text_size(13)
      .child(
        h_flex().px(8).py(6).justify_between().items_center().border_b(1).border_color(t.border)
          .child(h_flex().gap(6)
            .child(div().font_semibold().text_color(t.foreground).child("GitLab Duo sessions"))
            .when(waiting > 0, (el) => el.child(div().px(5).rounded(4).text_size(10.5).bg(t.blocked + "26").text_color(t.blocked).child(`${waiting} need you`))))
          .child(h_flex().gap(2)
            .child(this.toggle("f-active", "Active", this.filter === "active", (_e, cx) => this.setFilter("active", cx), t))
            .child(this.toggle("f-all", "All", this.filter === "all", (_e, cx) => this.setFilter("all", cx), t))
            .child(this.toggle("goals", "Goals", this.goals, (_e, cx) => this.toggleGoals(cx), t))
            .child(this.toggle("refresh", this.loading ? "Loading" : "Refresh", false, (_e, cx) => this.refresh(cx), t))))
      .when(!!this.error, (el) => el.child(div().p(8).text_color(t.blocked).child(this.error)))
      .child(
        v_flex().id("dap-list").flex_1().overflow_y_scrollbar().py(4).gap(2)
          .children(list.map((s) => this.row(s, t)))
          .when(!this.loading && list.length === 0, (el) => el.child(div().p(8).text_color(t.dim).child("No sessions"))));
  }

  setFilter(value, cx) {
    this.filter = value;
    localStorage.setItem("dap-sessions.filter", value);
    cx.notify();
  }

  toggleGoals(cx) {
    this.goals = !this.goals;
    localStorage.setItem("dap-sessions.goals", this.goals ? "1" : "0");
    cx.notify();
  }
}
