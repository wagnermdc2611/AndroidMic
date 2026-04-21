package com.androidmic

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log

/**
 * BroadcastReceiver para auto-start no boot
 * 
 * Recebe BOOT_COMPLETED e inicia o AudioService automaticamente
 * se o serviço estava ativo antes do desligamento
 */
class BootReceiver : BroadcastReceiver() {
    
    companion object {
        private const val TAG = "BootReceiver"
    }
    
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == "android.intent.action.QUICKBOOT_POWERON") {
            
            Log.i(TAG, "Boot completado - verificando auto-start")
            
            val prefManager = PreferenceManager(context)
            
            // Só inicia se o serviço estava ativo antes do desligamento
            if (prefManager.serviceEnabled) {
                Log.i(TAG, "Auto-start: iniciando serviço com IP ${prefManager.serverIp}:${prefManager.serverPort}")
                
                val serviceIntent = Intent(context, AudioService::class.java).apply {
                    action = AudioService.ACTION_START
                    putExtra(AudioService.EXTRA_IP, prefManager.serverIp)
                    putExtra(AudioService.EXTRA_PORT, prefManager.serverPort)
                }
                
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(serviceIntent)
                } else {
                    context.startService(serviceIntent)
                }
            } else {
                Log.i(TAG, "Serviço não estava ativo, ignorando auto-start")
            }
        }
    }
}
