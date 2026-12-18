#!/usr/bin/env bash
# Prints one tab-separated row per worktree of each given Git repository, so an
# agent can decide which worktrees are done. Read-only: it changes nothing.
#
# Usage: worktree-status.sh <repository> [<repository> ...]
#
# Columns: role, path, branch, local, compose, mr_state, head_matches_mr, mr_url
#   role             main for the main checkout, linked for other worktrees, orphan for
#                    Docker Compose projects whose working directory no longer exists,
#                    unmatched for leftover Compose networks of an unknown folder
#   local            clean, or counts of changed (c), untracked (u), and ignored (i) files
#   compose          Docker Compose projects of the folder as name:running/containers/networks,
#                    with :shared when the project also has containers from another folder;
#                    none, or n/a when Docker is unavailable
#   mr_state         merge request state from GitLab, none, error when the API call
#                    fails, or n/a for non-GitLab remotes
#                    and the default branch
#   head_matches_mr  yes when HEAD equals the merge request's last commit
#
# Requires git, jq, and an authenticated glab for GitLab remotes. Docker is optional.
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

# Docker Compose labels its containers and networks with the project name, and its
# containers with the working directory. Read them once.
docker_ok=false containers="" networks="" matched_projects=""
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  docker_ok=true
  containers="$(docker ps -a --filter label=com.docker.compose.project \
    --format '{{.Label "com.docker.compose.project"}}\t{{.Label "com.docker.compose.project.working_dir"}}\t{{.State}}')"
  networks="$(docker network ls --filter label=com.docker.compose.project \
    --format '{{.Label "com.docker.compose.project"}}')"
fi

# Prints the Docker Compose project name a folder uses by default: the name from its
# Compose configuration, or the folder name the way Docker Compose normalizes it.
default_project() {
  local name=""
  if compgen -G "$1/*compose.y*ml" >/dev/null; then
    name="$(cd "$1" && docker compose config --format json 2>/dev/null | jq -r '.name // empty' || true)"
  fi
  [[ -n "${name}" ]] || name="$(basename "$1" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9_-')"
  printf '%s' "${name}"
}

# Prints name:running/containers/networks for one project, with :shared when the
# project has containers whose working directory is outside the given folder.
project_summary() {
  local project="$1" folder="$2" running total others nets
  read -r running total others < <(awk -F'\t' -v p="${project}" -v d="${folder}" \
    '$1 == p { t++; if ($3 == "running") r++; if (d != "" && $2 != d && index($2, d "/") != 1) o++ }
     END { print r + 0, t + 0, o + 0 }' <<<"${containers}")
  nets="$(grep -c -x -F -- "${project}" <<<"${networks}" || true)"
  (( total + nets > 0 )) || return 0
  printf '%s:%s/%s/%s' "${project}" "${running}" "${total}" "${nets}"
  (( others == 0 )) || printf ':shared'
}

# Sets COMPOSE to the Docker Compose projects of a folder: its default project and
# projects whose containers ran in the folder or below it.
compose_state() {
  local folder="$1" project summary
  COMPOSE="n/a"
  ${docker_ok} || return 0
  COMPOSE=""
  while IFS= read -r project; do
    [[ -n "${project}" ]] || continue
    summary="$(project_summary "${project}" "${folder}")"
    [[ -n "${summary}" ]] || continue
    COMPOSE+="${COMPOSE:+,}${summary}"
    matched_projects+="${project}"$'\n'
  done < <({ default_project "${folder}"; echo
    awk -F'\t' -v d="${folder}" '$2 == d || index($2, d "/") == 1 { print $1 }' <<<"${containers}"; } | sort -u)
  [[ -n "${COMPOSE}" ]] || COMPOSE="none"
}

printf 'role\tpath\tbranch\tlocal\tcompose\tmr_state\thead_matches_mr\tmr_url\n'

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
        [[ -d "${path}" ]] || { printf '%s\t%s\t%s\tmissing\t-\t-\t-\t-\n' "${role}" "${path}" "${branch}"; role="linked"; path=""; continue; }
        compose_state "${path}"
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
        printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "${role}" "${path}" "${branch}" \
          "$(local_state "${path}")" "${COMPOSE}" "${mr_state}" "${matches}" "${mr_url}"
        role="linked"; path=""
        ;;
    esac
  done < <(git -C "${repository}" worktree list --porcelain; echo)
done

${docker_ok} || exit 0

# Projects whose working directory is gone, such as removed worktrees.
while IFS=$'\t' read -r project folder; do
  [[ -n "${project}" && -n "${folder}" && ! -d "${folder}" ]] || continue
  grep -q -x -F -- "${project}" <<<"${matched_projects}" && continue
  printf 'orphan\t%s\t-\tmissing\t%s\t-\t-\t-\n' "${folder}" "$(project_summary "${project}" "")"
  matched_projects+="${project}"$'\n'
done < <(cut -f1,2 <<<"${containers}" | sort -u)

# Networks without containers that no listed folder accounts for.
while IFS= read -r project; do
  [[ -n "${project}" ]] || continue
  grep -q -x -F -- "${project}" <<<"${matched_projects}" && continue
  awk -F'\t' -v p="${project}" '$1 == p { found = 1 } END { exit !found }' <<<"${containers}" && continue
  printf 'unmatched\t-\t-\t-\t%s\t-\t-\t-\n' "$(project_summary "${project}" "")"
done < <(sort -u <<<"${networks}")
