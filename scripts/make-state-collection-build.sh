#!/usr/bin/env bash

set -e
# Release config of the OS build, e.g. the one used for "lunch <product>-<release>-user"
: "${ADEVTOOL_RELEASE:?ADEVTOOL_RELEASE must be set to the release config of the OS build}"
export ANDROID_QUIET_BUILD=true
source build/envsetup.sh
# Equivalent to 2025-06-29 12:00 UTC+0
export BUILD_DATETIME=1751155200
export BUILD_NUMBER=2025062900
export OUT_DIR=$2
# State collection targets are defined in Make, they aren't available in Soong-only builds
export SOONG_ONLY=false
lunch "${1}-${ADEVTOOL_RELEASE}-user"
m "${@:3}"
