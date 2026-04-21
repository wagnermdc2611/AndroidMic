package com.androidmic

import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.util.Log

/**
 * Captura de áudio contínua usando AudioRecord
 * 
 * Configurações:
 * - Sample Rate: 48000 Hz
 * - Bit Depth: 16 bits (PCM signed)
 * - Canal: Mono
 * - Buffer otimizado para baixa latência
 */
class AudioCapture {
    
    companion object {
        private const val TAG = "AudioCapture"
        
        const val SAMPLE_RATE = 48000
        const val CHANNEL_CONFIG = AudioFormat.CHANNEL_IN_STEREO
        const val AUDIO_FORMAT = AudioFormat.ENCODING_PCM_16BIT
        const val CHANNELS = 2
        const val BIT_DEPTH = 16
        
        // Buffer de 20ms: 48000 * 2 * 2 * 0.020 = 3840 bytes
        const val BUFFER_DURATION_MS = 20
        val BUFFER_SIZE_BYTES: Int = (SAMPLE_RATE * CHANNELS * (BIT_DEPTH / 8) * BUFFER_DURATION_MS / 1000)
    }
    
    private var audioRecord: AudioRecord? = null
    private var isRecording = false
    private var minBufferSize = 0
    
    /**
     * Callback para receber dados de áudio
     */
    var onAudioData: ((ByteArray, Int) -> Unit)? = null
    
    /**
     * Inicializa o AudioRecord
     */
    fun init(): Boolean {
        try {
            minBufferSize = AudioRecord.getMinBufferSize(
                SAMPLE_RATE,
                CHANNEL_CONFIG,
                AUDIO_FORMAT
            )
            
            if (minBufferSize == AudioRecord.ERROR || minBufferSize == AudioRecord.ERROR_BAD_VALUE) {
                Log.e(TAG, "Erro ao obter tamanho mínimo do buffer")
                return false
            }
            
            // Usar pelo menos 4x o buffer mínimo para evitar underruns
            val bufferSize = maxOf(minBufferSize * 4, BUFFER_SIZE_BYTES * 4)
            
            audioRecord = AudioRecord(
                MediaRecorder.AudioSource.VOICE_RECOGNITION, // Melhor qualidade raw
                SAMPLE_RATE,
                CHANNEL_CONFIG,
                AUDIO_FORMAT,
                bufferSize
            )
            
            if (audioRecord?.state != AudioRecord.STATE_INITIALIZED) {
                Log.e(TAG, "Falha ao inicializar AudioRecord")
                audioRecord?.release()
                audioRecord = null
                return false
            }
            
            Log.i(TAG, "AudioRecord inicializado:")
            Log.i(TAG, "  Sample Rate: $SAMPLE_RATE Hz")
            Log.i(TAG, "  Channels: $CHANNELS (mono)")
            Log.i(TAG, "  Bit Depth: $BIT_DEPTH bits")
            Log.i(TAG, "  Buffer: $bufferSize bytes (min: $minBufferSize)")
            
            return true
        } catch (e: SecurityException) {
            Log.e(TAG, "Permissão de microfone não concedida", e)
            return false
        } catch (e: Exception) {
            Log.e(TAG, "Erro ao inicializar AudioRecord", e)
            return false
        }
    }
    
    /**
     * Inicia captura de áudio em loop contínuo
     * DEVE ser chamado em uma thread separada
     */
    fun startCapture() {
        if (audioRecord == null || isRecording) return
        
        try {
            audioRecord?.startRecording()
            isRecording = true
            
            Log.i(TAG, "Captura de áudio iniciada")
            
            val buffer = ByteArray(BUFFER_SIZE_BYTES)
            
            while (isRecording) {
                val bytesRead = audioRecord?.read(buffer, 0, BUFFER_SIZE_BYTES) ?: -1
                
                if (bytesRead > 0) {
                    onAudioData?.invoke(buffer, bytesRead)
                } else if (bytesRead == AudioRecord.ERROR_INVALID_OPERATION) {
                    Log.e(TAG, "Operação inválida no AudioRecord")
                    break
                } else if (bytesRead == AudioRecord.ERROR_BAD_VALUE) {
                    Log.e(TAG, "Valor inválido no AudioRecord")
                    break
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Erro durante captura de áudio", e)
        } finally {
            isRecording = false
        }
    }
    
    /**
     * Para a captura de áudio
     */
    fun stopCapture() {
        isRecording = false
        try {
            audioRecord?.stop()
        } catch (e: Exception) {
            Log.e(TAG, "Erro ao parar captura", e)
        }
    }
    
    /**
     * Libera recursos do AudioRecord
     */
    fun release() {
        stopCapture()
        try {
            audioRecord?.release()
            audioRecord = null
        } catch (e: Exception) {
            Log.e(TAG, "Erro ao liberar AudioRecord", e)
        }
        Log.i(TAG, "AudioRecord liberado")
    }
    
    /**
     * Verifica se está gravando
     */
    fun isRecording(): Boolean = isRecording
}
