TARGET_BOARD_PLATFORM := gs101

include vendor/adevtool/config/mk/google_devices/common/device-common.mk

AB_OTA_POSTINSTALL_CONFIG += FILESYSTEM_TYPE_system=ext4

$(call inherit-product, $(SRC_TARGET_DIR)/product/virtual_ab_ota/compression_with_xor.mk)
$(call inherit-product, $(SRC_TARGET_DIR)/product/core_64_bit.mk)

$(call soong_config_set,android_hardware_audio,run_64bit,true)
