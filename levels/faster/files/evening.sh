#!/bin/sh
# Plays a tournament evening, and tells what people say:   sh evening.sh
cd "$(dirname "$0")" || exit 1
ip netns exec town python3 evening.py
