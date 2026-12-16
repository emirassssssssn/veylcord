package app.veylcord.launcher

/** What can go wrong, with what the user can do about it. */
internal enum class Problem(val message: Int) {
    DOWNLOAD_UNREACHABLE(R.string.problem_download_unreachable),
    DOWNLOAD_MISSING(R.string.problem_download_missing),
    DOWNLOAD_INVALID(R.string.problem_download_invalid),
    NO_ACCESS(R.string.problem_no_access),
    NOT_AN_APK(R.string.problem_not_an_apk),
    NOT_DISCORD(R.string.problem_not_discord),
    NOT_OFFICIAL(R.string.problem_not_official),
    NO_BASE(R.string.problem_no_base),
    WRONG_VERSION(R.string.problem_wrong_version),
    NO_SPACE(R.string.problem_no_space),
    PATCH_FAILED(R.string.problem_patch_failed),
    LAUNCHER_TOO_OLD(R.string.problem_launcher_too_old),
    INSTALL_ABORTED(R.string.problem_install_aborted),
    INSTALL_BLOCKED(R.string.problem_install_blocked),
    INSTALL_CONFLICT(R.string.problem_install_conflict),
    INSTALL_INCOMPATIBLE(R.string.problem_install_incompatible),
    INSTALL_FAILED(R.string.problem_install_failed),
    REMOVE_FAILED(R.string.problem_remove_failed),
    UPDATE_UNREACHABLE(R.string.problem_update_unreachable),
    UPDATE_INVALID(R.string.problem_update_invalid),
    UNEXPECTED(R.string.problem_unexpected),
}

internal class ProblemException(
    val problem: Problem,
    details: String? = null,
    cause: Throwable? = null,
) : Exception(details ?: problem.name, cause)
