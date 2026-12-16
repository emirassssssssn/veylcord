#import "Bridge.h"
#import "Constants.h"
#import "Utils.h"
#import "Logger.h"

static const int kModulesCacheVersion = 3;
static const int kAssetsCacheVersion = 2;

static NSDictionary *ModulesCacheToMap(NSArray<NSNumber *> *blacklist,
                                       NSDictionary<NSString *, id> *finds) {
    return @{@"blacklist": blacklist, @"finds": finds, @"version": @(kModulesCacheVersion)};
}

static BOOL ModulesCacheSaveToFile(NSURL *file,
                                   NSArray<NSNumber *> *blacklist,
                                   NSDictionary<NSString *, id> *finds) {
    NSMutableData *out = DataOutputBuffer();
    DataOutputWriteInt(out, kModulesCacheVersion);

    DataOutputWriteInt(out, (int)blacklist.count);
    for (NSNumber *num in blacklist) DataOutputWriteInt(out, num.intValue);

    DataOutputWriteInt(out, (int)finds.count);
    for (NSString *filter in finds) {
        DataOutputWriteUTF(out, filter);
        id matches = finds[filter];
        if (matches == [NSNull null] || !matches) {
            DataOutputWriteBoolean(out, NO);
        } else {
            DataOutputWriteBoolean(out, YES);
            DataOutputWriteInt(out, (int)[matches count]);
            for (NSString *id in matches) {
                DataOutputWriteInt(out, [id intValue]);
                DataOutputWriteInt(out, [matches[id] intValue]);
            }
        }
    }
    [out writeToFile:file.path atomically:YES];
    return YES;
}

static NSDictionary *ModulesCacheLoadFromFileOrNull(NSURL *file) {
    NSFileManager *fm = [NSFileManager defaultManager];
    NSDictionary *attrs = [fm attributesOfItemAtPath:file.path error:nil];
    if (!attrs || [attrs[NSFileSize] longLongValue] <= 0) return nil;

    NSData *data = [NSData dataWithContentsOfFile:file.path];
    if (!data) return nil;

    void (^discard)(NSString *) = ^(NSString *reason) {
        VeylcordLog(@"Modules cache corrupt: %@", reason);
        [fm removeItemAtPath:file.path error:nil];
    };

    NSUInteger offset = 0;
    const int version = DataInputReadInt(data, &offset);
    if (version != kModulesCacheVersion) {
        VeylcordLog(@"Modules cache version mismatch: expected %d, but got version: %d", kModulesCacheVersion, version);
        [fm removeItemAtPath:file.path error:nil];
        return nil;
    }

    int blacklistSize = DataInputReadInt(data, &offset);
    NSMutableArray<NSNumber *> *blacklist = [NSMutableArray arrayWithCapacity:blacklistSize < 0 ? 0 : (NSUInteger)blacklistSize];
    for (int i = 0; i < blacklistSize; i++) {
        [blacklist addObject:@(DataInputReadInt(data, &offset))];
    }

    int findsSize = DataInputReadInt(data, &offset);
    NSMutableDictionary<NSString *, id> *finds = [NSMutableDictionary dictionary];
    for (int i = 0; i < findsSize; i++) {
        NSString *filter = DataInputReadUTF(data, &offset);
        BOOL hasMatches = DataInputReadBoolean(data, &offset);
        if (!hasMatches) {
            finds[filter] = [NSNull null];
            continue;
        }
        int mapSize = DataInputReadInt(data, &offset);
        NSMutableDictionary<NSString *, NSNumber *> *matches = [NSMutableDictionary dictionary];
        for (int j = 0; j < mapSize; j++) {
            int id = DataInputReadInt(data, &offset);
            int flag = DataInputReadInt(data, &offset);
            matches[[NSString stringWithFormat:@"%d", id]] = @(flag);
        }
        finds[filter] = matches;
    }
    if (offset > data.length) {
        discard(@"unexpected end of file");
        return nil;
    }
    return ModulesCacheToMap(blacklist, finds);
}

static NSDictionary *AssetsCacheToMap(NSDictionary<NSString *, NSDictionary *> *data) {
    return @{@"data": data, @"version": @(kAssetsCacheVersion)};
}

static BOOL AssetsCacheSaveToFile(NSURL *file, NSDictionary<NSString *, NSDictionary *> *data) {
    NSMutableData *out = DataOutputBuffer();
    DataOutputWriteInt(out, kAssetsCacheVersion);
    DataOutputWriteInt(out, (int)data.count);
    for (NSString *name in data) {
        DataOutputWriteUTF(out, name);
        NSDictionary *mappings = data[name];
        DataOutputWriteInt(out, (int)mappings.count);
        for (NSString *type in mappings) {
            DataOutputWriteUTF(out, type);
            DataOutputWriteInt(out, [mappings[type] intValue]);
        }
    }
    [out writeToFile:file.path atomically:YES];
    return YES;
}

