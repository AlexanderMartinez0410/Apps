import yt_dlp

def search_media(query: str, max_results: int = 10) -> list[dict]:
    """
    Busca videos/canciones mediante yt-dlp usando palabras clave, título o parte de la letra.
    Retorna una lista de diccionarios con la información de cada resultado.
    """
    query = query.strip()
    if not query:
        return []

    # Si el usuario ya pegó un enlace directo http/https
    if query.startswith(('http://', 'https://', 'www.')):
        direct_url = query if query.startswith('http') else f'https://{query}'
        return [{
            'id': direct_url,
            'title': direct_url,
            'uploader': '',
            'duration': 0,
            'duration_str': '--:--',
            'url': direct_url,
            'platform': 'Enlace Directo'
        }]

    search_query = f"ytsearch{max_results}:{query}"
    ydl_opts = {
        'extract_flat': True,
        'skip_download': True,
        'quiet': True,
        'no_warnings': True,
        'ignoreerrors': True,
    }

    results = []
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(search_query, download=False)
            if info and 'entries' in info and info['entries'] is not None:
                for entry in info['entries']:
                    if not entry:
                        continue
                    
                    vid_id = entry.get('id')
                    url = entry.get('url') or entry.get('webpage_url')
                    if not url and vid_id:
                        url = f"https://www.youtube.com/watch?v={vid_id}"
                    elif url and not url.startswith('http'):
                        url = f"https://www.youtube.com/watch?v={url}"

                    if not url:
                        continue

                    dur = entry.get('duration')
                    dur_str = "--:--"
                    if dur:
                        try:
                            dur_int = int(dur)
                            m, s = divmod(dur_int, 60)
                            h, m = divmod(m, 60)
                            dur_str = f"{h:02d}:{m:02d}:{s:02d}" if h > 0 else f"{m:02d}:{s:02d}"
                        except Exception:
                            dur_str = "--:--"

                    results.append({
                        'id': vid_id or url,
                        'title': entry.get('title') or 'Sin título',
                        'uploader': entry.get('uploader') or entry.get('channel') or 'Desconocido',
                        'duration': dur or 0,
                        'duration_str': dur_str,
                        'url': url,
                        'platform': 'YouTube'
                    })
    except Exception:
        pass

    return results
