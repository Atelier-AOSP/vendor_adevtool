$(call inherit-product, vendor/adevtool/config/mk/google_devices/platform/gs101/product-common.mk)

TARGET_KERNEL_RELEASE_DIR := $(RELEASE_KERNEL_BLUEJAY_DIR)

include vendor/adevtool/config/mk/google_devices/platform/gs101/device.mk

