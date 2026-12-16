#pragma once

#include <limits.h>

#ifdef __cplusplus
extern "C" {
#endif

#define VEYLCORD_CORE_INVALID INT_MIN

char *VeylcordCore_VersionParse(const char *value, char **errorOut);
int VeylcordCore_VersionCompare(const char *a, const char *b);
char *VeylcordCore_VersionRangeParse(const char *value, char **errorOut);
int VeylcordCore_VersionRangeSatisfies(const char *range, const char *version);
char *VeylcordCore_ManifestParse(const char *json, char **errorOut);

char *VeylcordCore_RepoIndexParse(const char *json, const char *repoUrl, char **errorOut);
char *VeylcordCore_RepoStoreList(char **errorOut);
int VeylcordCore_RepoStoreSet(const char *entriesJson, char **errorOut);
char *VeylcordCore_RepoStoreCacheDir(const char *url, char **errorOut);
char *VeylcordCore_RepoStoreCachedIndexFile(const char *url, char **errorOut);
char *VeylcordCore_RepoStoreCachedETagFile(const char *url, char **errorOut);

char *VeylcordCore_SourcesStoreAll(char **errorOut);
int VeylcordCore_SourcesStoreSet(const char *pluginId, const char *sourceJson, char **errorOut);
int VeylcordCore_SourcesStoreRemove(const char *pluginId, char **errorOut);
int VeylcordCore_SourcesStoreForgetRepos(const char *repoUrlsJson, char **errorOut);
char *VeylcordCore_SourcesStoreSetHeld(const char *pluginId, int held, char **errorOut);

char *VeylcordCore_ResolveInstall(const char *pluginId, const char *optionsJson,
                                  const char *installedJson, const char *installedDepsJson,
                                  char **errorOut);

char *VeylcordCore_FindUpdates(const char *installedJson, const char *pendingJson,
                               const char *installedDepsJson, char **errorOut);

int VeylcordCore_PluginIdIsValid(const char *id);

char *VeylcordCore_Sha256Hex(const char *data, unsigned long long length, char **errorOut);

char *VeylcordCore_PluginsLoadOrder(const char *manifestsJson, char **errorOut);

char *VeylcordCore_RequiredDependents(const char *manifestsJson, const char *pluginId, char **errorOut);

char *VeylcordCore_StagePluginZip(const char *zipPath, const char *tmpName, char **codeOut, char **errorOut);

char *VeylcordCore_OrderPluginsByDependencies(const char *requestJson, char **errorOut);

char *VeylcordCore_PluginStatesGetSlots(char **errorOut);
char *VeylcordCore_PluginStatesRead(char **errorOut);
int VeylcordCore_PluginStatesSetActiveSlot(const char *slot, int oneShot, char **errorOut);
char *VeylcordCore_PluginStatesUpdate(const char *slot, const char *pluginId,
                                      const char *stateJson, char **errorOut);
int VeylcordCore_PluginStatesActiveFlags(const char *pluginId, char **errorOut);
int VeylcordCore_PluginStatesBootFlags(const char *pluginId, char **errorOut);
int VeylcordCore_PluginStatesSetActiveFlags(const char *pluginId, int mask, char **errorOut);
int VeylcordCore_PluginStatesRemoveAll(const char *pluginId, char **errorOut);
int VeylcordCore_PluginStatesDefaultsBoot(void);
char *VeylcordCore_PluginStatesBootSlot(char **errorOut);

void VeylcordCore_FreeString(char *value);

#ifdef __cplusplus
}
#endif
