#
# SPDX-FileCopyrightText: 2025 GrapheneOS
# SPDX-License-Identifier: Apache-2.0
#

# Targets for "adevtool collect-state", based on GrapheneOS platform_build commit 142f178ee
# ("add target for adevtool state collection build"). They live here instead of build/make:
# core/Makefile includes vendor/*/build/tasks/*.mk after INTERNAL_ALLIMAGES_FILES and the
# installed build.prop variables are defined.

ADEVTOOL_ALLIMAGES_FILES := $(INTERNAL_ALLIMAGES_FILES) \
    $(filter \
        $(TARGET_DEBUG_RAMDISK_OUT)/% \
        $(TARGET_RAMDISK_OUT)/% \
        $(TARGET_RECOVERY_OUT)/% \
        $(TARGET_VENDOR_KERNEL_RAMDISK_OUT)/% \
        $(TARGET_VENDOR_RAMDISK_OUT)/% \
        ,$(ALL_DEFAULT_INSTALLED_MODULES))

$(PRODUCT_OUT)/allimages-file-list.txt: PRIVATE_FILES := $(sort $(ADEVTOOL_ALLIMAGES_FILES))
$(PRODUCT_OUT)/allimages-file-list.txt:
	@mkdir -p $(dir $@)
	$(hide) printf '%s' '$(subst ','\'',$(PRIVATE_FILES))' > $@

.PHONY: allimages-file-list
allimages-file-list: $(PRODUCT_OUT)/allimages-file-list.txt

ADEVTOOL_SYSCONFIG_FILES := $(filter \
    $(TARGET_OUT)/etc/classpaths/systemserverclasspath.pb \
    $(TARGET_OUT)/etc/sysconfig/% \
    $(TARGET_OUT_SYSTEM_EXT)/etc/sysconfig/% \
    $(TARGET_OUT_PRODUCT)/etc/sysconfig/% \
    $(TARGET_OUT_VENDOR)/etc/sysconfig/% \
    $(TARGET_OUT_ODM)/etc/sysconfig/% \
    $(TARGET_OUT)/etc/permissions/% \
    $(TARGET_OUT_SYSTEM_EXT)/etc/permissions/% \
    $(TARGET_OUT_PRODUCT)/etc/permissions/% \
    $(TARGET_OUT_VENDOR)/etc/permissions/% \
    $(TARGET_OUT_ODM)/etc/permissions/% \
    $(TARGET_OUT)/etc/default-permissions/% \
    $(TARGET_OUT_SYSTEM_EXT)/etc/default-permissions/% \
    $(TARGET_OUT_PRODUCT)/etc/default-permissions/% \
    $(TARGET_OUT_VENDOR)/etc/default-permissions/% \
    $(TARGET_OUT_ODM)/etc/default-permissions/% \
    ,$(INTERNAL_ALLIMAGES_FILES))

ADEVTOOL_VINTF_FILES := $(filter \
    $(TARGET_OUT)/etc/vintf/% \
    $(TARGET_OUT_SYSTEM_EXT)/etc/vintf/% \
    $(TARGET_OUT_PRODUCT)/etc/vintf/% \
    $(TARGET_OUT_VENDOR)/etc/vintf/% \
    $(TARGET_OUT_ODM)/etc/vintf/% \
    ,$(INTERNAL_ALLIMAGES_FILES))

.PHONY: adevtool-state-collection-inputs
adevtool-state-collection-inputs: \
    allimages-file-list \
    $(ALL_INSTALLED_BUILD_PROP_FILES) \
    $(INSTALLED_RECOVERY_BUILD_PROP_TARGET) \
    module-info \
    selinux_policy \
    sepolicy.recovery \
    $(ADEVTOOL_SYSCONFIG_FILES) \
    $(ADEVTOOL_VINTF_FILES)
