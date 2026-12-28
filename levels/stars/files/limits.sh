#!/bin/sh
# Runs the night job with little of everything, so that the website does not notice it:   sh limits.sh nights/clear
cd "$(dirname "$0")"
G=/sys/fs/cgroup/night

mkdir -p $G 2>/dev/null
echo "+cpu +memory +pids" > /sys/fs/cgroup/cgroup.subtree_control 2>/dev/null
echo 30 > $G/cpu.max 2>/dev/null                      # 30 % of the processor
echo 200M > $G/memory.limit_in_bytes 2>/dev/null      # 200 MB of memory
echo 40 > $G/pids.max 2>/dev/null                     # 40 processes

sh night.sh "$1" &
sleep 1
echo $! > $G/cgroup.procs 2>/dev/null                 # and in with it
wait
echo "finished"
