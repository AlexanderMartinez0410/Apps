import os
import re
import sys
import time
import yt_dlp
from .ffmpeg_helper import get_ffmpeg_path

class DownloadItem:
    def __init__(self, url: str, mode: str = "video", quality: str = "best", output_dir: str = "", item_id: str = "", title: str = ""):
        self.url = url.strip()
        self.mode = mode  # 'video' o 'audio'
        self.quality = quality  # 'best', '2160', '1440', '1080', '720', '480' o '320', '256', '192', etc.
        self.audio_format = "mp3"  # 'mp3', 'm4a', 'flac', 'wav'
        self.output_dir = output_dir or os.path.join(os.path.expanduser("~"), "Downloads")
        self.item_id = item_id or str(time.time_ns())
        
        # Estado dinámico
        self.title = title or "Obteniendo información..."
        self.uploader = ""
        self.duration = 0
        self.thumbnail = ""
        self.status = "Pendiente"  # 'Pendiente', 'Analizando', 'Descargando', 'Procesando', 'Completado', 'Error', 'Cancelado'
        self.progress = 0.0
        self.speed_str = "0 MB/s"
        self.eta_str = "--:--"
        self.downloaded_bytes_str = "0 MB"
        self.total_bytes_str = "0 MB"
        self.error_message = ""
        self.file_path = ""
        self._is_cancelled = False

    def cancel(self):
        self._is_cancelled = True
        self.status = "Cancelado"

