import os
import sys
import shutil
import zipfile
import subprocess
import requests
import threading

BIN_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "bin")

def get_ffmpeg_path():
    """Retorna la ruta al ejecutable de ffmpeg si existe, de lo contrario None."""
    # 1. Verificar si ffmpeg está en el PATH del sistema
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg
    
    # 2. Verificar si ffmpeg está en la carpeta local bin/
    local_ffmpeg = os.path.join(BIN_DIR, "ffmpeg.exe" if sys.platform == "win32" else "ffmpeg")
    if os.path.isfile(local_ffmpeg):
        return local_ffmpeg
        
    return None

def is_ffmpeg_available():
    return get_ffmpeg_path() is not None

def download_ffmpeg(progress_callback=None, completion_callback=None):
    """
    Descarga e instala ffmpeg automáticamente en la carpeta bin/ si es Windows.
    progress_callback(percent: float, message: str)
    completion_callback(success: bool, error_msg: str)
    """
    def _worker():
        try:
            if is_ffmpeg_available():
                if completion_callback:
                    completion_callback(True, "")
                return

            os.makedirs(BIN_DIR, exist_ok=True)

            if sys.platform != "win32":
                # En Linux/Mac usualmente se instala por gestor de paquetes
                if completion_callback:
                    completion_callback(False, "Por favor instala ffmpeg en tu sistema usando el gestor de paquetes.")
                return

            if progress_callback:
                progress_callback(5, "Iniciando descarga de FFmpeg para Windows...")

            # URL confiable de binario estático de FFmpeg (yt-dlp FFmpeg builds de GitHub)
            url = "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip"
            zip_path = os.path.join(BIN_DIR, "ffmpeg_temp.zip")

            response = requests.get(url, stream=True, timeout=30)
            response.raise_for_status()
            total_size = int(response.headers.get('content-length', 0))

            downloaded = 0
            with open(zip_path, "wb") as f:
                for chunk in response.iter_content(chunk_size=1024 * 512):
                    if chunk:
                        f.write(chunk)
                        downloaded += len(chunk)
                        if total_size > 0 and progress_callback:
                            percent = 5 + (downloaded / total_size) * 80
                            progress_callback(percent, f"Descargando FFmpeg... {downloaded // (1024*1024)} MB / {total_size // (1024*1024)} MB")

            if progress_callback:
                progress_callback(88, "Extrayendo archivos de FFmpeg...")

            # Extraer solo ffmpeg.exe, ffprobe.exe y ffplay.exe
            with zipfile.ZipFile(zip_path, 'r') as zip_ref:
                for member in zip_ref.namelist():
                    basename = os.path.basename(member)
                    if basename.lower() in ("ffmpeg.exe", "ffprobe.exe", "ffplay.exe"):
                        source = zip_ref.open(member)
                        target = open(os.path.join(BIN_DIR, basename), "wb")
                        with source, target:
                            shutil.copyfileobj(source, target)

            # Limpiar archivo temporal
            if os.path.exists(zip_path):
                os.remove(zip_path)

            if progress_callback:
                progress_callback(100, "FFmpeg instalado exitosamente.")

            if completion_callback:
                completion_callback(True, "")

        except Exception as e:
            if completion_callback:
                completion_callback(False, f"Error al descargar FFmpeg: {str(e)}")

    thread = threading.Thread(target=_worker, daemon=True)
    thread.start()
    return thread
