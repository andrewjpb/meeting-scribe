#!/usr/bin/env python3
# Serviço local do WhatsApp do LAP Reuniões (contrato 24, CA1). Cliente NÃO OFICIAL (neonize/whatsmeow): o
# WhatsApp pode suspender ou bloquear o número. Escuta só em 127.0.0.1, numa porta livre, e toda rota exige
# `Authorization: Bearer <token>`, com o token lido de um arquivo 0600 criado pelo app. A sessão e as mensagens
# ficam em `--data-dir` (no `userData` do app), nunca no repositório. O serviço não manda nada sozinho: a única
# rota que envia é `POST /chats/:id/send`, e o app só a chama depois do clique da pessoa.
#
# Contrato 37: `GET /chats/:id/messages/:msg/media` baixa a imagem, o vídeo ou o áudio de uma mensagem, só quando o
# app pede (no clique da pessoa), e responde os bytes (não JSON). Guarda em `<data-dir>/media/` por 7 dias. Contrato 148:
# também o documento (com o mime que a mensagem declara) e a figurinha (sempre `image/webp`), com as mesmas regras.
#
# Contrato 39: `POST /chats/:id/send-media` envia uma imagem ou um vídeo (os bytes no corpo; o tipo em `X-Media-Mime`, o
# nome em `X-Media-Name` e a legenda em `X-Caption`, os dois com `encodeURIComponent`). Como o texto, só depois do clique
# da pessoa no app. O tipo declarado tem de bater com os primeiros bytes; imagem até 16 MB, vídeo até 64 MB.
#
# Contrato 34: `POST /chats/:id/send` aceita `replyToId` (a resposta sai citando a mensagem; id que não está guardado sai sem
# citação). `POST /chats/:id/messages/:msg/react {emoji}` reage com um dos 6 emojis fixos (vazio tira a sua reação), também só
# depois do clique da pessoa. `POST /chats/:id/presence {state}` manda "digitando…" (`composing`) ou "parou" (`paused`): não é
# mensagem, e o app só chama com o interruptor "Mostrar quando estou digitando" ligado. Em `/events`, `reactions` (as
# reações juntas de uma mensagem) e `presence` (alguém digitando numa conversa; quem expira o aviso é o app).
#
# Contrato 203: `POST /chats/:id/read {messageIds}` marca como lidas (o recibo de leitura) de 1 a 20 mensagens recebidas e
# guardadas na conversa. Não é mensagem e não envia texto; recusa grupo (`@g.us`) antes de qualquer conferência, e o app só
# chama pelo atendimento do Assistente em "Responder sozinho".
#
# Contrato 253: `reason: "outdated"` em `/health`, em `/pair` e no evento `state` quando o WhatsApp recusou a versão deste
# cliente; sem motivo, o campo não aparece. Com ele, o `/pair` não recria o cliente nem pede código por número (502).
#
# Ao subir, escreve uma linha JSON no stdout: {"event": "ready", "port": N, "version": "..."}. Logs vão para o
# stderr e nunca levam texto de mensagem.
import argparse
import hashlib
import hmac
import json
import os
import queue
import re
import shutil
import signal
import stat
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

# O app roda com `python -I` (sem a pasta atual nem variáveis do Python no caminho): os módulos do serviço vêm
# só da pasta deste arquivo.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from bridge_store import REACTION_ME, MediaGone, MissingFfmpeg, Store, now_ms, public_message  # noqa: E402

