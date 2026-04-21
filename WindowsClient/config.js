/**
 * AndroidMic Server - Configurações
 * 
 * Configurações de áudio, rede e servidor
 */

module.exports = {
  // ═══════════════════════════════════════════
  // CONFIGURAÇÕES DE REDE
  // ═══════════════════════════════════════════
  server: {
    host: '0.0.0.0',        // Escutar em todas interfaces
    port: 50005,             // Porta TCP fixa
  },

  // ═══════════════════════════════════════════
  // CONFIGURAÇÕES DE ÁUDIO
  // ═══════════════════════════════════════════
  audio: {
    sampleRate: 48000,       // Hz
    bitDepth: 16,            // bits
    channels: 2,             // stereo
    signed: true,            // PCM signed
    float: false,            // PCM inteiro
    
    // Buffer de 20ms @ 48kHz stereo 16-bit = 3840 bytes
    bufferSize: 3840,
    
    // Tamanho do buffer de jitter (frames)
    jitterBufferSize: 3,
  },

  // ═══════════════════════════════════════════
  // PROTOCOLO
  // ═══════════════════════════════════════════
  protocol: {
    magic: 'AMIC',           // 4 bytes magic header
    headerSize: 12,          // magic(4) + sampleRate(4) + channels(2) + bitDepth(2)
    chunkSize: 3840,         // bytes por chunk de áudio
  },

  // ═══════════════════════════════════════════
  // VB-CABLE
  // ═══════════════════════════════════════════
  vbcable: {
    // Nome do dispositivo VB-Cable (auto-detectado)
    // Se vazio, tenta encontrar automaticamente
    deviceName: '',
    
    // Index do dispositivo (-1 = auto-detectar)
    deviceIndex: -1,
  },

  // ═══════════════════════════════════════════
  // LOGS
  // ═══════════════════════════════════════════
  logging: {
    verbose: process.argv.includes('--verbose'),
    showLatency: true,
    showStats: true,
    statsInterval: 5000,     // ms entre logs de estatísticas
  }
};
