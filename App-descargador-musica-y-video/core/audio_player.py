import os
import sys
import tempfile
import subprocess
import threading
import time
import yt_dlp
import pygame
from .ffmpeg_helper import get_ffmpeg_path

class AudioPreviewPlayer:
    def __init__(self):
        self.current_url = None
        self.current_title = ""
        self.current_uploader = ""
        self.status = "stopped"  # 'stopped', 'loading', 'playing', 'paused', 'error'
        self.temp_file = None
        self.lock = threading.Lock()
        self.callback = None
        self.duration = 180  # Duración de la muestra / buffer en segundos
        self.playback_start_time = 0
        self.accumulated_time = 0
        self._is_paused = False
        
        # Soporte para listas continuas (Mix Playlist)
        self.playlist = []  # Lista de dicts {url, title, uploader, duration, duration_str}
        self.current_index = -1
        self._monitor_running = False

        try:
            pygame.mixer.init()
        except Exception:
            pass

        self._start_track_monitor()

    def _start_track_monitor(self):
        if self._monitor_running:
            return
        self._monitor_running = True

        def _loop():
            while self._monitor_running:
                time.sleep(0.5)
                with self.lock:
                    if (
                        self.status == "playing"
                        and not self._is_paused
                        and pygame.mixer.get_init()
                        and not pygame.mixer.music.get_busy()
                        and self.temp_file
                    ):
                        # La pista actual terminó de reproducirse
                        if self.playlist and self.current_index + 1 < len(self.playlist):
                            threading.Thread(target=self.next_track, daemon=True).start()
                        else:
                            self.status = "stopped"
                            self._notify("stopped")

        threading.Thread(target=_loop, daemon=True).start()

    def _notify(self, status):
        self.status = status
        if self.callback:
            try:
                self.callback(
                    status,
                    self.current_url,
                    self.current_title,
                    self.get_position(),
                    self.duration,
                    self.current_index,
                    self.current_uploader
                )
            except Exception:
                pass

    def play(self, url: str, title: str = "", uploader: str = "", callback=None):
        """Detiene cualquier reproducción activa y reproduce una pista de audio"""
        self.stop()
        if callback:
            self.callback = callback
        self.current_url = url
        self.current_title = title
        self.current_uploader = uploader
        self._notify("loading")

        def _worker():
            try:
                ydl_opts = {
                    'format': 'bestaudio/best',
                    'quiet': True,
                    'no_warnings': True,
                    'ignoreerrors': True,
                }
                with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                    info = ydl.extract_info(url, download=False)
                    if not info or 'url' not in info:
                        self._notify("error")
                        return
                    stream_url = info['url']

                with self.lock:
                    if self.current_url != url:
                        return

                ffmpeg_exe = get_ffmpeg_path()
                if not ffmpeg_exe:
                    self._notify("error")
                    return

                temp_path = os.path.join(tempfile.gettempdir(), f"stream_{int(time.time()*1000)}.mp3")
                cmd = [
                    ffmpeg_exe, '-y',
                    '-ss', '0',
                    '-t', '180',
                    '-i', stream_url,
                    '-vn',
                    '-c:a', 'libmp3lame',
                    '-b:a', '96k',
                    temp_path
                ]
                flags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
                subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=flags)

                with self.lock:
                    if self.current_url != url:
                        if os.path.exists(temp_path):
                            os.remove(temp_path)
                        return
                    self.temp_file = temp_path

                pygame.mixer.music.load(self.temp_file)
                pygame.mixer.music.play()
                self.playback_start_time = time.time()
                self.accumulated_time = 0
                self._is_paused = False
                self._notify("playing")

            except Exception:
                self._notify("error")

        threading.Thread(target=_worker, daemon=True).start()

    def set_playlist_and_play(self, tracks: list[dict], start_index: int = 0, callback=None):
        """Carga una lista de reproducción continua y comienza a reproducir desde el índice indicado"""
        self.playlist = tracks
        self.current_index = max(0, min(len(tracks) - 1, start_index)) if tracks else -1
        if callback:
            self.callback = callback

        if self.playlist and 0 <= self.current_index < len(self.playlist):
            track = self.playlist[self.current_index]
            self.play(
                url=track.get('url', ''),
                title=track.get('title', 'Cancion'),
                uploader=track.get('uploader', ''),
                callback=callback
            )

    def next_track(self):
        """Pasa a la siguiente canción de la lista del mix"""
        if self.playlist and self.current_index + 1 < len(self.playlist):
            self.current_index += 1
            track = self.playlist[self.current_index]
            self.play(
                url=track.get('url', ''),
                title=track.get('title', 'Cancion'),
                uploader=track.get('uploader', '')
            )

    def prev_track(self):
        """Vuelve a la canción anterior o reinicia la actual"""
        if self.get_position() > 4.0:
            self.seek_relative(-self.get_position())
            return

        if self.playlist and self.current_index > 0:
            self.current_index -= 1
            track = self.playlist[self.current_index]
            self.play(
                url=track.get('url', ''),
                title=track.get('title', 'Cancion'),
                uploader=track.get('uploader', '')
            )

    def play_index(self, index: int):
        """Reproduce una pista específica dentro de la lista actual"""
        if self.playlist and 0 <= index < len(self.playlist):
            self.current_index = index
            track = self.playlist[self.current_index]
            self.play(
                url=track.get('url', ''),
                title=track.get('title', 'Cancion'),
                uploader=track.get('uploader', '')
            )

    def pause(self):
        if self.status == "playing":
            pygame.mixer.music.pause()
            self.accumulated_time += time.time() - self.playback_start_time
            self._is_paused = True
            self._notify("paused")

    def resume(self):
        if self.status == "paused":
            pygame.mixer.music.unpause()
            self.playback_start_time = time.time()
            self._is_paused = False
            self._notify("playing")

    def toggle_pause(self):
        if self.status == "playing":
            self.pause()
        elif self.status == "paused":
            self.resume()

    def seek_relative(self, seconds: float):
        if self.status in ["playing", "paused"] and self.temp_file:
            cur_pos = self.get_position()
            new_pos = max(0, min(180, cur_pos + seconds))
            try:
                pygame.mixer.music.play(start=new_pos)
                if self._is_paused:
                    pygame.mixer.music.pause()
                self.accumulated_time = new_pos
                self.playback_start_time = time.time()
                self._notify(self.status)
            except Exception:
                pass

    def stop(self):
        with self.lock:
            try:
                if pygame.mixer.get_init():
                    pygame.mixer.music.stop()
                    pygame.mixer.music.unload()
            except Exception:
                pass

            if self.temp_file and os.path.exists(self.temp_file):
                try:
                    os.remove(self.temp_file)
                except Exception:
                    pass
                self.temp_file = None

            prev_url = self.current_url
            self.current_url = None
            self.current_title = ""
            self.current_uploader = ""
            self.status = "stopped"
            self._is_paused = False
            self.accumulated_time = 0

        if prev_url:
            self._notify("stopped")

    def get_position(self) -> float:
        if self.status == "playing":
            return self.accumulated_time + (time.time() - self.playback_start_time)
        elif self.status == "paused":
            return self.accumulated_time
        return 0.0

    def is_playing_url(self, url: str) -> bool:
        return self.current_url == url and self.status in ["loading", "playing", "paused"]

    def get_current_track(self) -> dict:
        if self.playlist and 0 <= self.current_index < len(self.playlist):
            return self.playlist[self.current_index]
        if self.current_url:
            return {
                'url': self.current_url,
                'title': self.current_title,
                'uploader': self.current_uploader
            }
        return {}
