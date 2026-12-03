#!/usr/bin/env bash
# Testuje, buduje aplikację pod /blind-vision/ i wypycha dist/ na gałąź gh-pages,
# z której GitHub Pages serwuje stronę.
set -euo pipefail
cd "$(dirname "$0")/.."

npm test
bash scripts/fetch-model.sh   # model mowy offline (~50 MB) — tylko w gh-pages, nie w repo
BASE_PATH=/blind-vision/ npm run build
touch dist/.nojekyll

url=$(git remote get-url origin)
rev=$(git rev-parse --short HEAD)
cd dist
git init -q -b gh-pages
git add -A
git commit -qm "Deploy $rev"
# Dane logowania z aktywnego konta gh (na tym komputerze git ma też drugie konto).
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -qf "$url" gh-pages
rm -rf .git
echo "Wdrożone: $rev → https://stanisgawronsky.github.io/blind-vision/"
