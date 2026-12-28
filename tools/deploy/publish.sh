#!/bin/zsh
# Build the game for https://ivanbashkirov.com/odessa/ and push the output to the gh-pages branch, which GitHub Pages serves.
#   tools/deploy/publish.sh ["commit message"]
# The branch holds built files only and is checked out outside this tree, at $ODESSA_PAGES_DIR.
# It is kept as ONE commit that each deploy replaces (a forced push), so the repository does not grow by a whole build every time.
set -euo pipefail
cd "$(dirname "$0")/../.."
PAGES="${ODESSA_PAGES_DIR:-$HOME/code/odessa-pages}"
DIST=data/work/deploy/dist
pnpm exec vite build -c tools/deploy/vite.deploy.config.ts | grep -E "built in|rror" || true
node tools/deploy/pack.mjs "$DIST"
pnpm exec tsx tools/deploy/check.ts --views title,privoz | grep "^\[check\]"
[ -d "$PAGES/.git" ] || { echo "no gh-pages checkout at $PAGES"; exit 1; }
[ "$(git -C "$PAGES" rev-parse --abbrev-ref HEAD)" = gh-pages ] || { echo "$PAGES is not on the gh-pages branch"; exit 1; }
rsync -a --delete --exclude .git --exclude README.md "$DIST"/ "$PAGES"/
cd "$PAGES"
git add -A
git diff --cached --quiet && { echo "nothing changed"; exit 0; }
git commit -q --amend -m "${1:-Update build}"
git push -q --force-with-lease origin gh-pages
echo "pushed: $(git rev-parse --short HEAD)"