static NSDictionary *AssetsCacheLoadFromFileOrNull(NSURL *file) {
    NSFileManager *fm = [NSFileManager defaultManager];
    NSDictionary *attrs = [fm attributesOfItemAtPath:file.path error:nil];
    if (!attrs || [attrs[NSFileSize] longLongValue] <= 0) return nil;

    NSData *data = [NSData dataWithContentsOfFile:file.path];
    if (!data) return nil;

    NSUInteger offset = 0;
    const int version = DataInputReadInt(data, &offset);
    if (version != kAssetsCacheVersion) {
        VeylcordLog(@"Assets cache version mismatch: expected %d, but got version: %d", kAssetsCacheVersion, version);
        [fm removeItemAtPath:file.path error:nil];
        return nil;
    }

    int dataSize = DataInputReadInt(data, &offset);
    NSMutableDictionary<NSString *, NSDictionary *> *parsed = [NSMutableDictionary dictionary];
    for (int i = 0; i < dataSize; i++) {
        NSString *name = DataInputReadUTF(data, &offset);
        int mappingsSize = DataInputReadInt(data, &offset);
        NSMutableDictionary<NSString *, NSNumber *> *mappings = [NSMutableDictionary dictionary];
        for (int j = 0; j < mappingsSize; j++) {
            NSString *type = DataInputReadUTF(data, &offset);
            double id = DataInputReadInt(data, &offset);
            mappings[type] = @(id);
        }
        parsed[name] = mappings;
    }
    if (offset > data.length) {
        VeylcordLog(@"Assets cache corrupt: unexpected end of file");
        [fm removeItemAtPath:file.path error:nil];
        return nil;
    }
    return AssetsCacheToMap(parsed);
}

void RegisterCachesMethods(void) {
    NSString *versionTag = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"CFBundleVersion"] ?: @"unknown";

    NSURL *veylcordCacheDir = [getVeylcordDirectory() URLByAppendingPathComponent:CACHE_DIR];
    [[NSFileManager defaultManager] createDirectoryAtURL:veylcordCacheDir
                             withIntermediateDirectories:YES attributes:nil error:nil];
    NSURL *modulesCacheFile = [veylcordCacheDir URLByAppendingPathComponent:[NSString stringWithFormat:@"modules.%@", versionTag]];
    NSURL *assetsCacheFile = [veylcordCacheDir URLByAppendingPathComponent:[NSString stringWithFormat:@"assets.%@", versionTag]];
    VeylcordLog(@"modules cache at: %@, assets cache at: %@", modulesCacheFile.lastPathComponent, assetsCacheFile.lastPathComponent);

    __block NSDictionary *modulesCache = nil;
    __block NSDictionary *assetsCache = nil;

    bridgeHandlers()[@"veylcord.caches.modules.read"] = ^NSDictionary *(NSArray *args) {
        if (!modulesCache) modulesCache = ModulesCacheLoadFromFileOrNull(modulesCacheFile);
        return @{@"result": modulesCache ?: [NSNull null]};
    };

    bridgeHandlers()[@"veylcord.caches.modules.write"] = ^NSDictionary *(NSArray *args) {
        NSArray<NSNumber *> *blacklist = args.count > 0 ? args[0] : nil;
        NSDictionary<NSString *, id> *finds = args.count > 1 ? args[1] : nil;
        if (![blacklist isKindOfClass:[NSArray class]]) return @{@"error": @"Expected a blacklist argument"};
        if (![finds isKindOfClass:[NSDictionary class]]) return @{@"error": @"Expected a finds argument"};

        modulesCache = ModulesCacheToMap(blacklist, finds);
        ModulesCacheSaveToFile(modulesCacheFile, blacklist, finds);
        VeylcordLog(@"Modules cache saved: %@ (blacklisted: %lu, finds: %lu)",
                    modulesCacheFile.path, (unsigned long)blacklist.count, (unsigned long)finds.count);
        return @{@"result": [NSNull null]};
    };

    bridgeHandlers()[@"veylcord.caches.assets.read"] = ^NSDictionary *(NSArray *args) {
        if (!assetsCache) assetsCache = AssetsCacheLoadFromFileOrNull(assetsCacheFile);
        return @{@"result": assetsCache ?: [NSNull null]};
    };

    bridgeHandlers()[@"veylcord.caches.assets.write"] = ^NSDictionary *(NSArray *args) {
        NSDictionary *data = args.firstObject;
        if (![data isKindOfClass:[NSDictionary class]]) return @{@"error": @"Expected a data argument"};

        assetsCache = AssetsCacheToMap(data);
        AssetsCacheSaveToFile(assetsCacheFile, data);
        VeylcordLog(@"Assets cache saved: %@ (count: %lu)", assetsCacheFile.path, (unsigned long)data.count);
        return @{@"result": [NSNull null]};
    };
}
