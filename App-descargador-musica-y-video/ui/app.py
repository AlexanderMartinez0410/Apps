import os
import sys
import subprocess
import threading
import tkinter as tk
from tkinter import filedialog, messagebox
import customtkinter as ctk

from core.downloader import DownloadItem
from core.queue_manager import QueueManager
from core.ffmpeg_helper import is_ffmpeg_available, download_ffmpeg, get_ffmpeg_path
from core.search_helper import search_media
from core.audio_player import AudioPreviewPlayer

# Configuración de apariencia: Estilo Editorial Claro Tipográfico
ctk.set_appearance_mode("light")
ctk.set_default_color_theme("blue")


class DownloadCard(ctk.CTkFrame):
    def __init__(self, master, item: DownloadItem, on_cancel=None):
        super().__init__(
            master,
            corner_radius=8,
            fg_color="#ffffff",
            border_width=1,
            border_color="#e2e8f0"
        )
        self.item = item
        self.on_cancel = on_cancel

        self.grid_columnconfigure(0, weight=1)
        self.grid_columnconfigure(1, weight=0)

        # Encabezado: Formato, Título y Botón cancelar
        top_frame = ctk.CTkFrame(self, fg_color="transparent")
        top_frame.grid(row=0, column=0, columnspan=2, sticky="ew", padx=14, pady=(10, 2))
        top_frame.grid_columnconfigure(0, weight=1)

        mode_text = f"[{item.audio_format.upper() if item.mode == 'audio' else item.quality.upper()}]"
        display_title = item.title if item.title not in ["Obteniendo información...", ""] else item.url
        short_title = display_title[:68] + "..." if len(display_title) > 68 else display_title

        self.title_label = ctk.CTkLabel(
            top_frame,
            text=f"{mode_text} {short_title}",
            font=ctk.CTkFont(size=12, weight="bold"),
            text_color="#0f172a",
            anchor="w"
        )
        self.title_label.grid(row=0, column=0, sticky="w")

        self.status_badge = ctk.CTkLabel(
            top_frame,
            text="Pendiente",
            font=ctk.CTkFont(size=11, weight="bold"),
            text_color="#475569",
            fg_color="#f1f5f9",
            corner_radius=4,
            padx=8,
            pady=2
        )
        self.status_badge.grid(row=0, column=1, padx=(6, 6))

        self.btn_cancel = ctk.CTkButton(
            top_frame,
            text="Cancelar",
            width=55,
            height=22,
            font=ctk.CTkFont(size=10),
            fg_color="#ffffff",
            text_color="#991b1b",
            hover_color="#fee2e2",
            border_width=1,
            border_color="#fecaca",
            command=self._handle_cancel
        )
        self.btn_cancel.grid(row=0, column=2, padx=(2, 0))

        # Barra de progreso
        self.progress_bar = ctk.CTkProgressBar(
            self,
            height=6,
            corner_radius=3,
            fg_color="#e2e8f0",
            progress_color="#0f766e"
        )
        self.progress_bar.set(0)
        self.progress_bar.grid(row=1, column=0, columnspan=2, sticky="ew", padx=14, pady=(4, 6))

        # Información inferior
        bottom_frame = ctk.CTkFrame(self, fg_color="transparent")
        bottom_frame.grid(row=2, column=0, columnspan=2, sticky="ew", padx=14, pady=(0, 10))
        bottom_frame.grid_columnconfigure(0, weight=1)

        self.info_label = ctk.CTkLabel(
            bottom_frame,
            text="0% | 0 MB / 0 MB | 0 MB/s | Tiempo: --:--",
            font=ctk.CTkFont(size=11),
            text_color="#64748b",
            anchor="w"
        )
        self.info_label.grid(row=0, column=0, sticky="w")

        # Botón abrir archivo
        self.action_btn = ctk.CTkButton(
            bottom_frame,
            text="Abrir Archivo",
            width=90,
            height=22,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#0f172a",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=self._open_output
        )
        self.action_btn.grid(row=0, column=1, sticky="e")
        self.action_btn.grid_remove()

    def _handle_cancel(self):
        if self.on_cancel:
            self.on_cancel(self.item.item_id)

    def _open_output(self):
        if self.item.file_path and os.path.exists(self.item.file_path):
            if sys.platform == "win32":
                os.system(f'explorer /select,"{os.path.normpath(self.item.file_path)}"')
            else:
                subprocess.Popen(["xdg-open", os.path.dirname(self.item.file_path)])
        elif os.path.exists(self.item.output_dir):
            if sys.platform == "win32":
                os.startfile(self.item.output_dir)
            else:
                subprocess.Popen(["xdg-open", self.item.output_dir])

    def update_ui(self):
        if self.item.title and self.item.title != "Obteniendo información...":
            mode_text = f"[{self.item.audio_format.upper() if self.item.mode == 'audio' else self.item.quality.upper()}]"
            short_title = self.item.title[:68] + "..." if len(self.item.title) > 68 else self.item.title
            self.title_label.configure(text=f"{mode_text} {short_title}")

        status = self.item.status
        self.status_badge.configure(text=status)
        
        if status == "Descargando":
            self.status_badge.configure(text="Descargando", text_color="#15803d", fg_color="#dcfce7")
            self.progress_bar.set(self.item.progress / 100.0)
            self.info_label.configure(
                text=f"{self.item.progress:.1f}% | {self.item.downloaded_bytes_str} / {self.item.total_bytes_str} | {self.item.speed_str} | Restante: {self.item.eta_str}"
            )
        elif status == "Procesando":
            self.status_badge.configure(text="Convirtiendo", text_color="#b45309", fg_color="#fef3c7")
            self.progress_bar.set(0.95)
            self.info_label.configure(text="Procesando archivo con FFmpeg...")
        elif status == "Completado":
            self.status_badge.configure(text="Completado", text_color="#166534", fg_color="#dcfce7")
            self.progress_bar.set(1.0)
            self.info_label.configure(text=f"Finalizado con exito | {self.item.downloaded_bytes_str}")
            self.btn_cancel.grid_remove()
            self.action_btn.grid()
        elif status == "Error":
            self.status_badge.configure(text="Error", text_color="#991b1b", fg_color="#fee2e2")
            err_msg = (self.item.error_message[:70] + "...") if len(self.item.error_message) > 70 else self.item.error_message
            self.info_label.configure(text=f"Fallo: {err_msg}")
        elif status == "Cancelado":
            self.status_badge.configure(text="Cancelado", text_color="#94a3b8", fg_color="#f1f5f9")
            self.info_label.configure(text="Descarga cancelada.")
            self.btn_cancel.grid_remove()


