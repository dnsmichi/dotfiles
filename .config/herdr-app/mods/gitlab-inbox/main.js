import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, HoverCard } from "gpui-base";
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
  headPipeline { iid path detailedStatus { icon } }`;
// Loaded when the pointer rests on a pipeline icon, not with the list.
const JOBS_QUERY = `query($project: ID!, $iid: ID!) { project(fullPath: $project) { pipeline(iid: $iid) {
  stages { nodes { name detailedStatus { icon } jobs { nodes { name webPath detailedStatus { icon } } } } } } } }`;
const JOBS_PER_STAGE = 6;
const MR_QUERY = `{ currentUser {
  authoredMergeRequests(state: opened, first: 100, sort: UPDATED_DESC) { count nodes { ${MR_FIELDS} } }
  reviewRequestedMergeRequests(state: opened, first: 50, sort: UPDATED_DESC) { nodes { ${MR_FIELDS} } } } }`;

// Why an item needs you. Items without a reason show only in the All view.
// Merge requests waiting for others (draft, approvals, running pipelines) do not need you.
const MR_NEEDS = {
  conflict: "conflicts", need_rebase: "needs rebase", requested_changes: "changes requested",
  discussions_not_resolved: "open threads", mergeable: "ready to merge",
};
// Merge requests grouped by what you do next. Pipeline failures need no hint: the pipeline icon is red.
const MR_GROUPS = {
  "review requested": ["Review", null], conflicts: ["Fix", "conflicts"], "pipeline failed": ["Fix", null],
  "needs rebase": ["Fix", "needs rebase"], "changes requested": ["Respond", "changes requested"],
  "open threads": ["Respond", "open threads"], "ready to merge": ["Merge", null],
};
const GROUP_ORDER = ["Review", "Fix", "Respond", "Merge", "Overdue", "Due soon"];
const OTHERS = "Waiting on others";
const shortPath = (path) => (path ?? "").split("/").pop();
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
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
    this.jobs = {}; // pipeline stages and jobs, by "project#iid", loaded on hover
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
          project: i.references?.full?.split("#")[0] ?? null,
          detail: `${shortPath(i.references?.full?.split("#")[0])}${i.milestone ? ` · ${i.milestone.title}` : ""}`,
          url: i.web_url,
          reason: issueReason(i),
          group: issueReason(i) ? capitalize(issueReason(i)) : "Assigned",
        }));
        this.todos = todos.currentUser.todos.nodes.map((t) => ({
          id: `todo-${t.id.split("/").pop()}`,
          todoId: t.id,
          title: t.targetEntity?.title ?? t.body,
          detail: shortPath(t.project?.fullPath ?? t.group?.fullPath),
          url: t.targetUrl,
          project: t.project?.fullPath ?? t.group?.fullPath ?? null,
          reason: t.action.replace(/_/g, " "),
          group: capitalize(t.action.replace(/_/g, " ")),
        }));
        this.jobs = {};
        const authored = mrs.currentUser.authoredMergeRequests;
        this.mrTotal = authored.count;
        const review = new Set(mrs.currentUser.reviewRequestedMergeRequests.nodes.map((m) => m.id));
        const seen = new Set();
        this.mrs = [...mrs.currentUser.reviewRequestedMergeRequests.nodes, ...authored.nodes].filter((m) => !seen.has(m.id) && seen.add(m.id)).map((m) => {
          const status = (m.detailedMergeStatus ?? "").toLowerCase();
          const reason = review.has(m.id) ? "review requested" : m.conflicts ? "conflicts"
            : m.headPipeline?.status === "FAILED" ? "pipeline failed" : MR_NEEDS[status] ?? null;
          const [group, hint] = MR_GROUPS[reason] ?? [OTHERS, null];
          const origin = m.webUrl.match(/^https?:\/\/[^/]+/)[0];
          return {
            reason, group, hint,
            id: `mr-${m.id.split("/").pop()}`,
            title: `!${m.iid} ${m.title}`,
            detail: shortPath(m.project.fullPath),
            url: m.webUrl,
            project: m.project.fullPath,
            origin,
            pipeline: m.headPipeline ? { iid: m.headPipeline.iid, icon: statusIcon(m.headPipeline.detailedStatus?.icon), url: origin + m.headPipeline.path } : null,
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
          .child(div().truncate().text_color(t.foreground).child(item.title))
          .child(h_flex().gap(4).overflow_hidden().text_size(11)
            .when(!!item.hint, (el) => el.child(div().flex_none().text_color(t.foreground).child(item.hint)))
            .child(div().id(`${item.id}-project`).truncate().text_color(t.dim).tooltip(item.project ?? "")
              .child(item.hint ? `· ${item.detail}` : item.detail))))
      // Merge requests without a pipeline keep its column, so the action icons line up.
      .when(item.id.startsWith("mr-"), (el) => el.child(item.pipeline ? this.pipeline(item, t) : div().size(22).flex_none()))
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

  // One status icon for the pipeline. Resting the pointer on it opens a card with the stages
  // and jobs, loaded on first hover; clicking it opens the pipeline.
  pipeline(item, t) {
    const p = item.pipeline;
    const key = `${item.project}#${p.iid}`;
    const icon = svg(`mods/gitlab-inbox/icons/status_${p.icon}.svg`).size(16).text_color(COLOR[p.icon] ?? t.dim);
    return HoverCard.new(`${item.id}-pipeline`).open_delay(300).anchor("top_right")
      .trigger(div().id(`${item.id}-pipeline-icon`).size(22).flex_none().rounded(4).flex().items_center().justify_center()
        .cursor_pointer().hover((s) => s.bg(t.hover))
        .on_hover((hovered, cx) => { if (hovered) this.loadJobs(key, item, cx); })
        .on_click(() => exec("open", [p.url]))
        .child(icon))
      .content(this.pipelineCard(key, t));
  }

  loadJobs(key, item, cx) {
    if (this.jobs[key]) return;
    this.jobs[key] = { loading: true };
    cx.spawn(async (cx) => {
      try {
        const data = await this.graphql(JOBS_QUERY, { project: item.project, iid: item.pipeline.iid });
        this.jobs[key] = {
          origin: item.origin,
          stages: (data.project?.pipeline?.stages?.nodes ?? []).map((st) => ({
            name: st.name,
            icon: statusIcon(st.detailedStatus?.icon),
            jobs: st.jobs.nodes.map((j) => ({ name: j.name, icon: statusIcon(j.detailedStatus?.icon), path: j.webPath })),
          })),
        };
      } catch (e) {
        this.jobs[key] = { error: String(e.message ?? e) };
      }
      cx.notify();
    });
  }

  // Failed jobs first, so the reason a pipeline is red stays visible in a long stage.
  pipelineCard(key, t) {
    const data = this.jobs[key];
    const card = v_flex().w(320).max_h(420).overflow_hidden().p(8).gap(6).rounded(6).text_size(12)
      .bg(t.popover).border_1().border_color(t.border);
    if (!data || data.loading) return card.child(div().text_color(t.dim).child("Loading jobs…"));
    if (data.error) return card.child(div().text_color(t.blocked).child(data.error));
    const status = (name, size) => svg(`mods/gitlab-inbox/icons/status_${name}.svg`).size(size).flex_none().text_color(COLOR[name] ?? t.dim);
    return card.children(data.stages.map((st, i) => {
      const jobs = [...st.jobs].sort((a, b) => (b.icon === "failed") - (a.icon === "failed"));
      const more = jobs.length - JOBS_PER_STAGE;
      return v_flex().gap(2)
        .child(h_flex().gap(6).items_center().child(status(st.icon, 14))
          .child(div().font_semibold().text_color(t.foreground).child(st.name)))
        .children(jobs.slice(0, JOBS_PER_STAGE).map((j, k) =>
          h_flex().id(`${key}-${i}-${k}`).gap(6).pl(20).items_center().rounded(4).cursor_pointer()
            .hover((s) => s.bg(t.hover))
            .on_click(() => exec("open", [data.origin + j.path]))
            .child(status(j.icon, 12))
            .child(div().truncate().text_color(j.icon === "failed" ? t.blocked : t.muted).child(j.name))))
        .when(more > 0, (el) => el.child(div().pl(20).text_size(11).text_color(t.dim).child(`${more} more`)));
    }));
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

  // Items under a header for what you do next, in GROUP_ORDER, then others in order of appearance.
  grouped(t) {
    const groups = new Map();
    for (const item of this.current()) {
      const name = item.group ?? OTHERS;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(item);
    }
    const rank = (name) => name === OTHERS ? 99 : GROUP_ORDER.includes(name) ? GROUP_ORDER.indexOf(name) : 50;
    return [...groups.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).flatMap(([name, items], g) => [
      h_flex().px(8).py(5).gap(6).items_center().text_size(12).font_semibold().bg(t.raised)
        .border_b(1).when(g > 0, (el) => el.border_t(1)).border_color(t.border)
        .child(div().text_color(t.foreground).child(name))
        .child(div().px(5).rounded(4).text_size(10.5).bg(t.hover).text_color(t.foreground).child(`${items.length}`)),
      ...items.map((i) => this.row(i, t)),
    ]);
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
          .children(this.grouped(t))
          .when(!this.loading && this.current().length === 0, (el) => el.child(div().p(8).text_color(t.dim).child(this.view === "needs" ? "Nothing needs you here. Select All to see everything." : "Nothing here"))));
  }
}
