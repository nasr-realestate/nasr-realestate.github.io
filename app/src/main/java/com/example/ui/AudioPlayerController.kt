package com.example.ui

import android.media.AudioAttributes
import android.media.MediaPlayer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class AudioPlaybackState(
    val activeUrl: String? = null,
    val isPreparing: Boolean = false,
    val isPlaying: Boolean = false,
    val positionMs: Int = 0,
    val durationMs: Int = 0,
    val error: String? = null
)

class AudioPlayerController(private val scope: CoroutineScope) {
    private var mediaPlayer: MediaPlayer? = null
    private var progressJob: Job? = null

    private val _state = MutableStateFlow(AudioPlaybackState())
    val state: StateFlow<AudioPlaybackState> = _state.asStateFlow()

    fun togglePlay(url: String) {
        if (url.isBlank()) return
        val current = _state.value
        if (current.activeUrl == url && mediaPlayer != null) {
            if (current.isPlaying) {
                pause()
            } else if (!current.isPreparing) {
                resume()
            }
            return
        }
        start(url)
    }

    private fun start(url: String) {
        releaseInternal()
        _state.value = AudioPlaybackState(
            activeUrl = url,
            isPreparing = true,
            isPlaying = false,
            error = null
        )
        try {
            val mp = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                setDataSource(url)
                setOnPreparedListener { player ->
                    player.start()
                    _state.value = _state.value.copy(
                        isPreparing = false,
                        isPlaying = true,
                        durationMs = player.duration.coerceAtLeast(0),
                        positionMs = 0,
                        error = null
                    )
                    startProgressLoop()
                }
                setOnCompletionListener { player ->
                    stopProgressLoop()
                    _state.value = _state.value.copy(
                        isPlaying = false,
                        positionMs = player.duration.coerceAtLeast(0)
                    )
                }
                setOnErrorListener { _, _, _ ->
                    stopProgressLoop()
                    _state.value = _state.value.copy(
                        isPreparing = false,
                        isPlaying = false,
                        error = "تعذّر تشغيل الإعلان الصوتي. تأكّد من اتصال الإنترنت."
                    )
                    true
                }
                prepareAsync()
            }
            mediaPlayer = mp
        } catch (_: Exception) {
            releaseInternal()
            _state.value = AudioPlaybackState(
                activeUrl = url,
                isPreparing = false,
                isPlaying = false,
                error = "تعذّر فتح الملف الصوتي."
            )
        }
    }

    fun pause() {
        val mp = mediaPlayer ?: return
        try {
            if (mp.isPlaying) mp.pause()
        } catch (_: Exception) {}
        stopProgressLoop()
        _state.value = _state.value.copy(isPlaying = false)
    }

    private fun resume() {
        val mp = mediaPlayer ?: return
        try {
            mp.start()
            _state.value = _state.value.copy(isPlaying = true, error = null)
            startProgressLoop()
        } catch (_: Exception) {
            _state.value.activeUrl?.let { start(it) }
        }
    }

    fun seekTo(positionMs: Int) {
        val mp = mediaPlayer ?: return
        try {
            val safe = positionMs.coerceIn(0, _state.value.durationMs.coerceAtLeast(0))
            mp.seekTo(safe)
            _state.value = _state.value.copy(positionMs = safe)
        } catch (_: Exception) {}
    }

    fun stop() {
        releaseInternal()
        _state.value = AudioPlaybackState()
    }

    private fun startProgressLoop() {
        stopProgressLoop()
        progressJob = scope.launch(Dispatchers.Main) {
            while (true) {
                val mp = mediaPlayer ?: break
                try {
                    if (mp.isPlaying) {
                        _state.value = _state.value.copy(
                            positionMs = mp.currentPosition.coerceAtLeast(0),
                            durationMs = mp.duration.coerceAtLeast(0)
                        )
                    }
                } catch (_: Exception) {
                    break
                }
                delay(250L)
            }
        }
    }

    private fun stopProgressLoop() {
        progressJob?.cancel()
        progressJob = null
    }

    private fun releaseInternal() {
        stopProgressLoop()
        mediaPlayer?.let {
            try { it.reset() } catch (_: Exception) {}
            try { it.release() } catch (_: Exception) {}
        }
        mediaPlayer = null
    }
}
