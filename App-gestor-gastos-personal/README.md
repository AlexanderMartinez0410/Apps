# Sistema Dinero — PWA de Finanzas Personales

PWA **Offline-First** mobile-first para registrar ingresos/egresos en menos de 1 minuto, visualizar métricas reales (disponible real descontando compromisos fijos y fondos en custodia intocables), gestionar deudas/abonos y sincronizar todo con Google Sheets vía Google Apps Script.

## Estructura del Proyecto

- `index.html`: PWA completa con 3 vistas (**Registrar**, **Resumen**, **Configuración**).
- `backend/google_apps_script.js`: Backend sin servidor para el Google Sheet `Control_Finanzas_Respuestas` (`1cFubMxZI8JoXQsk19ofT3-UKElFOdgDbAR9MBg9gH_A`).
- `manifest.json` / `sw.js` / `icon-*.png`: Soporte instalable en pantalla de inicio y caché offline.

## Arquitectura de Hojas en Google Sheets

El script crea e inicializa automáticamente 3 hojas:

1. **`Movimientos` (Libro Diario)**: `ID | Fecha/Hora | Tipo | Medio | Monto ($) | Categoría | Detalle | Creado ISO`
2. **`Configuracion`**: `Clave | Valor JSON | Actualizado` (categorías, medios, saldos iniciales `Efectivo`/`Banco`, ingresos fijos, gastos fijos, fondos en custodia)
3. **`Deudas`**: `ID | Tipo | Persona / Concepto | Capital ($) | Interés (%) | Interés ($) | Total con Interés ($) | Meses Totales | Meses Pagados | Meses Restantes | Cuota Mensual ($) | Abonado ($) | Saldo Pendiente ($) | Prioridad / Límite | Estado | Detalle | Actualizado`

> **Seguridad de tarjetas físicas**: Los datos de tarjetas físicas (número, vencimiento, CVV/PIN, fechas de corte/pago) se almacenan **únicamente en el `localStorage` del dispositivo** (`sistema_dinero_local_cards`) y nunca se envían a Google Sheets ni a respaldos JSON.

## Despliegue del Webhook (`/exec`)

1. Inicia sesión en Google con `alkut202@gmail.com`.
2. Abre el Google Sheet `Control_Finanzas_Respuestas` (`https://docs.google.com/spreadsheets/d/1cFubMxZI8JoXQsk19ofT3-UKElFOdgDbAR9MBg9gH_A`).
3. Ve a **Extensiones > Apps Script**.
4. Reemplaza el contenido con `backend/google_apps_script.js` y guarda.
5. Haz clic en **Implementar > Nueva implementación** (o **Administrar implementaciones** si actualizas una existente):
   - Tipo: **Aplicación web**
   - Ejecutar como: **Yo** (`alkut202@gmail.com`)
   - Quién tiene acceso: **Cualquier persona**
6. Copia la URL `/exec` y pégala en la pestaña **Configuración** de la PWA.
