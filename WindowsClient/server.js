/**
 * ╔══════════════════════════════════════════════════════╗
 * ║         🎙️ AndroidMic Server v1.0                   ║
 * ║         Wi-Fi Only | Auto-Reconnect                 ║
 * ║         Servidor TCP para receber áudio Android      ║
 * ╚══════════════════════════════════════════════════════╝
 * 
 * Recebe stream de áudio PCM do app Android via TCP
 * e redireciona para VB-Cable (dispositivo virtual)
 */

const net = require('net');
const os = require('os');
const config = require('./config');
const AudioPlayer = require('./audio-player');

// Ícone visível (quadrado colorido) para a bandeja do sistema
const TRAY_ICON = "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";
let systray = null;

// ═══════════════════════════════════════════
// ESTADO DO SERVIDOR
// ═══════════════════════════════════════════
let audioPlayer = null;
let currentClient = null;
let handshakeComplete = false;
let receivedBytes = 0;
let headerBuffer = Buffer.alloc(0);
let connectionCount = 0;
let dataEventCount = 0;

// ═══════════════════════════════════════════
// FUNÇÕES UTILITÁRIAS
// ═══════════════════════════════════════════
function timestamp() {
  return new Date().toLocaleTimeString('pt-BR', { hour12: false });
}

function log(msg) {
  console.log(`[${timestamp()}] ${msg}`);
}

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// ═══════════════════════════════════════════
// PROCESSAMENTO DO HANDSHAKE
// ═══════════════════════════════════════════
function processHandshake(data) {
  headerBuffer = Buffer.concat([headerBuffer, data]);
  
  if (headerBuffer.length < config.protocol.headerSize) {
    return null; // Precisa mais dados
  }

  // Verificar magic bytes
  const magic = headerBuffer.slice(0, 4).toString('ascii');
  if (magic !== config.protocol.magic) {
    log(`⚠️  Magic bytes inválidos: "${magic}" (esperado: "${config.protocol.magic}")`);
    // Tentar tratar como áudio raw (compatibilidade)
    handshakeComplete = true;
    return headerBuffer;
  }

  // Ler configurações do cliente
  const sampleRate = headerBuffer.readUInt32LE(4);
  const channels = headerBuffer.readUInt16LE(8);
  const bitDepth = headerBuffer.readUInt16LE(10);

  log(`📋 Handshake recebido:`);
  log(`   Sample Rate: ${sampleRate} Hz`);
  log(`   Canais:      ${channels}`);
  log(`   Bit Depth:   ${bitDepth} bits`);

  handshakeComplete = true;
  
  // Retornar dados restantes após o header
  if (headerBuffer.length > config.protocol.headerSize) {
    return headerBuffer.slice(config.protocol.headerSize);
  }
  return null;
}

// ═══════════════════════════════════════════
// HANDLER DE CONEXÃO
// ═══════════════════════════════════════════
function handleConnection(socket) {
  connectionCount++;
  dataEventCount = 0;
  
  // Fechar conexão anterior se existir
  if (currentClient) {
    log('🔄 Desconectando cliente anterior...');
    try {
      currentClient.destroy();
    } catch (e) {}
  }

  currentClient = socket;
  handshakeComplete = false;
  headerBuffer = Buffer.alloc(0);
  receivedBytes = 0;

  const clientAddr = `${socket.remoteAddress}:${socket.remotePort}`;
  log(`\n╔══════════════════════════════════════════╗`);
  log(`║  🟢 NOVA CONEXÃO #${connectionCount}`);
  log(`║  📱 Cliente: ${clientAddr}`);
  log(`╚══════════════════════════════════════════╝\n`);

  // Configurar socket para baixa latência
  socket.setNoDelay(true);
  socket.setKeepAlive(true, 5000);

  // Resetar player - ffplay será iniciado automaticamente no primeiro writeAudio
  if (audioPlayer) {
    audioPlayer.reset();
  }

  // ─── Receber dados ───
  socket.on('data', (data) => {
    receivedBytes += data.length;
    dataEventCount++;

    // (Logs de debug por chunk removidos para manter o console limpo)

    if (!handshakeComplete) {
      const remainingData = processHandshake(data);
      if (remainingData && audioPlayer) {
        log(`   → Enviando ${remainingData.length} bytes pós-handshake para ffplay`);
        audioPlayer.writeAudio(remainingData);
      }
      return;
    }

    // Enviar áudio para VB-Cable via ffplay
    if (audioPlayer) {
      const ok = audioPlayer.writeAudio(data);
      // Log de primeira escrita bem-sucedida
      if (ok && dataEventCount === 2) {
        log('✅ Primeiro chunk de áudio enviado para ffplay com sucesso!');
      }
    }
  });

  // ─── Desconexão ───
  socket.on('close', () => {
    log(`\n🔴 Cliente desconectado: ${clientAddr}`);
    log(`   Dados recebidos: ${formatBytes(receivedBytes)}`);
    log(`   Eventos data: ${dataEventCount}`);
    if (audioPlayer) {
      const stats = audioPlayer.getStats();
      log(`   Chunks → ffplay: ${stats.chunksPlayed}`);
      log(`   Chunks dropped:  ${stats.chunksDropped}`);
      log(`   ffplay vivo:     ${stats.ffplayAlive}`);
      log(`   Bitrate:         ${stats.bitrate} kbps`);
    }
    log('   ⏳ Aguardando nova conexão...\n');
    currentClient = null;
    handshakeComplete = false;
  });

  // ─── Erros ───
  socket.on('error', (err) => {
    if (err.code === 'ECONNRESET') {
      log('⚡ Conexão resetada pelo cliente');
    } else {
      log(`❌ Erro no socket: ${err.message}`);
    }
  });

  socket.on('timeout', () => {
    log('⏰ Timeout na conexão');
  });
}

