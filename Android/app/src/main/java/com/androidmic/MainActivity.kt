package com.androidmic

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

/**
 * Activity principal com interface mínima dark mode
 * 
 * UI:
 * - Campo de IP do servidor
 * - Botão ON/OFF
 * - Indicador de status (Conectado/Reconectando/Desconectado)
 * - Indicador visual de nível de áudio
 */
class MainActivity : AppCompatActivity() {
    
    companion object {
        private const val REQUEST_PERMISSIONS = 100
    }
    
    private lateinit var prefManager: PreferenceManager
    
    // Views
    private lateinit var editIp: EditText
    private lateinit var btnToggle: Button
    private lateinit var txtStatus: TextView
    private lateinit var statusIndicator: View
    private lateinit var txtInfo: TextView
    
    // Service binding
    private var audioService: AudioService? = null
    private var isBound = false
    
    private val serviceConnection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName, service: IBinder) {
            val binder = service as AudioService.LocalBinder
            audioService = binder.getService()
            isBound = true
            
            // Registrar callbacks
            audioService?.onStatusChanged = { status ->
                runOnUiThread { updateStatus(status) }
            }
            audioService?.onConnectionChanged = { connected ->
                runOnUiThread { updateConnectionUI(connected) }
            }
            
            // Atualizar UI com estado atual
            updateUIState()
        }
        
        override fun onServiceDisconnected(name: ComponentName) {
            audioService = null
            isBound = false
        }
    }
    
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(createLayout())
        
        prefManager = PreferenceManager(this)
        
        // Carregar IP salvo
        editIp.setText(prefManager.serverIp)
        
        // Botão ON/OFF
        btnToggle.setOnClickListener {
            if (audioService?.isRunning() == true) {
                stopService()
            } else {
                requestPermissionsAndStart()
            }
        }
        
        // Bind ao service se já estiver rodando
        bindAudioService()
    }
    
    /**
     * Cria o layout programaticamente (dark mode)
     */
    private fun createLayout(): View {
        val mainLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xFF121212.toInt())
            setPadding(48, 80, 48, 48)
        }
        
        // Título
        TextView(this).apply {
            text = "🎙️ AndroidMic"
            textSize = 28f
            setTextColor(0xFFE0E0E0.toInt())
            textAlignment = View.TEXT_ALIGNMENT_CENTER
            setPadding(0, 0, 0, 8)
            mainLayout.addView(this)
        }
        
        // Subtítulo
        TextView(this).apply {
            text = "Wi-Fi Auto-Connect"
            textSize = 14f
            setTextColor(0xFF888888.toInt())
            textAlignment = View.TEXT_ALIGNMENT_CENTER
            setPadding(0, 0, 0, 48)
            mainLayout.addView(this)
        }
        
        // Status indicator (círculo)
        statusIndicator = View(this).apply {
            val size = 24
            layoutParams = LinearLayout.LayoutParams(size, size).apply {
                gravity = android.view.Gravity.CENTER_HORIZONTAL
                bottomMargin = 16
            }
            background = ContextCompat.getDrawable(context, android.R.drawable.presence_offline)
            mainLayout.addView(this)
        }
        
        // Status text
        txtStatus = TextView(this).apply {
            text = "Desligado"
            textSize = 18f
            setTextColor(0xFFFF5252.toInt())
            textAlignment = View.TEXT_ALIGNMENT_CENTER
            setPadding(0, 0, 0, 48)
            mainLayout.addView(this)
        }
        
        // Label IP
        TextView(this).apply {
            text = "IP do Servidor"
            textSize = 14f
            setTextColor(0xFFBBBBBB.toInt())
            setPadding(0, 0, 0, 8)
            mainLayout.addView(this)
        }
        
        // Campo de IP
        editIp = EditText(this).apply {
            hint = "192.168.1.100"
            textSize = 20f
            setTextColor(0xFFFFFFFF.toInt())
            setHintTextColor(0xFF555555.toInt())
            setBackgroundColor(0xFF1E1E1E.toInt())
            setPadding(24, 20, 24, 20)
            inputType = android.text.InputType.TYPE_CLASS_TEXT
            isSingleLine = true
            mainLayout.addView(this)
        }
        
        // Espaçador
        View(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 32
            )
            mainLayout.addView(this)
        }
        
        // Botão ON/OFF
        btnToggle = Button(this).apply {
            text = "▶  INICIAR"
            textSize = 18f
            setTextColor(0xFFFFFFFF.toInt())
            setBackgroundColor(0xFF4CAF50.toInt())
            setPadding(0, 24, 0, 24)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = 16
            }
            mainLayout.addView(this)
        }
        
        // Informações
        txtInfo = TextView(this).apply {
            text = "\n📋 Configurações:\n• Sample Rate: 48000 Hz\n• Bit Depth: 16 bits\n• Canal: Mono\n• Protocolo: TCP\n• Porta: 50005\n\n💡 Configure o IP e toque INICIAR.\nO app reconecta automaticamente."
            textSize = 12f
            setTextColor(0xFF666666.toInt())
            setPadding(0, 32, 0, 0)
            mainLayout.addView(this)
        }
        
        return mainLayout
    }
    
    /**
     * Solicita permissões e inicia o serviço
     */
    private fun requestPermissionsAndStart() {
        val permissions = mutableListOf(
            Manifest.permission.RECORD_AUDIO
        )
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissions.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        
        val needed = permissions.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        
        if (needed.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toTypedArray(), REQUEST_PERMISSIONS)
        } else {
            startService()
        }
    }
    
    override fun onRequestPermissionsResult(
        requestCode: Int, permissions: Array<out String>, grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        
        if (requestCode == REQUEST_PERMISSIONS) {
            val audioGranted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
            if (audioGranted) {
                startService()
            } else {
                updateStatus("❌ Permissão negada")
            }
        }
    }
    
    /**
     * Inicia o serviço de áudio
     */
    private fun startService() {
        val ip = editIp.text.toString().trim()
        if (ip.isEmpty()) {
            updateStatus("⚠️ Digite o IP")
            return
        }
        
        prefManager.serverIp = ip
        
        val intent = Intent(this, AudioService::class.java).apply {
            action = AudioService.ACTION_START
            putExtra(AudioService.EXTRA_IP, ip)
            putExtra(AudioService.EXTRA_PORT, prefManager.serverPort)
        }
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(intent)
        } else {
            startService(intent)
        }
        
        // Bind para receber callbacks
        bindAudioService()
        
        // Atualizar UI
        btnToggle.text = "⏹  PARAR"
        btnToggle.setBackgroundColor(0xFFFF5252.toInt())
        editIp.isEnabled = false
    }
    
    /**
     * Para o serviço de áudio
     */
    private fun stopService() {
        audioService?.stopMicService()
        
        btnToggle.text = "▶  INICIAR"
        btnToggle.setBackgroundColor(0xFF4CAF50.toInt())
        editIp.isEnabled = true
        updateStatus("Desligado")
    }
    
    /**
     * Bind ao serviço
     */
    private fun bindAudioService() {
        val intent = Intent(this, AudioService::class.java)
        bindService(intent, serviceConnection, Context.BIND_AUTO_CREATE)
    }
    
    /**
     * Atualiza o texto de status
     */
    private fun updateStatus(status: String) {
        txtStatus.text = status
        
        when {
            status.contains("Conectado") && !status.contains("Des") -> {
                txtStatus.setTextColor(0xFF4CAF50.toInt())
            }
            status.contains("Reconectando") || status.contains("Conectando") -> {
                txtStatus.setTextColor(0xFFFF9800.toInt())
            }
            else -> {
                txtStatus.setTextColor(0xFFFF5252.toInt())
            }
        }
    }
    
    /**
     * Atualiza UI baseado no estado de conexão
     */
    private fun updateConnectionUI(connected: Boolean) {
        if (connected) {
            statusIndicator.background = ContextCompat.getDrawable(this, android.R.drawable.presence_online)
        } else {
            statusIndicator.background = ContextCompat.getDrawable(this, android.R.drawable.presence_busy)
        }
    }
    
    /**
     * Atualiza UI com estado atual do serviço
     */
    private fun updateUIState() {
        if (audioService?.isRunning() == true) {
            btnToggle.text = "⏹  PARAR"
            btnToggle.setBackgroundColor(0xFFFF5252.toInt())
            editIp.isEnabled = false
            
            if (audioService?.isConnected() == true) {
                updateStatus("Conectado")
                updateConnectionUI(true)
            } else {
                updateStatus("Reconectando...")
                updateConnectionUI(false)
            }
        }
    }
    
    override fun onDestroy() {
        super.onDestroy()
        if (isBound) {
            try {
                unbindService(serviceConnection)
            } catch (e: Exception) {}
            isBound = false
        }
    }
}
