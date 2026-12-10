#!/bin/sh
# Symlink every skill in this repo into an agent's skills directory.
# Usage: ./link.sh <target-dir>    e.g. ./link.sh ~/.claude/skills
set -eu

[ $# -eq 1 ] || { echo "usage: $0 <target-dir>" >&2; exit 2; }
target=$1
src=$(cd "$(dirname "$0")/skills" && pwd)
mkdir -p "$target"

for dir in "$src"/*/; do
  name=$(basename "$dir")
  dest="$target/$name"
  if [ -L "$dest" ]; then
    ln -sfn "$src/$name" "$dest"
  elif [ -e "$dest" ]; then
    echo "skip $name: $dest exists and is not a symlink" >&2
    continue
  else
    ln -s "$src/$name" "$dest"
  fi
  echo "linked $name"
done
