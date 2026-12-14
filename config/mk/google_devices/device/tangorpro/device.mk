BOARD_WITHOUT_RADIO := true

$(call inherit-product, vendor/adevtool/config/mk/google_devices/platform/gs201/product-common.mk)

TARGET_KERNEL_RELEASE_DIR := $(RELEASE_KERNEL_TANGORPRO_DIR)

PRODUCT_PACKAGES += GosTangorproOverlay

PRODUCT_PACKAGES += init.tangorpro.grapheneos.rc

include vendor/adevtool/config/mk/google_devices/platform/gs201/device.mk

PRODUCT_CHARACTERISTICS := tablet,nosdcard
