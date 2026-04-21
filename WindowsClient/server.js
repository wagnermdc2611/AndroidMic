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
const TRAY_ICON = "AAABAAEAEBAAAAEAIABoBAAAFgAAACgAAAAQAAAAIAAAAAEAIAAAAAAAAAQAABMLAAATCwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//8AAP//AAD//wAA//////////////////////////////////////////////////////////////////////////////////////8=";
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