class VideoAudioDownloader:
    def __init__(self, download_item: DownloadItem, progress_callback=None):
        """
        download_item: Instancia de DownloadItem
        progress_callback: función callable(download_item: DownloadItem)
        """
        self.item = download_item
        self.progress_callback = progress_callback
        self.ffmpeg_path = get_ffmpeg_path()

    def _notify(self):
        if self.progress_callback:
            try:
                self.progress_callback(self.item)
            except Exception:
                pass

    def _progress_hook(self, d):
        if self.item._is_cancelled:
            raise yt_dlp.utils.DownloadCancelled("Descarga cancelada por el usuario.")

        status = d.get('status')
        if status == 'downloading':
            self.item.status = "Descargando"
            total = d.get('total_bytes') or d.get('total_bytes_estimate') or 0
            downloaded = d.get('downloaded_bytes') or 0

            if total > 0:
                self.item.progress = (downloaded / total) * 100
                self.item.total_bytes_str = self._format_bytes(total)
            else:
                p_str = d.get('_percent_str', '0%').replace('%', '').strip()
                try:
                    self.item.progress = float(p_str)
                except ValueError:
                    self.item.progress = 0.0

            self.item.downloaded_bytes_str = self._format_bytes(downloaded)
            
            speed = d.get('speed') or 0
            self.item.speed_str = self._format_speed(speed)
            
            eta = d.get('eta')
            self.item.eta_str = self._format_eta(eta) if eta is not None else "--:--"
            
            self._notify()

        elif status == 'finished':
            self.item.status = "Procesando"
            self.item.progress = 99.0
            self.item.speed_str = "0 MB/s"
            self.item.eta_str = "00:00"
            if 'filename' in d:
                self.item.file_path = d['filename']
            self._notify()

    def _format_bytes(self, num_bytes):
        if not num_bytes or num_bytes <= 0:
            return "0 MB"
        for unit in ['B', 'KB', 'MB', 'GB']:
            if num_bytes < 1024.0:
                return f"{num_bytes:.1f} {unit}"
            num_bytes /= 1024.0
        return f"{num_bytes:.2f} TB"

    def _format_speed(self, speed_bytes):
        if not speed_bytes or speed_bytes <= 0:
            return "0 MB/s"
        return f"{self._format_bytes(speed_bytes)}/s"

    def _format_eta(self, seconds):
        if seconds is None:
            return "--:--"
        seconds = int(seconds)
        m, s = divmod(seconds, 60)
        h, m = divmod(m, 60)
        if h > 0:
            return f"{h:02d}:{m:02d}:{s:02d}"
        return f"{m:02d}:{s:02d}"

    def _build_ydl_opts(self):
        out_tmpl = os.path.join(self.item.output_dir, "%(title)s [%(id)s].%(ext)s")
        
        ydl_opts = {
            'outtmpl': out_tmpl,
            'progress_hooks': [self._progress_hook],
            'ignoreerrors': False,
            'no_warnings': True,
            'quiet': True,
            'restrictfilenames': False,
            'windowsfilenames': True,
            'noplaylist': True,
        }

        # Configurar FFmpeg si está disponible
        if self.ffmpeg_path:
            ffmpeg_dir = os.path.dirname(self.ffmpeg_path)
            ydl_opts['ffmpeg_location'] = ffmpeg_dir

        if self.item.mode == "audio":
            # Configuración para descargar Audio/Música
            audio_format = getattr(self.item, 'audio_format', 'mp3')
            quality_bitrate = self.item.quality if self.item.quality in ['320', '256', '192', '128'] else '320'
            
            ydl_opts.update({
                'format': 'bestaudio/best',
                'postprocessors': [
                    {
                        'key': 'FFmpegExtractAudio',
                        'preferredcodec': audio_format,
                        'preferredquality': quality_bitrate,
                    },
                    {
                        'key': 'FFmpegMetadata',
                        'add_metadata': True,
                    }
                ],
                'writethumbnail': True,
            })
            
            if audio_format in ['mp3', 'm4a']:
                ydl_opts['postprocessors'].append({
                    'key': 'EmbedThumbnail',
                    'already_have_thumbnail': False,
                })
        else:
            # Configuración para descargar Video
            quality = self.item.quality
            if quality == "best":
                fmt = 'bestvideo+bestaudio/best'
            elif quality == "2160":  # 4K
                fmt = 'bestvideo[height<=2160]+bestaudio/best[height<=2160]/best'
            elif quality == "1440":  # 2K
                fmt = 'bestvideo[height<=1440]+bestaudio/best[height<=1440]/best'
            elif quality == "1080":  # 1080p
                fmt = 'bestvideo[height<=1080]+bestaudio/best[height<=1080]/best'
            elif quality == "720":   # 720p
                fmt = 'bestvideo[height<=720]+bestaudio/best[height<=720]/best'
            elif quality == "480":   # 480p
                fmt = 'bestvideo[height<=480]+bestaudio/best[height<=480]/best'
            else:
                fmt = 'bestvideo+bestaudio/best'

            ydl_opts.update({
                'format': fmt,
                'merge_output_format': 'mp4',
                'postprocessors': [
                    {
                        'key': 'FFmpegMetadata',
                        'add_metadata': True,
                    }
                ]
            })

        return ydl_opts

    def run(self):
        """Ejecuta la descarga sincrónica del ítem"""
        if self.item._is_cancelled:
            return

        self.item.status = "Analizando"
        self._notify()

        download_url = self.item.url
        ydl_opts = self._build_ydl_opts()

        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                # 1. Extraer metadata
                self.item.status = "Analizando"
                self._notify()
                
                info = ydl.extract_info(download_url, download=False)
                if not info:
                    raise Exception("No se pudo obtener información del enlace proporcionado.")

                if 'entries' in info and info['entries']:
                    first_entry = list(info['entries'])[0]
                    if self.item.title in ["Obteniendo información...", ""]:
                        self.item.title = first_entry.get('title', 'Video/Audio')
                    self.item.uploader = first_entry.get('uploader', '')
                    self.item.thumbnail = first_entry.get('thumbnail', '')
                    self.item.duration = first_entry.get('duration', 0)
                else:
                    if self.item.title in ["Obteniendo información...", ""]:
                        extracted_title = info.get('title', '')
                        if extracted_title:
                            self.item.title = extracted_title
                    self.item.uploader = info.get('uploader', '')
                    self.item.thumbnail = info.get('thumbnail', '')
                    self.item.duration = info.get('duration', 0)

                self._notify()

                if self.item._is_cancelled:
                    return

                # 2. Descargar
                self.item.status = "Descargando"
                self._notify()
                
                download_result = ydl.extract_info(download_url, download=True)
                
                # Obtener la ruta final del archivo
                if download_result:
                    filename = ydl.prepare_filename(download_result)
                    if self.item.mode == "audio":
                        base, _ = os.path.splitext(filename)
                        filename = f"{base}.{getattr(self.item, 'audio_format', 'mp3')}"
                    self.item.file_path = filename

                self.item.status = "Completado"
                self.item.progress = 100.0
                self.item.speed_str = "Finalizado"
                self.item.eta_str = "00:00"
                self._notify()

        except yt_dlp.utils.DownloadCancelled:
            self.item.status = "Cancelado"
            self._notify()
        except Exception as e:
            if not self.item._is_cancelled:
                self.item.status = "Error"
                self.item.error_message = str(e)
                self._notify()
