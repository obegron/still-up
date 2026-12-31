#!/bin/sh
# Plays the harbour of model.json, and lets change.mjs loose on it:   sh model.sh
# Or another harbour, from a file of your own in this folder:         sh model.sh other.json
cd "$(dirname "$0")" || exit 1
docker run --rm --init -v "$PWD:/night:ro" -w /night -e HARBOUR=http://127.0.0.1:8062 node:24-alpine sh -c '
  node piers.mjs "$1" 8062 & for i in $(seq 60); do wget -qO /dev/null http://127.0.0.1:8062/ 2>/dev/null && break; sleep 0.5; done
  timeout 120 node change.mjs; echo "change.mjs has ended with the code $?"; echo
  wget -qO- http://127.0.0.1:8062/history | node -e "
    const { history, piers } = JSON.parse(require(\"fs\").readFileSync(0));
    for (const h of history) console.log(h.comes ? \`the \${h.comes} comes to pier \${h.to}\` : \`the \${h.boat} goes from pier \${h.from} to \${h.to}\`);
    console.log(piers.map(p => \`pier \${p.name}: \${p.boat ?? (p.closed ? \"closed\" : \"free\")}\`).join(\"\\n\"));"
' sh "${1:-model.json}"
