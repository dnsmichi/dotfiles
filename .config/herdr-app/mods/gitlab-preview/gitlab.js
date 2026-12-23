// Fetch GitLab merge requests, issues, pipelines, and jobs with glab, and open the preview window.
// Merge requests and issues come from one GraphQL query each: labels with their colors, people,
// approvals, and comment threads with their resolved state. Pipelines and jobs use REST.
import { exec, home, openOverlay } from "herdr";

// Agent sessions live under groups/<namespace>/-/automate/agent-sessions/<id> or <project>/-/automate/agent-sessions/<id>.
export const URL_RE = /^https:\/\/gitlab\.com\/(?:groups\/)?(.+?)\/-\/(merge_requests|issues|work_items|pipelines|jobs|automate\/agent-sessions)\/(\d+)/;

export const parse = (url) => {
  const m = URL_RE.exec(url ?? "");
  if (!m) return null;
  const kind = { merge_requests: "mr", issues: "issue", work_items: "issue", pipelines: "pipeline", jobs: "job", "automate/agent-sessions": "session" }[m[2]];
  return { project: m[1], kind, id: m[3], url: m[0] };
};

export const open = (url) => openOverlay({
  mod: "gitlab-preview", kind: "window", key: "gitlab-preview", width: 0.6, height: 0.85, props: { url },
});

// The UI drops a whole render when one string holds a lone UTF-16 surrogate ("Conversion from string
// failed: invalid utf-8"), which JSON from GitLab can carry, for example as a cut emoji escape.
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
export const wellFormed = (s) => typeof s.toWellFormed === "function" ? s.toWellFormed() : s.replace(LONE_SURROGATE, "\uFFFD");
const clean = (v) => {
  if (typeof v === "string") return wellFormed(v);
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]));
  return v;
};

const run = async (args) => {
  let r;
  try {
    r = await exec("glab", args);
  } catch {
    r = await exec(`${home()}/.local/share/mise/shims/glab`, args);
  }
  if (r.code !== 0) throw new Error((r.stderr || "glab failed").trim());
  return clean(JSON.parse(r.stdout));
};

export const glab = (path) => run(["api", path]);

const graphql = async (query, variables) => {
  const vars = Object.entries(variables).flatMap(([k, v]) => ["-f", `${k}=${v}`]);
  const json = await run(["api", "graphql", "-f", `query=${query}`, ...vars]);
  if (json.errors) throw new Error(json.errors[0].message);
  return json.data;
};

const PERSON = "username name";
const THREADS = `discussions(first: 100) { nodes { id resolvable resolved resolvedBy { username }
  notes(first: 50) { nodes { id body system createdAt author { ${PERSON} } %POSITION% } } } }`;
const LABELS = "labels { nodes { title color textColor } }";

const MR_QUERY = `query($project: ID!, $iid: String!) { project(fullPath: $project) { mergeRequest(iid: $iid) {
  iid title state draft webUrl description createdAt detailedMergeStatus sourceBranch targetBranch
  author { ${PERSON} } assignees { nodes { ${PERSON} } } reviewers { nodes { ${PERSON} } }
  ${LABELS} milestone { title } approved approvalsLeft approvedBy { nodes { ${PERSON} } }
  diffStatsSummary { additions deletions fileCount }
  headPipeline { iid status path detailedStatus { icon }
    stages { nodes { name detailedStatus { icon } jobs { nodes { name webPath detailedStatus { icon } } } } } }
  ${THREADS.replace("%POSITION%", "position { filePath newLine oldLine }")} } } }`;

const ISSUE_QUERY = `query($project: ID!, $iid: String!) { project(fullPath: $project) { issue(iid: $iid) {
  iid title state webUrl description createdAt confidential dueDate weight healthStatus type
  author { ${PERSON} } assignees { nodes { ${PERSON} } } ${LABELS} milestone { title } iteration { title }
  ${THREADS.replace("%POSITION%", "")} } } }`;

