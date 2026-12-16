package app.veylcord.launcher

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.text.format.Formatter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class SettingsActivity : Activity() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_settings)
        fitSystemBars()

        onClick(R.id.back, ::finish)
        onClick(R.id.check) {
            // Then the button points to the home screen.
            if (model.state.value.update != null) finish() else model.checkForUpdates()
        }
        onClick(R.id.choose, ::chooseFiles)
        onClick(R.id.clear, model::clearDownloads)
        onClick(R.id.support) { open(SUPPORT_SERVER) }
        onClick(R.id.source) { open("https://github.com/${BuildConfig.REPOSITORY}") }
        show(R.id.check, model.canUpdate)
        show(R.id.source, BuildConfig.REPOSITORY.isNotEmpty())
        text(R.id.footer, getString(R.string.footer, BuildConfig.VERSION_NAME))

        scope.launch { model.state.collect(::render) }
    }

    override fun onResume() {
        super.onResume()
        model.refresh()
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun render(state: State) {
        val idle = state.work == null
        text(
            R.id.check,
            getString(
                when {
                    state.work?.step == Work.Step.CHECKING -> R.string.step_checking
                    state.update != null -> R.string.update_found
                    state.upToDate -> R.string.up_to_date
                    state.failure?.problem in CHECK_PROBLEMS -> R.string.check_failed
                    else -> R.string.action_check
                },
            ),
        )
        enable(R.id.check, idle)
        enable(R.id.choose, idle && state.offer != null)
        enable(R.id.clear, idle && state.downloadedBytes > 0)
        text(R.id.choose_body, getString(R.string.choose_body, state.offer?.discord?.name.orEmpty()))
        text(
            R.id.clear_body,
            getString(R.string.clear_body, Formatter.formatShortFileSize(this, state.downloadedBytes)),
        )
    }

    private fun chooseFiles() {
        // Archives of APKs have no type that all file managers agree on.
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        @Suppress("DEPRECATION")
        startActivityForResult(intent, REQUEST_FILES)
    }

    @Deprecated("The replacement needs a library")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQUEST_FILES || resultCode != RESULT_OK || data == null) return
        val clip = data.clipData
        val uris = if (clip != null) List(clip.itemCount) { clip.getItemAt(it).uri } else listOfNotNull(data.data)
        if (uris.isEmpty()) return
        model.installFiles(uris)
        // The main screen shows how it goes.
        finish()
    }

    private companion object {
        const val REQUEST_FILES = 1
        val CHECK_PROBLEMS = setOf(Problem.UPDATE_UNREACHABLE, Problem.UPDATE_INVALID)
    }
}