VERSION = '0.1.0'
HOST = '127.0.0.1'
STATES = ('pairing', 'connected', 'disconnected', 'banned')
# Contrato 253: por que o WhatsApp recusou o cliente (só a versão desatualizada, por enquanto).
REFUSED_REASONS = ('outdated',)
# Contrato 253: ao sair, quanto se espera o `stop` do cliente e em quanto tempo o processo termina de qualquer jeito (o app
# manda SIGKILL 3 s depois do SIGTERM, e o `disconnect` do neonize pode travar).
STOP_WAIT_S = 2
EXIT_DEADLINE_S = 2.5
SEND_TEXT_MAX = 4096
BODY_MAX = 64 * 1024
SSE_PING_S = 15
# Contrato 32: 512 KB de imagem em base64, com o cabeçalho do data URL.
PHOTO_URL_MAX = 700_000
CHAT_ID = re.compile(r'^[\w.+:-]{1,120}@[\w.-]{1,60}$')
MESSAGE_ID = re.compile(r'^[A-Za-z0-9_.:+-]{1,200}$')
PHONE = re.compile(r'^\d{8,15}$')
# Contrato 203: quantas mensagens um pedido de leitura marca, no máximo.
READ_IDS_MAX = 20
# Contrato 179: o whatsmeow desiste do QR depois de uns minutos e fecha a conexão sem avisar. O "Conectar" (`/pair`) recria
# o cliente quando o QR sumiu ou venceu (o primeiro código de cada cliente vale 60 s, os seguintes 20 s; a folga cobre a
# consulta da tela a cada 3 s), no máximo uma vez a cada 30 s, e espera até 8 s o cliente novo dizer o QR (o socket aberto)
# ou conectar: a resposta já leva o QR novo, e o pareamento por número só pede o código depois disso (o app desiste do
# pedido em 15 s). Depois de o celular ler o QR, nada é recriado por 90 s (até conectar ou dar erro no pareamento).
QR_FIRST_MAX_AGE_S = 65
QR_NEXT_MAX_AGE_S = 25
RESTART_MIN_GAP_S = 30
RESTART_WAIT_S = 8
SCAN_HOLD_S = 90
# Contrato 37: a mídia baixada no clique, até 64 MB, guardada por 7 dias em `media/`.
MEDIA_MAX = 64 * 1024 * 1024
MEDIA_TTL_S = 7 * 24 * 3600
MEDIA_DIR = 'media'
# `fullmatch`: o `$` aceitaria um `\n` no fim, e o mime vai para o cabeçalho da resposta.
MEDIA_MIME = re.compile(r'(audio|image|video)/[\w.+-]{1,60}(; ?[\w.+-]{1,40}=[\w.+"-]{1,40}){0,3}', re.ASCII)
MEDIA_DEFAULT_MIME = {'image': 'image/jpeg', 'video': 'video/mp4', 'audio': 'audio/ogg', 'document': 'application/octet-stream', 'sticker': 'image/webp'}
# Contrato 148: o documento pode ser de qualquer tipo de arquivo (PDF, planilha, texto, imagem mandada como arquivo); o
# subtipo vai até 100 caracteres (os do Office passam de 60). Mesmo `fullmatch`: nada de quebra de linha no cabeçalho.
DOCUMENT_MIME = re.compile(r'(application|audio|font|image|model|text|video)/[\w.+-]{1,100}(; ?[\w.+-]{1,40}=[\w.+"-]{1,40}){0,3}', re.ASCII)
# Contrato 39: o que dá para enviar, e o limite de cada tipo.
SEND_MIMES = ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime')
SEND_IMAGE_MAX = 16 * 1024 * 1024
SEND_VIDEO_MAX = 64 * 1024 * 1024
SEND_NAME_MAX = 200
# Marcas (`ftyp`) de MP4 de vídeo; HEIF, AVIF e áudio M4A ficam de fora. MOV só com `ftyp qt  ` (o QuickTime antigo, sem
# `ftyp`, não: pelo nome do átomo passaria um SVG ou HTML com "free" nos bytes 4 a 8).
# Contrato 34: os únicos emojis que o app envia como reação (vazio tira a sua) e os estados de "digitando".
REACTION_EMOJIS = ('\U0001f44d', '\u2764\ufe0f', '\U0001f602', '\U0001f62e', '\U0001f622', '\U0001f64f')
PRESENCE_STATES = ('composing', 'paused')
MP4_BRANDS = re.compile(rb'isom|iso[2-9]|mp4[12]|mp71|avc1|M4V[ HP]|mmp4|dash|MSNV|NDS[CHMPS]|NDX[CHMPS]|f4v |3gp[4-6]|3g2[abc]|XAVC')


def sniff_media(data):
    """Contrato 39: o tipo pelos primeiros bytes (JPEG, PNG, WebP, GIF, MP4, MOV); `None` para qualquer outra coisa."""
    if data[:3] == b'\xff\xd8\xff':
        return 'image/jpeg'
    if data[:8] == b'\x89PNG\r\n\x1a\n':
        return 'image/png'
    if data[:4] == b'RIFF' and data[8:12] == b'WEBP':
        return 'image/webp'
    if data[:6] in (b'GIF87a', b'GIF89a'):
        return 'image/gif'
    if data[4:8] == b'ftyp':
        brand = data[8:12]
        if brand == b'qt  ':
            return 'video/quicktime'
        return 'video/mp4' if len(brand) == 4 and MP4_BRANDS.fullmatch(brand) else None
    return None


def media_mime(kind, mime):
    """O `Content-Type` da mídia baixada: o mime guardado, se for seguro e do tipo da mensagem; senão o padrão do tipo.
    Contrato 148: o documento aceita qualquer tipo de arquivo; a figurinha é sempre `image/webp`."""
    if kind == 'sticker':
        return MEDIA_DEFAULT_MIME['sticker']
    if not isinstance(mime, str):
        return MEDIA_DEFAULT_MIME[kind]
    if kind == 'document':
        return mime if DOCUMENT_MIME.fullmatch(mime) else MEDIA_DEFAULT_MIME[kind]
    return mime if MEDIA_MIME.fullmatch(mime) and mime.startswith(f'{kind}/') else MEDIA_DEFAULT_MIME[kind]


def log(message):
    print(f'[whatsapp-bridge] {message}', file=sys.stderr, flush=True)


