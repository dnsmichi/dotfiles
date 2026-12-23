// A window with a GitLab merge request, issue, pipeline, or job, drawn natively (Herdr mods have no
// web view) and laid out like the GitLab page: title and state, description and comment threads on
// the left, and people, labels, and details in a sidebar. Open it with props { url }.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import { props, theme, checking, closeOverlay } from "herdr";
import { parse, load, wellFormed } from "./gitlab.js";

const ICON = (name) => `mods/gitlab-preview/icons/${name}.svg`;
const STATUS_COLOR = { success: "#108548", failed: "#dd2b0e", running: "#1f75cb", pending: "#c17d10", warning: "#c17d10" };
const STATUS_ICONS = new Set(["success", "failed", "running", "pending", "canceled", "skipped", "manual", "created", "warning", "preparing", "scheduled"]);
const statusIcon = (name) => STATUS_ICONS.has(name) ? name : name === "canceling" ? "canceled" : "pending";
// GitLab's state badges: open green, merged purple, closed red, draft neutral.
const STATE = {
  opened: ["Open", "#108548"], merged: ["Merged", "#7759c2"], closed: ["Closed", "#dd2b0e"],
  locked: ["Locked", "#737278"], draft: ["Draft", "#737278"],
};
// Agent session states, in the colors of the GitLab Duo sessions panel.
const SESSION_COLOR = {
  input_required: "#FC6D26", plan_approval_required: "#FC6D26", tool_call_approval_required: "#FC6D26",
  running: "#1f75cb", created: "#1f75cb", finished: "#108548", failed: "#dd2b0e",
};
// GitLab's identicon backgrounds, picked by username, with dark initials.
const AVATAR_BG = ["#fcf1ef", "#f4f0ff", "#f1f1ff", "#e9f3fc", "#ecf4ee", "#fdf1dd", "#f0f0f0"];

// GitLab hides HTML comments; keep them hidden here too, but leave fenced code blocks as written.
const stripComments = (text) => text.split(/(^```[\s\S]*?^```)/m)
  .map((part, i) => i % 2 ? part : part.replace(/<!--[\s\S]*?-->/g, "")).join("").trim();
const markdown = (id, text) => TextView.markdown(id, stripComments(text)).raw_html(false).selectable(true);
const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const plain = (id, text) => TextView.html(id, escapeHtml(text)).selectable(true);

