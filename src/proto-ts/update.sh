#!/bin/bash

set -o errexit -o nounset -o pipefail

protoc --plugin=vendor/adevtool/node_modules/.bin/protoc-gen-ts_proto --ts_proto_out vendor/adevtool/src/proto-ts \
    build/make/tools/aconfig/aconfig_protos/protos/aconfig.proto \
    build/soong/linkerconfig/proto/linker_config.proto \
    frameworks/base/tools/aapt2/BriefPackageInfo.proto \
    packages/modules/common/proto/classpaths.proto \
    system/apex/proto/apex_manifest.proto