class Bridge:
    """Estado do serviço: conexão, conta, QR, banco e os ouvintes de `/events`."""

    def __init__(self, data_dir, backend):
        self.data_dir = data_dir
        self.backend = backend
        self.store = Store(os.path.join(data_dir, 'messages.db'))
        self.state = 'disconnected'
        self.me = None
        self.qr = None
        # Contrato 253: o motivo da recusa (`REFUSED_REASONS`) ou `None`.
        self.reason = None
        self.lock = threading.Lock()
        self.listeners = []
        # Contrato 37: um download por mensagem de cada vez (o segundo pedido espera e lê do disco). A geração sobe no
        # "Sair da conta": um download que termina depois não grava os bytes da conta que saiu.
        self.media_locks = {}
        self.media_save_lock = threading.Lock()
        self.media_generation = 0
        self.clock = time.time
        # Contrato 179: quando o QR saiu e quando o cliente foi recriado, no relógio monotônico (os testes trocam).
        self.monotonic = time.monotonic
        self.qr_at = None
        self.qr_count = 0
        # Os códigos do cliente atual (o primeiro vale mais tempo) e quando o celular leu o QR.
        self.client_qrs = 0
        self.scanned_at = None
        self.last_restart_at = None
        self.qr_ready = threading.Condition(self.lock)

    # Chamados pelo cliente do WhatsApp (neonize ou o falso).
    def on_state(self, state, me=None):
        if state not in STATES:
            return
        with self.lock:
            self.state = state
            if me is not None:
                self.me = me
            if state != 'pairing':
                self.qr = None
            if state == 'connected':
                self.scanned_at = None
                self.reason = None
            # Contrato 179: quem espera o cliente recriado no `/pair` acorda também quando ele conecta direto.
            self.qr_ready.notify_all()
        self.publish('state', self.health())

    def on_qr(self, code):
        with self.lock:
            self.reason = None
            self.qr = code
            self.qr_at = self.monotonic()
            self.qr_count += 1
            self.client_qrs += 1
            self.state = 'pairing'
            self.qr_ready.notify_all()
        self.publish('state', self.health())

    def on_refused(self, reason):
        """Contrato 253: o WhatsApp recusou este cliente. O motivo fica até um QR novo, a conexão ou o "Sair da conta"."""
        if reason not in REFUSED_REASONS:
            return
        with self.lock:
            self.reason = reason
            self.qr = None
            if self.state == 'connected':
                self.state = 'disconnected'
            self.qr_ready.notify_all()
        self.publish('state', self.health())

    def on_pair_status(self, ok):
        """Contrato 179: o celular leu o QR (`ok`) ou o pareamento deu erro. Lido, o cliente não é recriado por 90 s."""
        with self.lock:
            self.scanned_at = self.monotonic() if ok else None

    def renew_qr(self):
        """Contrato 179: recria o cliente do WhatsApp quando a conta não está conectada, ninguém está no meio da leitura do
        QR e o QR sumiu ou venceu, no máximo uma vez a cada 30 s. Só o cliente de rede: a sessão e as mensagens ficam. Espera
        até 8 s o QR novo (ou a conexão), para a resposta do `/pair` já trazer o código. Diz se recriou.
        Contrato 253: com a versão recusada, recriar não adianta; e a recusa que chega na espera termina a espera."""
        with self.lock:
            if self.reason is not None:
                return False
            now = self.monotonic()
            if self.state == 'connected':
                return False
            if self.scanned_at is not None and now - self.scanned_at < SCAN_HOLD_S:
                return False
            max_age = QR_FIRST_MAX_AGE_S if self.client_qrs <= 1 else QR_NEXT_MAX_AGE_S
            if self.qr is not None and self.qr_at is not None and now - self.qr_at <= max_age:
                return False
            if self.last_restart_at is not None and now - self.last_restart_at < RESTART_MIN_GAP_S:
                return False
            self.last_restart_at = now
            before = self.qr_count
            # O QR que ficou é de um cliente que desistiu: não vale mais. O cliente novo começa pelo primeiro código.
            self.qr = None
            self.client_qrs = 0
            self.scanned_at = None
        restart = getattr(self.backend, 'restart', None)
        if restart is None:
            return False
        log('recriando o cliente do WhatsApp para um QR novo')
        try:
            restart()
        except Exception as error:  # noqa: BLE001 - a falha fica no log; a tela segue consultando
            log(f'recriar o cliente falhou: {type(error).__name__}')
            return True
        with self.lock:
            self.qr_ready.wait_for(lambda: self.reason is not None or self.state == 'connected' or self.qr_count != before, timeout=RESTART_WAIT_S)
        return True

    def on_message(self, message, count_unread=True):
        if self.store.add_message(message, count_unread):
            public = public_message(message)
            # Contrato 34: o trecho da citação como ficou guardado (o da mensagem citada, quando a resposta não trouxe).
            if public.get('replyToId'):
                public['replyPreview'] = self.store.reply_preview(message['chatId'], message['id'])
            self.publish('message', dict(public, chatName=(self.store.chat(message['chatId']) or {}).get('name')))

    def on_reaction(self, chat_id, message_id, author, emoji, at=None):
        """Contrato 34: alguém reagiu (ou tirou a reação); `/events` recebe as reações juntas da mensagem."""
        reactions = self.store.set_reaction(chat_id, message_id, author, emoji, at)
        self.publish('reactions', {'chatId': chat_id, 'messageId': message_id, 'reactions': reactions})
        return reactions

    def on_reactions(self, items):
        """As reações do histórico do celular, de uma vez (a conversa aberta relê com o aviso "as conversas mudaram")."""
        if items and self.store.set_reactions(items):
            self.publish('chats', {})

    def on_presence(self, chat_id, state, author=None):
        """Contrato 34: alguém está digitando (ou parou) numa conversa; o aviso some sozinho no app."""
        if state not in PRESENCE_STATES or not CHAT_ID.match(chat_id or ''):
            return
        name = author[:200] if isinstance(author, str) and author else None
        self.publish('presence', {'chatId': chat_id, 'state': state, 'author': name})

    def on_history(self, messages):
        """Histórico do celular: grava tudo de uma vez e avisa só "as conversas mudaram" (uma vez), em vez de uma
        mensagem por evento, que travava a tela com milhares de avisos logo depois do pareamento."""
        if self.store.add_messages(messages):
            self.publish('chats', {})

    def unnamed_chats(self):
        return self.store.unnamed_chats()

    def on_names(self, names):
        if self.store.set_names(names):
            self.publish('chats', {})

    def on_chat(self, chat_id, name=None, kind=None):
        self.store.upsert_chat(chat_id, name, kind)

    def health(self):
        with self.lock:
            return self.with_reason({'version': VERSION, 'state': self.state, 'me': self.me}, self.reason)

    @staticmethod
    def with_reason(body, reason):
        """Contrato 253: o corpo com `reason`, só quando há motivo."""
        return dict(body, reason=reason) if reason else body

    def publish(self, event, data):
        with self.lock:
            listeners = list(self.listeners)
        for listener in listeners:
            # Fila cheia (o app não leu a tempo): descarta o aviso em vez de travar o cliente do WhatsApp.
            try:
                listener.put_nowait((event, data))
            except queue.Full:
                pass

    def subscribe(self):
        listener = queue.Queue(maxsize=1000)
        with self.lock:
            self.listeners.append(listener)
        return listener

    def unsubscribe(self, listener):
        with self.lock:
            if listener in self.listeners:
                self.listeners.remove(listener)

    def _media_file(self, chat_id, message_id):
        digest = hashlib.sha256(f'{chat_id}\n{message_id}'.encode('utf-8')).hexdigest()[:32]
        return os.path.join(self.data_dir, MEDIA_DIR, f'{digest}.bin')

    def _cached_media(self, path):
        try:
            if self.clock() - os.path.getmtime(path) > MEDIA_TTL_S:
                return None
            with open(path, 'rb') as handle:
                data = handle.read(MEDIA_MAX + 1)
        except OSError:
            return None
        return data if 0 < len(data) <= MEDIA_MAX else None

    def _save_media(self, path, data, generation):
        with self.media_save_lock:
            if generation != self.media_generation:
                return
            folder = os.path.dirname(path)
            os.makedirs(folder, mode=0o700, exist_ok=True)
            os.chmod(folder, 0o700)
            temp = f'{path}.tmp-{os.getpid()}-{threading.get_ident()}'
            with open(temp, 'wb') as handle:
                handle.write(data)
            os.chmod(temp, 0o600)
            os.replace(temp, path)
            # Os vencidos saem a cada gravação, com as travas deles.
            removed = []
            for name in os.listdir(folder):
                other = os.path.join(folder, name)
                try:
                    if other != path and self.clock() - os.path.getmtime(other) > MEDIA_TTL_S:
                        os.remove(other)
                        removed.append(other)
                except OSError:
                    pass
        with self.lock:
            for other in removed:
                lock = self.media_locks.get(other)
                if lock is not None and not lock.locked():
                    del self.media_locks[other]

    def media(self, chat_id, message_id):
        """
        Contrato 37: a mídia de uma mensagem, `('ok', mime, bytes)`, ou `(erro,)`: `missing` (sem as chaves do download),
        `too-big` (acima de 64 MB), `gone` (o WhatsApp não tem mais o arquivo), `state` (sem
        conexão, contrato 253: só responde o que já está no disco) ou `failed`.
        """
        source = self.store.media_source(chat_id, message_id)
        if source is None:
            return ('missing',)
        kind, mime, size, proto = source
        mime = media_mime(kind, mime)
        if isinstance(size, int) and size > MEDIA_MAX:
            return ('too-big',)
        path = self._media_file(chat_id, message_id)
        generation = self.media_generation
        with self.lock:
            key_lock = self.media_locks.setdefault(path, threading.Lock())
        with key_lock:
            data = self._cached_media(path)
            if data is not None:
                return ('ok', mime, data)
            download = getattr(self.backend, 'download_media', None)
            if download is None:
                return ('missing',)
            # Contrato 253: sem a conta conectada, nada pergunta à biblioteca.
            if self.health()['state'] != 'connected':
                return ('state',)
            try:
                data = download(kind, proto)
            except MediaGone:
                return ('gone',)
            except Exception as error:  # noqa: BLE001 - falha do cliente vira resposta
                log(f'download da mídia falhou: {type(error).__name__}')
                return ('failed',)
            if not isinstance(data, (bytes, bytearray)) or not data:
                return ('gone',)
            if len(data) > MEDIA_MAX:
                return ('too-big',)
            try:
                self._save_media(path, bytes(data), generation)
            except OSError:
                pass
            return ('ok', mime, bytes(data))

    def logout(self):
        """Sai da conta e apaga a sessão e as mensagens guardadas."""
        # Contrato 37: um download em curso não grava mais nada (a gravação em andamento termina antes de apagar).
        with self.media_save_lock:
            self.media_generation += 1
        try:
            self.backend.logout()
        finally:
            self.store.close()
            for name in os.listdir(self.data_dir):
                path = os.path.join(self.data_dir, name)
                if os.path.isdir(path):
                    shutil.rmtree(path, ignore_errors=True)
                else:
                    os.remove(path)
            self.store = Store(os.path.join(self.data_dir, 'messages.db'))
            with self.lock:
                self.me = None
                self.qr = None
                self.reason = None
            self.on_state('disconnected')


