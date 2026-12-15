#
# SPDX-FileCopyrightText: 2019 The Android Open-Source Project
# SPDX-FileCopyrightText: The LineageOS Project
# SPDX-FileCopyrightText: The Calyx Institute
# SPDX-License-Identifier: Apache-2.0
#

# TARGET_KERNEL_DIR is selected in kernel.mk

# Boot image: the kernel directory's prebuilt boot.img if it has one, otherwise built from Image.lz4
ifneq ($(wildcard $(TARGET_KERNEL_DIR)/boot.img),)
BOARD_PREBUILT_BOOTIMAGE := $(TARGET_KERNEL_DIR)/boot.img
TARGET_NO_KERNEL := true
else
TARGET_NO_KERNEL := false
endif

# Device tree
BOARD_INCLUDE_DTB_IN_BOOTIMG := true
BOARD_PREBUILT_DTBIMAGE_DIR := $(TARGET_KERNEL_DIR)
BOARD_PREBUILT_DTBOIMAGE := $(TARGET_KERNEL_DIR)/dtbo.img

BOARD_DO_NOT_STRIP_RECOVERY_MODULES := true
BOARD_DO_NOT_STRIP_VENDOR_MODULES := true
BOARD_DO_NOT_STRIP_VENDOR_RAMDISK_MODULES := true
BOARD_DO_NOT_STRIP_VENDOR_KERNEL_RAMDISK_MODULES := true

KERNEL_MODULE_DIR := $(TARGET_KERNEL_DIR)
KERNEL_MODULES := $(wildcard $(KERNEL_MODULE_DIR)/*.ko)

ifneq ($(wildcard $(KERNEL_MODULE_DIR)/system_dlkm.modules.blocklist),)
BOARD_SYSTEM_KERNEL_MODULES_BLOCKLIST_FILE := $(KERNEL_MODULE_DIR)/system_dlkm.modules.blocklist
endif
ifneq ($(wildcard $(KERNEL_MODULE_DIR)/vendor_dlkm.modules.blocklist),)
BOARD_VENDOR_KERNEL_MODULES_BLOCKLIST_FILE := $(KERNEL_MODULE_DIR)/vendor_dlkm.modules.blocklist
endif

# 16K page size developer option, for kernel directories with a 16kb subdirectory laid out by
# adevtool's stock kernel extraction: the build makes vendor/boot_otas/boot_ota_{4k,16k}.zip
TARGET_KERNEL_DIR_16K := $(TARGET_KERNEL_DIR)/16kb
ifneq ($(wildcard $(TARGET_KERNEL_DIR_16K)/vendor_boot.modules),)
BOARD_KERNEL_PATH_16K := $(TARGET_KERNEL_DIR_16K)/Image.lz4
BOARD_PREBUILT_DTBOIMAGE_16KB := $(TARGET_KERNEL_DIR_16K)/dtbo.img
BOARD_16K_OTA_USE_INCREMENTAL := true
BOARD_16K_OTA_MOVE_VENDOR := true
BOARD_KERNEL_MODULES_16K := $(addprefix $(TARGET_KERNEL_DIR_16K)/,$(file < $(TARGET_KERNEL_DIR_16K)/vendor_boot.modules))
BOARD_KERNEL_MODULES_LOAD_16K := $(file < $(TARGET_KERNEL_DIR_16K)/vendor_boot.modules.load)
BOARD_VENDOR_KERNEL_MODULES_2ND_STAGE_16KB_MODE := $(file < $(TARGET_KERNEL_DIR_16K)/vendor_dlkm.16k-mode.modules.load)
endif
