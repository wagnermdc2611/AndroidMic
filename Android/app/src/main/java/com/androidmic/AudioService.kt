package com.androidmic

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Binder
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Foreground Service permanente para captura e transmissão de áudio
 * 
 * - Mantém o microfone ativo continuamente
 * - Transmite áudio via TCP para o servidor Windows
 * - Reconecta automaticamente ao servidor
 * - Usa WakeLock para evitar suspensão
 * - Notificação fixa obrigatória
 */
class AudioService : Service() {
    
    companion object {
        private const val TAG = "AudioService"
        private const val NOTIFICATION_CHANNEL_ID = "androidmic_channel"
        private const val NOTIFICATION_ID = 1001
        
        const val ACTION_START = "com.androidmic.ACTION_START"
        const val ACTION_STOP = "com.androidmic.ACTION_STOP"
        const val EXTRA_IP = "extra_ip"
        const val EXTRA_PORT = "extra_port"
    }
    
    // Componentes
    private lateinit var audioCapture: AudioCapture
    private lateinit var socketClient: SocketClient
    private lateinit var prefManager: PreferenceManager
    
    // Estado
    private val isRunning = AtomicBoolean(false)
    private var wakeLock: PowerManager.WakeLock? = null
    
    // Threads
    private var audioThread: Thread? = null
    private var connectionThread: Thread? = null
    
    // Binder para comunicação com Activity
    private val binder = LocalBinder()
    
    // Callbacks para UI
    var onStatusChanged: ((String) -> Unit)? = null
    var onConnectionChanged: ((Boolean) -> Unit)? = null
    
    inner class LocalBinder : Binder() {
        fun getService(): AudioService = this@AudioService
    }
    
    override fun onBind(intent: Intent?): IBinder = binder
    