def make_handler(bridge, token, instance_id=''):
    expected = f'Bearer {token}'.encode()

    class Handler(BaseHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'
        server_version = 'whatsapp-bridge'
        sys_version = ''

        def log_message(self, format, *args):  # noqa: A002 - assinatura da base
            # Só método, caminho sem consulta e código: nunca texto de mensagem nem termo de busca.
            pass

        def send_json(self, status, body):
            data = json.dumps(body, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(data)

        def send_bytes(self, mime, data):
            # Contrato 37: bytes opacos com o tipo guardado; o navegador não adivinha outro tipo.
            self.send_response(200)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.end_headers()
            self.wfile.write(data)

        def has_token(self):
            given = (self.headers.get('Authorization') or '').encode()
            return hmac.compare_digest(given, expected)

        def authorized(self):
            if self.has_token():
                return True
            # O corpo que veio junto (o de um anexo, por exemplo) não é lido: a conexão fecha.
            self.close_connection = True
            self.send_json(401, {'error': 'unauthorized'})
            return False

        def read_json(self):
            length = int(self.headers.get('Content-Length') or 0)
            if length <= 0:
                return {}
            if length > BODY_MAX:
                raise ValueError('corpo grande demais')
            body = json.loads(self.rfile.read(length).decode('utf-8'))
            if not isinstance(body, dict):
                raise ValueError('corpo inválido')
            return body

        def do_GET(self):
            url = urlsplit(self.path)
            # Sem token, `/health` só diz o id aleatório da instalação: o app confere que a porta salva é mesmo
            # deste serviço antes de mandar o token para ela.
            if url.path == '/health' and not self.has_token():
                return self.send_json(200, {'id': instance_id})
            if not self.authorized():
                return
            query = parse_qs(url.query)
            path = url.path
            if path == '/health':
                return self.send_json(200, dict(bridge.health(), id=instance_id, pid=os.getpid()))
            if path == '/pair':
                phone = (query.get('phone') or [''])[0]
                if phone:
                    if not PHONE.match(phone):
                        return self.send_json(400, {'error': 'phone'})
                    # Contrato 179: com o socket fechado (o QR sumiu ou venceu), o cliente é recriado antes de pedir o código.
                    bridge.renew_qr()
                    health = bridge.health()
                    if health.get('reason'):
                        return self.send_json(502, bridge.with_reason({'error': 'pair'}, health['reason']))
                    try:
                        return self.send_json(200, {'state': health['state'], 'qr': None, 'code': bridge.backend.pair_phone(phone)})
                    except Exception as error:  # noqa: BLE001 - erro do cliente vira resposta
                        log(f'pareamento por número falhou: {type(error).__name__}')
                        return self.send_json(502, {'error': 'pair'})
                bridge.renew_qr()
                health = bridge.health()
                return self.send_json(200, bridge.with_reason({'state': health['state'], 'qr': bridge.qr, 'code': None}, health.get('reason')))
            if path == '/chats':
                chats = bridge.store.chats()
                # Contrato 25: o número das conversas `@lid`, quando o cliente sabe (o neonize pelo `get_pn_from_lid`).
                phone_for = getattr(bridge.backend, 'phone_for', None)
                if phone_for is not None:
                    for chat in chats:
                        if chat['id'].endswith('@lid'):
                            phone = phone_for(chat['id'])
                            if phone:
                                chat['phone'] = phone
                return self.send_json(200, {'chats': chats})
            match = re.fullmatch(r'/chats/([^/]+)/messages', path)
            if match:
                chat_id = unquote(match.group(1))
                if not CHAT_ID.match(chat_id):
                    return self.send_json(400, {'error': 'chat'})
                try:
                    before = int(query['before'][0]) if 'before' in query else None
                    limit = int((query.get('limit') or ['50'])[0])
                except ValueError:
                    return self.send_json(400, {'error': 'query'})
                # Cursor (hora, id): mensagens no mesmo milissegundo não se perdem entre as páginas.
                before_id = (query.get('beforeId') or [None])[0]
                if before_id is not None and (before is None or len(before_id) > 200):
                    return self.send_json(400, {'error': 'query'})
                messages = bridge.store.messages(chat_id, before, limit, before_id)
                # Abrir a conversa zera as não lidas no app (nenhum recibo vai ao WhatsApp).
                if before is None:
                    bridge.store.set_unread(chat_id, 0)
                return self.send_json(200, {'messages': messages})
            # Contrato 37: a mídia de uma mensagem, só quando o app pede (o clique da pessoa).
            match = re.fullmatch(r'/chats/([^/]+)/messages/([^/]+)/media', path)
            if match:
                chat_id = unquote(match.group(1))
                message_id = unquote(match.group(2))
                if not CHAT_ID.match(chat_id) or not MESSAGE_ID.match(message_id):
                    return self.send_json(400, {'error': 'media'})
                result = bridge.media(chat_id, message_id)
                if result[0] == 'ok':
                    return self.send_bytes(result[1], result[2])
                status = {'missing': 404, 'too-big': 413, 'gone': 410, 'state': 409}.get(result[0], 502)
                return self.send_json(status, {'error': result[0]})
            # Contrato 32: a foto de perfil da conversa como data URL (JPEG/PNG/WebP até 512 KB), ou `null`.
            match = re.fullmatch(r'/chats/([^/]+)/photo', path)
            if match:
                chat_id = unquote(match.group(1))
                if not CHAT_ID.match(chat_id):
                    return self.send_json(400, {'error': 'chat'})
                photo_of = getattr(bridge.backend, 'photo', None)
                try:
                    photo = photo_of(chat_id) if photo_of is not None else None
                except Exception as error:  # noqa: BLE001 - sem foto em vez de erro
                    log(f'foto de perfil falhou: {type(error).__name__}')
                    photo = None
                if not isinstance(photo, str) or not photo.startswith('data:image/') or len(photo) > PHOTO_URL_MAX:
                    photo = None
                return self.send_json(200, {'photo': photo})
            if path == '/search':
                term = (query.get('q') or [''])[0].strip()
                if len(term) < 2 or len(term) > 100:
                    return self.send_json(400, {'error': 'query'})
                return self.send_json(200, {'messages': bridge.store.search(term)})
            if path == '/events':
                return self.events()
            return self.send_json(404, {'error': 'not-found'})

        def send_media(self, chat_id):
            """Contrato 39: a imagem ou o vídeo do corpo, com a legenda; o eco entra na conversa como mídia baixável."""
            # Os bytes vêm até o `Content-Length`; o que for recusado antes de ler fecha a conexão.
            try:
                length = int(self.headers.get('Content-Length') or 0)
            except ValueError:
                length = -1
            mime = (self.headers.get('X-Media-Mime') or '').strip()
            # O limite do tipo declarado decide antes de ler: imagem acima de 16 MB nem entra (o teto geral é 64 MB).
            declared_max = SEND_IMAGE_MAX if mime.startswith('image/') else SEND_VIDEO_MAX
            if length > min(declared_max, SEND_VIDEO_MAX):
                self.close_connection = True
                return self.send_json(413, {'error': 'too-big'})
            try:
                name = unquote(self.headers.get('X-Media-Name') or '', errors='strict')
                caption = unquote(self.headers.get('X-Caption') or '', errors='strict')
            except UnicodeDecodeError:
                name = caption = None
            if not CHAT_ID.match(chat_id) or length <= 0 or mime not in SEND_MIMES or name is None or len(caption) > SEND_TEXT_MAX:
                self.close_connection = True
                return self.send_json(400, {'error': 'invalid'})
            data = self.rfile.read(length)
            if len(data) != length:
                self.close_connection = True
                return self.send_json(400, {'error': 'invalid'})
            # O tipo declarado tem de ser o que os bytes dizem; os bytes são opacos, o cabeçalho só aceita ou recusa.
            if sniff_media(data[:32]) != mime:
                return self.send_json(400, {'error': 'invalid'})
            kind = 'video' if mime.startswith('video/') else 'image'
            if length > (SEND_VIDEO_MAX if kind == 'video' else SEND_IMAGE_MAX):
                return self.send_json(413, {'error': 'too-big'})
            if bridge.health()['state'] != 'connected':
                return self.send_json(409, {'error': 'state'})
            name = ''.join(char for char in name.split('/')[-1] if char.isprintable())[:SEND_NAME_MAX] or None
            try:
                message_id, proto = bridge.backend.send_media(chat_id, kind, mime, data, caption, name)
            except MissingFfmpeg:
                log('envio de vídeo sem o ffmpeg')
                return self.send_json(503, {'error': 'ffmpeg'})
            except Exception as error:  # noqa: BLE001
                log(f'envio de mídia falhou: {type(error).__name__}')
                return self.send_json(502, {'error': 'failed'})
            me = bridge.health()['me'] or {}
            message = {
                'id': message_id,
                'chatId': chat_id,
                'author': me.get('name') or 'Você',
                'fromMe': True,
                'at': now_ms(),
                'type': kind,
                'text': caption,
                'media': {'kind': kind, 'mime': mime, 'size': length, 'name': name},
            }
            if proto:
                message['mediaProto'] = bytes(proto)
            bridge.on_message(message, count_unread=False)
            return self.send_json(200, {'id': message_id})

        def react(self, chat_id, message_id, body):
            """Contrato 34: a reação da pessoa (um dos 6 emojis; vazio tira a sua), só a uma mensagem guardada."""
            emoji = body.get('emoji')
            if not CHAT_ID.match(chat_id) or not MESSAGE_ID.fullmatch(message_id) or not isinstance(emoji, str) or (emoji and emoji not in REACTION_EMOJIS):
                return self.send_json(400, {'error': 'react'})
            if bridge.health()['state'] != 'connected':
                return self.send_json(409, {'error': 'state'})
            target = bridge.store.quoted(chat_id, message_id)
            # A reação cita quem mandou a mensagem: num grupo, sem esse id (mensagem de antes desta versão), não dá.
            if target is None or (chat_id.endswith('@g.us') and not target['fromMe'] and not target['sender']):
                return self.send_json(404, {'error': 'message'})
            try:
                bridge.backend.send_reaction(chat_id, target, emoji)
            except Exception as error:  # noqa: BLE001
                log(f'reação falhou: {type(error).__name__}')
                return self.send_json(502, {'error': 'react'})
            return self.send_json(200, {'reactions': bridge.on_reaction(chat_id, message_id, REACTION_ME, emoji, now_ms())})

        def presence(self, chat_id, body):
            """Contrato 34: "digitando…" ou "parou" na conversa (não é mensagem; o app só chama com o interruptor ligado)."""
            state = body.get('state')
            if not CHAT_ID.match(chat_id) or state not in PRESENCE_STATES:
                return self.send_json(400, {'error': 'presence'})
            if bridge.health()['state'] != 'connected':
                return self.send_json(409, {'error': 'state'})
            try:
                bridge.backend.send_presence(chat_id, state)
            except Exception as error:  # noqa: BLE001
                log(f'presença falhou: {type(error).__name__}')
                return self.send_json(502, {'error': 'presence'})
            return self.send_json(200, {'ok': True})

        def read(self, chat_id, body):
            """Contrato 203: marca como lidas as mensagens recebidas e guardadas da conversa (nunca grupo; não é mensagem)."""
            if chat_id.endswith('@g.us'):
                return self.send_json(400, {'error': 'group'})
            ids = body.get('messageIds')
            if (
                not CHAT_ID.match(chat_id)
                or not isinstance(ids, list)
                or not 1 <= len(ids) <= READ_IDS_MAX
                or not all(isinstance(item, str) and MESSAGE_ID.fullmatch(item) for item in ids)
            ):
                return self.send_json(400, {'error': 'read'})
            if bridge.health()['state'] != 'connected':
                return self.send_json(409, {'error': 'state'})
            targets = [target for target in (bridge.store.quoted(chat_id, item) for item in dict.fromkeys(ids)) if target is not None and not target['fromMe']]
            if not targets:
                return self.send_json(404, {'error': 'message'})
            try:
                bridge.backend.mark_read(chat_id, targets)
            except Exception as error:  # noqa: BLE001
                log(f'leitura falhou: {type(error).__name__}')
                return self.send_json(502, {'error': 'read'})
            return self.send_json(200, {'ok': True, 'count': len(targets)})

        def do_POST(self):
            if not self.authorized():
                return
            path = urlsplit(self.path).path
            # Contrato 39: o corpo é binário (até 64 MB), não JSON.
            match = re.fullmatch(r'/chats/([^/]+)/send-media', path)
            if match:
                return self.send_media(unquote(match.group(1)))
            try:
                body = self.read_json()
            except (ValueError, UnicodeDecodeError):
                return self.send_json(400, {'error': 'body'})
            if path == '/logout':
                try:
                    bridge.logout()
                except Exception as error:  # noqa: BLE001
                    log(f'sair da conta falhou: {type(error).__name__}')
                return self.send_json(200, bridge.health())
            match = re.fullmatch(r'/chats/([^/]+)/send', path)
            if match:
                chat_id = unquote(match.group(1))
                text = body.get('text')
                reply_to = body.get('replyToId')
                if not CHAT_ID.match(chat_id) or not isinstance(text, str) or not text.strip() or len(text) > SEND_TEXT_MAX:
                    return self.send_json(400, {'error': 'send'})
                if reply_to is not None and (not isinstance(reply_to, str) or not MESSAGE_ID.fullmatch(reply_to)):
                    return self.send_json(400, {'error': 'send'})
                if bridge.health()['state'] != 'connected':
                    return self.send_json(409, {'error': 'state'})
                # Contrato 34: a citada tem de estar guardada (e, num grupo, com quem mandou); senão sai sem citação.
                quote = bridge.store.quoted(chat_id, reply_to) if reply_to else None
                if reply_to and (quote is None or (chat_id.endswith('@g.us') and not quote['fromMe'] and not quote['sender'])):
                    log('resposta sem a mensagem citada guardada: sai sem citação')
                    quote = None
                try:
                    message_id = bridge.backend.send_text(chat_id, text, quote) if quote else bridge.backend.send_text(chat_id, text)
                except Exception as error:  # noqa: BLE001
                    log(f'envio falhou: {type(error).__name__}')
                    return self.send_json(502, {'error': 'send'})
                me = bridge.health()['me'] or {}
                echo = {'id': message_id, 'chatId': chat_id, 'author': me.get('name') or 'Você', 'fromMe': True, 'at': now_ms(), 'type': 'text', 'text': text, 'media': None}
                if quote:
                    echo['replyToId'] = quote['id']
                bridge.on_message(echo, count_unread=False)
                return self.send_json(200, {'id': message_id})
            match = re.fullmatch(r'/chats/([^/]+)/messages/([^/]+)/react', path)
            if match:
                return self.react(unquote(match.group(1)), unquote(match.group(2)), body)
            match = re.fullmatch(r'/chats/([^/]+)/presence', path)
            if match:
                return self.presence(unquote(match.group(1)), body)
            match = re.fullmatch(r'/chats/([^/]+)/read', path)
            if match:
                return self.read(unquote(match.group(1)), body)
            # Só o serviço falso (smoke e testes): ler o QR, receber uma mensagem.
            control = getattr(bridge.backend, 'control', None)
            if path.startswith('/_fake/') and control is not None:
                return self.send_json(200, control(path[len('/_fake/'):], body))
            return self.send_json(404, {'error': 'not-found'})

        def events(self):
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Connection', 'close')
            self.end_headers()
            listener = bridge.subscribe()
            self.close_connection = True
            try:
                self.wfile.write(f'event: state\ndata: {json.dumps(bridge.health(), ensure_ascii=False)}\n\n'.encode())
                self.wfile.flush()
                while True:
                    try:
                        event, data = listener.get(timeout=SSE_PING_S)
                    except queue.Empty:
                        self.wfile.write(b': ping\n\n')
                    else:
                        self.wfile.write(f'event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n'.encode())
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            finally:
                bridge.unsubscribe(listener)

    return Handler


def read_token(path):
    """O token do arquivo criado pelo app; recusa arquivo que outros usuários possam ler."""
    info = os.stat(path)
    if stat.S_IMODE(info.st_mode) & 0o077:
        raise SystemExit('arquivo do token com permissão aberta demais (precisa ser 0600)')
    token = open(path, encoding='utf-8').read().strip()
    if len(token) < 32:
        raise SystemExit('token curto demais')
    return token


def load_backend(name, data_dir):
    if name == 'fake':
        from backend_fake import FakeBackend

        return FakeBackend(data_dir)
    from backend_neonize import NeonizeBackend

    return NeonizeBackend(data_dir)


def shut_down(bridge, exit=os._exit):  # noqa: A002 - os testes trocam
    """Contrato 253: encerra o serviço sem depender do neonize: o `stop` roda numa linha à parte com prazo, o banco fecha e o
    processo sai na hora, mesmo com uma linha do cliente ainda viva. O relógio cobre o que mais travar no caminho."""
    watchdog = threading.Timer(EXIT_DEADLINE_S, exit, args=(0,))
    watchdog.daemon = True
    watchdog.start()

    def quietly(job):
        try:
            job()
        except Exception:  # noqa: BLE001 - nada impede a saída
            pass

    stopping = threading.Thread(target=quietly, args=(bridge.backend.stop,), daemon=True)
    stopping.start()
    stopping.join(STOP_WAIT_S)
    quietly(bridge.store.close)
    quietly(sys.stdout.flush)
    quietly(sys.stderr.flush)
    watchdog.cancel()
    exit(0)


def main(argv=None):
    parser = argparse.ArgumentParser(description='Serviço local do WhatsApp (não oficial) do LAP Reuniões')
    parser.add_argument('--data-dir', required=True)
    parser.add_argument('--token-file', required=True)
    parser.add_argument('--backend', choices=('neonize', 'fake'), default='neonize')
    parser.add_argument('--port', type=int, default=0)
    parser.add_argument('--instance-id', default='')
    args = parser.parse_args(argv)
    # Tudo o que o serviço e o neonize criarem (sessão, banco, -wal, -shm) sai só para o dono.
    os.umask(0o077)
    os.makedirs(args.data_dir, mode=0o700, exist_ok=True)
    os.chmod(args.data_dir, 0o700)
    token = read_token(args.token_file)
    try:
        backend = load_backend(args.backend, args.data_dir)
    except ImportError as error:
        # O neonize abre a `libmagic` ao importar: sem ela (`brew install libmagic`), o app explica.
        reason = 'libmagic' if 'magic' in str(error).lower() else 'neonize'
        print(json.dumps({'event': 'error', 'error': reason}), flush=True)
        raise SystemExit(3) from error
    bridge = Bridge(args.data_dir, backend)
    server = ThreadingHTTPServer((HOST, args.port), make_handler(bridge, token, args.instance_id))
    server.daemon_threads = True
    # O app manda SIGTERM ao desligar; o stdin fechado (o app morreu) também encerra.
    signal.signal(signal.SIGTERM, lambda *_: threading.Thread(target=server.shutdown, daemon=True).start())

    def watch_stdin():
        try:
            while sys.stdin.read(1024):
                pass
        except (OSError, ValueError):
            # Sem stdin para ler (teste, terminal): só o SIGTERM encerra.
            return
        server.shutdown()

    threading.Thread(target=watch_stdin, daemon=True).start()
    backend.start(bridge)
    print(json.dumps({'event': 'ready', 'port': server.server_address[1], 'version': VERSION}), flush=True)
    log(f'escutando em {HOST}:{server.server_address[1]} ({args.backend})')
    try:
        server.serve_forever(poll_interval=0.2)
    finally:
        shut_down(bridge)


if __name__ == '__main__':
    main()
