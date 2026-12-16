package app.veylcord.launcher

import com.android.apksig.ApkSigner
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.KeyStore
import java.security.PrivateKey
import java.security.cert.X509Certificate
import java.util.zip.CRC32
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/** The real patches and the real Veylcord APK, from the build. */
internal val testParts by lazy {
    val module = File(System.getProperty("veylcord.module")!!).listFiles()!!.single { it.extension == "apk" }
    val patches = File(System.getProperty("veylcord.patches")!!)
    Parts(module, patches, publicKeyOf(patches))
}

internal fun publicKeyOf(patches: File): String = java.util.zip.ZipFile(patches).use {
    it.getInputStream(it.getEntry("manifest.pubkey")).readBytes().toHex()
}

/** A signer with a new key, which stands in for Discord or anyone else. */
internal class TestSigner(directory: File) {
    private val store: KeyStore

    init {
        directory.mkdirs()
        val file = File(directory, "test.p12")
        val keytool = File(System.getProperty("java.home"), "bin/keytool").path
        val process = ProcessBuilder(
            keytool, "-genkeypair", "-keystore", file.path, "-storetype", "PKCS12", "-storepass", PASSWORD,
            "-alias", "test", "-keyalg", "EC", "-groupname", "secp256r1", "-dname", "CN=Test", "-validity", "3650",
        ).redirectErrorStream(true).start()
        val output = process.inputStream.bufferedReader().readText()
        check(process.waitFor() == 0) { output }
        store = KeyStore.getInstance(file, PASSWORD.toCharArray())
    }

    private val x509 = store.getCertificate("test") as X509Certificate
    val certificate = x509.sha256()

    fun sign(input: File, output: File): File {
        val key = store.getKey("test", PASSWORD.toCharArray()) as PrivateKey
        val config = ApkSigner.SignerConfig.Builder("test", key, listOf(x509)).build()
        ApkSigner.Builder(listOf(config))
            .setInputApk(input)
            .setOutputApk(output)
            .setMinSdkVersion(28)
            .build()
            .sign()
        return output
    }

    private companion object {
        const val PASSWORD = "password"
    }
}

/** A small app in place of Discord, with what the patches look for. From launcher/src/test/fixture. */
internal fun smallDiscord(file: File, signer: TestSigner): File {
    val unsigned = File(file.parentFile, "${file.name}.unsigned")
    unsigned.writeBytes(TestSigner::class.java.getResourceAsStream("/discord.apk")!!.readBytes())
    signer.sign(unsigned, file)
    unsigned.delete()
    return file
}

/** Makes an APK that has nothing but a manifest, some data and a signature. */
internal fun testApk(
    file: File,
    signer: TestSigner,
    packageName: String = Discord.PACKAGE,
    versionCode: Int = 352206,
    split: String? = null,
    data: ByteArray = "Data of ${split ?: "base"}".toByteArray(),
): File {
    val unsigned = File(file.parentFile, "${file.name}.unsigned")
    ZipOutputStream(unsigned.outputStream()).use { zip ->
        zip.add("AndroidManifest.xml", manifest(packageName, versionCode, split))
        if (split?.contains("arm64") == true) zip.add("lib/arm64-v8a/libtest.so", ByteArray(20_000) { (it * 7).toByte() })
        zip.add("assets/data.txt", data)
    }
    signer.sign(unsigned, file)
    unsigned.delete()
    return file
}

/** Adds an entry without compression, as Java then puts the size in front of it like Android's build tools do. */
internal fun ZipOutputStream.add(name: String, bytes: ByteArray) {
    putNextEntry(
        ZipEntry(name).apply {
            method = ZipEntry.STORED
            size = bytes.size.toLong()
            crc = CRC32().apply { update(bytes) }.value
        },
    )
    write(bytes)
    closeEntry()
}

/** A binary manifest with a single tag. */
private fun manifest(packageName: String, versionCode: Int, split: String?): ByteArray {
    // The names of Android's own attributes come first, in the order of their ids below.
    val strings = listOfNotNull("versionCode", "android", ANDROID, "manifest", "package", packageName, "split".takeIf { split != null }, split)
    fun index(text: String) = strings.indexOf(text)

    val pool = ByteArrayOutputStream()
    val offsets = strings.map { text ->
        pool.size().also {
            pool.write(bytes(2 + text.length * 2 + 2) {
                putShort(text.length.toShort())
                text.forEach { char -> putChar(char) }
            })
        }
    }
    while (pool.size() % 4 != 0) pool.write(0)

    val poolStart = 28 + offsets.size * 4
    val poolChunk = bytes(poolStart + pool.size()) {
        chunk(0x0001, 28)
        listOf(strings.size, 0, 0, poolStart, 0).forEach(::putInt)
        offsets.forEach(::putInt)
        put(pool.toByteArray())
    }
    val idsChunk = bytes(12) {
        chunk(0x0180, 8)
        putInt(android.R.attr.versionCode)
    }
    fun namespace(type: Int) = bytes(24) {
        chunk(type, 16)
        listOf(1, -1, index("android"), index(ANDROID)).forEach(::putInt)
    }

    // Namespace, name, text, type, value
    val attributes = listOfNotNull(
        listOf(index(ANDROID), index("versionCode"), -1, 0x10, versionCode),
        listOf(-1, index("package"), index(packageName), 0x03, index(packageName)),
        split?.let { listOf(-1, index("split"), index(it), 0x03, index(it)) },
    )
    val start = bytes(36 + attributes.size * 20) {
        chunk(0x0102, 16)
        listOf(1, -1, -1, index("manifest")).forEach(::putInt)
        listOf(20, 20, attributes.size, 0, 0, 0).forEach { putShort(it.toShort()) }
        for ((space, name, text, type, value) in attributes) {
            putInt(space).putInt(name).putInt(text).putShort(8).put(0).put(type.toByte()).putInt(value)
        }
    }
    val end = bytes(24) {
        chunk(0x0103, 16)
        listOf(1, -1, -1, index("manifest")).forEach(::putInt)
    }

    val content = listOf(poolChunk, idsChunk, namespace(0x0100), start, end, namespace(0x0101))
    return bytes(8 + content.sumOf { it.size }) {
        chunk(0x0003, 8)
        content.forEach(::put)
    }
}

private fun bytes(size: Int, write: ByteBuffer.() -> Unit): ByteArray =
    ByteBuffer.allocate(size).order(ByteOrder.LITTLE_ENDIAN).apply(write).array()

private fun ByteBuffer.chunk(type: Int, headerSize: Int) {
    putShort(type.toShort()).putShort(headerSize.toShort()).putInt(capacity())
}

private const val ANDROID = "http://schemas.android.com/apk/res/android"
