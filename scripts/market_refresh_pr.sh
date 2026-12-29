#!/usr/bin/env bash
set -euo pipefail

candidate="$1"
branch="automation/market-snapshots"
base="origin/$BASE_BRANCH"
title="Update validated ECB and NBU market snapshots"
snapshots=(
  "data/processed/ecb-usd.json"
  "data/processed/ecb-gbp.json"
  "data/processed/ecb-cad.json"
  "data/processed/ecb-chf.json"
  "data/processed/nbu-metals.json"
)
if [ "$(git rev-parse "$base")" != "$(cat "$candidate/base.sha")" ]; then
  echo "The target branch changed after validation. Run the refresh again."
  exit 1
fi
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
if git ls-remote --exit-code --heads origin "refs/heads/$branch" >/dev/null; then
  git fetch origin "refs/heads/$branch:refs/remotes/origin/$branch"
  git switch -c "$branch" "origin/$branch"
  git merge --no-edit "$base"
else
  git switch -c "$branch" "$base"
fi
for path in "${snapshots[@]}"; do
  cp "$candidate/$(basename "$path")" "$path"
done
git add "${snapshots[@]}"
if ! git diff --cached --quiet; then
  git commit -m "$title"
fi
unexpected=$(git diff --name-only "$base"...HEAD | awk '$0 != "data/processed/ecb-usd.json" && $0 != "data/processed/ecb-gbp.json" && $0 != "data/processed/ecb-cad.json" && $0 != "data/processed/ecb-chf.json" && $0 != "data/processed/nbu-metals.json"')
if [ -n "$unexpected" ]; then
  echo "The dedicated branch has changes outside the five validated market snapshots."
  exit 1
fi
if git diff --quiet "$base"...HEAD; then
  exit 0
fi
git push origin "HEAD:refs/heads/$branch"
number=$(gh pr list --state open --head "$branch" --base "$BASE_BRANCH" --json number --jq '.[0].number // empty')
if [ -z "$number" ]; then
  gh pr create --head "$branch" --base "$BASE_BRANCH" --title "$title" --body-file "$candidate/summary.md"
else
  gh pr edit "$number" --title "$title" --body-file "$candidate/summary.md"
fi
