$(call inherit-product, vendor/adevtool/config/mk/google_devices/platform/zuma/product-common.mk)

TARGET_KERNEL_RELEASE_DIR := $(RELEASE_KERNEL_SHIBA_DIR)

include vendor/adevtool/config/mk/google_devices/platform/zuma/device.mk
