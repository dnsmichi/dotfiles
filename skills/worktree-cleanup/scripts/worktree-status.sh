#!/usr/bin/env bash
# Prints one tab-separated row per worktree of each given Git repository, so an
# agent can decide which worktrees are done. Read-only: it changes nothing.
#
# Usage: worktree-status.sh <repository> [<repository> ...]
#
# Columns: role, path, branch, local, mr_state, head_matches_mr, mr_url
#   role             main for the main checkout, linked for other worktrees
#   local            clean, or counts of changed (c), untracked (u), and ignored (i) files
#   mr_state         merge request state from GitLab, none, error when the API call
#                    fails, or n/a for non-GitLab remotes
#                    and the default branch
#   head_matches_mr  yes when HEAD equals the merge request's last commit
#
# Requires git, jq, and an authenticated glab for GitLab remotes.
set -euo pipefail

if [[ $# -eq 0 ]]; then
  echo "Usage: $0 <repository> [<repository> ...]" >&2
  exit 2
fi

# Prints the URL-encoded GitLab project path for a remote URL, or nothing.
project_path() {
  local url="$1" path
  case "${url}" in
    git@*:*) path="${url#*:}" ;;
    https://*/*) path="${url#https://*/}" ;;
    *) return 0 ;;
  esac
  path="${path%.git}"
  printf '%s' "${path//\//%2F}"
}

# Prints the local state of a worktree: clean, or file counts.
local_state() {
  local status changed untracked ignored
  status="$(git -C "$1" status --porcelain --ignored)"
  changed="$(grep -c -v -e '^??' -e '^!!' <<<"${status}" || true)"
  untracked="$(grep -c '^??' <<<"${status}" || true)"
  ignored="$(grep -c '^!!' <<<"${status}" || true)"
  if [[ -z "${status}" ]]; then
    printf 'clean'
  else
    printf 'c%s u%s i%s' "${changed}" "${untracked}" "${ignored}"
  fi
}

printf 'role\tpath\tbranch\tlocal\tmr_state\thead_matches_mr\tmr_url\n'

for repository in "$@"; do
  remote_url="$(git -C "${repository}" remote get-url origin 2>/dev/null || true)"
  project="$(project_path "${remote_url}")"
  default_branch="$(git -C "${repository}" symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null || echo origin/main)"
  default_branch="${default_branch#origin/}"
  role="main"

  while IFS= read -r line; do
    case "${line}" in
      "worktree "*) path="${line#worktree }"; head=""; branch="(detached)" ;;
      "HEAD "*) head="${line#HEAD }" ;;
      "branch "*) branch="${line#branch refs/heads/}" ;;
      "")
        [[ -n "${path:-}" ]] || continue
        [[ -d "${path}" ]] || { printf '%s\t%s\t%s\tmissing\t-\t-\t-\n' "${role}" "${path}" "${branch}"; role="linked"; path=""; continue; }
        mr_state="n/a"; matches="-"; mr_url="-"
        if [[ -n "${project}" && "${branch}" != "(detached)" && "${branch}" != "${default_branch}" ]]; then
          mr_json="$(glab api "projects/${project}/merge_requests?source_branch=$(jq -rn --arg b "${branch}" '$b|@uri')&state=all&order_by=updated_at&per_page=1" 2>/dev/null || echo '"error"')"
          mr_state="$(jq -r 'if type == "string" then . else (.[0].state // "none") end' <<<"${mr_json}")"
          mr_url="$(jq -r '(arrays | .[0].web_url) // "-"' <<<"${mr_json}")"
          mr_sha="$(jq -r '(arrays | .[0].sha) // ""' <<<"${mr_json}")"
          if [[ -n "${mr_sha}" ]]; then
            [[ "${mr_sha}" == "${head}" ]] && matches="yes" || matches="no"
          fi
        fi
        printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "${role}" "${path}" "${branch}" \
          "$(local_state "${path}")" "${mr_state}" "${matches}" "${mr_url}"
        role="linked"; path=""
        ;;
    esac
  done < <(git -C "${repository}" worktree list --porcelain; echo)
done
