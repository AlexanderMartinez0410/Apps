# MediaGrabber - Descargador Local de Video y Música

Una aplicación de escritorio local, rápida y moderna diseñada para buscar, escuchar previsualizaciones y descargar videos, música y listas de reproducción completas sin publicidad, rastreadores ni intermediarios.

---

## 🚀 Características Principales

- **Buscador Integrado con Previa:** Busca por título, artista o letra y escucha una muestra de streaming en tiempo real con controles de reproducción (pausa, reanudar, +10s / -10s) antes de descargar.
- **100% Local y Seguro:** Todo el procesamiento y conversión se realiza en tu propia máquina mediante `yt-dlp`, `FFmpeg` y `Pygame`.
- **Descargas Masivas y Concurrentes:** Procesa múltiples descargas simultáneamente con control configurable de 1 a 10 hilos en paralelo.
- **Soporte Completo de Playlists:** Detección automática y desglose de listas de reproducción completas (YouTube, YouTube Music, SoundCloud, etc.) en elementos individuales con sus títulos reales.
- **Videos en Alta Calidad:** Soporte para 4K (2160p), 2K (1440p), 1080p Full HD, 720p HD o 480p en formato MP4.
- **Música y Audio de Alta Fidelidad:** Conversión a MP3 (320 kbps / 192 kbps), M4A (AAC), FLAC y WAV con carátula y metadatos incrustados.
- **Monitoreo en Tiempo Real:** Visualización por elemento de porcentaje, tamaño transferido, velocidad (MB/s) y tiempo estimado (ETA).

---

## 📋 Requisitos Previos

- **Sistema Operativo:** Windows 10 / 11, Linux o macOS.
- **Python:** Versión 3.10 o superior ([Descargar Python](https://www.python.org/downloads/)).
- **FFmpeg:** No te preocupes por instalarlo manualmente; la aplicación detecta si está instalado en el sistema y, si no lo encuentra en Windows, lo descarga y configura automáticamente en la carpeta `bin/`.

---

## 🛠️ Instalación y Configuración Paso a Paso

### 1. Clonar el repositorio
```bash
git clone https://github.com/AlexanderMartinez0410/Descargar_Musica_Video.git
cd Descargar_Musica_Video
```

### 2. Crear y activar el entorno virtual

- **En Windows:**
  ```powershell
  python -m venv venv
  .\venv\Scripts\activate
  ```
- **En Linux / macOS:**
  ```bash
  python3 -m venv venv
  source venv/bin/activate
  ```

### 3. Instalar dependencias
```bash
pip install -r requirements.txt
```

---

## ▶️ Cómo Ejecutar la Aplicación

### Opción Rápida (Windows):
Haz doble clic en el archivo `iniciar.bat`.

### Opción por Consola:
Con el entorno virtual activado:
```bash
python main.py
```

---

## 📦 Cómo Compilar a Ejecutable (.exe) Independiente

Si deseas compilar la aplicación para distribuirla sin necesidad de tener Python instalado en la máquina de destino:

### 1. Instalar PyInstaller
```bash
pip install pyinstaller
```

### 2. Generar el archivo ejecutable
Ejecuta el siguiente comando en la raíz del proyecto (incluye las librerías necesarias de CustomTkinter):

```powershell
pyinstaller --noconsole --onefile --name "MediaGrabber" --collect-all customtkinter --collect-all yt_dlp --collect-all pygame main.py
```

- El archivo compilado `MediaGrabber.exe` se generará dentro de la carpeta `dist/`.
- *(Opcional)* Si deseas incluir un icono personalizado, agrega el parámetro `--icon=tu_icono.ico`.

---

## 📂 Estructura del Proyecto

```
Descargar_Musica_Video/
│
├── core/
│   ├── __init__.py
│   ├── audio_player.py    # Reproductor de streaming y preview de audio con Pygame
│   ├── downloader.py      # Motor de extracción y descarga con yt-dlp
│   ├── ffmpeg_helper.py   # Detección y auto-instalación transparente de FFmpeg
│   ├── queue_manager.py   # Gestor de concurrencia, hilos y expansión de listas
│   └── search_helper.py   # Búsqueda integrada por palabras clave o letras
│
├── ui/
│   ├── __init__.py
│   └── app.py             # Interfaz gráfica moderna con CustomTkinter
│
├── main.py                # Punto de entrada de la aplicación
├── iniciar.bat            # Acceso directo para ejecución rápida en Windows
├── requirements.txt       # Lista de dependencias del proyecto
├── .gitignore             # Exclusión de entornos virtuales, temporales y binarios
└── README.md              # Documentación completa del proyecto
```

---

## 💡 Flujo de Uso

1. **Pestaña "Enlaces y Listas":** Pega uno o varios enlaces (videos o playlists completas) o impórtalos desde un archivo `.txt`.
2. **Pestaña "Buscador de Música":** Escribe el nombre de la canción o artista, presiona "Buscar", escucha la previa con los controles multimedia y haz clic en "Añadir a la Cola".
3. **Configuración de Salida:**
   - Selecciona **Video (MP4)** o **Música (MP3/M4A/FLAC/WAV)**.
   - Elige la calidad deseada y la carpeta donde se guardarán los archivos.
4. **Cola de Descargas:** Presiona **"Iniciar Descargas"**. Podrás pausar, reanudar o cancelar en cualquier momento.