const SESSION_QUERY = `query($id: AiDuoWorkflowsWorkflowID!) { duoWorkflowWorkflows(workflowId: $id) { nodes {
  title goal status humanStatus agentName workflowDefinition sourceType environment createdAt updatedAt
  modelMetadataName webUrl user { ${PERSON} } project { fullPath } namespace { fullPath }
  workItem { webUrl title } mergeRequest { webUrl title } latestCheckpoint { checkpoint } } } }`;

const icon = (name) => (name ?? "").replace(/^status_/, "") || "created";
const humanize = (text) => (text ?? "").toLowerCase().replace(/_/g, " ");

const threads = (discussions) => discussions.nodes.map((d) => ({
  id: d.id,
  resolvable: d.resolvable,
  resolved: d.resolved,
  resolvedBy: d.resolvedBy?.username,
  system: d.notes.nodes.every((n) => n.system),
  notes: d.notes.nodes.map((n) => ({
    id: n.id, body: n.body ?? "", system: n.system, created: n.createdAt, author: n.author,
    position: n.position?.filePath ? `${n.position.filePath}:${n.position.newLine ?? n.position.oldLine ?? ""}` : null,
  })),
}));

// REST jobs grouped into stages, in the shape the GraphQL pipeline has.
const stagesFromJobs = (jobs) => {
  const stages = [];
  for (const job of [...jobs].sort((a, b) => a.id - b.id)) {
    let stage = stages.find((s) => s.name === job.stage);
    if (!stage) stages.push(stage = { name: job.stage, jobs: [] });
    const failed = job.status === "failed";
    stage.jobs.push({ name: job.name, icon: failed && job.allow_failure ? "warning" : job.status, url: job.web_url });
  }
  for (const stage of stages) {
    const icons = stage.jobs.map((j) => j.icon);
    stage.icon = ["failed", "running", "pending", "warning", "manual"].find((s) => icons.includes(s)) ?? icons[0] ?? "created";
  }
  return stages;
};

const restJobs = async (project, pipeline) => glab(`projects/${project}/pipelines/${pipeline}/jobs?per_page=100`);

