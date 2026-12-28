#!/bin/sh
# SPOILERS. release.sh N: makes version N of the timetable, and brings it to all machines, or to none
cd "$(dirname "$0")" || exit 1
echo "${1:?which version?}" > app/version
tag=127.0.0.1:5000/site:$1-$(date +%s)   # a name that is never used twice
docker build -q -t "$tag" app >/dev/null && docker push -q "$tag" || exit 1
export IMAGE=$(docker image inspect -f '{{range .RepoDigests}}{{println .}}{{end}}' "$tag" | grep '^127.0.0.1:5000/site@' | head -1)
# First to all machines, while nobody notices: a job that does nothing. Only if each of them has it, the site is touched
for i in 1 2; do
  docker service rm shop_ahead >/dev/null 2>&1
  timeout 60 docker service create -q --name shop_ahead --mode global-job --restart-condition none --detach=false "$IMAGE" true >/dev/null 2>&1
  done=$(docker service ps shop_ahead --format '{{.CurrentState}}' | grep -c '^Complete')
  [ "$done" -ge "$(docker node ls --format '{{.Status}} {{.Availability}}' | grep -c 'Ready Active')" ] && break
  done=
done
docker service rm shop_ahead >/dev/null 2>&1
[ -n "$done" ] || { echo "not every machine could get version $1. Nothing was changed"; exit 1; }
docker stack deploy --detach=true --resolve-image never -c stack.yml shop >/dev/null || exit 1
while :; do
  sleep 2
  case $(docker service inspect -f '{{if .UpdateStatus}}{{.UpdateStatus.State}}{{end}}' shop_site) in
    updating | rollback_started) ;;
    completed) echo "version $1 is on all machines"; exit 0 ;;
    *) echo "version $1 is broken. The old one is back"; exit 1 ;;
  esac
done
