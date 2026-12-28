#!/bin/sh
# What the build server does, with each new version and every night
cd "$(dirname "$0")" || exit 1
for i in 1 2 3; do
  sh tests.sh && { echo "all right"; exit 0; }
  echo "red. Just run it again"
done
echo "broken"
exit 1
