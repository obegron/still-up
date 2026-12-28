#!/bin/sh
# release.sh N: makes version N of the timetable, and brings it to all machines. On machine 1
cd "$(dirname "$0")" || exit 1
echo "${1:?which version?}" > app/version
docker build -q -t 127.0.0.1:5000/site:latest app || exit 1
docker push -q 127.0.0.1:5000/site:latest || exit 1
docker service update --quiet --detach --force --image 127.0.0.1:5000/site:latest shop_site
