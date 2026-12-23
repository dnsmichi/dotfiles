import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, hc, theme, checking, home, openOverlay } from "herdr";

const REFRESH_MS = 120000;
// Pending to-do items that are not snoozed, like the To Do tab in GitLab.
const TODO_QUERY = `{ currentUser { todos(state: pending, isSnoozed: false, first: 100) { nodes {
  id action body targetUrl project { fullPath } group { fullPath }
  targetEntity { ... on MergeRequest { title } ... on Issue { title } ... on WorkItem { title } ... on Epic { title } } } } } }`;
const DONE_MUTATION = `mutation($id: TodoID!) { todoMarkDone(input: { id: $id }) { errors } }`;
const SNOOZE_MUTATION = `mutation($id: TodoID!, $until: Time!) { todoSnooze(input: { id: $id, snoozeUntil: $until }) { errors } }`;

// The snooze options of the GitLab UI: one hour, later today (4 hours), and tomorrow at 8:00 local time.
const SNOOZE_OPTIONS = [
  ["1 hour", "For one hour", () => new Date(Date.now() + 3600e3)],
  ["Later", "Until later today (4 hours)", () => new Date(Date.now() + 4 * 3600e3)],
  ["Tomorrow", "Until tomorrow at 8:00", () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
    return d;
  }],
];
const MR_FIELDS = `id iid title webUrl detailedMergeStatus conflicts project { fullPath }
  headPipeline { status path stages { nodes { name detailedStatus { icon } } } }`;
const MR_QUERY = `{ currentUser {
  authoredMergeRequests(state: opened, first: 100, sort: UPDATED_DESC) { count nodes { ${MR_FIELDS} } }
  reviewRequestedMergeRequests(state: opened, first: 50, sort: UPDATED_DESC) { nodes { ${MR_FIELDS} } } } }`;

// Why an item needs you. Items without a reason show only in the All view.
// Merge requests waiting for others (draft, approvals, running pipelines) do not need you.
const MR_NEEDS = {
  conflict: "conflicts", need_rebase: "needs rebase", requested_changes: "changes requested",
  discussions_not_resolved: "open threads", mergeable: "ready to merge",
};
const DUE_SOON_MS = 7 * 86400e3;
const issueReason = (i) => {
  if (!i.due_date) return null;
  const due = Date.parse(`${i.due_date}T23:59:59`);
  return due < Date.now() ? "overdue" : due - Date.now() < DUE_SOON_MS ? "due soon" : null;
};

// Pajamas status icons (icons/, from design.gitlab.com) in GitLab's status colors.
const COLOR = {
  success: "#108548", failed: "#dd2b0e", running: "#1f75cb",
  pending: "#c17d10", warning: "#c17d10", preparing: "#737278",
};
// Local clones mirror GitLab paths: ~/dev/work/<namespace>/<project>.
const CLONES_DIR = "dev/work";
const PROMPT = (url) => `Look at ${url} and summarize what needs my attention.`;

const ICONS = new Set(["success", "failed", "running", "pending", "canceled", "skipped", "manual", "created", "warning", "preparing", "scheduled"]);
const statusIcon = (name) => {
  const key = (name ?? "").replace(/^status_/, "");
  return ICONS.has(key) ? key : "pending";
};

export default class GitLabInbox extends View {
  init(_props, cx) {
    this.todos = [];
    this.mrs = [];
    this.issues = [];
    this.tab = localStorage.getItem("gitlab-inbox.tab") ?? "mrs";
    this.view = localStorage.getItem("gitlab-inbox.view") === "all" ? "all" : "needs";
    this.error = null;
    this.loading = false;
    this.snoozing = null; // id of the to-do item whose snooze options are open
    if (checking()) return;
    cx.timer.every(REFRESH_MS, (cx) => this.refresh(cx));
    this.refresh(cx);
  }

  async glab(path, extra = []) {
    const args = ["api", path, ...extra];
    let r;
    try {
      r = await exec("glab", args);
    } catch {
      r = await exec(`${home()}/.local/share/mise/shims/glab`, args);
    }
    if (r.code !== 0) throw new Error((r.stderr || "glab failed").trim());
    return JSON.parse(r.stdout);
  }

