package app.veylcord.launcher

import app.reseam.sdk.SigningIdentity
import java.io.File

/**
 * What this phone signs the modded Discord with.
 *
 * Each phone has its own key, made on first use. With a shared key inside of the launcher, anyone could make
 * an app that Android takes for an update of the modded Discord.
 */
internal class SigningKey(private val directory: File) {
    private val key = File(directory, "veylcord.pk8")
    private val certificate = File(directory, "veylcord.der")

    /** The SHA-256 digest of the certificate, or null without a key. */
    fun certificate(): String? = if (key.isFile && certificate.isFile) sha256(certificate.readBytes()) else null

    /** The patch engine makes both files if neither is there. */
    fun identity(): SigningIdentity {
        directory.mkdirs()
        // One without the other is what's left if the phone turned off in between. Nothing is signed with it yet.
        if (key.isFile != certificate.isFile) {
            key.delete()
            certificate.delete()
        }
        return SigningIdentity.Files(key = key.path, cert = certificate.path)
    }
}
