---
name: worktree-cleanup
description: Find and remove Git worktrees whose GitLab merge requests are merged or closed, stop their Docker Compose projects, delete their local branches, and list the worktrees to keep with reasons. Use when asked to clean up, prune, or list worktrees, to find leftover containers or networks of removed worktrees, or to find out why there are so many worktrees or Docker networks. Do not use for creating worktrees, deleting remote branches, or Docker cleanup unrelated to worktrees, such as image or volume pruning.
---

# Worktree Cleanup

Use this skill to remove finished worktrees without losing local work.
It removes local worktrees, their branches, and their Docker Compose containers and networks.
It never changes remote branches, merge requests, Docker volumes, or other containers.

## Steps

1. Run the status script with every repository you were asked to clean up:

   ```shell
   scripts/worktree-status.sh <repository> [<repository> ...]
   ```

   It prints one row per worktree: role, path, branch, local state, Docker Compose projects,
   merge request state, whether HEAD equals the merge request's last commit, and the merge request URL.
   It only reads. A sandbox may block `glab` and the Docker socket; an `error` state means the
   lookup failed, not that no merge request exists, and `n/a` in `compose` means Docker was
   unreachable, not that no containers exist.

   The `compose` column lists each project as `name:running/containers/networks`. The script
   matches projects by the `com.docker.compose.project.working_dir` container label and by the
   worktree's default project name. That name also catches networks that `docker compose run --rm`
   leaves behind after removing its container. Extra rows follow the worktrees:
   1. `orphan`: a project whose working directory no longer exists, such as a removed worktree.
   1. `unmatched`: leftover Compose networks without containers that no listed folder accounts for.
1. Run `git worktree prune` in each repository to drop entries whose folders are gone.
1. Treat a linked worktree as done only when all of these hold:
   1. Its merge request is `merged` or `closed`.
   1. `head_matches_mr` is `yes`. Squash merges make ancestry checks against the default branch
      useless, so compare with the merge request's last commit instead.
   1. Local state is `clean`, or shows only ignored files that the project regenerates, such as
      `node_modules/`, `public/`, `resources/`, or build locks. List them with
      `git -C <path> status --short --ignored` and keep the worktree when anything else is ignored,
      such as `.env` files or notes. `git worktree remove` deletes ignored files without asking.
1. Stop each done worktree's Docker Compose projects before removing it. Skip projects marked
   `:shared`, because their containers also belong to another folder, such as the main checkout.
   `docker compose -p` works without the Compose file and removes the project's containers and
   networks. Never add `-v`, `docker rm -f`, or a global `docker system prune`; volumes may hold data
   that other checkouts share.

   ```shell
   docker compose -p <project> down --remove-orphans
   ```

1. Remove each done worktree, then delete its branch. Squash merges make `git branch -d` refuse,
   so use `-D` after the checks above:

   ```shell
   git -C <repository> worktree remove <path>
   git -C <repository> branch -D <branch>
   ```

   Never use `git worktree remove --force`. If removal fails, keep the worktree and report the error.
   Untracked cache folders such as `__pycache__/` block removal; report them instead of deleting them.
1. Stop `orphan` projects the same way: their folder is gone, so nothing can use them.
   List `unmatched` networks for the user instead of removing them, because they may belong to a
   checkout the script did not scan.
1. Keep every other linked worktree and leave its containers running. Never remove a main checkout
   or switch its branch.

## Report

Give the user:

1. The number of worktrees removed, stale entries pruned, worktrees kept, and Docker Compose
   projects stopped, including orphans.
1. Each kept worktree with its reason and merge request URL:
   1. Merge request open.
   1. Local changes, untracked files, or ignored files that are not regenerable.
   1. HEAD differs from the merge request's last commit, which means unpushed commits or a
      local fork merge request checkout.
   1. No merge request found, or the lookup failed.
1. Main checkouts that sit on a branch other than the default branch, with their merge request state,
   so the user can switch them.
1. Kept worktrees with running containers, `:shared` projects that were skipped, and `unmatched`
   networks.

Ask before removing anything outside these rules, such as worktrees with local changes the user
wants to discard.
