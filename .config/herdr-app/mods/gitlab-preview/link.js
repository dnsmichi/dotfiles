// A click on a GitLab merge request, issue, work item, pipeline, or job link in a terminal opens the preview.
import { parse, open } from "./gitlab.js";

export async function handleLink({ link }) {
  const url = link.url ?? link.raw;
  if (!parse(url)) return "pass";
  open(url);
  return "handled";
}
