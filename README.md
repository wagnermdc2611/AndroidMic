# 🎙️ AndroidMic Auto - Sistema Completo

**Transforme seu smartphone Android em um microfone sem fio permanente para PC**

> Wi-Fi Only | Zero Interação | Conexão Persistente | Auto-Start

---

## 📋 Visão Geral

Sistema inspirado no [WO Mic](https://wolicheng.com/womic/) e [AndroidMic](https://github.com/teamclouday/AndroidMic), porém com foco total em **automação**:

- ✅ **PC liga → servidor inicia sozinho**
- ✅ **Celular liga → app inicia sozinho**
- ✅ **Conectam automaticamente via Wi-Fi**
- ✅ **Desconectou → reconecta sem intervenção**
- ✅ **Microfone ativo continuamente**

## 🏗️ Arquitetura

```
📱 Android (Kotlin)          💻 Windows (Node.js)
┌──────────────────┐         ┌──────────────────┐
│  AudioRecord     │         │  TCP Server      │
│  (48kHz/16bit)   │───TCP──→│  (Port 50005)    │
│                  │  Wi-Fi  │                  │
│  Foreground Svc  │         │  Audio Output    │
│  Auto-Reconnect  │         │  (VB-Cable)      │
│  Boot Receiver   │         │  Auto-Start      │
└──────────────────┘         └──────────────────┘
                                     │
                                     ▼
                              🔊 VB-Cable
                              (Virtual Mic)
                                     │
                                     ▼
                              🎧 Discord/Zoom/OBS
```

## ⚙️ Configurações de Áudio

| Parâmetro    | Valor    |
|-------------|----------|
| Sample Rate | 48000 Hz |
| Bit Depth   | 16 bits  |
| Canais      | 1 (mono) |
| Buffer      | 20ms     |
| Protocolo   | TCP      |
| Porta       | 50005    |

---

## 📦 Instalação

### Pré-requisitos

1. **Windows:** [Node.js 18+](https://nodejs.org/) instalado
2. **Windows:** [VB-Cable](https://vb-audio.com/Cable/) instalado
3. **Android:** Android 7.0+ (API 24+)
4. **Rede:** PC e celular na mesma rede Wi-Fi

### Passo 1: Instalar VB-Cable

1. Baixe o VB-Cable: https://vb-audio.com/Cable/
2. Execute `VBCABLE_Setup_x64.exe` como administrador
3. Reinicie o PC
4. Verifique em **Configurações de Som** se aparece:
   - 🔊 Saída: "CABLE Input (VB-Audio Virtual Cable)"
   - 🎤 Entrada: "CABLE Output (VB-Audio Virtual Cable)"

### Passo 2: Configurar Servidor Windows

```bash
# Navegue até a pasta do servidor
cd WindowsClient

# Instale as dependências
npm install

# Inicie o servidor
npm start
```

O servidor vai mostrar o IP do seu PC. **Anote este IP!**

### Passo 3: Auto-Start no Windows

Execute o script para iniciar automaticamente com o Windows:

```bash
# Duplo clique em:
install-service.bat
```

Para remover o auto-start:
```bash
uninstall-service.bat
```

### Passo 4: Instalar App Android

1. Baixe o último **APK** na seção [Releases](https://github.com/wagnermdc2611/AndroidMic/releases) deste repositório.
2. Instale o APK no seu celular (pode ser necessário autorizar apps de fontes desconhecidas).
3. Abra o app, dê as permissões de gravação/microfone.
4. Digite o IP do servidor Windows que você anotou.
5. Toque em **INICIAR**.

### Passo 5: Configurar Apps (Discord, Zoom, etc.)

Nos apps que você quer usar como microfone:
1. Vá em configurações de áudio
2. Selecione **"CABLE Output (VB-Audio Virtual Cable)"** como microfone
3. Pronto!

---

## 🔒 Comportamento Automático

| Evento | Ação |
|--------|------|
| PC liga | Servidor Node.js inicia automaticamente |
| Celular liga | App inicia e conecta ao último IP salvo |
| Wi-Fi desconecta | App tenta reconectar a cada 2 segundos |
| Servidor reinicia | App reconecta automaticamente |
| App é morto pelo sistema | Foreground Service é restaurado |

---

## 🗂️ Estrutura do Projeto

```
AndroidMic/
├── Android/                     # App Android (Kotlin)
│   ├── app/src/main/
│   │   ├── java/com/androidmic/
│   │   │   ├── MainActivity.kt      # UI mínima dark mode
│   │   │   ├── AudioService.kt      # Foreground Service permanente
│   │   │   ├── AudioCapture.kt      # Captura via AudioRecord
│   │   │   ├── SocketClient.kt      # TCP + reconexão infinita
│   │   │   ├── BootReceiver.kt      # Auto-start no boot
│   │   │   └── PreferenceManager.kt # Persistência de config
│   │   ├── AndroidManifest.xml
│   │   └── res/values/
│   └── build.gradle.kts
│
├── WindowsClient/               # Servidor Windows (Node.js)
│   ├── server.js                # Servidor TCP principal
│   ├── audio-player.js          # Saída para VB-Cable
│   ├── config.js                # Configurações
│   ├── package.json
│   ├── start.bat                # Iniciar manualmente
│   ├── install-service.bat      # Instalar auto-start
│   └── uninstall-service.bat    # Remover auto-start
│
└── README.md                    # Este arquivo
```

---

## 🔧 Solução de Problemas

### "VB-Cable não encontrado"
- Reinstale o VB-Cable como administrador
- Reinicie o PC após instalação
- Verifique em config.js se o `deviceIndex` está correto

### "Não consigo ouvir áudio nos apps"
- No Discord/Zoom: selecione "CABLE Output" como microfone de entrada
- Verifique nas Configurações de Som do Windows se o CABLE Output não está mutado

### "Conexão não estabelece"
- Verifique se PC e celular estão na MESMA rede Wi-Fi
- Verifique se o IP está correto no app
- Verifique se o firewall do Windows permite a porta 50005
- Execute no PowerShell: `Test-NetConnection -ComputerName SEU_IP -Port 50005`

### "Áudio com falhas/cortes"
- Verifique a qualidade do Wi-Fi
- Tente aproximar o celular do roteador
- Em config.js, aumente o `jitterBufferSize`

---

## ⚠️ Notas Importantes

- **NÃO** usa USB ou Bluetooth (Wi-Fi only por design)
- O app precisa de permissão de **microfone** e **notificações**
- O Foreground Service com notificação é **obrigatório** no Android 8.0+
- O WakeLock mantém o celular ativo mesmo com tela desligada
- O app salva o último IP usado e reconecta automaticamente

---

## 📜 Licença

GPL-3.0 - Baseado no projeto [AndroidMic](https://github.com/teamclouday/AndroidMic)
