// Fetch GitLab merge requests, issues, pipelines, and jobs with glab, and open the preview window.
import { exec, home, openOverlay } from "herdr";

export const URL_RE = /^https:\/\/gitlab\.com\/(.+?)\/-\/(merge_requests|issues|work_items|pipelines|jobs)\/(\d+)/;

export const parse = (url) => {
  const m = URL_RE.exec(url ?? "");
  if (!m) return null;
  const kind = { merge_requests: "mr", issues: "issue", work_items: "issue", pipelines: "pipeline", jobs: "job" }[m[2]];
  return { project: m[1], kind, id: m[3], url: m[0] };
};

export const open = (url) => openOverlay({
  mod: "gitlab-preview", kind: "window", key: "gitlab-preview", width: 0.5, height: 0.8, props: { url },
});

export const glab = async (path) => {
  const args = ["api", path];
  let r;
  try {
    r = await exec("glab", args);
  } catch {
    r = await exec(`${home()}/.local/share/mise/shims/glab`, args);
  }
  if (r.code !== 0) throw new Error((r.stderr || "glab failed").trim());
  return JSON.parse(r.stdout);
};

const notes = async (base) =>
  (await glab(`${base}/notes?sort=desc&order_by=created_at&per_page=40`)).filter((n) => !n.system).reverse();

const jobs = async (project, pipeline) => glab(`projects/${project}/pipelines/${pipeline}/jobs?per_page=100`);

export const load = async (ref) => {
  const project = encodeURIComponent(ref.project);
  if (ref.kind === "mr") {
    const base = `projects/${project}/merge_requests/${ref.id}`;
    const [mr, comments] = await Promise.all([glab(base), notes(base)]);
    const pipeline = mr.head_pipeline ?? null;
    return {
      kind: "mr", ref: `!${mr.iid}`, title: mr.title, state: mr.draft ? "draft" : mr.state, url: mr.web_url,
      meta: [mr.author?.username && `@${mr.author.username}`, mr.detailed_merge_status?.replace(/_/g, " "), `${mr.source_branch} → ${mr.target_branch}`],
      labels: mr.labels ?? [], description: mr.description ?? "", comments,
      pipeline: pipeline && { id: pipeline.id, status: pipeline.status, url: pipeline.web_url, jobs: await jobs(project, pipeline.id) },
    };
  }
  if (ref.kind === "issue") {
    const base = `projects/${project}/issues/${ref.id}`;
    const [issue, comments] = await Promise.all([glab(base), notes(base)]);
    return {
      kind: "issue", ref: `#${issue.iid}`, title: issue.title, state: issue.state, url: issue.web_url,
      meta: [issue.author?.username && `@${issue.author.username}`, issue.assignees?.length && `assigned: ${issue.assignees.map((a) => `@${a.username}`).join(", ")}`, issue.milestone?.title, issue.confidential && "confidential"],
      labels: issue.labels ?? [], description: issue.description ?? "", comments,
    };
  }
  if (ref.kind === "pipeline") {
    const p = await glab(`projects/${project}/pipelines/${ref.id}`);
    return {
      kind: "pipeline", ref: `#${p.id}`, title: `Pipeline for ${p.ref}`, state: p.status, url: p.web_url,
      meta: [p.user?.username && `@${p.user.username}`, p.source, p.sha?.slice(0, 8)], labels: [], description: "", comments: [],
      pipeline: { id: p.id, status: p.status, url: p.web_url, jobs: await jobs(project, p.id) },
    };
  }
  const job = await glab(`projects/${project}/jobs/${ref.id}`);
  return {
    kind: "job", ref: `#${job.id}`, title: job.name, state: job.status, url: job.web_url,
    meta: [job.stage, job.ref, job.duration && `${Math.round(job.duration)}s`], labels: [], description: "", comments: [],
    pipeline: { id: job.pipeline?.id, status: job.pipeline?.status, url: job.pipeline?.web_url, jobs: [job] },
  };
};