export const load = async (ref) => {
  const origin = ref.url.match(/^https?:\/\/[^/]+/)[0];
  if (ref.kind === "mr") {
    const mr = (await graphql(MR_QUERY, { project: ref.project, iid: ref.id })).project?.mergeRequest;
    if (!mr) throw new Error(`Merge request not found: ${ref.url}`);
    const p = mr.headPipeline;
    const diff = mr.diffStatsSummary;
    return {
      kind: "mr", ref: `!${mr.iid}`, project: ref.project, title: mr.title, url: mr.webUrl,
      state: mr.draft && mr.state === "opened" ? "draft" : mr.state,
      author: mr.author, created: mr.createdAt, description: mr.description ?? "",
      labels: mr.labels.nodes,
      people: [["Assignees", mr.assignees.nodes], ["Reviewers", mr.reviewers.nodes], ["Approved by", mr.approvedBy.nodes]],
      facts: [
        ["Status", humanize(mr.detailedMergeStatus)],
        ["Approvals", mr.approved ? "approved" : mr.approvalsLeft ? `${mr.approvalsLeft} left` : null],
        ["Branch", `${mr.sourceBranch} → ${mr.targetBranch}`],
        ["Changes", diff && `${diff.fileCount} files, +${diff.additions} −${diff.deletions}`],
        ["Milestone", mr.milestone?.title],
      ],
      pipeline: p && {
        id: p.iid, icon: icon(p.detailedStatus?.icon), status: humanize(p.status), url: origin + p.path,
        stages: p.stages.nodes.map((s) => ({
          name: s.name, icon: icon(s.detailedStatus?.icon),
          jobs: s.jobs.nodes.map((j) => ({ name: j.name, icon: icon(j.detailedStatus?.icon), url: origin + j.webPath })),
        })),
      },
      threads: threads(mr.discussions),
    };
  }
  if (ref.kind === "issue") {
    const issue = (await graphql(ISSUE_QUERY, { project: ref.project, iid: ref.id })).project?.issue;
    if (!issue) throw new Error(`Issue not found: ${ref.url}`);
    return {
      kind: "issue", ref: `#${issue.iid}`, project: ref.project, title: issue.title, url: issue.webUrl,
      state: issue.state, confidential: issue.confidential,
      author: issue.author, created: issue.createdAt, description: issue.description ?? "",
      labels: issue.labels.nodes,
      people: [["Assignees", issue.assignees.nodes]],
      facts: [
        ["Type", humanize(issue.type)], ["Milestone", issue.milestone?.title], ["Iteration", issue.iteration?.title],
        ["Due date", issue.dueDate], ["Weight", issue.weight != null ? String(issue.weight) : null],
        ["Health", humanize(issue.healthStatus) || null],
      ],
      threads: threads(issue.discussions),
    };
  }
  if (ref.kind === "session") {
    const data = await graphql(SESSION_QUERY, { id: `gid://gitlab/Ai::DuoWorkflows::Workflow/${ref.id}` });
    const w = data.duoWorkflowWorkflows.nodes[0];
    if (!w) throw new Error(`Session not found: ${ref.url}`);
    let checkpoint = w.latestCheckpoint?.checkpoint ?? {};
    if (typeof checkpoint === "string") checkpoint = JSON.parse(checkpoint);
    // The chat as the session page shows it: user and agent messages, and tool calls.
    const chat = (checkpoint.channel_values?.ui_chat_log ?? []).map((m, i) => ({
      id: i, type: m.message_type, content: m.content ?? "", tool: m.tool_info?.name ?? null,
      status: m.status, created: m.timestamp,
    }));
    return {
      kind: "session", ref: `session ${ref.id}`, project: w.project?.fullPath ?? w.namespace?.fullPath ?? ref.project,
      title: w.title || w.agentName || w.workflowDefinition, url: w.webUrl, state: w.status?.toLowerCase(),
      stateLabel: w.humanStatus, author: w.user, created: w.createdAt, description: "", labels: [],
      people: [], threads: [], chat,
      facts: [
        ["Agent", w.agentName || w.workflowDefinition], ["Source", humanize(w.sourceType) || humanize(w.environment)],
        ["Model", w.modelMetadataName], ["Work item", w.workItem?.title], ["Merge request", w.mergeRequest?.title],
        ["Updated", w.updatedAt?.replace("T", " ").slice(0, 16)],
      ],
      goal: w.goal,
    };
  }
  const project = encodeURIComponent(ref.project);
  if (ref.kind === "pipeline") {
    const p = await glab(`projects/${project}/pipelines/${ref.id}`);
    return {
      kind: "pipeline", ref: `#${p.id}`, project: ref.project, title: `Pipeline for ${p.ref}`, url: p.web_url,
      state: p.status, author: p.user, created: p.created_at, description: "", labels: [], people: [],
      facts: [["Source", p.source], ["Commit", p.sha?.slice(0, 8)]], threads: [],
      pipeline: { id: p.id, icon: p.status, status: p.status, url: p.web_url, stages: stagesFromJobs(await restJobs(project, p.id)) },
    };
  }
  const job = await glab(`projects/${project}/jobs/${ref.id}`);
  return {
    kind: "job", ref: `#${job.id}`, project: ref.project, title: job.name, url: job.web_url,
    state: job.status, author: job.user, created: job.created_at, description: "", labels: [], people: [],
    facts: [["Stage", job.stage], ["Ref", job.ref], ["Duration", job.duration && `${Math.round(job.duration)}s`]], threads: [],
    pipeline: job.pipeline && { id: job.pipeline.id, icon: job.pipeline.status, status: job.pipeline.status, url: job.pipeline.web_url, stages: stagesFromJobs([job]) },
  };
};
