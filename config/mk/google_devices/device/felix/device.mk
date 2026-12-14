$(call inherit-product, vendor/adevtool/config/mk/google_devices/platform/gs201/product-common.mk)

TARGET_KERNEL_RELEASE_DIR := $(RELEASE_KERNEL_FELIX_DIR)

include vendor/adevtool/config/mk/google_devices/platform/gs201/device.mk
