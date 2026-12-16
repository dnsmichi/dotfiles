// A window with a GitLab merge request, issue, pipeline, or job: description, comments, and pipeline
// jobs by stage, drawn natively (Herdr mods have no web view). Open it with props { url }.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, TextView } from "gpui-base";
import { props, theme, checking, closeOverlay } from "herdr";
import { parse, load, open } from "./gitlab.js";

const COLOR = { success: "#108548", failed: "#dd2b0e", running: "#1f75cb", pending: "#c17d10", warning: "#c17d10" };
const ICONS = new Set(["success", "failed", "running", "pending", "canceled", "skipped", "manual", "created", "warning", "preparing", "scheduled"]);
const jobIcon = (job) => {
  if (job.status === "failed" && job.allow_failure) return "warning";
  if (job.status === "waiting_for_resource") return "pending";
  if (job.status === "canceling") return "canceled";
  return ICONS.has(job.status) ? job.status : "created";
};

const ago = (iso) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

export default class GitLabPreview extends View {
  init(_props, cx) {
    this.url = props()?.url;
    this.data = null;
    this.error = null;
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
        this.error = String(e.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  button(id, label, onClick, t) {
    return div().id(id).px(8).py(3).rounded(4).text_size(12).text_color(t.muted).cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(onClick)
      .child(label);
  }

  header(t) {
    const d = this.data;
    return h_flex().px(12).py(8).gap(8).items_center().border_b(1).border_color(t.border).bg(t.raised)
      .child(div().text_size(12).text_color(t.dim).child(d ? d.ref : "GitLab"))
      .child(div().flex_1().truncate().font_semibold().text_color(t.foreground).child(d?.title ?? (this.loading ? "Loading" : "")))
      .child(this.button("refresh", this.loading ? "Loading" : "Refresh", (_e, cx) => this.refresh(cx), t))
      .child(this.button("browser", "Browser", (_e, cx) => cx.open_url(d?.url ?? this.url), t))
      .child(this.button("close", "Close", () => closeOverlay(props()?.overlay), t));
  }

  pipeline(p, t) {
    const stages = [];
    for (const job of [...p.jobs].sort((a, b) => a.id - b.id)) {
      let stage = stages.find((s) => s.name === job.stage);
      if (!stage) stages.push(stage = { name: job.stage, jobs: [] });
      stage.jobs.push(job);
    }
    return v_flex().gap(6)
      .child(h_flex().gap(6).items_center()
        .child(div().font_semibold().text_color(t.foreground).child("Pipeline"))
        .child(div().id("pipeline-link").text_size(12).text_color(t.accent).cursor_pointer()
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click(() => open(p.url)).child(`#${p.id} ${p.status}`)))
      .child(h_flex().gap(12).items_start().flex_wrap().children(stages.map((stage) =>
        v_flex().gap(2).min_w(140)
          .child(div().text_size(11).text_color(t.dim).child(stage.name))
          .children(stage.jobs.map((job) => {
            const icon = jobIcon(job);
            return h_flex().id(`job-${job.id}`).gap(6).px(4).py(2).rounded(4).items_center().cursor_pointer()
              .hover((s) => s.bg(t.hover))
              .tooltip(`${job.name}: ${job.status}${job.duration ? `, ${Math.round(job.duration)}s` : ""}`)
              .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
              .on_click((_e, cx) => cx.open_url(job.web_url))
              .child(svg(`mods/gitlab-preview/icons/status_${icon}.svg`).size(14).flex_none().text_color(COLOR[icon] ?? t.dim))
              .child(div().truncate().text_size(12).text_color(t.foreground).child(job.name));
          })))));
  }

  comment(n, t) {
    return v_flex().gap(4).p(8).rounded(6).border_1().border_color(t.border)
      .child(h_flex().gap(6)
        .child(div().text_size(12).font_semibold().text_color(t.foreground).child(`@${n.author?.username ?? "unknown"}`))
        .child(div().text_size(11).text_color(t.dim).child(ago(n.created_at))))
      .child(TextView.markdown(`note-${n.id}`, n.body ?? "").raw_html(false).selectable(true));
  }

  body(t) {
    const d = this.data;
    if (!d) return div();
    const meta = d.meta.filter(Boolean);
    return v_flex().gap(14)
      .child(h_flex().gap(6).flex_wrap().items_center()
        .child(div().px(6).rounded(4).text_size(11).bg(t.accent + "26").text_color(t.accent).child(d.state))
        .children(meta.map((m, i) => div().text_size(12).text_color(t.muted).child(i ? `· ${m}` : m)))
        .children(d.labels.map((l) => div().px(6).rounded(8).text_size(11).border_1().border_color(t.border).text_color(t.muted).child(l))))
      .when(!!d.pipeline, (el) => el.child(this.pipeline(d.pipeline, t)))
      .when(!!d.description, (el) => el.child(TextView.markdown("description", d.description).raw_html(false).selectable(true)))
      .when(d.comments.length > 0, (el) => el
        .child(div().font_semibold().text_color(t.foreground).child(`Comments (latest ${d.comments.length})`))
        .children(d.comments.map((n) => this.comment(n, t))));
  }

  render(cx) {
    const t = theme();
    return v_flex().size_full().bg(t.surface).text_size(13)
      .child(this.header(t))
      .when(!!this.error, (el) => el.child(div().p(12).text_color(t.blocked).child(this.error)))
      .child(v_flex().id("preview-scroll").flex_1().overflow_y_scrollbar().p(14)
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .child(this.body(t)));
  }
}
