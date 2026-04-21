/**
 * AndroidMic Server - Audio Player v2
 * 
 * Pipeline robusto: recebe PCM → buffer → ffplay → VB-Cable
 * 
 * Correções v2:
 * - ffplay inicia sob demanda no primeiro writeAudio()
 * - Sem gap de 500ms entre reset e start
 * - Logging detalhado para diagnóstico
 * - Salva amostra de áudio para debug
 * - Monitora se ffplay está vivo
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const config = require('./config');

class AudioPlayer {
  constructor() {
    this.ffplayProcess = null;
    this.isPlaying = false;
    this.ffplayAvailable = false;
    this.writtenToFfplay = 0;
    this.writeErrors = 0;
    this.debugSampleFile = null;
    this.debugSampleBytes = 0;
    this.maxDebugBytes = 48000 * 2 * 5; // 5 segundos de áudio para debug
    this.stats = {
      bytesPlayed: 0,
      chunksPlayed: 0,
      chunksDropped: 0,
      startTime: Date.now(),
    };
  }

  /**
   * Inicializa - verifica ffplay
   */
  async init() {
    this.ffplayAvailable = await this.checkFfplay();
    
    if (!this.ffplayAvailable) {
      console.log('\n╔══════════════════════════════════════════════════════╗');
      console.log('║  ⚠️  ffplay NÃO ENCONTRADO                         ║');
      console.log('║  > winget install ffmpeg                             ║');
      console.log('╚══════════════════════════════════════════════════════╝\n');
      return false;
    }

    await this.checkDefaultDevice();
    
    console.log(`\n🎵 Audio Player v2 configurado:`);
    console.log(`   Sample Rate: ${config.audio.sampleRate} Hz`);
    console.log(`   Bit Depth:   ${config.audio.bitDepth} bits`);
    console.log(`   Canais:      ${config.audio.channels} (mono)`);
    console.log(`   ⏸️  ffplay inicia quando cliente conectar\n`);
    
    return true;
  }

  checkFfplay() {
    return new Promise((resolve) => {
      const proc = spawn('ffplay', ['-version'], { stdio: 'pipe' });
      proc.on('error', () => resolve(false));
      proc.on('close', (code) => resolve(code === 0));
    });
  }

  async checkDefaultDevice() {
    return new Promise((resolve) => {
      const ps = spawn('powershell', [
        '-NoProfile', '-Command',
        `Get-CimInstance Win32_SoundDevice | Where-Object { $_.Status -eq 'OK' } | ForEach-Object {
          $name = $_.Name
          if ($name -match 'cable|vb-|virtual') { Write-Output "VB:$name" }
          else { Write-Output "DEV:$name" }
        }`
      ], { stdio: ['pipe', 'pipe', 'pipe'] });
      let output = '';
      ps.stdout.on('data', (d) => { output += d.toString(); });
      ps.on('close', () => {
        console.log('\n╔══════════════════════════════════════════╗');
        console.log('║     🔊 DISPOSITIVOS DE ÁUDIO            ║');
        console.log('╠══════════════════════════════════════════╣');
        let hasVB = false;
        output.trim().split('\n').filter(l => l.trim()).forEach(line => {
          const t = line.trim();
          if (t.startsWith('VB:')) {
            console.log(`║  🟢 ${t.slice(3).substring(0,35).padEnd(35)}║`);
            if (t.toLowerCase().includes('vb-audio')) hasVB = true;
          } else if (t.startsWith('DEV:')) {
            console.log(`║  ⚪ ${t.slice(4).substring(0,35).padEnd(35)}║`);
          }
        });
        console.log('╚══════════════════════════════════════════╝');
        resolve(hasVB);
      });
      ps.on('error', () => resolve(false));
    });
  }

  /**
   * Inicia ffplay - chamado automaticamente no primeiro writeAudio
   */
  start() {
    if (this.isPlaying || !this.ffplayAvailable) return false;
    
    console.log('🔧 Iniciando ffplay...');
    
    try {
      const env = Object.assign({}, process.env);
      const targetDevice = config.vbcable.deviceName || 'CABLE Input (VB-Audio Virtual Cable)';
      env.SDL_AUDIO_DEVICE_NAME = targetDevice;
      
      console.log(`🔌 Roteando áudio para: ${targetDevice}`);

      this.ffplayProcess = spawn('ffplay', [
        '-nodisp',
        '-loglevel', 'warning',     // Mostrar warnings para diagnóstico
        '-fflags', 'nobuffer',
        '-flags', 'low_delay',
        '-framedrop',
        '-avioflags', 'direct',
        '-sync', 'ext',
        '-probesize', '32',
        '-analyzeduration', '0',
        '-f', 's16le',
        '-ar', String(config.audio.sampleRate),
        '-ch_layout', config.audio.channels === 2 ? 'stereo' : 'mono',
        '-i', 'pipe:0',
      ], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: env,
      });

      // Log de erros do ffplay (importante para debug)
      this.ffplayProcess.stderr.on('data', (data) => {
        const msg = data.toString().trim();
        if (msg) console.log(`   [ffplay] ${msg}`);
      });

      this.ffplayProcess.on('error', (err) => {
        console.error(`❌ ffplay error: ${err.message}`);
        this.isPlaying = false;
      });

      this.ffplayProcess.on('close', (code) => {
        console.log(`⚠️  ffplay encerrou (code: ${code}) - written: ${this.writtenToFfplay} bytes, errors: ${this.writeErrors}`);
        this.isPlaying = false;
        this.ffplayProcess = null;
      });

      this.ffplayProcess.stdin.on('error', (err) => {
        if (err.code !== 'EPIPE') {
          console.error(`❌ ffplay stdin error: ${err.message}`);
        }
        this.writeErrors++;
      });

      this.isPlaying = true;
      this.writtenToFfplay = 0;
      this.writeErrors = 0;
      this.stats.startTime = Date.now();
      this.stats.bytesPlayed = 0;
      this.stats.chunksPlayed = 0;
      this.stats.chunksDropped = 0;
      
      console.log('▶️  ffplay iniciado e aguardando dados');
      return true;
    } catch (err) {
      console.error('❌ Falha ao iniciar ffplay:', err.message);
      return false;
    }
  }

  /**
   * Escreve dados de áudio - inicia ffplay automaticamente se necessário
   */
  writeAudio(buffer) {
    // Auto-start ffplay no primeiro chunk
    if (!this.isPlaying) {
      if (!this.start()) {
        this.stats.chunksDropped++;
        return false;
      }
    }

    if (!this.ffplayProcess?.stdin?.writable) {
      this.stats.chunksDropped++;
      // Log periódico de drops
      if (this.stats.chunksDropped % 100 === 1) {
        console.log(`⚠️  Chunks dropped: ${this.stats.chunksDropped} (ffplay stdin não writable)`);
      }
      return false;
    }

    try {
      const ok = this.ffplayProcess.stdin.write(buffer);
      this.writtenToFfplay += buffer.length;
      this.stats.bytesPlayed += buffer.length;
      this.stats.chunksPlayed++;
      
      // (Log de progresso a cada 500 chunks removido para evitar spam no terminal)

      // Salvar amostra para debug (primeiros 5 segundos)
      this.saveDebugSample(buffer);

      if (!ok) {
        // Backpressure - ffplay está lento
        this.ffplayProcess.stdin.once('drain', () => {});
      }
      return true;
    } catch (err) {
      this.writeErrors++;
      this.stats.chunksDropped++;
      return false;
    }
  }

  /**
   * Salva amostra de áudio para debug (arquivo .raw que pode ser aberto no Audacity)
   */
  saveDebugSample(buffer) {
    if (this.debugSampleBytes >= this.maxDebugBytes) return;
    
    if (!this.debugSampleFile) {
      const debugPath = path.join(__dirname, 'debug_audio_sample.raw');
      try {
        this.debugSampleFile = fs.openSync(debugPath, 'w');
        console.log(`🔍 Salvando amostra de áudio em: ${debugPath}`);
        console.log(`   (Abra no Audacity: Import > Raw Data > 48000Hz, 16-bit, Mono, Little-endian)`);
      } catch (e) {
        return;
      }
    }

    try {
      fs.writeSync(this.debugSampleFile, buffer);
      this.debugSampleBytes += buffer.length;
      
      if (this.debugSampleBytes >= this.maxDebugBytes) {
        fs.closeSync(this.debugSampleFile);
        this.debugSampleFile = null;
        console.log(`✅ Amostra de debug salva (${(this.debugSampleBytes/1024).toFixed(0)} KB)`);
      }
    } catch (e) {}
  }

  /**
   * Para ffplay
   */
  stop() {
    this.isPlaying = false;
    
    if (this.debugSampleFile) {
      try { fs.closeSync(this.debugSampleFile); } catch(e) {}
      this.debugSampleFile = null;
    }
    
    if (this.ffplayProcess) {
      try { this.ffplayProcess.stdin.end(); } catch (e) {}
      setTimeout(() => {
        try {
          if (this.ffplayProcess) {
            this.ffplayProcess.kill('SIGTERM');
            this.ffplayProcess = null;
          }
        } catch (e) {}
      }, 300);
    }
    
    console.log(`⏹️  Player parado (wrote ${this.writtenToFfplay} bytes, errors: ${this.writeErrors})`);
  }

  getStats() {
    const elapsed = (Date.now() - this.stats.startTime) / 1000;
    return {
      bytesPlayed: this.stats.bytesPlayed,
      chunksPlayed: this.stats.chunksPlayed,
      chunksDropped: this.stats.chunksDropped,
      elapsed: elapsed.toFixed(1),
      bitrate: elapsed > 0 ? ((this.stats.bytesPlayed * 8) / elapsed / 1000).toFixed(1) : '0',
      ffplayAlive: this.ffplayProcess !== null && this.isPlaying,
    };
  }

  /**
   * Reset: para e deixa o próximo writeAudio() reiniciar automaticamente
   */
  reset() {
    this.stop();
    this.debugSampleBytes = 0;
    // NÃO chamar start() aqui - será chamado automaticamente no primeiro writeAudio
  }
}

module.exports = AudioPlayer;