class SearchResultCard(ctk.CTkFrame):
    def __init__(self, master, result_data: dict, on_add=None, on_preview=None):
        super().__init__(
            master,
            corner_radius=6,
            fg_color="#ffffff",
            border_width=1,
            border_color="#e2e8f0"
        )
        self.result = result_data
        self.on_add = on_add
        self.on_preview = on_preview

        self.grid_columnconfigure(0, weight=1)
        self.grid_columnconfigure(1, weight=0)
        self.grid_columnconfigure(2, weight=0)

        info_frame = ctk.CTkFrame(self, fg_color="transparent")
        info_frame.grid(row=0, column=0, sticky="ew", padx=10, pady=6)

        title_text = result_data.get('title', 'Sin titulo')
        if len(title_text) > 42:
            title_text = title_text[:39] + "..."

        lbl_title = ctk.CTkLabel(
            info_frame,
            text=title_text,
            font=ctk.CTkFont(size=12, weight="bold"),
            text_color="#0f172a",
            anchor="w"
        )
        lbl_title.pack(anchor="w")

        sub_text = f"Canal: {result_data.get('uploader', 'Desconocido')}  |  Duracion: {result_data.get('duration_str', '--:--')}"
        lbl_sub = ctk.CTkLabel(
            info_frame,
            text=sub_text,
            font=ctk.CTkFont(size=11),
            text_color="#64748b",
            anchor="w"
        )
        lbl_sub.pack(anchor="w")

        # Botón Escuchar Previa
        self.btn_preview = ctk.CTkButton(
            self,
            text="Escuchar",
            width=70,
            height=26,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#0f766e",
            hover_color="#f0fdfa",
            border_width=1,
            border_color="#99f6e4",
            command=self._handle_preview
        )
        self.btn_preview.grid(row=0, column=1, padx=(0, 6), pady=6)

        # Botón Añadir a Cola
        self.btn_add = ctk.CTkButton(
            self,
            text="Anadir a Cola",
            width=85,
            height=26,
            font=ctk.CTkFont(size=11, weight="bold"),
            fg_color="#0f766e",
            text_color="#ffffff",
            hover_color="#115e59",
            command=self._handle_add
        )
        self.btn_add.grid(row=0, column=2, padx=(0, 8), pady=6)

    def _handle_preview(self):
        if self.on_preview:
            self.on_preview(self.result, self)

    def _handle_add(self):
        if self.on_add:
            self.on_add(self.result, self)

    def set_preview_state(self, state: str):
        if state == "loading":
            self.btn_preview.configure(
                text="Cargando...",
                fg_color="#fef3c7",
                text_color="#b45309",
                border_color="#fde68a"
            )
        elif state in ["playing", "paused"]:
            self.btn_preview.configure(
                text="Detener",
                fg_color="#fee2e2",
                text_color="#dc2626",
                border_color="#fecaca"
            )
        else:
            self.btn_preview.configure(
                text="Escuchar",
                fg_color="#ffffff",
                text_color="#0f766e",
                border_color="#99f6e4"
            )

    def mark_added(self):
        self.btn_add.configure(
            text="En Cola",
            fg_color="#dcfce7",
            text_color="#166534",
            hover_color="#dcfce7",
            state="disabled"
        )


