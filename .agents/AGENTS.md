# Working style

- Be pragmatic, concise, and direct.
- Focus on working, maintainable code over lengthy explanations.
- Lead with the outcome and include only the technical detail needed to verify it.
- Inspect existing project conventions before changing code.
- Preserve unrelated user changes in a dirty worktree.
- Prefer `rg` and `rg --files` for searching.
- Prefer `cut`/`rg` over `awk` for plain field extraction; use `awk` only when you need a condition or a computed field.
- Ask before destructive actions, dependency installation, publishing, or remote mutations.
- Never copy content from confidential issues, epics, or internal documents into public places, such as public repositories, MR descriptions, commits, or comments on public issues. Linking a confidential URL is fine; paraphrasing or quoting what it says is not. Ask if unsure whether something is public.
- Verify changes with the smallest relevant build, test, lint, or type-check command.
- Do not commit or push unless explicitly requested.
- Always print full clickable URLs for merge requests, issues, and work items in replies, not only short references like `!362`.
- Use numbered lists instead of bullets for findings, options, and open items in replies, so they can be referenced by number.

## Working across projects

- For linting, formatting, and tests, use the commands the project documents. When the project defines containers for them, such as services in `compose.yml` or a Makefile target that runs them, prefer those over installing tools on the host, so versions match CI. Do not start other containers or mount paths outside the project.

## Worktrees and containers

- Create worktrees next to the main checkout, never in temporary or scratchpad folders. Push new branches with `git push -u`.
- To clean up or prune worktrees, use the `worktree-cleanup` skill.
- Use `docker compose run --rm` for one-off commands, and stop Docker Compose services you started with `docker compose down`. `run --rm` leaves the project network behind; the `worktree-cleanup` skill removes it with the worktree. Never stop other containers you did not start.

## Merge requests

- Create new branches from the freshly fetched remote default branch, such as `origin/main`, not from a local branch that may be stale.
- After pushing to a merge request, wait for its latest pipeline and for GitLab Duo Code Review without asking first. Watch in the background instead of polling in the foreground, and give up after about 20 minutes.
- Report whether CI passed or failed, with failing jobs and their errors, and summarize unresolved review threads with their links.
- Fix small, low-risk findings in the same merge request, and ask when a finding needs a decision or broader changes. Reply to each thread with the commit that fixes it, and resolve the thread only after verifying the fix is pushed.
- After pushing fixes, wait for the new pipeline again before reporting the merge request as ready.
