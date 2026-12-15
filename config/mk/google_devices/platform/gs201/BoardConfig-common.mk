include build/make/target/board/BoardConfigMainlineCommon.mk
include build/make/target/board/BoardConfigPixelCommon.mk

# Enable 64-bit for non-zygote.
ZYGOTE_FORCE_64 := true

# Force any prefer32 targets to be compiled as 64 bit.
IGNORE_PREFER32_ON_DEVICE := true

# Build the 32 bit targets
include vendor/adevtool/config/mk/google_devices/common/BoardConfig-2nd-arch.mk

include vendor/adevtool/config/mk/google_devices/common/BoardConfig-common-gs201-plus.mk

# persist.img
BOARD_PERSISTIMAGE_FILE_SYSTEM_TYPE := ext4

# Testing related defines
BOARD_PERFSETUP_SCRIPT := platform_testing/scripts/perf-setup/p10c10-setup.sh

