package com.androidmic

import android.content.Context
import android.content.SharedPreferences

/**
 * Gerenciador de preferências do app
 * Salva e carrega configurações como IP do servidor
 */
class PreferenceManager(context: Context) {
    
    companion object {
        private const val PREFS_NAME = "androidmic_prefs"
        private const val KEY_SERVER_IP = "server_ip"
        private const val KEY_SERVER_PORT = "server_port"
        private const val KEY_AUTO_CONNECT = "auto_connect"
        private const val KEY_SERVICE_ENABLED = "service_enabled"
        
        private const val DEFAULT_IP = "192.168.1.100"
        private const val DEFAULT_PORT = 50005
    }
    
    private val prefs: SharedPreferences = 
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    
    var serverIp: String
        get() = prefs.getString(KEY_SERVER_IP, DEFAULT_IP) ?: DEFAULT_IP
        set(value) = prefs.edit().putString(KEY_SERVER_IP, value).apply()
    
    var serverPort: Int
        get() = prefs.getInt(KEY_SERVER_PORT, DEFAULT_PORT)
        set(value) = prefs.edit().putInt(KEY_SERVER_PORT, value).apply()
    
    var autoConnect: Boolean
        get() = prefs.getBoolean(KEY_AUTO_CONNECT, true)
        set(value) = prefs.edit().putBoolean(KEY_AUTO_CONNECT, value).apply()
    
    var serviceEnabled: Boolean
        get() = prefs.getBoolean(KEY_SERVICE_ENABLED, false)
        set(value) = prefs.edit().putBoolean(KEY_SERVICE_ENABLED, value).apply()
}
