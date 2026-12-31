#!/usr/bin/env bash
# Adds a package (scripts/package-api.sh) as one new commit to the branch `deploy`; never rewrites it.
# bash scripts/publish-package.sh <package folder> <git address> "<commit message>"
set -euo pipefail
pkg=$(cd "$1" && pwd)
export GIT_DIR=$pkg/.git GIT_WORK_TREE=$pkg
git init -q -b deploy
git remote add origin "$2"
if git fetch -q --depth 1 origin deploy 2>/dev/null; then
  git reset -q FETCH_HEAD # keeps the files, compares them with the last package
elif [ -n "$(git ls-remote origin refs/heads/deploy)" ]; then
  echo 'The branch deploy exists but could not be read' >&2
  exit 1
fi
git add -A --force . ':!.git'
if git rev-parse -q --verify HEAD >/dev/null && git diff --cached --quiet; then
  echo 'Nothing changed for the server'
  exit 0
fi
git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
  commit -q -m "$3"
git push -q origin deploy
echo 'Published'
