$(call inherit-product, vendor/adevtool/config/mk/google_devices/platform/zuma/product-common.mk)

TARGET_KERNEL_RELEASE_DIR := $(RELEASE_KERNEL_HUSKY_DIR)

include vendor/adevtool/config/mk/google_devices/platform/zuma/device.mk
