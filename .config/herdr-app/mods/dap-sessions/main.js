import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, checking, home } from "herdr";

const REFRESH_MS = 60000;
const QUERY = `{ duoWorkflowWorkflows(first: 30) { nodes {
  id status humanStatus workflowDefinition goal title agentName webUrl updatedAt archived
  environment sourceType triggerSource project { fullPath } } } }`;

// Where a session started. sourceType is experimental (GitLab 19.4), so fall back to environment.
const SOURCE = {
  DUO_CLI_INTERACTIVE: "Duo CLI", DUO_CLI_RUN: "Duo CLI run", DUO_CLI_ACP: "Duo CLI (ACP)",
  IDE_EXTENSION: "IDE", WEB_CHAT: "Web chat", MOBILE_CHAT: "Mobile chat", SLACK: "Slack", MCP: "MCP",
  FLOW_TRIGGER: "Trigger", FIX_PIPELINE: "Pipeline", MERGE_REQUEST_FIX_PIPELINE: "Merge request",
  MERGE_REQUEST_CODE_CONFLICT: "Merge request", MERGE_REQUEST_DEPENDENCY_BUMP: "Merge request",
  MERGE_REQUEST_RESOLVE_DISCUSSION: "Merge request", WORK_ITEM_TO_MERGE_REQUEST: "Work item",
  WORK_ITEM_PLAN_TO_MERGE_REQUEST: "Work item", WORK_ITEM_WORKPLAN: "Work item",
  WORK_ITEM_UPDATE_IMPLEMENTATION: "Work item", VULNERABILITY_LEAKED_TOKEN_ROTATION: "Vulnerability",
  VULNERABILITY_MANAGEMENT: "Vulnerability", CONVERT_PLATFORM_CI_PIPELINE: "CI/CD", CI_VARIABLES_MIGRATION: "CI/CD",
};
const ENVIRONMENT = { IDE: "IDE", WEB: "Web", AMBIENT: "CI" };
// A trigger session that another flow started (triggerSource FLOW) shows as "Flow", one you
// started with a mention or an assignment as "Trigger".
const source = (n) => {
  if (n.sourceType === "FLOW_TRIGGER") return n.triggerSource === "FLOW" ? "Flow" : "Trigger";
  return SOURCE[n.sourceType] ?? ENVIRONMENT[n.environment] ?? "";
};

// GitLab Duo Agent Platform session status, mapped to Herdr's agent states.
const STATE = {
  INPUT_REQUIRED: "blocked", PLAN_APPROVAL_REQUIRED: "blocked", TOOL_CALL_APPROVAL_REQUIRED: "blocked",
  RUNNING: "working", CREATED: "working", PAUSED: "idle",
  FINISHED: "done", STOPPED: "idle", FAILED: "error",
};
const ACTIVE = new Set(["blocked", "working"]);
// "needs" (default): sessions waiting for you or failed. "active": also running ones. "all": everything.
const VIEWS = { needs: new Set(["blocked", "error"]), active: ACTIVE, all: null };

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
    this.filter = localStorage.getItem("dap-sessions.view") ?? "needs";
    if (!(this.filter in VIEWS)) this.filter = "needs";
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
          flow: n.agentName || flowName(n.workflowDefinition),
          source: source(n),
          project: n.project?.fullPath ?? "",
          goal: n.title && n.title !== n.agentName && n.title !== n.workflowDefinition ? n.title : n.goal ?? "",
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

  // Status marks at 16px in GitLab colors, the same as the tab bar and the spaces tree.
  mark(state, t) {
    const icon = (name, color) => svg(`mods/dap-sessions/icons/status_${name}.svg`).size(16).flex_none().text_color(color);
    if (state === "working") return svg("mods/workspace-chrome/spinner.svg").size(16).flex_none().text_color("#FCA326").spin(900);
    if (state === "blocked") return icon("warning", "#FC6D26");
    if (state === "done") return icon("success", "#108548");
    if (state === "error") return icon("failed", "#DD2B0E");
    return icon("canceled", t.dim);
  }

  row(s, t) {
    return h_flex().id(`dap-${s.id}`).gap(8).px(8).py(4).rounded(4).items_center()
      .hover((st) => st.bg(t.raised))
      .child(this.mark(s.state, t))
      .child(
        v_flex().flex_1().overflow_hidden()
          .child(h_flex().gap(6)
            .child(div().truncate().text_color(t.foreground).child(s.flow))
            .child(div().text_size(11).text_color(this.color(s.state, t)).child(s.status)))
          .child(div().truncate().text_size(11).text_color(t.dim).child([s.source, s.project, s.updated].filter(Boolean).join(" · ")))
          .when(this.goals && !!s.goal, (el) => el.child(div().truncate().text_size(11).text_color(t.muted).child(s.goal.replace(/\s+/g, " ")))))
      .child(
        div().id(`dap-${s.id}-open`).size(22).flex_none().rounded(4).flex().items_center().justify_center().cursor_pointer()
          .hover((st) => st.bg(t.hover))
          .tooltip("Open in browser")
          .on_click(() => exec("open", [s.url]))
          .child(svg("mods/dap-sessions/icons/external-link.svg").size(14).text_color(t.muted)));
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
    const view = VIEWS[this.filter];
    const list = view ? this.sessions.filter((s) => view.has(s.state)) : this.sessions;
    const waiting = this.sessions.filter((s) => s.state === "blocked").length;
    return v_flex().size_full().bg(t.surface).text_size(13)
      .child(
        h_flex().px(8).py(6).justify_between().items_center().border_b(1).border_color(t.border)
          .child(h_flex().gap(6)
            .child(div().font_semibold().text_color(t.foreground).child("GitLab Duo sessions"))
            .when(waiting > 0, (el) => el.child(div().px(5).rounded(4).text_size(10.5).font_semibold().bg("#FC6D26").text_color("#18171D").child(`${waiting} need you`))))
          .child(h_flex().gap(2)
            .child(this.toggle("f-needs", "Needs you", this.filter === "needs", (_e, cx) => this.setFilter("needs", cx), t))
            .child(this.toggle("f-active", "Active", this.filter === "active", (_e, cx) => this.setFilter("active", cx), t))
            .child(this.toggle("f-all", "All", this.filter === "all", (_e, cx) => this.setFilter("all", cx), t))
            .child(this.toggle("goals", "Goals", this.goals, (_e, cx) => this.toggleGoals(cx), t))
            .child(this.toggle("refresh", this.loading ? "Loading" : "Refresh", false, (_e, cx) => this.refresh(cx), t))))
      .when(!!this.error, (el) => el.child(div().p(8).text_color(t.blocked).child(this.error)))
      .child(
        v_flex().id("dap-list").flex_1().overflow_y_scrollbar().py(4).gap(2)
          .children(list.map((s) => this.row(s, t)))
          .when(!this.loading && list.length === 0, (el) => el.child(div().p(8).text_color(t.dim).child(this.filter === "needs" ? "Nothing needs you. Select All to see every session." : "No sessions"))));
  }

  setFilter(value, cx) {
    this.filter = value;
    localStorage.setItem("dap-sessions.view", value);
    cx.notify();
  }

  toggleGoals(cx) {
    this.goals = !this.goals;
    localStorage.setItem("dap-sessions.goals", this.goals ? "1" : "0");
    cx.notify();
  }
}
