#!/bin/bash
# Claude Code UserPromptSubmit hook for the Herdr desktop app: rename the
# current tab to "Review <iid>" or "MR <iid>" when the prompt references a
# GitLab merge request.
#
# Port of the herdr TUI hook by Jessie Young (https://gitlab.com/jessieay):
# https://gitlab.com/jessieay/jessieay/-/snippets/6073662
# The merge request detection is unchanged. The TUI calls (herdr CLI,
# HERDR_PANE_ID) are replaced with herdr-app and HC_TERMINAL_ID.

[ -n "${HC_TERMINAL_ID:-}" ] || exit 0
command -v herdr-app >/dev/null && command -v jq >/dev/null || exit 0

prompt="$(jq -r '.prompt // empty')"
[ -n "$prompt" ] || exit 0

iid="$(printf '%s' "$prompt" | grep -oE '/-/merge_requests/[0-9]+' | head -1 | grep -oE '[0-9]+$')"
[ -n "$iid" ] || iid="$(printf '%s' "$prompt" | grep -oE '(^|[^[:alnum:]])![0-9]+' | head -1 | grep -oE '[0-9]+$')"
[ -n "$iid" ] || iid="$(printf '%s' "$prompt" | grep -oiE '\b(MR|review(ing)?)[[:space:]]+#?[0-9]+' | head -1 | grep -oE '[0-9]+$')"
[ -n "$iid" ] || exit 0

if printf '%s' "$prompt" | grep -qiE 'review'; then
  name="Review $iid"
else
  name="MR $iid"
fi

tab="$(herdr-app ls 2>/dev/null | jq -c --arg t "$HC_TERMINAL_ID" \
  'first(.spaces[].tabs[] | select(any(.terminals[]; .terminal == $t)) | {id, name})')"
tab_id="$(printf '%s' "$tab" | jq -r '.id // empty')"
label="$(printf '%s' "$tab" | jq -r '.name // empty')"
[ -n "$tab_id" ] || exit 0

# An unnamed tab is called by its position number. Only rename those, so a
# later prompt that mentions another MR doesn't rename a tab that's named.
printf '%s' "$label" | grep -qE '^[0-9]+$' || exit 0

herdr-app do tab.rename --id "$tab_id" --name "$name" >/dev/null 2>&1
exit 0
