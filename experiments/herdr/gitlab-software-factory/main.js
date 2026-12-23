// gitlab-software-factory: open GitLab Software Factory work items in a group, with their stage
// (Triage, Plan, Build, Verify, Review, Ship), the steps done in that stage, and the Duo sessions
// that wait for you. Author: Michael Friedrich. License: MIT.
//
// GitLab computes the factory progress in the browser (ee/app/assets/javascripts/work_items/
// components/software_factory/), and its own "in factory" field can only be read for one work item
// per request. So this mod selects the factory work items by a label, and ports the stage and step
// rules: the stage comes from the work item's status, the steps from labels, the workplan, and
// the closing merge requests. Sessions come from the current user's Duo sessions only.
//
// Props:
//   group: s    group to search, with subgroups (default gitlab-da)
//   label: s    label that marks factory work items (default built-with-sf)

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, checking, home, props, window } from "herdr";

const MOD = "mods/gitlab-software-factory";
const REFRESH_MS = 60000;
const ORANGE = "#FC6D26", LIGHT_ORANGE = "#FCA326", GREEN = "#108548", DARK = "#18171D";

const STAGES = [
  { key: "triage", name: "Triage", steps: 1 },
  { key: "plan", name: "Plan", steps: 1 },
  { key: "build", name: "Build", steps: 2 },
  { key: "verify", name: "Verify", steps: 1 },
  { key: "review", name: "Review", steps: 2 },
  { key: "ship", name: "Ship", steps: 2 },
];
// GitLab's default status names for each stage (DEFAULT_STAGE_STATUS_NAMES).
const STATUS_STAGE = { "start": "triage", "planning breakdown": "plan", "in dev": "build", "verify": "verify", "in review": "review" };
const WAITING = new Set(["INPUT_REQUIRED", "PLAN_APPROVAL_REQUIRED", "TOOL_CALL_APPROVAL_REQUIRED"]);
const VIEWS = ["needs", "all"];

const query = (group, label) => `{
  group(fullPath: ${JSON.stringify(group)}) {
    workItems(state: opened, includeDescendants: true, labelName: [${JSON.stringify(label)}], first: 30, sort: UPDATED_DESC) {
      nodes { iid title webUrl updatedAt namespace { fullPath }
        widgets {
          ... on WorkItemWidgetStatus { status { name } }
          ... on WorkItemWidgetLabels { labels { nodes { title } } }
          ... on WorkItemWidgetAgentPlan { hasContent generationStatus readinessScore }
          ... on WorkItemWidgetDevelopment { closingMergeRequests { nodes { mergeRequest {
            state draft headPipeline { status } approvedBy(first: 1) { nodes { id } } reviewers(first: 1) { nodes { id } } } } } }
        } } } }
  waiting: duoWorkflowWorkflows(statusGroup: AWAITING_INPUT, first: 50) { nodes { status workflowDefinition webUrl project { fullPath } workItem { iid } } }
  running: duoWorkflowWorkflows(statusGroup: ACTIVE, first: 50) { nodes { status project { fullPath } workItem { iid } } }
}`;

const ago = (iso) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
};

// The stage and its steps done, as the work item's Software factory panel shows them.
function progress(w) {
  const mrs = w.mrs.filter((m) => m.state === "opened" || m.state === "merged");
  const every = (f) => mrs.length > 0 && mrs.every(f);
  let stage = STATUS_STAGE[(w.status ?? "").toLowerCase()] ?? "triage";
  if (stage === "triage" && w.plan?.hasContent && !["IN_PROGRESS", "NEEDS_INPUT"].includes(w.plan?.generationStatus)) stage = "plan";
  if (mrs.length && every((m) => m.state === "merged")) stage = "ship";
  const done = {
    triage: w.labels > 0 ? 1 : 0,
    plan: w.plan?.hasContent ? 1 : 0,
    build: (mrs.length ? 1 : 0) + (every((m) => !m.draft) ? 1 : 0),
    verify: every((m) => m.headPipeline?.status === "SUCCESS") ? 1 : 0,
    review: (every((m) => m.reviewers?.nodes?.length) ? 1 : 0) + (every((m) => m.approvedBy?.nodes?.length) ? 1 : 0),
    ship: every((m) => m.state === "merged") ? 1 : 0,
  }[stage];
  return { stage, index: STAGES.findIndex((s) => s.key === stage), done };
}

