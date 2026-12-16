#pragma once

#import <Foundation/Foundation.h>

#import "VeylcordCore.h"

NS_ASSUME_NONNULL_BEGIN

#ifdef __cplusplus
extern "C" {
#endif

NSString *VeylcordCore_ConsumeString(char * _Nullable value);

NSString * _Nullable VeylcordCore_ConsumeStringOrNil(char * _Nullable value);

NSString *VeylcordCore_ConsumeError(char * _Nullable value);

char * _Nullable VeylcordCore_CopyCString(NSString * _Nullable value);

#ifdef __cplusplus
}
#endif

NS_ASSUME_NONNULL_END
