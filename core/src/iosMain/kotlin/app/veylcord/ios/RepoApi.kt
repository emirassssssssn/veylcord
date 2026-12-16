@file:OptIn(kotlin.experimental.ExperimentalNativeApi::class, kotlinx.cinterop.ExperimentalForeignApi::class)

package app.veylcord.ios

import app.veylcord.core.VeylcordJson
import app.veylcord.core.logger
import app.veylcord.plugins.repos.RepoIndex
import app.veylcord.plugins.repos.RepoStore
import app.veylcord.plugins.repos.UserRepo
import app.veylcord.plugins.repos.parseRepoIndex
import kotlinx.cinterop.ByteVar
import kotlinx.cinterop.CPointer
import kotlinx.cinterop.CPointerVarOf
import kotlinx.cinterop.toKString
import kotlinx.serialization.builtins.ListSerializer

@CName("VeylcordCore_RepoIndexParse")
fun repoIndexParse(
    json: CPointer<ByteVar>?,
    repoUrl: CPointer<ByteVar>?,
    errorOut: CPointer<CPointerVarOf<CPointer<ByteVar>>>?,
): CPointer<ByteVar>? = guard(errorOut) {
    val parsed = parseRepoIndex(
        json = json?.toKString() ?: error("missing index JSON"),
        repoUrl = repoUrl?.toKString() ?: "",
        log = logger("RepoIndex"),
    )
    VeylcordJson.encodeToString(RepoIndex.serializer(), parsed)
}

@CName("VeylcordCore_RepoStoreList")
fun repoStoreList(errorOut: CPointer<CPointerVarOf<CPointer<ByteVar>>>?): CPointer<ByteVar>? = guard(errorOut) {
    pluginPaths
    VeylcordJson.encodeToString(ListSerializer(UserRepo.serializer()), RepoStore.list())
}

@CName("VeylcordCore_RepoStoreSet")
fun repoStoreSet(
    entriesJson: CPointer<ByteVar>?,
    errorOut: CPointer<CPointerVarOf<CPointer<ByteVar>>>?,
): Int = guardInt(errorOut) {
    pluginPaths
    val entries = VeylcordJson.decodeFromString(
        ListSerializer(UserRepo.serializer()),
        entriesJson?.toKString() ?: error("missing repos JSON"),
    )
    RepoStore.set(entries)
}

@CName("VeylcordCore_RepoStoreCacheDir")
fun repoStoreCacheDir(
    url: CPointer<ByteVar>?,
    errorOut: CPointer<CPointerVarOf<CPointer<ByteVar>>>?
): CPointer<ByteVar>? = guard(errorOut) {
    pluginPath(url, "repo URL").let { RepoStore.cacheDirFor(it).toString() }
}

@CName("VeylcordCore_RepoStoreCachedIndexFile")
fun repoStoreCachedIndexFile(
    url: CPointer<ByteVar>?,
    errorOut: CPointer<CPointerVarOf<CPointer<ByteVar>>>?
): CPointer<ByteVar>? = guard(errorOut) {
    pluginPath(url, "repo URL").let { RepoStore.cachedIndexFile(it).toString() }
}

@CName("VeylcordCore_RepoStoreCachedETagFile")
fun repoStoreCachedETagFile(
    url: CPointer<ByteVar>?,
    errorOut: CPointer<CPointerVarOf<CPointer<ByteVar>>>?
): CPointer<ByteVar>? = guard(errorOut) {
    pluginPath(url, "repo URL").let { RepoStore.cachedETagFile(it).toString() }
}
