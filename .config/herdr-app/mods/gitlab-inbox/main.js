import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, run, theme, checking, home } from "herdr";

const REFRESH_MS = 120000;

export default class GitLabInbox extends View {
  init(_props, cx) {
    this.todos = [];
    this.mrs = [];
    this.issues = [];
    this.tab = localStorage.getItem("gitlab-inbox.tab") ?? "mrs";
    this.error = null;
    this.loading = false;
    if (checking()) return;
    cx.timer.every(REFRESH_MS, (cx) => this.refresh(cx));
    this.refresh(cx);
  }

  async glab(path) {
    const args = ["api", path];
    let r;
    try {
      r = await exec("glab", args);
    } catch {
      r = await exec(`${home()}/.local/share/mise/shims/glab`, args);
    }
    if (r.code !== 0) throw new Error((r.stderr || "glab failed").trim());
    return JSON.parse(r.stdout);
  }

  refresh(cx) {
    this.loading = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const [todos, mrs, issues] = await Promise.all([
          this.glab("todos?per_page=20"),
          this.glab("merge_requests?scope=created_by_me&state=opened&per_page=20"),
          this.glab("issues?scope=assigned_to_me&state=opened&per_page=20"),
        ]);
        this.issues = issues.map((i) => ({
          id: `issue-${i.id}`,
          title: `#${i.iid} ${i.title}`,
          detail: `${i.references?.full ?? ""}${i.milestone ? ` · ${i.milestone.title}` : ""}`,
          url: i.web_url,
        }));
        this.todos = todos.map((t) => ({
          id: `todo-${t.id}`,
          title: t.target?.title ?? t.body,
          detail: `${t.project?.path_with_namespace ?? ""} · ${t.action_name}`,
          url: t.target_url,
        }));
        this.mrs = mrs.map((m) => ({
          id: `mr-${m.id}`,
          title: `!${m.iid} ${m.title}`,
          detail: `${m.references?.full ?? ""} · ${m.detailed_merge_status}${m.has_conflicts ? " · conflicts" : ""}`,
          url: m.web_url,
          blocked: m.has_conflicts || /ci_must_pass|not_approved|discussions_not_resolved/.test(m.detailed_merge_status),
        }));
        this.error = null;
      } catch (e) {
        this.error = String(e.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  row(item, t) {
    return h_flex().id(item.id).gap(6).px(8).py(4).rounded(4).items_center()
      .hover((s) => s.bg(t.raised))
      .child(
        v_flex().flex_1().overflow_hidden()
          .child(div().truncate().text_color(item.blocked ? t.blocked : t.foreground).child(item.title))
          .child(div().truncate().text_size(11).text_color(t.dim).child(item.detail)))
      .child(
        div().id(`${item.id}-open`).px(6).rounded(4).text_size(11).text_color(t.muted)
          .hover((s) => s.bg(t.hover))
          .on_click(() => exec("open", [item.url]))
          .child("Open"))
      .child(
        div().id(`${item.id}-agent`).px(6).rounded(4).text_size(11).text_color(t.accent)
          .hover((s) => s.bg(t.hover))
          .on_click(() => run("tab.new", { name: item.title.slice(0, 24), argv: ["claude"], task: `Look at ${item.url} and summarize what needs my attention.` }))
          .child("Agent"));
  }

  tabs(t) {
    const tabs = [["mrs", "Merge requests", this.mrs], ["issues", "Issues", this.issues], ["todos", "To-do items", this.todos]];
    return h_flex().px(6).gap(2).border_b(1).border_color(t.border).children(tabs.map(([key, label, items]) =>
      div().id(`tab-${key}`).px(8).py(5).text_size(12).cursor_pointer()
        .text_color(this.tab === key ? t.foreground : t.muted)
        .when(this.tab === key, (el) => el.border_b(2).border_color(t.accent))
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => {
          this.tab = key;
          localStorage.setItem("gitlab-inbox.tab", key);
          cx.notify();
        })
        .child(`${label} ${items.length}`)));
  }

  current() {
    return { mrs: this.mrs, issues: this.issues, todos: this.todos }[this.tab] ?? this.mrs;
  }

  render(cx) {
    const t = theme();
    return v_flex().size_full().bg(t.surface).text_size(13)
      .child(
        h_flex().px(8).py(6).justify_between().items_center().border_b(1).border_color(t.border)
          .child(div().font_semibold().text_color(t.foreground).child("GitLab inbox"))
          .child(div().id("refresh").px(6).rounded(4).text_size(11).text_color(t.muted)
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => this.refresh(cx))
            .child(this.loading ? "Loading" : "Refresh")))
      .child(this.tabs(t))
      .when(!!this.error, (el) => el.child(div().p(8).text_color(t.blocked).child(this.error)))
      .child(
        v_flex().id("list").flex_1().overflow_y_scrollbar().py(4).gap(2)
          .children(this.current().map((i) => this.row(i, t)))
          .when(!this.loading && this.current().length === 0, (el) => el.child(div().p(8).text_color(t.dim).child("Nothing here"))));
  }
}
