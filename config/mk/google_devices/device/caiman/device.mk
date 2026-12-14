$(call inherit-product, vendor/adevtool/config/mk/google_devices/platform/zumapro/product-common.mk)

TARGET_KERNEL_RELEASE_DIR := $(RELEASE_KERNEL_CAIMAN_DIR)

include vendor/adevtool/config/mk/google_devices/platform/zumapro/device.mk
