package com.androidmic

import android.util.Log
import java.io.DataOutputStream
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Cliente TCP com reconexão automática infinita
 * 
 * Protocolo:
 * - Handshake: "AMIC" + sampleRate(4) + channels(2) + bitDepth(2) = 12 bytes
 * - Dados: chunks PCM raw contínuos
 */
class SocketClient {
    
    companion object {
        private const val TAG = "SocketClient"
        private const val CONNECT_TIMEOUT_MS = 5000
        private const val RECONNECT_DELAY_MS = 2000L
        private const val MAGIC = "AMIC"
    }
    
    private var socket: Socket? = null
    private var outputStream: DataOutputStream? = null
    @Volatile
    private var isConnected = false
    @Volatile
    private var shouldReconnect = true
    @Volatile
    private var isReconnecting = false
    
    // Callbacks
    var onConnectionChanged: ((Boolean) -> Unit)? = null
    var onReconnecting: (() -> Unit)? = null
    var onError: ((String) -> Unit)? = null
    
    /**
     * Conecta ao servidor com reconexão automática infinita
     * DEVE ser chamado em uma thread separada
     */
    fun connectWithReconnect(ip: String, port: Int) {
        shouldReconnect = true
        
        while (shouldReconnect) {
            if (!isConnected) {
                isReconnecting = true
                onReconnecting?.invoke()
                
                try {
                    connect(ip, port)
                } catch (e: Exception) {
                    Log.w(TAG, "Falha na conexão: ${e.message}")
                    onError?.invoke("Falha: ${e.message}")
                }
                
                if (!isConnected && shouldReconnect) {
                    Log.i(TAG, "Reconectando em ${RECONNECT_DELAY_MS}ms...")
                    try {
                        Thread.sleep(RECONNECT_DELAY_MS)
                    } catch (e: InterruptedException) {
                        break
                    }
                }
            } else {
                // Conexão ativa, verificar periodicamente
                try {
                    Thread.sleep(1000)
                } catch (e: InterruptedException) {
                    break
                }
            }
        }
    }
    
    /**
     * Tenta uma conexão única ao servidor
     */
    private fun connect(ip: String, port: Int) {
        try {
            Log.i(TAG, "Conectando a $ip:$port...")
            
            socket = Socket().apply {
                tcpNoDelay = true
                keepAlive = true
                soTimeout = 0 // Sem timeout para leitura
                connect(InetSocketAddress(ip, port), CONNECT_TIMEOUT_MS)
            }
            
            outputStream = DataOutputStream(socket!!.getOutputStream())
            
            // Iniciar thread para detectar fechamento do socket pelo servidor (EOF)
            val inputStream = socket!!.getInputStream()
            Thread({
                try {
                    val buffer = ByteArray(1)
                    while (true) {
                        val read = inputStream.read(buffer)
                        if (read == -1) {
                            Log.w(TAG, "Servidor fechou a conexão (EOF detectado)")
                            handleDisconnection()
                            break
                        }
                    }
                } catch (e: Exception) {
                    handleDisconnection()
                }
            }, "SocketReadThread").start()
            
            // Enviar handshake
            sendHandshake()
            
            isConnected = true
            isReconnecting = false
            
            Log.i(TAG, "Conectado com sucesso a $ip:$port")
            onConnectionChanged?.invoke(true)
            
        } catch (e: IOException) {
            try { socket?.close() } catch (ex: Exception) {}
            socket = null
            outputStream = null
            throw e
        }
    }
    
    /**
     * Envia o handshake com configurações de áudio
     */
    private fun sendHandshake() {
        val header = ByteBuffer.allocate(12).apply {
            order(ByteOrder.LITTLE_ENDIAN)
            put(MAGIC.toByteArray(Charsets.US_ASCII)) // 4 bytes
            putInt(AudioCapture.SAMPLE_RATE)           // 4 bytes
            putShort(AudioCapture.CHANNELS.toShort())  // 2 bytes
            putShort(AudioCapture.BIT_DEPTH.toShort()) // 2 bytes
        }
        
        outputStream?.write(header.array())
        outputStream?.flush()
        
        Log.i(TAG, "Handshake enviado: ${AudioCapture.SAMPLE_RATE}Hz, ${AudioCapture.CHANNELS}ch, ${AudioCapture.BIT_DEPTH}bit")
    }
    
    /**
     * Envia dados de áudio
     * Thread-safe
     */
    @Synchronized
    fun sendAudioData(data: ByteArray, length: Int): Boolean {
        if (!isConnected || outputStream == null) return false
        
        return try {
            outputStream?.write(data, 0, length)
            true
        } catch (e: IOException) {
            Log.w(TAG, "Erro ao enviar áudio: ${e.message}")
            handleDisconnection()
            false
        }
    }
    
    /**
     * Trata desconexão inesperada
     */
    private fun handleDisconnection() {
        val wasConnected = isConnected
        isConnected = false
        
        if (wasConnected) {
            onConnectionChanged?.invoke(false)
        }
        
        try {
            outputStream?.close()
            socket?.close()
        } catch (e: Exception) {
            // Ignorar
        }
        
        outputStream = null
        socket = null
        
        Log.i(TAG, "Desconectado do servidor")
    }
    
    /**
     * Desconecta do servidor
     */
    fun disconnect() {
        shouldReconnect = false
        isConnected = false
        isReconnecting = false
        
        try {
            outputStream?.close()
        } catch (e: Exception) {}
        
        try {
            socket?.close()
        } catch (e: Exception) {}
        
        outputStream = null
        socket = null
        
        onConnectionChanged?.invoke(false)
        Log.i(TAG, "Desconectado")
    }
    
    /**
     * Verifica se está conectado
     */
    fun isConnected(): Boolean = isConnected
    
    /**
     * Verifica se está tentando reconectar
     */
    fun isReconnecting(): Boolean = isReconnecting
}