  async graphql(query, variables = {}) {
    const vars = Object.entries(variables).flatMap(([k, v]) => ["-f", `${k}=${v}`]);
    const json = await this.glab("graphql", ["-f", `query=${query}`, ...vars]);
    if (json.errors) throw new Error(json.errors[0].message);
    return json.data;
  }

  refresh(cx) {
    this.loading = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const [todos, mrs, issues] = await Promise.all([
          this.graphql(TODO_QUERY),
          this.graphql(MR_QUERY),
          this.glab("issues?scope=assigned_to_me&state=opened&per_page=100"),
        ]);
        this.issues = issues.map((i) => ({
          id: `issue-${i.id}`,
          title: `#${i.iid} ${i.title}`,
          detail: `${i.references?.full ?? ""}${i.milestone ? ` · ${i.milestone.title}` : ""}`,
          url: i.web_url,
          project: i.references?.full?.split("#")[0] ?? null,
          reason: issueReason(i),
        }));
        this.todos = todos.currentUser.todos.nodes.map((t) => ({
          id: `todo-${t.id.split("/").pop()}`,
          todoId: t.id,
          title: t.targetEntity?.title ?? t.body,
          detail: `${t.project?.fullPath ?? t.group?.fullPath ?? ""} · ${t.action}`,
          url: t.targetUrl,
          project: t.project?.fullPath ?? null,
          reason: t.action.replace(/_/g, " "),
        }));
        const authored = mrs.currentUser.authoredMergeRequests;
        this.mrTotal = authored.count;
        const review = new Set(mrs.currentUser.reviewRequestedMergeRequests.nodes.map((m) => m.id));
        const seen = new Set();
        this.mrs = [...mrs.currentUser.reviewRequestedMergeRequests.nodes, ...authored.nodes].filter((m) => !seen.has(m.id) && seen.add(m.id)).map((m) => {
          const status = (m.detailedMergeStatus ?? "").toLowerCase();
          const reason = review.has(m.id) ? "review requested" : m.conflicts ? "conflicts"
            : m.headPipeline?.status === "FAILED" ? "pipeline failed" : MR_NEEDS[status] ?? null;
          return {
            reason,
            id: `mr-${m.id.split("/").pop()}`,
            title: `!${m.iid} ${m.title}`,
            detail: `${m.project.fullPath} · ${status}${m.conflicts ? " · conflicts" : ""}`,
            url: m.webUrl,
            project: m.project.fullPath,
            pipelineUrl: m.headPipeline?.path ? m.webUrl.match(/^https?:\/\/[^/]+/)[0] + m.headPipeline.path : null,
            stages: (m.headPipeline?.stages?.nodes ?? []).map((st) => ({ name: st.name, icon: statusIcon(st.detailedStatus?.icon) })),
            blocked: m.conflicts,
          };
        });
        this.error = null;
      } catch (e) {
        this.error = String(e.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  // Mark as done or snooze: hide the item at once, and bring it back with a refresh if GitLab refuses.
  todoAction(item, mutation, variables, cx) {
    this.todos = this.todos.filter((i) => i.id !== item.id);
    this.snoozing = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const data = await this.graphql(mutation, { id: item.todoId, ...variables });
        const errors = Object.values(data)[0]?.errors ?? [];
        if (errors.length) throw new Error(errors.join(", "));
      } catch (e) {
        this.error = String(e.message ?? e);
        this.refresh(cx);
      }
      cx.notify();
    });
  }

  // Start GitLab Duo CLI in a new tab and hand it the item. Duo CLI takes no first prompt on its
  // command line (Herdr's `task` arrives as an unknown command), so wait until it reports idle
  // (OSC 7501) and send the prompt with hc.
  async startDuo(item, cx) {
    const terminal = await this.newTab(item, { argv: ["glab", "duo", "cli"] }, "GitLab Duo CLI");
    for (let i = 0; i < 60; i++) {
      const ls = JSON.parse((await hc(["ls", "--json"])).stdout || "{}");
      const t = ls.terminals?.find((x) => x.address === terminal);
      if (!t || t.state !== "live") return;
      if (t.agent === "gitlab-duo" && t.status === "idle") {
        await hc(["send", terminal, PROMPT(item.url)]);
        return;
      }
      await cx.sleep(1000);
    }
  }

  // Claude Code takes its first prompt as `task`, so it needs no waiting.
  async startClaude(item) {
    await this.newTab(item, { argv: ["claude"], task: `${PROMPT(item.url)} Use glab to read it.` }, "Claude Code");
  }

  // A new tab in the project's local clone when there is one, else in the home folder.
  async newTab(item, args, program) {
    const clone = item.project ? `${home()}/${CLONES_DIR}/${item.project}` : null;
    const folder = clone && (await exec("test", ["-d", clone])).code === 0 ? clone : undefined;
    const r = await exec(`${home()}/.local/bin/herdr-app`, ["do", "tab.new", JSON.stringify({
      name: item.title.slice(0, 24), folder, ...args })]);
    const terminal = JSON.parse(r.stdout || "{}").terminal;
    if (!terminal) throw new Error((r.stderr || `Could not start ${program}`).trim());
    return terminal;
  }

  runAgent(start) {
    return (_e, cx) => cx.spawn(async (cx) => {
      try {
        await start(cx);
      } catch (e) {
        this.error = String(e.message ?? e);
        cx.notify();
      }
    });
  }

  // A Pajamas icon (icons/, from design.gitlab.com), or a path such as Herdr's shipped
  // icons/claude.svg, as a button with a tooltip.
  iconButton(id, icon, color, t, tooltip, onClick) {
    return div().id(id).size(22).flex_none().rounded(4).flex().items_center().justify_center().cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .tooltip(tooltip)
      .on_click(onClick)
      .child(svg(icon.includes("/") ? icon : `mods/gitlab-inbox/icons/${icon}.svg`).size(14).text_color(color));
  }

  button(id, label, color, t, tooltip, onClick) {
    return div().id(id).px(6).rounded(4).text_size(11).text_color(color)
      .hover((s) => s.bg(t.hover))
      .tooltip(tooltip)
      .on_click(onClick)
      .child(label);
  }

  todoButtons(item, t) {
    if (this.snoozing === item.id) {
      return SNOOZE_OPTIONS.map(([label, tooltip, until], i) =>
        this.button(`${item.id}-snooze-${i}`, label, t.accent, t, tooltip,
          (_e, cx) => this.todoAction(item, SNOOZE_MUTATION, { until: until().toISOString() }, cx)))
        .concat(this.iconButton(`${item.id}-snooze-cancel`, "close", t.muted, t, "Cancel", (_e, cx) => {
          this.snoozing = null;
          cx.notify();
        }));
    }
    return [
      this.iconButton(`${item.id}-snooze`, "clock", t.muted, t, "Snooze", (_e, cx) => {
        this.snoozing = item.id;
        cx.notify();
      }),
      this.iconButton(`${item.id}-done`, "check", t.muted, t, "Mark as done",
        (_e, cx) => this.todoAction(item, DONE_MUTATION, {}, cx)),
    ];
  }

  row(item, t) {
    return h_flex().id(item.id).gap(6).px(8).py(4).rounded(4).items_center()
      .hover((s) => s.bg(t.raised))
      .child(
        v_flex().id(`${item.id}-preview`).flex_1().overflow_hidden().cursor_pointer()
          .on_click(() => openOverlay({ mod: "gitlab-preview", kind: "window", key: "gitlab-preview", width: 0.5, height: 0.8, props: { url: item.url } }))
          .child(div().truncate().text_color(item.blocked ? t.blocked : t.foreground).child(item.title))
          .child(h_flex().gap(4).overflow_hidden().text_size(11)
            .when(!!item.reason, (el) => el.child(div().flex_none().text_color(t.foreground).child(item.reason)))
            .child(div().truncate().text_color(t.dim).child(item.reason ? `· ${item.detail}` : item.detail))))
      .when(!!item.stages?.length, (el) => el.child(this.pipeline(item, t)))
      .when(!!item.todoId, (el) => el.children(this.todoButtons(item, t)))
      .when(this.snoozing !== item.id, (el) => el
        .child(this.iconButton(`${item.id}-open`, "external-link", t.muted, t, "Open in browser",
          () => exec("open", [item.url])))
        .child(this.iconButton(`${item.id}-agent`, "tanuki-ai", t.accent, t, "New tab with GitLab Duo CLI: summarize what needs my attention",
          this.runAgent((cx) => this.startDuo(item, cx))))
        // Herdr's shipped program icon, not a copy in this mod: LobeHub icons (MIT), see
        // ~/.config/herdr-app/icons/LICENSES.md. The Claude mark is Anthropic's trademark.
        .child(this.iconButton(`${item.id}-claude`, "icons/claude.svg", "#D97757", t, "New tab with Claude Code: summarize what needs my attention",
          this.runAgent(() => this.startClaude(item)))));
  }

  // Like the mini pipeline graph in GitLab: one status icon per stage.
  pipeline(item, t) {
    return h_flex().flex_none().gap(1).items_center().children(item.stages.map((st, i) =>
      div().id(`${item.id}-stage-${i}`).rounded(7).cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .tooltip(`${st.name}: ${st.icon}`)
        .when(!!item.pipelineUrl, (el) => el.on_click(() => exec("open", [item.pipelineUrl])))
        .child(svg(`mods/gitlab-inbox/icons/status_${st.icon}.svg`).size(14).text_color(COLOR[st.icon] ?? t.dim))));
  }

  tabs(t) {
    const tabs = [["mrs", "Merge requests", this.mrs, "merge-request"], ["issues", "Issues", this.issues, "issues"], ["todos", "To-do items", this.todos, "todo-done"]];
    return h_flex().px(6).gap(2).border_b(1).border_color(t.border).children(tabs.map(([key, label, items, icon]) =>
      h_flex().id(`tab-${key}`).gap(5).items_center().px(8).py(5).text_size(12).cursor_pointer()
        .tooltip(label)
        .text_color(this.tab === key ? t.foreground : t.muted)
        .when(this.tab === key, (el) => el.border_b(2).border_color(t.accent))
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => {
          this.tab = key;
          localStorage.setItem("gitlab-inbox.tab", key);
          cx.notify();
        })
        .child(svg(`mods/gitlab-inbox/icons/${icon}.svg`).size(14).text_color(this.tab === key ? t.foreground : t.muted))
        .child(this.countLabel(key, items))));
  }

  // "Needs you": how many need you, of all. "All": what is listed, of the total.
  countLabel(key, items) {
    const total = key === "mrs" && this.mrTotal > items.length ? this.mrTotal : items.length;
    const needs = items.filter((i) => i.reason).length;
    if (this.view === "needs") return needs === total ? `${needs}` : `${needs}/${total}`;
    return total > items.length ? `${items.length}/${total}` : `${items.length}`;
  }

  current() {
    const items = { mrs: this.mrs, issues: this.issues, todos: this.todos }[this.tab] ?? this.mrs;
    return this.view === "needs" ? items.filter((i) => i.reason) : items;
  }

  viewToggle(t) {
    return h_flex().gap(2).children([["needs", "Needs you"], ["all", "All"]].map(([key, label]) =>
      div().id(`view-${key}`).px(6).rounded(4).text_size(11).cursor_pointer()
        .text_color(this.view === key ? t.foreground : t.muted)
        .when(this.view === key, (el) => el.bg(t.hover))
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          this.view = key;
          localStorage.setItem("gitlab-inbox.view", key);
          cx.notify();
        })
        .child(label)));
  }

  render(cx) {
    const t = theme();
    return v_flex().size_full().bg(t.surface).text_size(13)
      .child(
        h_flex().px(8).py(6).justify_between().items_center().border_b(1).border_color(t.border)
          .child(div().font_semibold().text_color(t.foreground).child("GitLab inbox"))
          .child(h_flex().gap(6).items_center()
            .child(this.viewToggle(t))
            .child(this.loading
              ? svg("mods/workspace-chrome/spinner.svg").size(14).text_color(t.muted).spin(900)
              : this.iconButton("refresh", "retry", t.muted, t, "Refresh", (_e, cx) => this.refresh(cx)))))
      .child(this.tabs(t))
      .when(!!this.error, (el) => el.child(div().p(8).text_color(t.blocked).child(this.error)))
      .child(
        v_flex().id("list").flex_1().overflow_y_scrollbar().py(4).gap(2)
          .children(this.current().map((i) => this.row(i, t)))
          .when(!this.loading && this.current().length === 0, (el) => el.child(div().p(8).text_color(t.dim).child(this.view === "needs" ? "Nothing needs you here. Select All to see everything." : "Nothing here"))));
  }
}
