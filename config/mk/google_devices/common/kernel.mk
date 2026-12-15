#
# SPDX-License-Identifier: Apache-2.0
#

# Kernel selection. Each of these can be set from the environment or a product makefile:
#
#   TARGET_KERNEL_DIR            Google-style kernel prebuilt directory: boot.img or Image.lz4,
#                                dtbo.img, *.dtb, *.ko, *.modules.load and init.insmod.*.cfg.
#   TARGET_LINUX_KERNEL_VERSION  "stock" (default) to use the kernel extracted from the factory
#                                image, "release" to use the AOSP release config's kernel
#                                directory, or a version subdirectory of
#                                device/google/<kernel device>-kernels, e.g. 6.12.
#   TARGET_KERNEL_DEVICE         Kernel prebuilt device name, set by device makefiles that have
#                                versioned kernel prebuilts.
#   TARGET_KERNEL_RELEASE_DIR    Release config kernel directory, set by device makefiles whose
#                                release config has one.
#   TARGET_KERNEL_STOCK_DIR      Stock kernel directory, set by the generated vendor module.

TARGET_LINUX_KERNEL_VERSION ?= stock

ifeq ($(TARGET_LINUX_KERNEL_VERSION),stock)
TARGET_KERNEL_DIR ?= $(TARGET_KERNEL_STOCK_DIR)
else ifeq ($(TARGET_LINUX_KERNEL_VERSION),release)
ifeq ($(TARGET_KERNEL_RELEASE_DIR),)
$(error TARGET_LINUX_KERNEL_VERSION is release, but the device has no TARGET_KERNEL_RELEASE_DIR)
endif
TARGET_KERNEL_DIR ?= $(TARGET_KERNEL_RELEASE_DIR)
else
ifeq ($(TARGET_KERNEL_DEVICE),)
$(error TARGET_LINUX_KERNEL_VERSION is $(TARGET_LINUX_KERNEL_VERSION), but the device has no TARGET_KERNEL_DEVICE)
endif
TARGET_KERNEL_DIR ?= device/google/$(TARGET_KERNEL_DEVICE)-kernels/$(TARGET_LINUX_KERNEL_VERSION)
endif

ifeq ($(wildcard $(TARGET_KERNEL_DIR)/*.ko),)
$(error No kernel modules in TARGET_KERNEL_DIR ($(TARGET_KERNEL_DIR)))
endif

# Without a prebuilt boot.img, boot.img is built from the kernel image
ifeq ($(wildcard $(TARGET_KERNEL_DIR)/boot.img),)
PRODUCT_COPY_FILES += \
    $(TARGET_KERNEL_DIR)/Image.lz4:kernel
endif

# Also installs the 16K kernel's configs from 16kb/ to vendor_dlkm/etc/16kb
PRODUCT_COPY_FILES += \
    $(call find-copy-subdir-files,init.insmod.*.cfg,$(TARGET_KERNEL_DIR),$(TARGET_COPY_OUT_VENDOR_DLKM)/etc)

# 16K page size developer option, see BoardConfig-kernel.mk
ifneq ($(wildcard $(TARGET_KERNEL_DIR)/16kb/vendor_boot.modules),)
PRODUCT_16K_DEVELOPER_OPTION := true
PRODUCT_COPY_FILES += \
    $(TARGET_KERNEL_DIR)/16kb/vendor_dlkm.16k-mode.modules.load:$(TARGET_COPY_OUT_VENDOR_DLKM)/lib/modules/16k-mode/modules.load
endif

# For creating dtbo image
PRODUCT_HOST_PACKAGES += \
    mkdtimg
