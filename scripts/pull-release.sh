#!/usr/bin/env bash
set -euo pipefail
umask 077
repo=29th8/step-it-warehouse
state=.deploy/pull
mkdir -p "$state"
exec 8>"$state/lock"
flock -n 8 || exit 0
base=$(cat "$state/accepted")
[[ $base =~ ^[a-f0-9]{40}$ ]] || exit 1

# Only a completed push workflow for the current main tip can authorize a rollout.
run=$(curl --fail --silent --show-error --max-time 30 \
  "https://api.github.com/repos/$repo/actions/workflows/deploy.yml/runs?branch=main&event=push&per_page=1" |
  jq -ce '.workflow_runs[0]')
sha=$(jq -er '.head_sha' <<< "$run")
[[ $sha =~ ^[a-f0-9]{40}$ ]] || exit 1
if [[ $sha == "$base" ]]; then
  echo "Already accepted: $sha"
  exit 0
fi
jq -e --arg repo "$repo" '
  .name == "Warehouse pull release" and .head_repository.full_name == $repo and
  .event == "push" and .head_branch == "main" and
  .status == "completed" and .conclusion == "success"
' <<< "$run" >/dev/null || { echo "No approved release for $sha"; exit 0; }
git fetch --no-tags "https://github.com/$repo.git" refs/heads/main
[[ $(git rev-parse FETCH_HEAD) == "$sha" ]] || exit 0
git merge-base --is-ancestor "$base" "$sha"
git diff --quiet
git diff --cached --quiet
run_id=$(jq -er '.id | numbers' <<< "$run")
curl --fail --silent --show-error --max-time 30 \
  "https://api.github.com/repos/$repo/actions/runs/$run_id/jobs" |
  jq -e --arg sha "$sha" 'any(.jobs[]; .head_sha == $sha and
    .name == "Approve production pull" and .conclusion == "success")' >/dev/null
image=ghcr.io/$repo:sha-$sha
docker manifest inspect "$image" >/dev/null
if [[ ${1:-} == --check ]]; then
  echo "Eligible: $image"
  exit 0
fi
if [[ -f "$state/attempted" && $(cat "$state/attempted") == "$sha" ]]; then
  echo "Review previous failed attempt before retrying $sha" >&2
  exit 1
fi
git checkout --detach --no-overwrite-ignore "$sha"
# Infrastructure-only changes must not restart the application or migrate the DB.
if git diff --quiet "$base" "$sha" -- . ':!docs/**' ':!AGENTS.md' ':!PROJECT_OVERVIEW.md' \
  ':!.github/**' ':!scripts/pull-release.sh' ':!scripts/deploy-vps.sh' ':!scripts/systemd/**'; then
  echo "Infrastructure only: $sha"
else
  printf '%s\n' "$sha" > "$state/attempted"
  bash scripts/deploy-vps.sh "$image"
fi
printf '%s\n' "$sha" > "$state/accepted.new"
mv "$state/accepted.new" "$state/accepted"
