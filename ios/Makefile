TARGET := iphone:clang:latest:14.0
SDK = iPhoneOS16.5
ARCHS = arm64
INSTALL_TARGET_PROCESSES = Discord
THEOS_PACKAGE_SCHEME = rootless
FINALPACKAGE = 1
VERSION_CODE = 1.0.0

THEOS ?= $(HOME)/theos
export THEOS

include $(THEOS)/makefiles/common.mk

TWEAK_NAME = VeylcordTweak

VeylcordTweak_FILES = $(wildcard Sources/*.x Sources/*.xm Sources/*.m Sources/*.mm Sources/**/*.x Sources/**/*.xm Sources/**/*.m Sources/**/*.mm)
VeylcordTweak_CFLAGS = -fobjc-arc -DPACKAGE_VERSION='@"$(THEOS_PACKAGE_BASE_VERSION)"' -DVERSION_CODE='@"$(VERSION_CODE)"' -I$(THEOS_PROJECT_DIR)/Headers
VeylcordTweak_CCFLAGS = -std=c++17 -Wno-c++11-narrowing -I$(THEOS_PROJECT_DIR)/Headers
VeylcordTweak_FRAMEWORKS = Foundation UIKit CoreGraphics CoreText CoreFoundation UniformTypeIdentifiers
VeylcordTweak_LDFLAGS = -undefined dynamic_lookup -lz

ifneq ($(VEYLCORD_CORE_LIB),)
VeylcordTweak_LDFLAGS += -Wl,-force_load,$(VEYLCORD_CORE_LIB)
else
VeylcordTweak_FRAMEWORKS += VeylcordCore
VeylcordTweak_CFLAGS += -F$(VEYLCORD_CORE_FW)
VeylcordTweak_CCFLAGS += -F$(VEYLCORD_CORE_FW)
VeylcordTweak_LDFLAGS += -F$(VEYLCORD_CORE_FW) -Wl,-force_load,$(VEYLCORD_CORE_FW)/VeylcordCore
endif

ifneq ($(VEYLCORD_BUNDLE_DIR),)
VeylcordTweak_LDFLAGS += -Wl,-sectcreate,__DATA,__vbundle,$(VEYLCORD_BUNDLE_DIR)/veylcord.bundle
VeylcordTweak_LDFLAGS += -Wl,-sectcreate,__DATA,__vmanifest,$(VEYLCORD_BUNDLE_DIR)/manifest.json
endif

include $(THEOS_MAKE_PATH)/tweak.mk

after-stage::
	$(ECHO_NOTHING)find $(THEOS_STAGING_DIR) -name ".DS_Store" -delete$(ECHO_END)
ifneq ($(VEYLCORD_BUNDLE_DIR),)
	$(ECHO_NOTHING)cp $(VEYLCORD_BUNDLE_DIR)/veylcord.bundle $(THEOS_STAGING_DIR)/Library/MobileSubstrate/DynamicLibraries/$(ECHO_END)
	$(ECHO_NOTHING)cp $(VEYLCORD_BUNDLE_DIR)/manifest.json $(THEOS_STAGING_DIR)/Library/MobileSubstrate/DynamicLibraries/veylcord.manifest.json$(ECHO_END)
	$(ECHO_NOTHING)mkdir -p $(THEOS_STAGING_DIR)/Library/MobileSubstrate/DynamicLibraries/VeylcordManifest.bundle$(ECHO_END)
	$(ECHO_NOTHING)cp $(VEYLCORD_BUNDLE_DIR)/manifest.json $(THEOS_STAGING_DIR)/Library/MobileSubstrate/DynamicLibraries/VeylcordManifest.bundle/veylcord.manifest.json$(ECHO_END)
endif