// ═══════════════════════════════════════════
// ESTATÍSTICAS PERIÓDICAS
// ═══════════════════════════════════════════
function startStatsLogger() {
  setInterval(() => {
    // Apenas mostra estatísticas se verbose for ativado
    if (currentClient && audioPlayer && config.logging.verbose) {
      const stats = audioPlayer.getStats();
      log(`📊 Stats: ${stats.bitrate} kbps | ${stats.chunksPlayed} chunks | drops: ${stats.chunksDropped} | ffplay: ${stats.ffplayAlive ? '✅' : '❌'} | ${stats.elapsed}s`);
    }
  }, config.logging.statsInterval);
}

// ═══════════════════════════════════════════
// INICIALIZAÇÃO DO SERVIDOR
// ═══════════════════════════════════════════
async function startServer() {
  console.log('\n');
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║                                                      ║');
  console.log('║    🎙️  AndroidMic Server v1.0                        ║');
  console.log('║    Wi-Fi Only | Auto-Reconnect | VB-Cable            ║');
  console.log('║                                                      ║');
  console.log('╚══════════════════════════════════════════════════════╝\n');

  // Inicializar player de áudio (só verifica, NÃO inicia ffplay)
  audioPlayer = new AudioPlayer();
  const audioOk = await audioPlayer.init();
  
  if (!audioOk) {
    console.log('\n⚠️  Servidor iniciando SEM saída de áudio');
    console.log('   Instale ffmpeg (ffplay): https://ffmpeg.org/download.html\n');
  }

  // Criar servidor TCP
  const server = net.createServer(handleConnection);

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      log(`❌ Porta ${config.server.port} já em uso!`);
      log('   Feche o outro servidor ou altere a porta em config.js');
      process.exit(1);
    }
    log(`❌ Erro no servidor: ${err.message}`);
  });

  server.listen(config.server.port, config.server.host, () => {
    const localIP = getLocalIP();
    console.log('╔══════════════════════════════════════════╗');
    console.log('║  ✅ SERVIDOR PRONTO                     ║');
    console.log(`║  🌐 IP:   ${localIP.padEnd(29)}║`);
    console.log(`║  🔌 Porta: ${String(config.server.port).padEnd(28)}║`);
    console.log('║                                          ║');
    console.log('║  📱 Configure este IP no app Android     ║');
    console.log('╚══════════════════════════════════════════╝\n');
    log('⏳ Aguardando conexão do Android...\n');

    try {
      const SysTray = require('systray2').default;
      systray = new SysTray({
        menu: {
          icon: TRAY_ICON,
          title: 'AndroidMic',
          tooltip: 'AndroidMic Server (' + localIP + ')',
          items: [{
            title: '⏹ Encerrar AndroidMic',
            tooltip: 'Fecha o servidor completamente',
            checked: false,
            enabled: true
          }]
        },
        debug: false,
        copyDir: true
      });

      systray.onClick(action => {
        if (action.seq_id === 0) {
          log('\n🛑 Encerrando servidor via Bandeja...');
          if (currentClient) currentClient.destroy();
          if (audioPlayer) audioPlayer.stop();
          server.close();
          systray.kill(false);
          process.exit(0);
        }
      });
      log('📌 Ícone adicionado na bandeja do sistema (System Tray).');
    } catch (e) {
      log('⚠️ Não foi possível iniciar o ícone da bandeja.');
    }
  });

  // Iniciar logger de estatísticas
  startStatsLogger();

  // ─── Graceful shutdown ───
  process.on('SIGINT', () => {
    log('\n🛑 Encerrando servidor...');
    if (currentClient) currentClient.destroy();
    if (audioPlayer) audioPlayer.stop();
    if (systray) systray.kill(false);
    server.close();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    if (currentClient) currentClient.destroy();
    if (audioPlayer) audioPlayer.stop();
    if (systray) systray.kill(false);
    server.close();
    process.exit(0);
  });
}

// ═══════════════════════════════════════════
// INICIAR
// ═══════════════════════════════════════════
startServer();