const ago = (iso) => {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

export default class GitLabPreview extends View {
  init(_props, cx) {
    this.url = props()?.url;
    this.data = null;
    this.error = null;
    this.expanded = new Set(); // resolved threads the reader opened
    this.history = false; // system notes, such as label changes
    // A window doesn't take the keyboard by itself; focus it so Esc closes it.
    this.handle = cx.focus_handle();
    this.handle.focus();
    if (checking()) return;
    this.refresh(cx);
  }

  refresh(cx) {
    const ref = parse(this.url);
    if (!ref) {
      this.error = `Not a GitLab link: ${this.url ?? "none"}`;
      return;
    }
    this.loading = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        this.data = await load(ref);
        this.error = null;
      } catch (e) {
        this.error = wellFormed(String(e.message ?? e));
      }
      this.loading = false;
      cx.notify();
    });
  }

  // Clicks inside the window must not reach the window behind it.
  clickable(el, onClick) {
    return el.cursor_pointer().on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(onClick);
  }

  iconButton(id, icon, tooltip, onClick, t) {
    return this.clickable(div().id(id).size(26).flex_none().rounded(4).flex().items_center().justify_center()
      .hover((s) => s.bg(t.hover)).tooltip(tooltip), onClick)
      .child(svg(ICON(icon)).size(16).text_color(t.muted));
  }

  avatar(person, size) {
    const name = person?.name || person?.username || "?";
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => Array.from(w)[0].toUpperCase()).join("");
    const hash = [...(person?.username ?? name)].reduce((h, c) => h + c.charCodeAt(0), 0);
    return div().size(size).flex_none().rounded_full().flex().items_center().justify_center()
      .bg(AVATAR_BG[hash % AVATAR_BG.length]).text_color("#333238").text_size(size * 0.42).font_semibold()
      .child(initials);
  }

  // Scoped labels (key::value) as GitLab draws them: the key filled, the value outlined.
  label(l, i, t) {
    const at = l.title.lastIndexOf("::");
    const pill = h_flex().id(`label-${i}`).rounded_full().overflow_hidden().text_size(11).border_1().border_color(l.color).tooltip(l.title);
    if (at < 0) return pill.bg(l.color).child(div().px(8).py(1).text_color(l.textColor).child(l.title));
    return pill
      .child(div().px(8).py(1).bg(l.color).text_color(l.textColor).child(l.title.slice(0, at)))
      .child(div().px(8).py(1).text_color(t.foreground).child(l.title.slice(at + 2)));
  }

  header(t) {
    const d = this.data;
    const [stateLabel, stateColor] = d?.kind === "session"
      ? [d.stateLabel, SESSION_COLOR[d.state] ?? "#737278"]
      : STATE[d?.state] ?? [d?.state ?? "", "#737278"];
    const typeIcon = { mr: "merge-request", issue: "issues", session: "tanuki-ai" }[d?.kind] ?? null;
    return v_flex().px(16).pt(12).pb(10).gap(6).border_b(1).border_color(t.border)
      .child(h_flex().gap(8).items_center()
        .when(!!typeIcon, (el) => el.child(svg(ICON(typeIcon)).size(14).text_color(t.dim)))
        .child(div().flex_1().truncate().text_size(12).text_color(t.dim).child(d ? `${d.project} ${d.ref}` : "GitLab"))
        .child(this.loading
          ? svg("mods/workspace-chrome/spinner.svg").size(16).text_color(t.muted).spin(900)
          : this.iconButton("refresh", "retry", "Refresh", (_e, cx) => this.refresh(cx), t))
        .child(this.iconButton("browser", "external-link", "Open in browser", (_e, cx) => cx.open_url(d?.url ?? this.url), t))
        .child(this.iconButton("close", "close", "Close", () => this.close(), t)))
      .child(div().text_size(18).font_semibold().text_color(t.foreground).child(d?.title ? plain("title", d.title) : this.loading ? "Loading…" : ""))
      .when(!!d, (el) => el.child(h_flex().gap(8).items_center().flex_wrap().text_size(12)
        .when(!!stateLabel, (el) => el.child(div().px(8).py(1).rounded_full().bg(stateColor).text_color("#ffffff").font_semibold().child(stateLabel)))
        .when(!!d.confidential, (el) => el.child(div().px(8).py(1).rounded_full().bg("#c17d10").text_color("#ffffff").font_semibold().child("Confidential")))
        .when(!!d.author, (el) => el.child(h_flex().gap(6).items_center()
          .child(this.avatar(d.author, 18))
          .child(div().text_color(t.muted).child(`${d.author.name ?? d.author.username} opened ${ago(d.created)}`))))));
  }

  pipeline(p, t) {
    return v_flex().gap(8).p(10).rounded(6).border_1().border_color(t.border)
      .child(this.clickable(h_flex().id("pipeline-link").gap(6).items_center(), (_e, cx) => cx.open_url(p.url))
        .child(svg(ICON(`status_${statusIcon(p.icon)}`)).size(16).text_color(STATUS_COLOR[statusIcon(p.icon)] ?? t.dim))
        .child(div().font_semibold().text_color(t.foreground).child(`Pipeline #${p.id}`))
        .child(div().text_size(12).text_color(t.muted).child(p.status)))
      .child(h_flex().gap(14).items_start().flex_wrap().children(p.stages.map((stage, i) =>
        v_flex().gap(2).min_w(150)
          .child(h_flex().gap(5).items_center()
            .child(svg(ICON(`status_${statusIcon(stage.icon)}`)).size(12).text_color(STATUS_COLOR[statusIcon(stage.icon)] ?? t.dim))
            .child(div().text_size(11).font_semibold().text_color(t.muted).child(stage.name)))
          .children(stage.jobs.map((job, k) => {
            const icon = statusIcon(job.icon);
            return this.clickable(h_flex().id(`job-${i}-${k}`).gap(6).px(4).py(1).rounded(4).items_center()
              .hover((s) => s.bg(t.hover)).tooltip(`${job.name}: ${icon}`), (_e, cx) => cx.open_url(job.url))
              .child(svg(ICON(`status_${icon}`)).size(14).flex_none().text_color(STATUS_COLOR[icon] ?? t.dim))
              .child(div().truncate().text_size(12).text_color(icon === "failed" ? t.blocked : t.foreground).child(job.name));
          })))));
  }

  note(n, reply, t) {
    // Replies sit under the first comment's text, past its avatar, as on GitLab.
    return h_flex().gap(10).items_start().when(reply, (el) => el.ml(38).pt(8).border_t(1).border_color(t.border))
      .child(this.avatar(n.author, 28))
      .child(v_flex().flex_1().min_w(0).gap(4)
        .child(h_flex().gap(6).items_center().flex_wrap()
          .child(div().text_size(13).font_semibold().text_color(t.foreground).child(n.author?.name ?? n.author?.username ?? "unknown"))
          .child(div().text_size(12).text_color(t.dim).child(`@${n.author?.username ?? ""} · ${ago(n.created)}`)))
        .when(!!n.position, (el) => el.child(div().text_size(11).text_color(t.muted).font_family("monospace").child(n.position)))
        .child(markdown(`note-${n.id}`, n.body)));
  }

  // A comment thread as GitLab shows it: the first comment and its replies in one card. Resolved
  // threads stay collapsed to one line until opened.
  thread(th, t) {
    const first = th.notes[0];
    const replies = th.notes.length - 1;
    if (th.resolved && !this.expanded.has(th.id)) {
      return this.clickable(h_flex().id(`thread-${th.id}`).gap(8).px(12).py(8).rounded(6).items_center()
        .border_1().border_color(t.border).hover((s) => s.bg(t.hover)), (_e, cx) => {
        this.expanded.add(th.id);
        cx.notify();
      })
        .child(svg(ICON("status_success")).size(14).text_color("#108548"))
        .child(div().flex_1().truncate().text_size(12).text_color(t.muted)
          .child(`Resolved${th.resolvedBy ? ` by @${th.resolvedBy}` : ""} · ${first.author?.name ?? first.author?.username}${first.position ? ` on ${first.position}` : ""}${replies ? ` · ${replies} ${replies === 1 ? "reply" : "replies"}` : ""}`));
    }
    return v_flex().gap(8).p(12).rounded(6).border_1().border_color(th.resolvable && !th.resolved ? "#c17d10" : t.border)
      .when(th.resolvable && !th.resolved, (el) => el.child(div().text_size(11).font_semibold().text_color("#c17d10").child("Unresolved thread")))
      .when(th.resolved, (el) => el.child(this.clickable(div().id(`collapse-${th.id}`).text_size(11).text_color(t.muted), (_e, cx) => {
        this.expanded.delete(th.id);
        cx.notify();
      }).child("Collapse resolved thread")))
      .children(th.notes.map((n, i) => this.note(n, i > 0, t)));
  }

  // System notes carry HTML: "added 2 commits" is followed by <ul><li>sha - message</li></ul>.
  // Show the first line as text, and each commit as its own line with a short SHA.
  historyLine(n, t) {
    const [summary] = n.body.split("\n");
    const commits = [...n.body.matchAll(/<li>(.*?)<\/li>/gs)].map((m) => m[1].replace(/<[^>]+>/g, "")
      .replace(/^([0-9a-f]{40}) - /, (_m, sha) => `${sha.slice(0, 8)}  `));
    return v_flex().gap(2).px(4).text_size(12).text_color(t.dim)
      .child(h_flex().gap(8).items_center()
        .child(div().size(6).flex_none().rounded_full().bg(t.border))
        .child(div().flex_1().truncate().child(`${n.author?.name ?? n.author?.username ?? ""} ${summary.replace(/<[^>]+>/g, "")} · ${ago(n.created)}`)))
      .children(commits.map((c) => div().pl(14).truncate().font_family("monospace").text_size(11).child(c)));
  }

  // A Duo session's chat: your messages and the agent's answers as cards, tool calls as one line each.
  chat(d, t) {
    return v_flex().gap(10).children(d.chat.map((m) => {
      if (m.type === "user" || m.type === "agent") {
        const agent = m.type === "agent";
        return h_flex().gap(10).items_start().p(12).rounded(6).border_1().border_color(t.border).when(agent, (el) => el.bg(t.raised))
          .child(agent
            ? div().size(28).flex_none().rounded_full().flex().items_center().justify_center().bg("#FC6D26" + "26")
              .child(svg(ICON("tanuki-ai")).size(16).text_color("#FC6D26"))
            : this.avatar(d.author, 28))
          .child(v_flex().flex_1().min_w(0).gap(4)
            .child(div().text_size(12).text_color(t.dim).child(`${agent ? "Agent" : d.author?.name ?? "You"} · ${ago(m.created)}`))
            .child(markdown(`chat-${m.id}`, m.content)));
      }
      return h_flex().gap(8).px(4).items_center().text_size(12).text_color(t.dim)
        .child(div().size(6).flex_none().rounded_full().bg(m.status === "failure" ? "#dd2b0e" : t.border))
        .child(div().flex_1().truncate().font_family("monospace").child(`${m.tool ? `${m.tool}: ` : ""}${m.content.replace(/\s+/g, " ")}`));
    }))
      .when(d.chat.length === 0, (el) => el.child(div().text_size(12).text_color(t.dim).child(d.goal ? `Goal: ${d.goal}` : "No messages yet")));
  }

  main(t) {
    const d = this.data;
    if (d.kind === "session") return v_flex().flex_1().min_w(0).gap(16).child(this.chat(d, t));
    const comments = d.threads.filter((th) => !th.system);
    const history = d.threads.filter((th) => th.system).flatMap((th) => th.notes);
    const open = comments.filter((th) => th.resolvable && !th.resolved).length;
    return v_flex().flex_1().min_w(0).gap(16)
      .when(!!d.description, (el) => el.child(markdown("description", d.description)))
      .when(!!d.pipeline, (el) => el.child(this.pipeline(d.pipeline, t)))
      .when(d.kind === "mr" || d.kind === "issue", (el) => el
        .child(h_flex().gap(8).items_center().pt(8).border_t(1).border_color(t.border)
          .child(div().text_size(15).font_semibold().text_color(t.foreground).child("Activity"))
          .child(div().text_size(12).text_color(t.dim).child(`${comments.length} ${comments.length === 1 ? "thread" : "threads"}${open ? `, ${open} unresolved` : ""}`))
          .child(div().flex_1())
          .when(history.length > 0, (el) => el.child(this.clickable(div().id("history").px(8).py(2).rounded(4).text_size(12)
            .text_color(this.history ? t.foreground : t.muted).when(this.history, (el) => el.bg(t.hover)).hover((s) => s.bg(t.hover)), (_e, cx) => {
            this.history = !this.history;
            cx.notify();
          }).child(`History (${history.length})`))))
        .when(this.history, (el) => el.child(v_flex().gap(4).children(history.map((n) => this.historyLine(n, t)))))
        .children(comments.map((th) => this.thread(th, t)))
        .when(comments.length === 0, (el) => el.child(div().text_size(12).text_color(t.dim).child("No comments yet"))));
  }

  section(title, child, t) {
    return v_flex().gap(6).pb(12).border_b(1).border_color(t.border)
      .child(div().text_size(12).font_semibold().text_color(t.foreground).child(title))
      .child(child);
  }

  sidebar(t) {
    const d = this.data;
    const people = d.people.filter(([, list]) => list.length > 0);
    const facts = d.facts.filter(([, value]) => value);
    return v_flex().w(240).flex_none().gap(12)
      .children(people.map(([title, list]) => this.section(title, v_flex().gap(6).children(list.map((p) =>
        h_flex().gap(8).items_center().child(this.avatar(p, 22))
          .child(v_flex().min_w(0)
            .child(div().truncate().text_size(12).text_color(t.foreground).child(p.name ?? p.username))
            .child(div().truncate().text_size(11).text_color(t.dim).child(`@${p.username}`))))), t)))
      .when(d.labels.length > 0, (el) => el.child(this.section("Labels",
        h_flex().gap(4).flex_wrap().children(d.labels.map((l, i) => this.label(l, i, t))), t)))
      .children(facts.map(([title, value]) => this.section(title, div().text_size(12).text_color(t.muted).child(plain(`fact-${title}`, value)), t)));
  }

  close() {
    closeOverlay(props()?.overlay);
  }

  root(t) {
    return v_flex().id("gitlab-preview").track_focus(this.handle).size_full().bg(t.surface).text_size(13)
      .on_key_down((e) => {
        if (e.key === "escape") this.close();
      });
  }

  // A failed render must still leave a way to close the window.
  fallback(t, e) {
    return this.root(t)
      .child(h_flex().px(16).pt(12).pb(10).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().flex_1().text_size(12).text_color(t.dim).child("GitLab"))
        .child(this.iconButton("close", "close", "Close", () => this.close(), t)))
      .child(div().px(16).py(10).text_color(t.blocked).child(wellFormed(`Preview failed: ${e?.message ?? e}`)));
  }

  render(cx) {
    const t = theme();
    try {
      return this.view(t);
    } catch (e) {
      return this.fallback(t, e);
    }
  }

  view(t) {
    return this.root(t)
      .child(this.header(t))
      .when(!!this.error, (el) => el.child(div().px(16).py(10).text_color(t.blocked).child(this.error)))
      .child(div().id("preview-scroll").flex_1().overflow_y_scrollbar()
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .when(!!this.data, (el) => el.child(h_flex().px(16).py(14).gap(20).items_start()
          .child(this.main(t))
          .child(this.sidebar(t)))));
  }
}
