package app.veylcord.launcher.ui

import android.content.Context
import android.text.format.DateUtils
import app.veylcord.launcher.Measure
import app.veylcord.launcher.Notes
import app.veylcord.launcher.Operation
import app.veylcord.launcher.R
import app.veylcord.launcher.Run
import app.veylcord.launcher.Stage
import app.veylcord.launcher.Verification
import java.text.NumberFormat
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

// Turns what the launcher knows into words in the user's language.

internal val Context.locale: Locale get() = resources.configuration.locales[0]

private enum class SizeUnit(val text: Int, val bytes: Double, val digits: Int) {
    GB(R.string.size_gb, 1e9, 1),
    MB(R.string.size_mb, 1e6, 1),
    KB(R.string.size_kb, 1e3, 0);

    companion object {
        fun of(bytes: Long) = entries.firstOrNull { bytes >= it.bytes } ?: KB
    }
}

/** Always with the same number of digits after the point, so it doesn't change its width all the time. */
private fun Context.number(bytes: Long, unit: SizeUnit): String =
    NumberFormat.getNumberInstance(locale).run {
        minimumFractionDigits = unit.digits
        maximumFractionDigits = unit.digits
        format(bytes / unit.bytes)
    }

/** Such as 98.4 MB. */
internal fun Context.size(bytes: Long): String {
    val unit = SizeUnit.of(bytes)
    return getString(unit.text, number(bytes, unit))
}

/** Such as 98.4 / 200.6 MB. */
internal fun Context.size(bytes: Long, total: Long): String {
    val unit = SizeUnit.of(total)
    val start = if (SizeUnit.of(bytes) == unit) number(bytes, unit) else size(bytes)
    return getString(R.string.received_of, start, size(total))
}

internal fun Context.speed(bytesPerSecond: Long): String = getString(R.string.per_second, size(bytesPerSecond))

internal fun Context.percent(fraction: Float): String =
    // Not before it's really done.
    NumberFormat.getPercentInstance(locale).format((fraction * 100).toInt() / 100.0)

internal fun Context.describe(measure: Measure): String = when (measure) {
    is Measure.Part -> percent(measure.fraction)
    is Measure.Steps -> getString(R.string.steps, measure.done + 1, measure.total)
}

internal fun Context.duration(seconds: Long): String = when {
    seconds < 60 -> getString(R.string.seconds, seconds)
    seconds < 3600 -> getString(R.string.minutes_seconds, seconds / 60, seconds % 60)
    else -> getString(R.string.hours_minutes, seconds / 3600, seconds % 3600 / 60)
}

internal fun Context.date(time: Instant): String =
    format(time, DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM))

internal fun Context.dateTime(time: Instant): String =
    format(time, DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT))

internal fun Context.clock(time: Instant): String =
    format(time, DateTimeFormatter.ofLocalizedTime(FormatStyle.MEDIUM))

private fun Context.format(time: Instant, formatter: DateTimeFormatter): String =
    formatter.withLocale(locale).format(time.atZone(ZoneId.systemDefault()))

/** Such as "5 minutes ago", or the date for something older than a week. */
internal fun Context.ago(time: Instant, now: Instant = Instant.now()): String =
    if (Duration.between(time, now) < Duration.ofMinutes(1)) getString(R.string.just_now)
    else DateUtils.getRelativeTimeSpanString(
        time.toEpochMilli(),
        now.toEpochMilli(),
        DateUtils.MINUTE_IN_MILLIS,
        DateUtils.FORMAT_ABBREV_MONTH,
    ).toString()

internal val Stage.title: Int
    get() = when (this) {
        Stage.PREPARING -> R.string.stage_preparing
        Stage.CONNECTING -> R.string.stage_connecting
        Stage.DOWNLOADING -> R.string.stage_downloading
        Stage.VERIFYING -> R.string.stage_verifying
        Stage.BUILDING -> R.string.stage_building
        Stage.CONFIRMING -> R.string.stage_confirming
        Stage.COMPLETED -> R.string.stage_completed
    }

/** Same, for while it happens. */
internal val Stage.headline: Int
    get() = when (this) {
        Stage.PREPARING -> R.string.now_preparing
        Stage.CONNECTING -> R.string.now_connecting
        Stage.DOWNLOADING -> R.string.now_downloading
        Stage.VERIFYING -> R.string.now_verifying
        Stage.BUILDING -> R.string.now_building
        Stage.CONFIRMING -> R.string.now_confirming
        Stage.COMPLETED -> R.string.done_title
    }

/** What [run] is doing right now. */
internal fun Context.describeWork(run: Run): String =
    if (run.isStopping) getString(R.string.operation_stopping) else describe(run.operation)

internal fun Context.describe(operation: Operation): String = when (operation) {
    Operation.Starting -> getString(R.string.operation_starting)
    is Operation.CheckingKept -> getString(R.string.operation_checking_kept, operation.file)
    is Operation.Connecting -> getString(R.string.operation_connecting, operation.host)
    Operation.Receiving -> getString(R.string.operation_receiving)
    is Operation.Retrying ->
        getString(R.string.operation_retrying, operation.host, operation.attempt, operation.attempts)
    is Operation.Verifying -> getString(R.string.operation_verifying, operation.file)
    Operation.ReadingFiles -> getString(R.string.operation_reading)
    Operation.Patching -> getString(R.string.operation_patching)
    Operation.HandingOver -> getString(R.string.operation_handing_over)
    Operation.Waiting -> getString(R.string.operation_waiting)
    Operation.AskingToInstall -> getString(R.string.operation_asking_to_install)
    Operation.AskingToRemove -> getString(R.string.operation_asking_to_remove)
}

internal val Verification.text: Int
    get() = when (this) {
        Verification.PENDING -> R.string.verification_pending
        Verification.RUNNING -> R.string.verification_running
        Verification.PASSED -> R.string.verification_passed
        Verification.REFUSED -> R.string.verification_refused
    }

internal fun Context.titleOf(group: Notes.Group): String? = when (group.kind) {
    Notes.Kind.FEATURES -> getString(R.string.notes_features)
    Notes.Kind.IMPROVEMENTS -> getString(R.string.notes_improvements)
    Notes.Kind.FIXES -> getString(R.string.notes_fixes)
    Notes.Kind.SECURITY -> getString(R.string.notes_security)
    Notes.Kind.OTHER -> group.title
}