    override fun onCreate() {
        super.onCreate()
        Log.i(TAG, "Serviço criado")
        
        prefManager = PreferenceManager(this)
        audioCapture = AudioCapture()
        socketClient = SocketClient()
        
        createNotificationChannel()
    }
    
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val ip = intent.getStringExtra(EXTRA_IP) ?: prefManager.serverIp
                val port = intent.getIntExtra(EXTRA_PORT, prefManager.serverPort)
                startMicService(ip, port)
            }
            ACTION_STOP -> {
                stopMicService()
            }
        }
        
        // START_STICKY para reiniciar automaticamente se o sistema matar o serviço
        return START_STICKY
    }
    
    /**
     * Inicia o serviço de microfone
     */
    private fun startMicService(ip: String, port: Int) {
        if (isRunning.get()) {
            Log.w(TAG, "Serviço já está rodando")
            return
        }
        
        Log.i(TAG, "Iniciando serviço: $ip:$port")
        
        // Salvar configurações
        prefManager.serverIp = ip
        prefManager.serverPort = port
        prefManager.serviceEnabled = true
        
        // Iniciar foreground service com notificação
        startForegroundService()
        
        // Adquirir WakeLock
        acquireWakeLock()
        
        // Inicializar captura de áudio
        if (!audioCapture.init()) {
            Log.e(TAG, "Falha ao inicializar captura de áudio")
            updateNotification("❌ Erro: sem acesso ao microfone")
            onStatusChanged?.invoke("Erro: Microfone")
            return
        }
        
        isRunning.set(true)
        
        // Configurar callback de áudio → socket
        audioCapture.onAudioData = { data, length ->
            if (socketClient.isConnected()) {
                socketClient.sendAudioData(data, length)
            }
        }
        
        // Configurar callbacks do socket
        socketClient.onConnectionChanged = { connected ->
            if (connected) {
                Log.i(TAG, "Conectado ao servidor")
                updateNotification("🟢 Conectado a $ip")
                onStatusChanged?.invoke("Conectado")
                onConnectionChanged?.invoke(true)
            } else {
                Log.i(TAG, "Desconectado do servidor")
                updateNotification("🔴 Desconectado - Reconectando...")
                onStatusChanged?.invoke("Desconectado")
                onConnectionChanged?.invoke(false)
            }
        }
        
        socketClient.onReconnecting = {
            updateNotification("🟡 Reconectando a $ip...")
            onStatusChanged?.invoke("Reconectando...")
        }
        
        // Thread de captura de áudio
        audioThread = Thread({
            audioCapture.startCapture()
        }, "AudioCaptureThread").apply {
            priority = Thread.MAX_PRIORITY
            start()
        }
        
        // Thread de conexão com reconexão infinita
        connectionThread = Thread({
            socketClient.connectWithReconnect(ip, port)
        }, "ConnectionThread").apply {
            start()
        }
        
        updateNotification("🟡 Conectando a $ip...")
        onStatusChanged?.invoke("Conectando...")
    }
    
    /**
     * Para o serviço de microfone
     */
    fun stopMicService() {
        Log.i(TAG, "Parando serviço")
        
        isRunning.set(false)
        prefManager.serviceEnabled = false
        
        // Parar captura de áudio
        audioCapture.release()
        
        // Desconectar socket
        socketClient.disconnect()
        
        // Interromper threads
        audioThread?.interrupt()
        connectionThread?.interrupt()
        audioThread = null
        connectionThread = null
        
        // Liberar WakeLock
        releaseWakeLock()
        
        // Parar foreground service
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
        
        onStatusChanged?.invoke("Desligado")
        onConnectionChanged?.invoke(false)
    }
    
    /**
     * Inicia o serviço em foreground com notificação
     */
    private fun startForegroundService() {
        val notification = buildNotification("🎙️ AndroidMic - Iniciando...")
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID, 
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }
    
    /**
     * Atualiza a notificação
     */
    private fun updateNotification(text: String) {
        try {
            val notification = buildNotification(text)
            val notificationManager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.notify(NOTIFICATION_ID, notification)
        } catch (e: Exception) {
            Log.e(TAG, "Erro ao atualizar notificação", e)
        }
    }
    
    /**
     * Constrói uma notificação
     */
    private fun buildNotification(text: String): Notification {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            this, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        
        val stopIntent = Intent(this, AudioService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPendingIntent = PendingIntent.getService(
            this, 1, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        
        return NotificationCompat.Builder(this, NOTIFICATION_CHANNEL_ID)
            .setContentTitle("AndroidMic")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentIntent(pendingIntent)
            .addAction(android.R.drawable.ic_media_pause, "Parar", stopPendingIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()
    }
    
    /**
     * Cria o canal de notificação (Android 8.0+)
     */
    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                NOTIFICATION_CHANNEL_ID,
                "AndroidMic Service",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Notificação do serviço de microfone"
                setShowBadge(false)
            }
            
            val notificationManager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
            notificationManager.createNotificationChannel(channel)
        }
    }
    
    /**
     * Adquire WakeLock para evitar suspensão
     */
    private fun acquireWakeLock() {
        try {
            val powerManager = getSystemService(POWER_SERVICE) as PowerManager
            wakeLock = powerManager.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "AndroidMic::AudioWakeLock"
            ).apply {
                acquire()
            }
            Log.i(TAG, "WakeLock adquirido")
        } catch (e: Exception) {
            Log.e(TAG, "Erro ao adquirir WakeLock", e)
        }
    }
    
    /**
     * Libera o WakeLock
     */
    private fun releaseWakeLock() {
        try {
            if (wakeLock?.isHeld == true) {
                wakeLock?.release()
                Log.i(TAG, "WakeLock liberado")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Erro ao liberar WakeLock", e)
        }
        wakeLock = null
    }
    
    override fun onDestroy() {
        super.onDestroy()
        stopMicService()
        Log.i(TAG, "Serviço destruído")
    }
    
    /**
     * Verifica se o serviço está rodando
     */
    fun isRunning(): Boolean = isRunning.get()
    
    /**
     * Verifica se está conectado ao servidor
     */
    fun isConnected(): Boolean = socketClient.isConnected()
}
