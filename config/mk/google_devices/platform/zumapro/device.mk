TARGET_BOARD_PLATFORM := zumapro

include vendor/adevtool/config/mk/google_devices/common/device-common-gs201-plus.mk

AB_OTA_POSTINSTALL_CONFIG += FILESYSTEM_TYPE_system=ext4

TRUSTY_KEYMINT_IMPL := rust

PRODUCT_CHECK_VENDOR_SEAPP_VIOLATIONS := true
PRODUCT_CHECK_DEV_TYPE_VIOLATIONS := true

PRODUCT_NO_BIONIC_PAGE_SIZE_MACRO := true