export default class SoftwareFactory extends View {
  init(_props, cx) {
    this.items = [];
    this.error = null;
    this.loading = false;
    this.view = localStorage.getItem("gitlab-software-factory.view") ?? "needs";
    if (!VIEWS.includes(this.view)) this.view = "needs";
    if (checking()) return;
    cx.timer.every(REFRESH_MS, (cx) => { if (window()?.visible) this.refresh(cx); });
    this.refresh(cx);
  }

  async graphql(q) {
    const args = ["api", "graphql", "-f", `query=${q}`];
    let r;
    try {
      r = await exec("glab", args, { timeout: 30000 });
    } catch {
      r = await exec(`${home()}/.local/share/mise/shims/glab`, args, { timeout: 30000 });
    }
    if (r.code !== 0) throw new Error((r.stderr || "glab failed").trim());
    const json = JSON.parse(r.stdout);
    if (json.errors) throw new Error(json.errors[0].message);
    return json.data;
  }

  refresh(cx) {
    const p = props() ?? {};
    this.group = p.group || "gitlab-da";
    this.label = p.label || "built-with-sf";
    this.loading = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const data = await this.graphql(query(this.group, this.label));
        const key = (path, iid) => `${path}#${iid}`;
        const waiting = new Map(), running = new Set();
        for (const s of data.waiting?.nodes ?? []) {
          if (!s.workItem || !WAITING.has(s.status)) continue;
          const k = key(s.project?.fullPath, s.workItem.iid);
          if (!waiting.has(k)) waiting.set(k, s);
        }
        for (const s of data.running?.nodes ?? []) if (s.workItem) running.add(key(s.project?.fullPath, s.workItem.iid));
        this.items = (data.group?.workItems?.nodes ?? []).map((n) => {
          const w = { iid: n.iid, title: n.title, url: n.webUrl, path: n.namespace?.fullPath ?? "", updated: ago(n.updatedAt), mrs: [] };
          for (const x of n.widgets ?? []) {
            if (x.status !== undefined) w.status = x.status?.name;
            if (x.labels) w.labels = x.labels.nodes.length;
            if (x.hasContent !== undefined) w.plan = x;
            if (x.closingMergeRequests) w.mrs = x.closingMergeRequests.nodes.map((c) => c.mergeRequest);
          }
          const k = key(w.path, w.iid);
          w.session = waiting.get(k) ?? null;
          w.needs = !!w.session || w.plan?.generationStatus === "NEEDS_INPUT";
          w.running = running.has(k);
          return { ...w, ...progress(w) };
        });
        this.error = null;
      } catch (e) {
        this.error = String(e.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  // Six squares, Triage to Ship: done green, current orange, later ones empty.
  track(w, t) {
    return h_flex().gap(3).flex_none().items_center().children(STAGES.map((s, i) =>
      div().id(`sf-${w.path}-${w.iid}-${s.key}`).size(9).flex_none()
        .tooltip(i === w.index ? `${s.name}: ${w.done} of ${s.steps} steps done` : s.name)
        .when(i < w.index, (el) => el.bg(GREEN))
        .when(i === w.index, (el) => el.bg(ORANGE))
        .when(i > w.index, (el) => el.border_1().border_color(t.border))));
  }

  row(w, t) {
    const stage = STAGES[w.index];
    const project = w.path.split("/").pop();
    const tip = [w.title, `${w.path}#${w.iid}, status ${w.status ?? "none"}`,
      w.plan?.readinessScore != null ? `Workplan readiness ${w.plan.readinessScore}` : null,
      w.mrs.length ? `${w.mrs.length} merge request(s), pipeline ${w.mrs[0]?.headPipeline?.status?.toLowerCase() ?? "none"}` : null,
      w.session ? `Waiting: ${(w.session.workflowDefinition ?? "session").replace(/\/v\d+$/, "")}` : null].filter(Boolean).join("\n");
    return h_flex().id(`sf-${w.path}-${w.iid}`).gap(8).px(8).py(4).items_center().cursor_pointer()
      .hover((st) => st.bg(t.raised))
      .tooltip(tip)
      .on_click(() => exec("open", [w.session?.webUrl && w.needs ? w.session.webUrl : `${w.url}?show=software-factory`]))
      .child(v_flex().gap(3).flex_none().w(66)
        .child(this.track(w, t))
        .child(div().text_size(10.5).text_color(t.muted).child(`${stage.name.toUpperCase()} ${w.done}/${stage.steps}`)))
      .child(v_flex().flex_1().overflow_hidden()
        .child(div().truncate().text_color(t.foreground).child(w.title))
        .child(div().truncate().text_size(11).text_color(t.dim).child(`${project} #${w.iid} · ${w.updated}`)))
      .when(w.needs, (el) => el.child(h_flex().h(20).px(6).gap(4).items_center().flex_none().bg(ORANGE)
        .text_color(DARK).text_size(11).font_semibold()
        .child(svg(`${MOD}/icons/status_warning.svg`).size(12).text_color(DARK)).child("Needs you")))
      .when(!w.needs && w.running, (el) => el.child(svg("mods/workspace-chrome/spinner.svg").size(16).flex_none().text_color(LIGHT_ORANGE).spin(900)));
  }

  toggle(id, label, on, onClick, t) {
    return div().id(id).px(6).rounded(4).text_size(11).cursor_pointer()
      .text_color(on ? t.foreground : t.muted)
      .hover((s) => s.bg(t.hover))
      .on_click(onClick)
      .child(label);
  }

  render() {
    const t = theme();
    const needs = this.items.filter((w) => w.needs);
    const list = this.view === "needs" ? needs : this.items;
    return v_flex().size_full().bg(t.surface).text_size(13)
      .child(h_flex().px(8).py(6).justify_between().items_center().border_b(1).border_color(t.border)
        .child(h_flex().gap(6).items_center()
          .child(div().font_semibold().text_color(t.foreground).child("Software Factory"))
          .child(div().text_size(11).text_color(t.dim).child(`${needs.length}/${this.items.length}`))
          .when(needs.length > 0, (el) => el.child(div().px(5).text_size(10.5).font_semibold().bg(ORANGE).text_color(DARK).child(`${needs.length} need you`))))
        .child(h_flex().gap(2)
          .child(this.toggle("sf-needs", "Needs you", this.view === "needs", (_e, cx) => this.setView("needs", cx), t))
          .child(this.toggle("sf-all", "All", this.view === "all", (_e, cx) => this.setView("all", cx), t))
          .child(this.toggle("sf-refresh", this.loading ? "Loading" : "Refresh", false, (_e, cx) => this.refresh(cx), t))))
      .when(!!this.error, (el) => el.child(div().p(8).text_color(t.blocked).child(this.error)))
      .child(v_flex().id("sf-list").flex_1().overflow_y_scrollbar().py(4).gap(2)
        .children(list.map((w) => this.row(w, t)))
        .when(!this.loading && !this.error && list.length === 0, (el) => el.child(div().p(8).text_color(t.dim).child(
          this.view === "needs" ? "No factory work item needs you. Select All to see every one." : `No open work items with the ${this.label} label in ${this.group}.`))));
  }

  setView(value, cx) {
    this.view = value;
    localStorage.setItem("gitlab-software-factory.view", value);
    cx.notify();
  }
}