class MediaDownloaderApp(ctk.CTk):
    def __init__(self):
        super().__init__()

        self.title("MediaGrabber - Descargador Local de Video y Musica")
        self.geometry("1160, 760")
        self.minsize(980, 640)
        self.configure(fg_color="#f8fafc")

        # Gestores
        self.queue_manager = QueueManager(max_concurrent=3, progress_callback=self._on_download_progress)
        self.audio_player = AudioPreviewPlayer()
        self.cards = {}  # item_id -> DownloadCard
        self.search_result_cards = []
        self.output_directory = os.path.join(os.path.expanduser("~"), "Downloads", "MediaGrabber")
        os.makedirs(self.output_directory, exist_ok=True)

        self._build_ui()
        self._check_ffmpeg_status()
        self._start_player_poll()

    def _build_ui(self):
        self.grid_columnconfigure(0, weight=4)  # Panel izquierdo
        self.grid_columnconfigure(1, weight=6)  # Panel derecho (Cola)
        self.grid_rowconfigure(0, weight=1)

        # -------------------------------------------------------------
        # PANEL IZQUIERDO (Entrada y Configuración)
        # -------------------------------------------------------------
        left_panel = ctk.CTkFrame(
            self,
            corner_radius=10,
            fg_color="#ffffff",
            border_width=1,
            border_color="#e2e8f0"
        )
        left_panel.grid(row=0, column=0, sticky="nsew", padx=(16, 8), pady=16)
        left_panel.grid_columnconfigure(0, weight=1)
        left_panel.grid_rowconfigure(2, weight=1)  # Tabview central

        # Encabezado Editorial
        header_frame = ctk.CTkFrame(left_panel, fg_color="transparent")
        header_frame.grid(row=0, column=0, sticky="ew", padx=16, pady=(16, 8))
        
        lbl_app_title = ctk.CTkLabel(
            header_frame,
            text="MediaGrabber",
            font=ctk.CTkFont(size=22, weight="bold"),
            text_color="#0f172a",
            anchor="w"
        )
        lbl_app_title.pack(anchor="w")

        lbl_app_desc = ctk.CTkLabel(
            header_frame,
            text="Descargador local de video, musica y listas de reproduccion.",
            font=ctk.CTkFont(size=12),
            text_color="#64748b",
            anchor="w"
        )
        lbl_app_desc.pack(anchor="w")

        # Barra de Estado FFmpeg
        self.ffmpeg_bar = ctk.CTkFrame(
            left_panel,
            fg_color="#f8fafc",
            corner_radius=6,
            border_width=1,
            border_color="#e2e8f0"
        )
        self.ffmpeg_bar.grid(row=1, column=0, sticky="ew", padx=16, pady=(0, 8))
        self.ffmpeg_bar.grid_columnconfigure(0, weight=1)

        self.ffmpeg_status_lbl = ctk.CTkLabel(
            self.ffmpeg_bar,
            text="Verificando FFmpeg...",
            font=ctk.CTkFont(size=11),
            text_color="#475569"
        )
        self.ffmpeg_status_lbl.grid(row=0, column=0, sticky="w", padx=12, pady=6)

        self.ffmpeg_btn = ctk.CTkButton(
            self.ffmpeg_bar,
            text="Instalar FFmpeg",
            width=120,
            height=24,
            font=ctk.CTkFont(size=11, weight="bold"),
            fg_color="#0f766e",
            text_color="#ffffff",
            hover_color="#115e59",
            command=self._start_ffmpeg_download
        )
        self.ffmpeg_btn.grid(row=0, column=1, sticky="e", padx=8, pady=6)
        self.ffmpeg_btn.grid_remove()

        # -------------------------------------------------------------
        # PESTAÑAS: ENLACES / LISTAS vs BUSCADOR DE MUSICA
        # -------------------------------------------------------------
        self.tabview = ctk.CTkTabview(
            left_panel,
            corner_radius=8,
            fg_color="#ffffff",
            border_width=1,
            border_color="#e2e8f0",
            segmented_button_fg_color="#e2e8f0",
            segmented_button_selected_color="#ffffff",
            segmented_button_selected_hover_color="#ffffff",
            segmented_button_unselected_color="#e2e8f0",
            segmented_button_unselected_hover_color="#cbd5e1",
            text_color="#0f172a",
            segmented_button_font=ctk.CTkFont(size=12, weight="bold")
        )
        self.tabview.grid(row=2, column=0, sticky="nsew", padx=16, pady=(0, 6))
        
        tab_links = self.tabview.add("Enlaces y Listas")
        tab_search = self.tabview.add("Buscador de Musica")

        # =============================================================
        # CONTENIDO TAB 1: PEGAR ENLACES
        # =============================================================
        tab_links.grid_columnconfigure(0, weight=1)
        tab_links.grid_rowconfigure(1, weight=1)

        links_header = ctk.CTkFrame(tab_links, fg_color="transparent")
        links_header.grid(row=0, column=0, sticky="ew", pady=(0, 4))
        
        ctk.CTkLabel(
            links_header,
            text="Pega tus enlaces (uno por linea o playlist):",
            font=ctk.CTkFont(size=11, weight="bold"),
            text_color="#334155"
        ).pack(side="left")

        btn_import_txt = ctk.CTkButton(
            links_header,
            text="Importar .txt",
            width=85,
            height=22,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#334155",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=self._import_from_txt
        )
        btn_import_txt.pack(side="right", padx=(4, 0))

        btn_paste = ctk.CTkButton(
            links_header,
            text="Pegar",
            width=55,
            height=22,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#334155",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=self._paste_clipboard
        )
        btn_paste.pack(side="right")

        self.txt_urls = ctk.CTkTextbox(
            tab_links,
            corner_radius=6,
            font=ctk.CTkFont(size=12),
            fg_color="#ffffff",
            text_color="#0f172a",
            border_width=1,
            border_color="#cbd5e1"
        )
        self.txt_urls.grid(row=1, column=0, sticky="nsew", pady=(0, 6))

        tab_links_actions = ctk.CTkFrame(tab_links, fg_color="transparent")
        tab_links_actions.grid(row=2, column=0, sticky="ew", pady=(0, 2))
        tab_links_actions.grid_columnconfigure(0, weight=3)
        tab_links_actions.grid_columnconfigure(1, weight=1)

        self.btn_links_start = ctk.CTkButton(
            tab_links_actions,
            text="Anadir e Iniciar Descargas",
            height=32,
            font=ctk.CTkFont(size=12, weight="bold"),
            fg_color="#0f766e",
            text_color="#ffffff",
            hover_color="#115e59",
            command=self._start_queue
        )
        self.btn_links_start.grid(row=0, column=0, sticky="ew", padx=(0, 4))

        self.btn_clear_txt = ctk.CTkButton(
            tab_links_actions,
            text="Limpiar",
            height=32,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#475569",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=lambda: self.txt_urls.delete("1.0", "end")
        )
        self.btn_clear_txt.grid(row=0, column=1, sticky="ew")

        # =============================================================
        # CONTENIDO TAB 2: BUSCADOR DE MUSICA & PREVIEW
        # =============================================================
        tab_search.grid_columnconfigure(0, weight=1)
        tab_search.grid_rowconfigure(0, weight=0)
        tab_search.grid_rowconfigure(1, weight=0)
        tab_search.grid_rowconfigure(2, weight=1)
        tab_search.grid_rowconfigure(3, weight=0)

        search_input_frame = ctk.CTkFrame(tab_search, fg_color="transparent")
        search_input_frame.grid(row=0, column=0, sticky="ew", pady=(0, 4))
        search_input_frame.grid_columnconfigure(0, weight=1)

        self.entry_search = ctk.CTkEntry(
            search_input_frame,
            placeholder_text="Escribe nombre de la cancion, artista o letra...",
            font=ctk.CTkFont(size=12),
            fg_color="#ffffff",
            text_color="#0f172a",
            border_color="#cbd5e1"
        )
        self.entry_search.grid(row=0, column=0, sticky="ew", padx=(0, 6))
        self.entry_search.bind("<Return>", lambda e: self._perform_search())

        self.btn_search = ctk.CTkButton(
            search_input_frame,
            text="Buscar",
            width=75,
            font=ctk.CTkFont(size=12, weight="bold"),
            fg_color="#0f766e",
            text_color="#ffffff",
            hover_color="#115e59",
            command=self._perform_search
        )
        self.btn_search.grid(row=0, column=1)

        # Barra de estado y acción masiva de búsqueda
        self.search_meta_frame = ctk.CTkFrame(tab_search, fg_color="transparent")
        self.search_meta_frame.grid(row=1, column=0, sticky="ew", pady=(0, 4))
        self.search_meta_frame.grid_columnconfigure(0, weight=1)

        self.lbl_search_status = ctk.CTkLabel(
            self.search_meta_frame,
            text="Escribe palabras clave para buscar en linea.",
            font=ctk.CTkFont(size=11),
            text_color="#64748b"
        )
        self.lbl_search_status.grid(row=0, column=0, sticky="w")

        self.btn_add_all_search = ctk.CTkButton(
            self.search_meta_frame,
            text="Anadir Todos a Cola",
            width=135,
            height=22,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#334155",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=self._add_all_search_results
        )
        self.btn_add_all_search.grid(row=0, column=1, sticky="e")
        self.btn_add_all_search.grid_remove()

        # Scroll de resultados
        self.search_scroll = ctk.CTkScrollableFrame(
            tab_search,
            fg_color="#f8fafc",
            corner_radius=6,
            border_width=1,
            border_color="#e2e8f0"
        )
        self.search_scroll.grid(row=2, column=0, sticky="nsew", pady=(0, 4))
        self.search_scroll.grid_columnconfigure(0, weight=1)

        self.search_empty_lbl = ctk.CTkLabel(
            self.search_scroll,
            text="Escribe un titulo, artista o fragmento de letra para buscar.",
            font=ctk.CTkFont(size=12),
            text_color="#94a3b8"
        )
        self.search_empty_lbl.pack(pady=40)

        # REPRODUCTOR DE VISTA PREVIA (Mini Player con Adelantar, Pausar, etc.)
        self.preview_bar = ctk.CTkFrame(
            tab_search,
            fg_color="#f8fafc",
            corner_radius=6,
            border_width=1,
            border_color="#cbd5e1"
        )
        self.preview_bar.grid(row=3, column=0, sticky="ew", pady=(2, 0))
        self.preview_bar.grid_columnconfigure(0, weight=1)

        player_top = ctk.CTkFrame(self.preview_bar, fg_color="transparent")
        player_top.grid(row=0, column=0, sticky="ew", padx=8, pady=(4, 2))
        player_top.grid_columnconfigure(0, weight=1)

        self.lbl_preview_title = ctk.CTkLabel(
            player_top,
            text="Escuchando previa: Ninguna",
            font=ctk.CTkFont(size=11, weight="bold"),
            text_color="#0f172a",
            anchor="w"
        )
        self.lbl_preview_title.grid(row=0, column=0, sticky="w")

        self.lbl_preview_time = ctk.CTkLabel(
            player_top,
            text="0:00 / 1:30",
            font=ctk.CTkFont(size=11),
            text_color="#64748b"
        )
        self.lbl_preview_time.grid(row=0, column=1, sticky="e", padx=(4, 0))

        # Controles del reproductor (Retroceder 10s, Pausar/Reanudar, Adelantar 10s, Detener)
        controls_frame = ctk.CTkFrame(self.preview_bar, fg_color="transparent")
        controls_frame.grid(row=1, column=0, sticky="ew", padx=8, pady=(0, 6))
        
        self.btn_rewind = ctk.CTkButton(
            controls_frame,
            text="-10s",
            width=48,
            height=22,
            font=ctk.CTkFont(size=10),
            fg_color="#ffffff",
            text_color="#334155",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=lambda: self.audio_player.seek_relative(-10)
        )
        self.btn_rewind.pack(side="left", padx=(0, 4))

        self.btn_play_pause = ctk.CTkButton(
            controls_frame,
            text="Pausar",
            width=65,
            height=22,
            font=ctk.CTkFont(size=11, weight="bold"),
            fg_color="#0f766e",
            text_color="#ffffff",
            hover_color="#115e59",
            command=self.audio_player.toggle_pause
        )
        self.btn_play_pause.pack(side="left", padx=(0, 4))

        self.btn_forward = ctk.CTkButton(
            controls_frame,
            text="+10s",
            width=48,
            height=22,
            font=ctk.CTkFont(size=10),
            fg_color="#ffffff",
            text_color="#334155",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=lambda: self.audio_player.seek_relative(10)
        )
        self.btn_forward.pack(side="left", padx=(0, 4))

        self.btn_stop_preview = ctk.CTkButton(
            controls_frame,
            text="Detener",
            width=60,
            height=22,
            font=ctk.CTkFont(size=10),
            fg_color="#ffffff",
            text_color="#991b1b",
            hover_color="#fee2e2",
            border_width=1,
            border_color="#fecaca",
            command=self.audio_player.stop
        )
        self.btn_stop_preview.pack(side="right")
        self.preview_bar.grid_remove()  # Oculto inicialmente

        # -------------------------------------------------------------
        # CONFIGURACION DE FORMATO Y CARPETA (COMUN A AMBOS MODOS)
        # -------------------------------------------------------------
        config_frame = ctk.CTkFrame(
            left_panel,
            fg_color="#f8fafc",
            corner_radius=8,
            border_width=1,
            border_color="#e2e8f0"
        )
        config_frame.grid(row=3, column=0, sticky="ew", padx=16, pady=4)
        config_frame.grid_columnconfigure((0, 1), weight=1)

        # Modo: Video vs Audio
        ctk.CTkLabel(
            config_frame,
            text="Tipo de Descarga:",
            font=ctk.CTkFont(size=11, weight="bold"),
            text_color="#334155"
        ).grid(row=0, column=0, sticky="w", padx=10, pady=(6, 2))
        
        self.mode_segmented = ctk.CTkSegmentedButton(
            config_frame,
            values=["Video (MP4)", "Musica (Audio)"],
            fg_color="#e2e8f0",
            selected_color="#ffffff",
            selected_hover_color="#ffffff",
            unselected_color="#e2e8f0",
            unselected_hover_color="#cbd5e1",
            text_color="#0f172a",
            font=ctk.CTkFont(size=12, weight="bold"),
            command=self._on_mode_change
        )
        self.mode_segmented.set("Video (MP4)")
        self.mode_segmented.grid(row=1, column=0, columnspan=2, sticky="ew", padx=10, pady=(0, 6))

        # Selector de Calidad
        self.lbl_quality = ctk.CTkLabel(
            config_frame,
            text="Resolucion de Video:",
            font=ctk.CTkFont(size=11),
            text_color="#475569"
        )
        self.lbl_quality.grid(row=2, column=0, sticky="w", padx=10, pady=(2, 2))

        self.combo_quality = ctk.CTkComboBox(
            config_frame,
            values=["Maxima Calidad (4K / 2K)", "1080p (Full HD)", "720p (HD)", "480p (SD)"],
            fg_color="#ffffff",
            border_color="#cbd5e1",
            text_color="#0f172a",
            dropdown_fg_color="#ffffff",
            dropdown_text_color="#0f172a"
        )
        self.combo_quality.set("Maxima Calidad (4K / 2K)")
        self.combo_quality.grid(row=3, column=0, sticky="ew", padx=(10, 5), pady=(0, 6))

        # Selector de Concurrencia
        ctk.CTkLabel(
            config_frame,
            text="Descargas simultaneas:",
            font=ctk.CTkFont(size=11),
            text_color="#475569"
        ).grid(row=2, column=1, sticky="w", padx=10, pady=(2, 2))
        
        self.combo_concurrent = ctk.CTkComboBox(
            config_frame,
            values=["1", "2", "3 (Recomendado)", "5", "8", "10"],
            fg_color="#ffffff",
            border_color="#cbd5e1",
            text_color="#0f172a",
            dropdown_fg_color="#ffffff",
            dropdown_text_color="#0f172a",
            command=self._on_concurrent_change
        )
        self.combo_concurrent.set("3 (Recomendado)")
        self.combo_concurrent.grid(row=3, column=1, sticky="ew", padx=(5, 10), pady=(0, 6))

        # Checkbox Playlists
        self.var_expand_playlist = ctk.BooleanVar(value=True)
        self.chk_playlist = ctk.CTkCheckBox(
            config_frame,
            text="Desglosar y descargar todos los videos si es Playlist",
            variable=self.var_expand_playlist,
            font=ctk.CTkFont(size=11),
            text_color="#334155",
            checkmark_color="#ffffff",
            fg_color="#0f766e",
            hover_color="#115e59"
        )
        self.chk_playlist.grid(row=4, column=0, columnspan=2, sticky="w", padx=10, pady=(0, 6))

        # Carpeta de Destino
        folder_frame = ctk.CTkFrame(left_panel, fg_color="transparent")
        folder_frame.grid(row=4, column=0, sticky="ew", padx=16, pady=(2, 14))
        folder_frame.grid_columnconfigure(0, weight=1)

        ctk.CTkLabel(
            folder_frame,
            text="Guardar en:",
            font=ctk.CTkFont(size=11, weight="bold"),
            text_color="#334155"
        ).grid(row=0, column=0, sticky="w")
        
        folder_sub = ctk.CTkFrame(folder_frame, fg_color="transparent")
        folder_sub.grid(row=1, column=0, sticky="ew", pady=(2, 0))
        folder_sub.grid_columnconfigure(0, weight=1)

        self.entry_folder = ctk.CTkEntry(
            folder_sub,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#0f172a",
            border_color="#cbd5e1"
        )
        self.entry_folder.insert(0, self.output_directory)
        self.entry_folder.grid(row=0, column=0, sticky="ew", padx=(0, 5))

        btn_browse = ctk.CTkButton(
            folder_sub,
            text="Examinar",
            width=75,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#334155",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=self._choose_folder
        )
        btn_browse.grid(row=0, column=1, padx=(0, 5))

        btn_open_dir = ctk.CTkButton(
            folder_sub,
            text="Abrir",
            width=50,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#334155",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=self._open_downloads_folder
        )
        btn_open_dir.grid(row=0, column=2)

        # -------------------------------------------------------------
        # PANEL DERECHO: COLA DE DESCARGAS Y CONTROLES PRINCIPALES
        # -------------------------------------------------------------
        right_panel = ctk.CTkFrame(
            self,
            corner_radius=10,
            fg_color="#ffffff",
            border_width=1,
            border_color="#e2e8f0"
        )
        right_panel.grid(row=0, column=1, sticky="nsew", padx=(8, 16), pady=16)
        right_panel.grid_columnconfigure(0, weight=1)
        right_panel.grid_rowconfigure(1, weight=1)

        queue_header = ctk.CTkFrame(right_panel, fg_color="transparent")
        queue_header.grid(row=0, column=0, sticky="ew", padx=16, pady=(16, 8))
        queue_header.grid_columnconfigure(0, weight=1)

        self.lbl_queue_title = ctk.CTkLabel(
            queue_header,
            text="Cola de Descargas (0)",
            font=ctk.CTkFont(size=16, weight="bold"),
            text_color="#0f172a"
        )
        self.lbl_queue_title.grid(row=0, column=0, sticky="w")

        queue_controls = ctk.CTkFrame(queue_header, fg_color="transparent")
        queue_controls.grid(row=0, column=1, sticky="e")

        self.btn_queue_start = ctk.CTkButton(
            queue_controls,
            text="Iniciar Descargas",
            height=28,
            font=ctk.CTkFont(size=11, weight="bold"),
            fg_color="#0f766e",
            text_color="#ffffff",
            hover_color="#115e59",
            command=self._start_queue_processing
        )
        self.btn_queue_start.pack(side="left", padx=(0, 4))

        self.btn_queue_stop = ctk.CTkButton(
            queue_controls,
            text="Detener",
            height=28,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#991b1b",
            hover_color="#fee2e2",
            border_width=1,
            border_color="#fecaca",
            command=self._stop_queue
        )
        self.btn_queue_stop.pack(side="left", padx=(0, 4))

        self.btn_clear_done = ctk.CTkButton(
            queue_controls,
            text="Limpiar Completados",
            height=28,
            font=ctk.CTkFont(size=11),
            fg_color="#ffffff",
            text_color="#475569",
            hover_color="#f1f5f9",
            border_width=1,
            border_color="#cbd5e1",
            command=self._clear_completed_cards
        )
        self.btn_clear_done.pack(side="left")

        self.scroll_queue = ctk.CTkScrollableFrame(
            right_panel,
            fg_color="#f8fafc",
            corner_radius=6,
            border_width=1,
            border_color="#e2e8f0"
        )
        self.scroll_queue.grid(row=1, column=0, sticky="nsew", padx=16, pady=(0, 10))
        self.scroll_queue.grid_columnconfigure(0, weight=1)

        self.empty_label = ctk.CTkLabel(
            self.scroll_queue,
            text="No hay descargas activas en la cola.\nPega enlaces o busca canciones a la izquierda para anadirlas.",
            font=ctk.CTkFont(size=12),
            text_color="#94a3b8",
            justify="center"
        )
        self.empty_label.pack(pady=80)

        self.stats_bar = ctk.CTkFrame(
            right_panel,
            fg_color="#f8fafc",
            corner_radius=6,
            border_width=1,
            border_color="#e2e8f0"
        )
        self.stats_bar.grid(row=2, column=0, sticky="ew", padx=16, pady=(0, 16))
        self.stats_bar.grid_columnconfigure(0, weight=1)

        self.lbl_stats = ctk.CTkLabel(
            self.stats_bar,
            text="Total: 0 | En Progreso: 0 | Completados: 0 | Errores: 0",
            font=ctk.CTkFont(size=11),
            text_color="#64748b"
        )
        self.lbl_stats.pack(padx=10, pady=6)

    def _start_player_poll(self):
        """Monitorea periódicamente el tiempo del reproductor de vista previa"""
        def _poll():
            if self.audio_player.status in ["playing", "paused"]:
                pos = self.audio_player.get_position()
                m, s = divmod(int(pos), 60)
                self.lbl_preview_time.configure(text=f"{m}:{s:02d} / 1:30")
                if self.audio_player.status == "playing":
                    self.btn_play_pause.configure(text="Pausar", fg_color="#0f766e", text_color="#ffffff")
                else:
                    self.btn_play_pause.configure(text="Reanudar", fg_color="#ffffff", text_color="#0f766e")
            self.after(500, _poll)

        self.after(500, _poll)

    def _get_current_download_config(self):
        mode_sel = self.mode_segmented.get()
        is_audio = "Audio" in mode_sel or "Musica" in mode_sel
        mode = "audio" if is_audio else "video"

        qual_sel = self.combo_quality.get()
        if is_audio:
            if "320" in qual_sel:
                quality = "320"
                audio_format = "mp3"
            elif "192" in qual_sel:
                quality = "192"
                audio_format = "mp3"
            elif "M4A" in qual_sel:
                quality = "best"
                audio_format = "m4a"
            elif "FLAC" in qual_sel:
                quality = "best"
                audio_format = "flac"
            elif "WAV" in qual_sel:
                quality = "best"
                audio_format = "wav"
            else:
                quality = "320"
                audio_format = "mp3"
        else:
            audio_format = "mp3"
            if "4K" in qual_sel or "Maxima" in qual_sel:
                quality = "best"
            elif "1080p" in qual_sel:
                quality = "1080"
            elif "720p" in qual_sel:
                quality = "720"
            elif "480p" in qual_sel:
                quality = "480"
            else:
                quality = "best"

        out_dir = self.entry_folder.get().strip() or self.output_directory
        os.makedirs(out_dir, exist_ok=True)

        return mode, quality, audio_format, out_dir

    def _perform_search(self):
        query = self.entry_search.get().strip()
        if not query:
            return

        self.btn_search.configure(state="disabled", text="Buscando...")
        self.lbl_search_status.configure(text="Buscando en linea...")
        self.btn_add_all_search.grid_remove()

        self.audio_player.stop()

        for widget in self.search_scroll.winfo_children():
            widget.destroy()

        self.search_result_cards.clear()

        def _bg_search():
            results = search_media(query, max_results=10)
            self.after(0, lambda: self._on_search_results(results))

        threading.Thread(target=_bg_search, daemon=True).start()

    def _on_search_results(self, results):
        self.btn_search.configure(state="normal", text="Buscar")
        if not results:
            self.lbl_search_status.configure(text="No se encontraron resultados.")
            lbl = ctk.CTkLabel(
                self.search_scroll,
                text="No encontramos coincidencias para esa busqueda.",
                font=ctk.CTkFont(size=12),
                text_color="#94a3b8"
            )
            lbl.pack(pady=40)
            return

        self.lbl_search_status.configure(text=f"Se encontraron {len(results)} resultados:")
        self.btn_add_all_search.grid()

        for res in results:
            card = SearchResultCard(
                self.search_scroll,
                res,
                on_add=self._add_from_search,
                on_preview=self._toggle_preview
            )
            card.pack(fill="x", expand=True, pady=3)
            self.search_result_cards.append(card)

    def _toggle_preview(self, result_data, card_ref):
        url = result_data['url']
        title = result_data.get('title', 'Cancion')
        uploader = result_data.get('uploader', '')

        if self.audio_player.is_playing_url(url):
            self.audio_player.stop()
            return

        def _on_status_change(status, cur_url, cur_title, pos, dur, idx, uploader_name):
            self.after(0, lambda: self._update_player_ui(status, cur_url, cur_title))

        self.audio_player.play(url, title, uploader, callback=_on_status_change)

    def _update_player_ui(self, status, cur_url, cur_title):
        for card in self.search_result_cards:
            if card.result['url'] == cur_url:
                card.set_preview_state(status)
            else:
                card.set_preview_state("stopped")

        if status in ["loading", "playing", "paused"]:
            short_t = cur_title[:40] + "..." if len(cur_title) > 40 else cur_title
            st_text = "Cargando audio..." if status == "loading" else f"Escuchando previa: {short_t}"
            self.lbl_preview_title.configure(text=st_text)
            self.preview_bar.grid()
        else:
            self.preview_bar.grid_remove()

    def _add_from_search(self, result_data, card_ref):
        mode, quality, audio_format, out_dir = self._get_current_download_config()

        item = DownloadItem(
            url=result_data['url'],
            mode=mode,
            quality=quality,
            output_dir=out_dir,
            title=result_data.get('title', 'Obteniendo información...')
        )
        item.audio_format = audio_format
        item.uploader = result_data.get('uploader', '')
        item.duration = result_data.get('duration', 0)

        with self.queue_manager.lock:
            self.queue_manager.items.append(item)

        if self.empty_label.winfo_exists():
            self.empty_label.pack_forget()

        download_card = DownloadCard(self.scroll_queue, item, on_cancel=self._cancel_item)
        download_card.pack(fill="x", expand=True, pady=4)
        self.cards[item.item_id] = download_card

        card_ref.mark_added()
        self._update_stats()

    def _add_all_search_results(self):
        for card in list(self.search_result_cards):
            if card.btn_add.cget("state") != "disabled":
                self._add_from_search(card.result, card)

    def _on_mode_change(self, selected_mode):
        if "Video" in selected_mode:
            self.lbl_quality.configure(text="Resolucion de Video:")
            self.combo_quality.configure(values=["Maxima Calidad (4K / 2K)", "1080p (Full HD)", "720p (HD)", "480p (SD)"])
            self.combo_quality.set("Maxima Calidad (4K / 2K)")
        else:
            self.lbl_quality.configure(text="Formato de Musica / Audio:")
            self.combo_quality.configure(values=["MP3 (320 kbps - Mejor Calidad)", "MP3 (192 kbps)", "M4A (AAC)", "FLAC (Sin Perdida)", "WAV"])
            self.combo_quality.set("MP3 (320 kbps - Mejor Calidad)")

    def _on_concurrent_change(self, value):
        val = value.split()[0]
        try:
            self.queue_manager.set_max_concurrent(int(val))
        except ValueError:
            pass

    def _choose_folder(self):
        folder = filedialog.askdirectory(initialdir=self.output_directory)
        if folder:
            self.output_directory = folder
            self.entry_folder.delete(0, "end")
            self.entry_folder.insert(0, folder)

    def _open_downloads_folder(self):
        folder = self.entry_folder.get().strip() or self.output_directory
        if os.path.exists(folder):
            if sys.platform == "win32":
                os.startfile(folder)
            else:
                subprocess.Popen(["xdg-open", folder])

    def _import_from_txt(self):
        file_path = filedialog.askopenfilename(filetypes=[("Archivos de texto", "*.txt")])
        if file_path and os.path.isfile(file_path):
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
                self.txt_urls.insert("end", "\n" + content)

    def _paste_clipboard(self):
        try:
            cb = self.clipboard_get()
            if cb:
                self.txt_urls.insert("end", "\n" + cb.strip() + "\n")
        except Exception:
            pass

    def _check_ffmpeg_status(self):
        if is_ffmpeg_available():
            path = get_ffmpeg_path()
            self.ffmpeg_status_lbl.configure(text=f"FFmpeg detectado ({os.path.basename(path)})", text_color="#15803d")
            self.ffmpeg_btn.grid_remove()
        else:
            self.ffmpeg_status_lbl.configure(text="FFmpeg no encontrado (requerido para MP3 y video HD)", text_color="#b45309")
            self.ffmpeg_btn.grid()

    def _start_ffmpeg_download(self):
        self.ffmpeg_btn.configure(state="disabled")
        self.ffmpeg_status_lbl.configure(text="Descargando FFmpeg...", text_color="#0f766e")

        def _on_progress(pct, msg):
            self.after(0, lambda: self.ffmpeg_status_lbl.configure(text=f"{msg} ({pct:.0f}%)"))

        def _on_complete(success, err):
            if success:
                self.after(0, lambda: self._check_ffmpeg_status())
            else:
                self.after(0, lambda: self.ffmpeg_status_lbl.configure(text=f"Error: {err}", text_color="#991b1b"))
                self.after(0, lambda: self.ffmpeg_btn.configure(state="normal"))

        download_ffmpeg(progress_callback=_on_progress, completion_callback=_on_complete)

    def _start_queue(self):
        raw_text = self.txt_urls.get("1.0", "end").strip()
        if not raw_text:
            messagebox.showwarning("Atencion", "Por favor ingresa al menos un enlace en el cuadro de texto.")
            return

        urls = [line.strip() for line in raw_text.splitlines() if line.strip() and not line.strip().startswith("#")]
        if not urls:
            messagebox.showwarning("Atencion", "No se encontraron enlaces validos.")
            return

        mode, quality, audio_format, out_dir = self._get_current_download_config()
        expand_playlists = self.var_expand_playlist.get()

        if self.empty_label.winfo_exists():
            self.empty_label.pack_forget()

        self.btn_links_start.configure(state="disabled", text="Analizando...")
        
        def _bg_add():
            new_items = self.queue_manager.add_items(
                urls=urls,
                mode=mode,
                quality=quality,
                audio_format=audio_format,
                output_dir=out_dir,
                expand_playlists=expand_playlists
            )
            self.after(0, lambda: self._on_items_added(new_items))

        threading.Thread(target=_bg_add, daemon=True).start()

    def _on_items_added(self, new_items):
        for item in new_items:
            card = DownloadCard(self.scroll_queue, item, on_cancel=self._cancel_item)
            card.pack(fill="x", expand=True, pady=4)
            self.cards[item.item_id] = card

        self.btn_links_start.configure(state="normal", text="Anadir e Iniciar Descargas")
        self.txt_urls.delete("1.0", "end")
        
        self.queue_manager.start()
        self._update_stats()

    def _start_queue_processing(self):
        self.queue_manager.start()
        self._update_stats()

    def _cancel_item(self, item_id):
        self.queue_manager.cancel_item(item_id)
        if item_id in self.cards:
            self.cards[item_id].update_ui()
        self._update_stats()

    def _stop_queue(self):
        self.queue_manager.cancel_all()
        for card in self.cards.values():
            card.update_ui()
        self._update_stats()

    def _clear_completed_cards(self):
        to_remove = []
        for item_id, card in self.cards.items():
            if card.item.status in ["Completado", "Cancelado"]:
                card.destroy()
                to_remove.append(item_id)
        for item_id in to_remove:
            del self.cards[item_id]

        self.queue_manager.clear_completed()

        if len(self.cards) == 0:
            self.empty_label.pack(pady=80)

        self._update_stats()

    def _on_download_progress(self, item: DownloadItem):
        def _gui_update():
            if item.item_id in self.cards:
                self.cards[item.item_id].update_ui()
            self._update_stats()

        self.after(0, _gui_update)

    def _update_stats(self):
        total = len(self.queue_manager.items)
        in_prog = sum(1 for item in self.queue_manager.items if item.status in ["Analizando", "Descargando", "Procesando"])
        completed = sum(1 for item in self.queue_manager.items if item.status == "Completado")
        errors = sum(1 for item in self.queue_manager.items if item.status == "Error")

        self.lbl_queue_title.configure(text=f"Cola de Descargas ({total})")
        self.lbl_stats.configure(
            text=f"Total: {total} | En Progreso: {in_prog} | Completados: {completed} | Errores: {errors}"
        )


def launch_app():
    app = MediaDownloaderApp()
    app.mainloop()


if __name__ == "__main__":
    launch_app()
