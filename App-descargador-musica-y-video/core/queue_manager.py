import os
import threading
from concurrent.futures import ThreadPoolExecutor
import yt_dlp
from .downloader import DownloadItem, VideoAudioDownloader
from .ffmpeg_helper import get_ffmpeg_path

class QueueManager:
    def __init__(self, max_concurrent: int = 3, progress_callback=None):
        self.max_concurrent = max_concurrent
        self.progress_callback = progress_callback
        self.items = []  # Lista de DownloadItem
        self.executor = None
        self.is_running = False
        self.lock = threading.Lock()
        self._downloaders = {} # item_id -> VideoAudioDownloader

    def set_max_concurrent(self, value: int):
        self.max_concurrent = max(1, min(10, value))

    def extract_playlist_items(self, url: str, mode: str, quality: str, audio_format: str, output_dir: str) -> list[DownloadItem]:
        """
        Si la URL es una playlist (YouTube, SoundCloud u otros), extrae y retorna una lista de DownloadItem individuales con títulos y metadata.
        Si es un solo video o no es playlist, retorna un solo DownloadItem.
        """
        ydl_opts = {
            'extract_flat': 'in_playlist',
            'skip_download': True,
            'quiet': True,
            'no_warnings': True,
            'ignoreerrors': True,
        }
        ffmpeg_path = get_ffmpeg_path()
        if ffmpeg_path:
            ydl_opts['ffmpeg_location'] = os.path.dirname(ffmpeg_path)

        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(url, download=False)
                if info and 'entries' in info and info['entries'] is not None:
                    entries_list = [e for e in info['entries'] if e]
                    if len(entries_list) > 1 or (len(entries_list) == 1 and info.get('_type') == 'playlist'):
                        items = []
                        for entry in entries_list:
                            entry_url = entry.get('url') or entry.get('webpage_url')
                            vid_id = entry.get('id')
                            if not entry_url and vid_id:
                                entry_url = f"https://www.youtube.com/watch?v={vid_id}"
                            elif entry_url and not entry_url.startswith(('http://', 'https://')):
                                if vid_id:
                                    entry_url = f"https://www.youtube.com/watch?v={vid_id}"
                                else:
                                    entry_url = f"https://www.youtube.com/watch?v={entry_url}"
                            
                            if entry_url:
                                item = DownloadItem(
                                    url=entry_url,
                                    mode=mode,
                                    quality=quality,
                                    output_dir=output_dir,
                                    title=entry.get('title') or "Obteniendo información..."
                                )
                                item.uploader = entry.get('uploader') or ""
                                item.duration = entry.get('duration') or 0
                                item.thumbnail = entry.get('thumbnail') or ""
                                item.audio_format = audio_format
                                items.append(item)
                        if items:
                            return items
        except Exception:
            pass

        # Fallback a un solo ítem si no es playlist o falla la extracción de entradas
        single_item = DownloadItem(url, mode=mode, quality=quality, output_dir=output_dir)
        single_item.audio_format = audio_format
        return [single_item]

    def add_items(self, urls: list, mode: str, quality: str, audio_format: str, output_dir: str, expand_playlists: bool = True):
        """Añade múltiples URLs a la cola de descargas, expandiendo playlists si está habilitado."""
        new_items = []
        for raw_url in urls:
            raw_url = raw_url.strip()
            if not raw_url:
                continue

            if expand_playlists:
                extracted_items = self.extract_playlist_items(
                    url=raw_url,
                    mode=mode,
                    quality=quality,
                    audio_format=audio_format,
                    output_dir=output_dir
                )
                for item in extracted_items:
                    with self.lock:
                        self.items.append(item)
                    new_items.append(item)
            else:
                item = DownloadItem(raw_url, mode=mode, quality=quality, output_dir=output_dir)
                item.audio_format = audio_format
                with self.lock:
                    self.items.append(item)
                new_items.append(item)

        return new_items

    def start(self):
        """Inicia el procesamiento de la cola"""
        if self.is_running:
            return

        self.is_running = True
        self.executor = ThreadPoolExecutor(max_workers=self.max_concurrent)
        
        # Iniciar hilos trabajadores
        def _dispatch_worker():
            futures = []
            for item in list(self.items):
                if item.status in ["Pendiente", "Error", "Cancelado"]:
                    downloader = VideoAudioDownloader(item, progress_callback=self.progress_callback)
                    with self.lock:
                        self._downloaders[item.item_id] = downloader
                    futures.append(self.executor.submit(downloader.run))

            for future in futures:
                try:
                    future.result()
                except Exception:
                    pass
            
            self.is_running = False

        dispatch_thread = threading.Thread(target=_dispatch_worker, daemon=True)
        dispatch_thread.start()

    def cancel_item(self, item_id: str):
        """Cancela un ítem individual"""
        with self.lock:
            for item in self.items:
                if item.item_id == item_id:
                    item.cancel()
                    if item_id in self._downloaders:
                        self._downloaders[item_id].item.cancel()
                    break

    def cancel_all(self):
        """Cancela todos los ítems en cola"""
        with self.lock:
            for item in self.items:
                if item.status in ["Pendiente", "Analizando", "Descargando", "Procesando"]:
                    item.cancel()
            for d in self._downloaders.values():
                d.item.cancel()
            self.is_running = False

    def clear_completed(self):
        """Limpia los ítems que ya han sido completados o cancelados"""
        with self.lock:
            self.items = [item for item in self.items if item.status not in ["Completado", "Cancelado"]]
