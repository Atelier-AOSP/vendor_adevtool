#!/usr/bin/env bash

set -e
: "${ADEVTOOL_RELEASE:?ADEVTOOL_RELEASE must be set to the release config of the OS build}"
export ANDROID_QUIET_BUILD=true
export OUT_DIR=$2
source build/envsetup.sh
lunch "${1}-${ADEVTOOL_RELEASE}-userdebug"
m "${@:3}"
