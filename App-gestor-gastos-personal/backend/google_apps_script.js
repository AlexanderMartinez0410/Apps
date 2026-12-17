/**
 * ============================================================================
 * BACKEND SIN SERVIDOR: GOOGLE APPS SCRIPT PARA SISTEMA DINERO (PWA)
 * ============================================================================
 * Hoja de cálculo destino: Control_Finanzas_Respuestas
 * ID: 1cFubMxZI8JoXQsk19ofT3-UKElFOdgDbAR9MBg9gH_A
 * Cuenta propietaria: alkut202@gmail.com
 *
 * Hojas gestionadas automáticamente:
 *   1. Movimientos   -> Registro histórico con ID único para idempotencia
 *   2. Configuracion -> Categorías, medios, ingresos/gastos fijos y custodia
 *   3. Deudas        -> Cuentas por cobrar, cuentas por pagar y abonos
 * ============================================================================
 */

const SPREADSHEET_ID = '1cFubMxZI8JoXQsk19ofT3-UKElFOdgDbAR9MBg9gH_A';

const SHEET_NAMES = {
  MOVEMENTS: 'Movimientos',
  CONFIG: 'Configuracion',
  DEBTS: 'Deudas'
};

const HEADERS = {
  MOVEMENTS: [
    'ID',
    'Fecha/Hora',
    'Tipo',
    'Medio',
    'Monto ($)',
    'Categoría',
    'Detalle',
    'Creado ISO'
  ],
  CONFIG: ['Clave', 'Valor JSON', 'Actualizado'],
  DEBTS: [
    'ID',
    'Tipo',
    'Persona / Concepto',
    'Capital ($)',
    'Interés (%)',
    'Interés ($)',
    'Total con Interés ($)',
    'Meses Totales',
    'Meses Pagados',
    'Meses Restantes',
    'Cuota Mensual ($)',
    'Abonado ($)',
    'Saldo Pendiente ($)',
    'Prioridad / Límite',
    'Estado',
    'Detalle',
    'Actualizado',
    'Método Préstamo',
    'Devuelve Dinero',
    'Método Cobro',
    'Detalle Cobro'
  ]
};

const PROCESSED_IDS_KEY = 'PROCESSED_TX_IDS';
const PROCESSED_PAY_IDS_KEY = 'PROCESSED_PAY_IDS';
const MAX_STORED_IDS = 500;

const DEFAULT_CONFIG = {
  categories: {
    Egreso: [
      'Alimentación',
      'Transporte',
      'Estudio',
      'Hogar',
      'Salud',
      'Deuda',
      'Ayuda',
      'Social',
      'Compras',
      'Prestar dinero',
      'Varios'
    ],
    Ingreso: [
      'Sueldo / Trabajo',
      'Cobro préstamo',
      'Ventas',
      'Regalo',
      'Otro'
    ]
  },
  methods: ['Efectivo', 'Banco'],
  initialBalances: {
    Efectivo: 0,
    Banco: 0
  },
  fixedIncomes: [],
  fixedExpenses: [],
  custodyFunds: []
};

// ============================================================================
// ENDPOINTS HTTP (doGet / doPost)
// ============================================================================

/**
 * Endpoint GET para lectura de datos, métricas, configuración y healthcheck.
 * Rutas soportadas vía ?action=...:
 *   - health (default): estado del servicio
 *   - bootstrap / all : movimientos, métricas, deudas y configuración en 1 llamada
 *   - movements       : listado de movimientos (opcional: limit, tipo, from, to)
 *   - metrics         : resumen financiero y dinero disponible real
 *   - debts           : listado y totales de deudas
 *   - config          : configuración almacenada
 * @param {GoogleAppsScript.Events.DoGet} e
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'health').trim().toLowerCase();

    if (action === 'health') {
      const ss = getSpreadsheet();
      return createJsonResponse({
        status: 'ok',
        service: 'Sistema Dinero API',
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        sheets: ss.getSheets().map((s) => s.getName()),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'config') {
      return createJsonResponse({
        status: 'ok',
        config: readConfig(),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'movements') {
      const movements = readMovements(params);
      return createJsonResponse({
        status: 'ok',
        count: movements.length,
        movements: movements,
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'debts') {
      const debts = readDebts();
      return createJsonResponse({
        status: 'ok',
        debts: debts,
        summary: summarizeDebts(debts),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'metrics') {
      const config = readConfig();
      const movements = readMovements({});
      const debts = readDebts();
      return createJsonResponse({
        status: 'ok',
        metrics: computeMetrics(movements, config, debts),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'bootstrap' || action === 'all') {
      const config = readConfig();
      const allMovements = readMovements({});
      const debts = readDebts();
      const limit = parseInt(params.limit, 10);
      const movements =
        !isNaN(limit) && limit > 0 ? allMovements.slice(0, limit) : allMovements.slice(0, 200);

      return createJsonResponse({
        status: 'ok',
        config: config,
        movements: movements,
        debts: debts,
        metrics: computeMetrics(allMovements, config, debts),
        timestamp: new Date().toISOString()
      });
    }

    return createJsonResponse({
      status: 'error',
      message: 'Acción GET no reconocida: ' + action
    });
  } catch (error) {
    return createJsonResponse({
      status: 'error',
      message: error && error.message ? error.message : String(error)
    });
  }
}

/**
 * Endpoint POST principal para escritura transaccional, configuración, deudas y reset.
 * @param {GoogleAppsScript.Events.DoPost} e
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);

    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({
        status: 'error',
        message: 'No se recibió ningún payload en la petición POST.'
      });
    }

    const rawPayload = JSON.parse(e.postData.contents);

    // Compatibilidad directa con lotes o transacciones individuales sin campo action
    if (Array.isArray(rawPayload)) {
      return handleAddMovements(rawPayload);
    }

    if (rawPayload && typeof rawPayload === 'object' && !rawPayload.action) {
      const txs = Array.isArray(rawPayload.transactions)
        ? rawPayload.transactions
        : [rawPayload];
      return handleAddMovements(txs);
    }

    const action = String(rawPayload.action || '').trim().toLowerCase();

    switch (action) {
      case 'add_movements': {
        const txs = Array.isArray(rawPayload.transactions)
          ? rawPayload.transactions
          : rawPayload.transaction
          ? [rawPayload.transaction]
          : [];
        return handleAddMovements(txs);
      }

      case 'save_config':
        return handleSaveConfig(rawPayload.config || rawPayload);

      case 'upsert_debt':
        return handleUpsertDebt(rawPayload.debt || rawPayload);

      case 'pay_debt':
        return handlePayDebt(rawPayload);

      case 'pay_fixed_expense':
        return handlePayFixedExpense(rawPayload);

      case 'collect_fixed_income':
        return handleCollectFixedIncome(rawPayload);

      case 'delete_debt':
        return handleDeleteDebt(rawPayload.debtId || rawPayload.id);

      case 'reset_sheets':
        return handleResetSheets(rawPayload);

      default:
        return createJsonResponse({
          status: 'error',
          message: 'Acción POST no reconocida: ' + action
        });
    }
  } catch (error) {
    return createJsonResponse({
      status: 'error',
      message: error && error.message ? error.message : String(error)
    });
  } finally {
    lock.releaseLock();
  }
}

// ============================================================================
// MANEJADORES DE ESCRITURA
// ============================================================================

/**
 * Inserta movimientos en lote con control de idempotencia por ID.
 * @param {Array<Object>} transactions
 */
function handleAddMovements(transactions) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return createJsonResponse({
      status: 'ok',
      inserted: 0,
      skippedDuplicates: 0,
      message: 'Lote vacío, no se insertaron filas.'
    });
  }

  const sheet = getOrCreateSheet(SHEET_NAMES.MOVEMENTS, HEADERS.MOVEMENTS);
  const scriptProps = PropertiesService.getScriptProperties();
  const processedIdsRaw = scriptProps.getProperty(PROCESSED_IDS_KEY);
  let processedIds = processedIdsRaw ? JSON.parse(processedIdsRaw) : [];
  const processedSet = new Set(processedIds);

  // También verifica los IDs existentes en la hoja para idempotencia total
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const existingIds = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let r = 0; r < existingIds.length; r++) {
      const existingId = String(existingIds[r][0] || '').trim();
      if (existingId) processedSet.add(existingId);
    }
  }

  const rowsToInsert = [];
  const newlyProcessedIds = [];
  let skippedDuplicates = 0;

  for (let i = 0; i < transactions.length; i++) {
    const tx = transactions[i];
    if (!tx) continue;

    const txId = tx.id ? String(tx.id).trim() : generateId('tx');

    if (processedSet.has(txId)) {
      skippedDuplicates++;
      continue;
    }

    const isoString = tx.timestamp ? String(tx.timestamp) : new Date().toISOString();
    const timestamp = formatTimestamp(isoString);
    const tipo = normalizeMovementType(tx.tipoBase || tx.tipo);
    const metodo = normalizeMethod(tx.metodo || extractMethodFromTipo(tx.tipo));
    const monto = round2(parseNumber(tx.monto));
    const categoria = tx.categoria ? String(tx.categoria).trim() : 'Varios';
    const detalle = tx.detalle ? String(tx.detalle).trim() : '';

    rowsToInsert.push([txId, timestamp, tipo, metodo, monto, categoria, detalle, isoString]);

    processedSet.add(txId);
    newlyProcessedIds.push(txId);
  }

  if (rowsToInsert.length > 0) {
    const startRow = sheet.getLastRow() + 1;
    sheet
      .getRange(startRow, 1, rowsToInsert.length, HEADERS.MOVEMENTS.length)
      .setValues(rowsToInsert);
    sheet.getRange(startRow, 2, rowsToInsert.length, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sheet.getRange(startRow, 5, rowsToInsert.length, 1).setNumberFormat('#,##0.00');
  }

  if (newlyProcessedIds.length > 0) {
    processedIds = processedIds.concat(newlyProcessedIds);
    if (processedIds.length > MAX_STORED_IDS) {
      processedIds = processedIds.slice(processedIds.length - MAX_STORED_IDS);
    }
    scriptProps.setProperty(PROCESSED_IDS_KEY, JSON.stringify(processedIds));
  }

  return createJsonResponse({
    status: 'ok',
    inserted: rowsToInsert.length,
    skippedDuplicates: skippedDuplicates,
    processedIds: newlyProcessedIds,
    timestamp: new Date().toISOString()
  });
}

/**
 * Guarda la configuración completa o parcial en la hoja Configuracion.
 * @param {Object} incomingConfig
 */
function handleSaveConfig(incomingConfig) {
  const current = readConfig();
  const nextConfig = {
    categories: incomingConfig.categories || current.categories,
    methods: Array.isArray(incomingConfig.methods) && incomingConfig.methods.length > 0
      ? incomingConfig.methods
      : current.methods,
    initialBalances: incomingConfig.initialBalances && typeof incomingConfig.initialBalances === 'object'
      ? incomingConfig.initialBalances
      : current.initialBalances,
    fixedIncomes: Array.isArray(incomingConfig.fixedIncomes)
      ? incomingConfig.fixedIncomes
      : current.fixedIncomes,
    fixedExpenses: Array.isArray(incomingConfig.fixedExpenses)
      ? incomingConfig.fixedExpenses
      : current.fixedExpenses,
    custodyFunds: Array.isArray(incomingConfig.custodyFunds)
      ? incomingConfig.custodyFunds
      : current.custodyFunds
  };

  writeConfig(nextConfig);

  return createJsonResponse({
    status: 'ok',
    config: nextConfig,
    timestamp: new Date().toISOString()
  });
}

/**
 * Crea o actualiza una deuda en la hoja Deudas.
 * @param {Object} debtInput
 */
function handleUpsertDebt(debtInput) {
  if (!debtInput || !debtInput.persona) {
    return createJsonResponse({
      status: 'error',
      message: 'Se requiere persona/concepto para guardar la deuda.'
    });
  }

  const sheet = getOrCreateSheet(SHEET_NAMES.DEBTS, HEADERS.DEBTS);
  const debtId = debtInput.id ? String(debtInput.id).trim() : generateId('debt');
  const tipo = debtInput.tipo === 'Por Pagar' ? 'Por Pagar' : 'Por Cobrar';
  const persona = String(debtInput.persona).trim();
  const capital = round2(parseNumber(debtInput.capital));
  const interes = round2(Math.max(0, parseNumber(debtInput.interes)));
  const totalOriginalInput = parseNumber(debtInput.totalOriginal);
  const totalOriginal =
    totalOriginalInput > 0
      ? round2(totalOriginalInput)
      : round2(capital * (1 + interes / 100));
  const montoInteres = round2(Math.max(0, totalOriginal - capital));
  const mesesTotales = Math.max(1, Math.round(parseNumber(debtInput.mesesTotales) || 1));
  const mesesPagados = Math.min(mesesTotales, Math.max(0, Math.round(parseNumber(debtInput.mesesPagados) || 0)));
  const mesesRestantes = Math.max(0, mesesTotales - mesesPagados);
  const cuotaMensual = round2(totalOriginal / mesesTotales);
  const abonado = round2(Math.max(0, parseNumber(debtInput.abonado)));
  const saldoPendiente = round2(Math.max(0, totalOriginal - abonado));
  const prioridad = debtInput.prioridad ? String(debtInput.prioridad).trim() : 'Normal';
  const estado = saldoPendiente <= 0.005 ? 'Pagado' : 'Pendiente';
  const detalle = debtInput.detalle ? String(debtInput.detalle).trim() : '';
  const updatedIso = new Date().toISOString();
  const metodoPrestamo = debtInput.metodoPrestamo ? String(debtInput.metodoPrestamo).trim() : '';
  const devuelveDinero = debtInput.devuelveDinero === 'No' ? 'No' : 'Sí';
  const metodoCobro = debtInput.metodoCobro ? String(debtInput.metodoCobro).trim() : '';
  const detalleCobro = debtInput.detalleCobro ? String(debtInput.detalleCobro).trim() : '';
  const soloSincronizar = debtInput.soloSincronizar === true || debtInput.soloSincronizar === 'Sí';
  const recordMovement = Boolean(debtInput.recordMovement) && !soloSincronizar;
  const movementId = debtInput.movementId ? String(debtInput.movementId).trim() : '';

  const rowValues = [
    debtId,
    tipo,
    persona,
    capital,
    interes,
    montoInteres,
    totalOriginal,
    mesesTotales,
    mesesPagados,
    mesesRestantes,
    cuotaMensual,
    abonado,
    saldoPendiente,
    prioridad,
    estado,
    detalle,
    updatedIso,
    metodoPrestamo,
    devuelveDinero,
    metodoCobro,
    detalleCobro
  ];

  const rowIndex = findRowIndexById(sheet, debtId);
  if (rowIndex > 1) {
    sheet.getRange(rowIndex, 1, 1, HEADERS.DEBTS.length).setValues([rowValues]);
    formatDebtNumericColumns(sheet, rowIndex, 1);
  } else {
    const targetRow = sheet.getLastRow() + 1;
    sheet.getRange(targetRow, 1, 1, HEADERS.DEBTS.length).setValues([rowValues]);
    formatDebtNumericColumns(sheet, targetRow, 1);
  }

  let movementRecorded = false;
  if (recordMovement && capital > 0) {
    const isReceivable = tipo === 'Por Cobrar';
    const txPayload = {
      id: movementId || generateId('debt_tx'),
      timestamp: updatedIso,
      tipoBase: isReceivable ? 'Egreso' : 'Ingreso',
      metodo: normalizeMethod(metodoPrestamo || 'Efectivo'),
      monto: capital,
      categoria: isReceivable ? 'Prestar dinero' : 'Deuda',
      detalle:
        (isReceivable ? 'Préstamo a ' : 'Préstamo recibido de ') +
        persona +
        (detalle ? ' · ' + detalle : '')
    };
    handleAddMovements([txPayload]);
    movementRecorded = true;
  }

  return createJsonResponse({
    status: 'ok',
    debt: rowToDebtObject(rowValues),
    movementRecorded: movementRecorded,
    timestamp: updatedIso
  });
}

/**
 * Registra un abono a una deuda y opcionalmente genera el movimiento asociado.
 * @param {Object} payload
 */
function handlePayDebt(payload) {
  const debtId = payload && payload.debtId ? String(payload.debtId).trim() : '';
  const amount = round2(parseNumber(payload && payload.amount));
  const requestId = payload && (payload.requestId || payload.abonoId || payload.movementId)
    ? String(payload.requestId || payload.abonoId || payload.movementId).trim()
    : '';

  if (!debtId || amount <= 0) {
    return createJsonResponse({
      status: 'error',
      message: 'Se requiere debtId válido y monto mayor a 0.'
    });
  }

  const sheet = getOrCreateSheet(SHEET_NAMES.DEBTS, HEADERS.DEBTS);
  const rowIndex = findRowIndexById(sheet, debtId);
  if (rowIndex <= 1) {
    return createJsonResponse({
      status: 'error',
      message: 'No se encontró la deuda con ID: ' + debtId
    });
  }

  const scriptProps = PropertiesService.getScriptProperties();
  const processedPayRaw = scriptProps.getProperty(PROCESSED_PAY_IDS_KEY);
  let processedPayIds = processedPayRaw ? JSON.parse(processedPayRaw) : [];

  if (requestId && processedPayIds.indexOf(requestId) !== -1) {
    const existingRow = sheet.getRange(rowIndex, 1, 1, HEADERS.DEBTS.length).getValues()[0];
    return createJsonResponse({
      status: 'ok',
      duplicate: true,
      debt: rowToDebtObject(existingRow),
      timestamp: new Date().toISOString()
    });
  }

  const row = sheet.getRange(rowIndex, 1, 1, HEADERS.DEBTS.length).getValues()[0];
  const debt = rowToDebtObject(row);
  const newAbonado = round2(debt.abonado + amount);
  const newSaldo = round2(Math.max(0, debt.totalOriginal - newAbonado));
  const newEstado = newSaldo <= 0.005 ? 'Pagado' : 'Pendiente';
  const mesesAbonados = Math.max(0, Math.round(parseNumber(payload.mesesAbonados !== undefined ? payload.mesesAbonados : 1)));
  const newMesesPagados = newEstado === 'Pagado'
    ? debt.mesesTotales
    : Math.min(debt.mesesTotales, debt.mesesPagados + mesesAbonados);
  const newMesesRestantes = Math.max(0, debt.mesesTotales - newMesesPagados);
  const updatedIso = new Date().toISOString();
  const metodoCobro = payload.metodoCobro ? String(payload.metodoCobro).trim() : normalizeMethod(payload.metodo);
  const detalleCobroInput = payload.detalleCobro ? String(payload.detalleCobro).trim() : (payload.note ? String(payload.note).trim() : '');
  const detalleCobro = detalleCobroInput || debt.detalleCobro || '';

  const updatedRow = [
    debt.id,
    debt.tipo,
    debt.persona,
    debt.capital,
    debt.interes,
    debt.montoInteres,
    debt.totalOriginal,
    debt.mesesTotales,
    newMesesPagados,
    newMesesRestantes,
    debt.cuotaMensual,
    newAbonado,
    newSaldo,
    debt.prioridad,
    newEstado,
    debt.detalle,
    updatedIso,
    debt.metodoPrestamo || '',
    debt.devuelveDinero || 'Sí',
    metodoCobro,
    detalleCobro
  ];
  sheet.getRange(rowIndex, 1, 1, HEADERS.DEBTS.length).setValues([updatedRow]);
  formatDebtNumericColumns(sheet, rowIndex, 1);

  if (payload.recordMovement && metodoCobro !== 'Otro / No dinero') {
    const isReceivable = debt.tipo === 'Por Cobrar';
    const txPayload = {
      id: payload.movementId || generateId('abono'),
      timestamp: updatedIso,
      tipoBase: isReceivable ? 'Ingreso' : 'Egreso',
      metodo: normalizeMethod(metodoCobro),
      monto: amount,
      categoria: isReceivable ? 'Cobro préstamo' : 'Deuda',
      detalle:
        (detalleCobro ? detalleCobro + ' · ' : '') +
        (isReceivable ? 'Cobro a ' : 'Abono a ') +
        debt.persona
    };
    handleAddMovements([txPayload]);
  }

  if (requestId) {
    processedPayIds.push(requestId);
    if (processedPayIds.length > MAX_STORED_IDS) {
      processedPayIds = processedPayIds.slice(processedPayIds.length - MAX_STORED_IDS);
    }
    scriptProps.setProperty(PROCESSED_PAY_IDS_KEY, JSON.stringify(processedPayIds));
  }

  debt.abonado = newAbonado;
  debt.saldoPendiente = newSaldo;
  debt.mesesPagados = newMesesPagados;
  debt.mesesRestantes = newMesesRestantes;
  debt.estado = newEstado;
  debt.updatedAt = updatedIso;
  debt.metodoCobro = metodoCobro;
  debt.detalleCobro = detalleCobro;

  return createJsonResponse({
    status: 'ok',
    debt: debt,
    timestamp: updatedIso
  });
}

/**
 * Registra un abono parcial o total a un gasto fijo de forma idempotente
 * y genera el movimiento de egreso correspondiente en Movimientos.
 * @param {Object} payload
 */
function handlePayFixedExpense(payload) {
  const fixedExpenseId = payload && payload.fixedExpenseId ? String(payload.fixedExpenseId).trim() : '';
  const amount = round2(parseNumber(payload && payload.amount));
  const metodo = normalizeMethod((payload && payload.metodo) || 'Efectivo');
  const detalle = payload && payload.detalle ? String(payload.detalle).trim() : '';
  const categoria = payload && payload.categoria ? String(payload.categoria).trim() : 'Hogar';
  const abonoId = payload && payload.abonoId ? String(payload.abonoId).trim() : generateId('fe_abono');
  const movementId = payload && payload.movementId ? String(payload.movementId).trim() : generateId('fe_tx');
  const timestamp = payload && payload.timestamp ? String(payload.timestamp) : new Date().toISOString();
  const recordMovement = !payload || payload.recordMovement !== false;

  if (!fixedExpenseId || amount <= 0) {
    return createJsonResponse({
      status: 'error',
      message: 'Se requiere fixedExpenseId válido y monto mayor a 0.'
    });
  }

  const config = readConfig();
  const fixedExpenses = Array.isArray(config.fixedExpenses) ? config.fixedExpenses : [];
  let targetFe = null;
  for (let i = 0; i < fixedExpenses.length; i++) {
    if (fixedExpenses[i] && String(fixedExpenses[i].id) === fixedExpenseId) {
      targetFe = fixedExpenses[i];
      break;
    }
  }

  if (!targetFe) {
    return createJsonResponse({
      status: 'error',
      message: 'No se encontró el gasto fijo con ID: ' + fixedExpenseId
    });
  }

  if (!Array.isArray(targetFe.abonos)) targetFe.abonos = [];
  targetFe.pagado = round2(Math.max(0, parseNumber(targetFe.pagado)));
  const totalMonto = round2(parseNumber(targetFe.monto));

  const alreadyExists = targetFe.abonos.some(function (a) {
    return a && (String(a.id) === abonoId || String(a.txId) === movementId);
  });

  if (alreadyExists) {
    return createJsonResponse({
      status: 'ok',
      duplicate: true,
      fixedExpense: targetFe,
      config: config,
      timestamp: new Date().toISOString()
    });
  }

  targetFe.abonos.push({
    id: abonoId,
    fecha: timestamp,
    monto: amount,
    metodo: metodo,
    detalle: detalle,
    txId: movementId
  });
  targetFe.pagado = round2(targetFe.pagado + amount);
  if (targetFe.pagado >= totalMonto - 0.005) {
    targetFe.estado = 'Pagado';
  }

  writeConfig(config);

  if (recordMovement) {
    const txPayload = {
      id: movementId,
      timestamp: timestamp,
      tipoBase: 'Egreso',
      metodo: metodo,
      monto: amount,
      categoria: categoria,
      detalle: (targetFe.nombre || 'Gasto fijo') + (detalle ? ' · ' + detalle : '')
    };
    handleAddMovements([txPayload]);
  }

  return createJsonResponse({
    status: 'ok',
    duplicate: false,
    fixedExpense: targetFe,
    config: config,
    timestamp: new Date().toISOString()
  });
}

/**
 * Registra el cobro/validación de un ingreso fijo de forma idempotente
 * y genera el movimiento de ingreso correspondiente en Movimientos.
 * @param {Object} payload
 */
function handleCollectFixedIncome(payload) {
  const fixedIncomeId = payload && payload.fixedIncomeId ? String(payload.fixedIncomeId).trim() : '';
  const amount = round2(parseNumber(payload && payload.amount));
  const metodo = normalizeMethod((payload && payload.metodo) || 'Efectivo');
  const detalle = payload && payload.detalle ? String(payload.detalle).trim() : '';
  const categoria = payload && payload.categoria ? String(payload.categoria).trim() : 'Sueldo / Trabajo';
  const cobroId = payload && payload.cobroId ? String(payload.cobroId).trim() : generateId('fi_cobro');
  const movementId = payload && payload.movementId ? String(payload.movementId).trim() : generateId('fi_tx');
  const timestamp = payload && payload.timestamp ? String(payload.timestamp) : new Date().toISOString();
  const recordMovement = !payload || payload.recordMovement !== false;

  if (!fixedIncomeId || amount <= 0) {
    return createJsonResponse({
      status: 'error',
      message: 'Se requiere fixedIncomeId válido y monto mayor a 0.'
    });
  }

  const config = readConfig();
  const fixedIncomes = Array.isArray(config.fixedIncomes) ? config.fixedIncomes : [];
  let targetFi = null;
  for (let i = 0; i < fixedIncomes.length; i++) {
    if (fixedIncomes[i] && String(fixedIncomes[i].id) === fixedIncomeId) {
      targetFi = fixedIncomes[i];
      break;
    }
  }

  if (!targetFi) {
    return createJsonResponse({
      status: 'error',
      message: 'No se encontró el ingreso fijo con ID: ' + fixedIncomeId
    });
  }

  if (!Array.isArray(targetFi.cobros)) targetFi.cobros = [];

  const alreadyExists = targetFi.cobros.some(function (c) {
    return c && (String(c.id) === cobroId || String(c.txId) === movementId);
  });

  if (alreadyExists) {
    return createJsonResponse({
      status: 'ok',
      duplicate: true,
      fixedIncome: targetFi,
      config: config,
      timestamp: new Date().toISOString()
    });
  }

  targetFi.cobros.push({
    id: cobroId,
    fecha: timestamp,
    monto: amount,
    metodo: metodo,
    detalle: detalle,
    txId: movementId
  });
  targetFi.estado = 'Cobrado';

  writeConfig(config);

  if (recordMovement) {
    const txPayload = {
      id: movementId,
      timestamp: timestamp,
      tipoBase: 'Ingreso',
      metodo: metodo,
      monto: amount,
      categoria: categoria,
      detalle: (targetFi.nombre || 'Ingreso fijo') + (detalle ? ' · ' + detalle : '')
    };
    handleAddMovements([txPayload]);
  }

  return createJsonResponse({
    status: 'ok',
    duplicate: false,
    fixedIncome: targetFi,
    config: config,
    timestamp: new Date().toISOString()
  });
}

/**
 * Elimina una deuda por ID.
 * @param {string} debtId
 */
function handleDeleteDebt(debtId) {
  const cleanId = debtId ? String(debtId).trim() : '';
  if (!cleanId) {
    return createJsonResponse({
      status: 'error',
      message: 'Se requiere debtId.'
    });
  }

  const sheet = getOrCreateSheet(SHEET_NAMES.DEBTS, HEADERS.DEBTS);
  const rowIndex = findRowIndexById(sheet, cleanId);
  if (rowIndex <= 1) {
    return createJsonResponse({
      status: 'error',
      message: 'Deuda no encontrada.'
    });
  }

  sheet.deleteRow(rowIndex);
  return createJsonResponse({
    status: 'ok',
    deletedId: cleanId,
    timestamp: new Date().toISOString()
  });
}

/**
 * Acción explícita y segura para limpiar e inicializar hojas en cero.
 * Requiere payload.confirm === 'RESET_ALL_DATA'.
 * @param {Object} payload
 */
function handleResetSheets(payload) {
  if (!payload || payload.confirm !== 'RESET_ALL_DATA') {
    return createJsonResponse({
      status: 'error',
      message: 'Confirmación inválida. Se requiere confirm: "RESET_ALL_DATA".'
    });
  }

  const allowedTargets = [SHEET_NAMES.MOVEMENTS, SHEET_NAMES.DEBTS, SHEET_NAMES.CONFIG];
  const requested = Array.isArray(payload.targets) && payload.targets.length > 0
    ? payload.targets
    : [SHEET_NAMES.MOVEMENTS];

  const resetDone = [];

  for (let i = 0; i < requested.length; i++) {
    const name = String(requested[i]);
    if (allowedTargets.indexOf(name) === -1) continue;

    const headerList =
      name === SHEET_NAMES.MOVEMENTS
        ? HEADERS.MOVEMENTS
        : name === SHEET_NAMES.DEBTS
        ? HEADERS.DEBTS
        : HEADERS.CONFIG;

    const sheet = getOrCreateSheet(name, headerList);
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.deleteRows(2, lastRow - 1);
    }

    if (name === SHEET_NAMES.MOVEMENTS) {
      PropertiesService.getScriptProperties().deleteProperty(PROCESSED_IDS_KEY);
    }
    if (name === SHEET_NAMES.DEBTS) {
      PropertiesService.getScriptProperties().deleteProperty(PROCESSED_PAY_IDS_KEY);
    }
    if (name === SHEET_NAMES.CONFIG) {
      writeConfig(DEFAULT_CONFIG);
    }
    resetDone.push(name);
  }

  return createJsonResponse({
    status: 'ok',
    resetSheets: resetDone,
    timestamp: new Date().toISOString()
  });
}

// ============================================================================
// LECTURA Y CÁLCULO DE MÉTRICAS
// ============================================================================

/**
 * Lee los movimientos desde la hoja Movimientos en orden más reciente primero.
 * @param {Object} params
 */
function readMovements(params) {
  const sheet = getOrCreateSheet(SHEET_NAMES.MOVEMENTS, HEADERS.MOVEMENTS);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.MOVEMENTS.length).getValues();
  const filterTipo = params && params.tipo ? String(params.tipo).trim().toLowerCase() : '';
  const fromDate = params && params.from ? new Date(params.from) : null;
  const toDate = params && params.to ? new Date(params.to) : null;

  const list = [];
  for (let i = values.length - 1; i >= 0; i--) {
    const row = values[i];
    const id = String(row[0] || '').trim();
    const rawTs = row[1];
    const iso = row[7]
      ? String(row[7])
      : rawTs instanceof Date
      ? rawTs.toISOString()
      : String(rawTs || '');
    const tipo = normalizeMovementType(row[2]);
    const metodo = normalizeMethod(row[3]);
    const monto = round2(parseNumber(row[4]));
    const categoria = String(row[5] || 'Varios').trim();
    const detalle = String(row[6] || '').trim();

    if (filterTipo && tipo.toLowerCase() !== filterTipo) continue;

    if (fromDate && !isNaN(fromDate.getTime())) {
      const d = new Date(iso);
      if (!isNaN(d.getTime()) && d < fromDate) continue;
    }
    if (toDate && !isNaN(toDate.getTime())) {
      const d = new Date(iso);
      if (!isNaN(d.getTime()) && d > toDate) continue;
    }

    list.push({
      id: id,
      timestamp: iso,
      tipoBase: tipo,
      metodo: metodo,
      tipo: tipo + ' (' + metodo + ')',
      monto: monto,
      categoria: categoria,
      detalle: detalle
    });
  }

  const limit = params && params.limit ? parseInt(params.limit, 10) : 0;
  return !isNaN(limit) && limit > 0 ? list.slice(0, limit) : list;
}

/**
 * Lee la configuración desde la hoja Configuracion (o inicializa por defecto).
 */
function readConfig() {
  const sheet = getOrCreateSheet(SHEET_NAMES.CONFIG, HEADERS.CONFIG);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    writeConfig(DEFAULT_CONFIG);
    return JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  }

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.CONFIG.length).getValues();
  const config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));

  for (let i = 0; i < values.length; i++) {
    const key = String(values[i][0] || '').trim();
    const rawJson = String(values[i][1] || '').trim();
    if (!key || !rawJson) continue;
    try {
      config[key] = JSON.parse(rawJson);
    } catch (err) {
      // Ignora entradas corruptas y mantiene el valor por defecto
    }
  }

  return config;
}

/**
 * Persiste todas las claves de configuración en la hoja Configuracion.
 * @param {Object} configObj
 */
function writeConfig(configObj) {
  const sheet = getOrCreateSheet(SHEET_NAMES.CONFIG, HEADERS.CONFIG);
  const keys = ['categories', 'methods', 'initialBalances', 'fixedIncomes', 'fixedExpenses', 'custodyFunds'];
  const nowIso = new Date().toISOString();
  const rows = keys.map((k) => [k, JSON.stringify(configObj[k] !== undefined ? configObj[k] : DEFAULT_CONFIG[k]), nowIso]);

  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.deleteRows(2, lastRow - 1);
  }
  sheet.getRange(2, 1, rows.length, HEADERS.CONFIG.length).setValues(rows);
}

/**
 * Lee las deudas desde la hoja Deudas.
 */
function readDebts() {
  const sheet = getOrCreateSheet(SHEET_NAMES.DEBTS, HEADERS.DEBTS);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.DEBTS.length).getValues();
  const list = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    if (!row[0] && !row[2]) continue;
    list.push(rowToDebtObject(row));
  }
  return list;
}

/**
 * Calcula métricas consolidadas y dinero disponible real.
 * @param {Array<Object>} movements
 * @param {Object} config
 * @param {Array<Object>} debts
 */
function computeMetrics(movements, config, debts) {
  let totalIngresos = 0;
  let totalEgresos = 0;
  const porMedio = {};
  const porCategoria = { Egreso: {}, Ingreso: {} };
  const initialBalances = (config && config.initialBalances) || { Efectivo: 0, Banco: 0 };

  const methods = (config && config.methods) || ['Efectivo', 'Banco'];
  for (let m = 0; m < methods.length; m++) {
    const mName = methods[m];
    const initVal = round2(parseNumber(initialBalances[mName]));
    porMedio[mName] = { saldoInicial: initVal, ingresos: 0, egresos: 0, neto: 0, esperado: initVal };
  }

  for (let i = 0; i < movements.length; i++) {
    const tx = movements[i];
    const monto = parseNumber(tx.monto);
    const isIncome = tx.tipoBase === 'Ingreso';
    const medio = tx.metodo || 'Efectivo';
    const cat = tx.categoria || 'Varios';

    if (!porMedio[medio]) {
      const initVal = round2(parseNumber(initialBalances[medio]));
      porMedio[medio] = { saldoInicial: initVal, ingresos: 0, egresos: 0, neto: 0, esperado: initVal };
    }

    if (isIncome) {
      totalIngresos += monto;
      porMedio[medio].ingresos = round2(porMedio[medio].ingresos + monto);
      porCategoria.Ingreso[cat] = round2((porCategoria.Ingreso[cat] || 0) + monto);
    } else {
      totalEgresos += monto;
      porMedio[medio].egresos = round2(porMedio[medio].egresos + monto);
      porCategoria.Egreso[cat] = round2((porCategoria.Egreso[cat] || 0) + monto);
    }
    porMedio[medio].neto = round2(porMedio[medio].ingresos - porMedio[medio].egresos);
    porMedio[medio].esperado = round2(porMedio[medio].saldoInicial + porMedio[medio].neto);
  }

  totalIngresos = round2(totalIngresos);
  totalEgresos = round2(totalEgresos);
  const balanceNeto = round2(totalIngresos - totalEgresos);

  const fixedIncomes = (config && config.fixedIncomes) || [];
  let ingresosFijosMensuales = 0;
  for (let i = 0; i < fixedIncomes.length; i++) {
    if (fixedIncomes[i] && fixedIncomes[i].activo !== false) {
      ingresosFijosMensuales += parseNumber(fixedIncomes[i].monto);
    }
  }

  const fixedExpenses = (config && config.fixedExpenses) || [];
  let compromisosFijosPendientes = 0;
  for (let i = 0; i < fixedExpenses.length; i++) {
    const fe = fixedExpenses[i];
    if (fe && fe.activo !== false && fe.estado !== 'Pagado') {
      const monto = round2(parseNumber(fe.monto));
      const pagado = round2(Math.max(0, parseNumber(fe.pagado)));
      compromisosFijosPendientes += Math.max(0, round2(monto - pagado));
    }
  }

  const custodyFunds = (config && config.custodyFunds) || [];
  let fondosCustodia = 0;
  for (let i = 0; i < custodyFunds.length; i++) {
    const cf = custodyFunds[i];
    if (cf && cf.intocable !== false) {
      fondosCustodia += parseNumber(cf.monto);
    }
  }

  compromisosFijosPendientes = round2(compromisosFijosPendientes);
  fondosCustodia = round2(fondosCustodia);

  let efectivoEsperado = porMedio.Efectivo ? porMedio.Efectivo.esperado : round2(parseNumber(initialBalances.Efectivo));
  let bancoTotalEsperado = porMedio.Banco ? porMedio.Banco.esperado : round2(parseNumber(initialBalances.Banco));
  let otrosMediosEsperado = 0;
  Object.keys(porMedio).forEach((k) => {
    if (k !== 'Efectivo' && k !== 'Banco') {
      otrosMediosEsperado = round2(otrosMediosEsperado + porMedio[k].esperado);
    }
  });

  const bancoPropio = round2(bancoTotalEsperado - fondosCustodia);
  const disponibleReal = round2(efectivoEsperado + bancoPropio + otrosMediosEsperado);

  return {
    totalIngresos: totalIngresos,
    totalEgresos: totalEgresos,
    balanceNeto: balanceNeto,
    efectivoEsperado: efectivoEsperado,
    bancoTotalEsperado: bancoTotalEsperado,
    bancoPropio: bancoPropio,
    ingresosFijosMensuales: round2(ingresosFijosMensuales),
    compromisosFijosPendientes: compromisosFijosPendientes,
    fondosCustodia: fondosCustodia,
    disponibleReal: disponibleReal,
    porMedio: porMedio,
    porCategoria: porCategoria,
    deudasResumen: summarizeDebts(debts || [])
  };
}

function summarizeDebts(debts) {
  let totalPorCobrar = 0;
  let totalPorPagar = 0;
  let countPorCobrar = 0;
  let countPorPagar = 0;

  for (let i = 0; i < debts.length; i++) {
    const d = debts[i];
    if (d.estado === 'Pagado' || d.saldoPendiente <= 0) continue;
    if (d.tipo === 'Por Cobrar') {
      totalPorCobrar += d.saldoPendiente;
      countPorCobrar++;
    } else {
      totalPorPagar += d.saldoPendiente;
      countPorPagar++;
    }
  }

  return {
    totalPorCobrar: round2(totalPorCobrar),
    totalPorPagar: round2(totalPorPagar),
    countPorCobrar: countPorCobrar,
    countPorPagar: countPorPagar
  };
}

// ============================================================================
// UTILIDADES
// ============================================================================

function getSpreadsheet() {
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (err) {
    // Fallback a openById cuando corre como script independiente
  }
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

function getOrCreateSheet(sheetName, headerList) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headerList);
    const headerRange = sheet.getRange(1, 1, 1, headerList.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#18181b');
    headerRange.setFontColor('#fafafa');
    sheet.setFrozenRows(1);
  } else if (sheet.getLastColumn() < headerList.length) {
    const startCol = sheet.getLastColumn() + 1;
    const missing = headerList.slice(startCol - 1);
    const missingRange = sheet.getRange(1, startCol, 1, missing.length);
    missingRange.setValues([missing]);
    missingRange.setFontWeight('bold');
    missingRange.setBackground('#18181b');
    missingRange.setFontColor('#fafafa');
  }
  return sheet;
}

function findRowIndexById(sheet, targetId) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === targetId) {
      return i + 2;
    }
  }
  return -1;
}

function rowToDebtObject(row) {
  // Soporte compatible con esquema nuevo (17 cols) y esquema legado (12 cols)
  const isNewSchema = row.length >= 17 || (row.length >= 14 && (row[14] === 'Pagado' || row[14] === 'Pendiente'));
  if (!isNewSchema) {
    const capital = round2(parseNumber(row[3]));
    const interes = round2(parseNumber(row[4]));
    const totalOriginal = round2(parseNumber(row[5]));
    const abonado = round2(parseNumber(row[6]));
    const saldoPendiente = round2(parseNumber(row[7]));
    return {
      id: String(row[0] || '').trim(),
      tipo: row[1] === 'Por Pagar' ? 'Por Pagar' : 'Por Cobrar',
      persona: String(row[2] || '').trim(),
      capital: capital,
      interes: interes,
      montoInteres: round2(Math.max(0, totalOriginal - capital)),
      totalOriginal: totalOriginal,
      mesesTotales: 1,
      mesesPagados: saldoPendiente <= 0.005 ? 1 : 0,
      mesesRestantes: saldoPendiente <= 0.005 ? 0 : 1,
      cuotaMensual: totalOriginal,
      abonado: abonado,
      saldoPendiente: saldoPendiente,
      prioridad: String(row[8] || 'Normal').trim(),
      estado: String(row[9] || 'Pendiente').trim(),
      detalle: String(row[10] || '').trim(),
      updatedAt: row[11] ? String(row[11]) : ''
    };
  }

  const capital = round2(parseNumber(row[3]));
  const interes = round2(parseNumber(row[4]));
  const montoInteres = round2(parseNumber(row[5]));
  const totalOriginal = round2(parseNumber(row[6]));
  const mesesTotales = Math.max(1, Math.round(parseNumber(row[7]) || 1));
  const mesesPagados = Math.min(mesesTotales, Math.max(0, Math.round(parseNumber(row[8]) || 0)));
  const mesesRestantes = Math.max(0, mesesTotales - mesesPagados);
  const cuotaMensual = round2(parseNumber(row[10]) || totalOriginal / mesesTotales);

  return {
    id: String(row[0] || '').trim(),
    tipo: row[1] === 'Por Pagar' ? 'Por Pagar' : 'Por Cobrar',
    persona: String(row[2] || '').trim(),
    capital: capital,
    interes: interes,
    montoInteres: montoInteres,
    totalOriginal: totalOriginal,
    mesesTotales: mesesTotales,
    mesesPagados: mesesPagados,
    mesesRestantes: mesesRestantes,
    cuotaMensual: cuotaMensual,
    abonado: round2(parseNumber(row[11])),
    saldoPendiente: round2(parseNumber(row[12])),
    prioridad: String(row[13] || 'Normal').trim(),
    estado: String(row[14] || 'Pendiente').trim(),
    detalle: String(row[15] || '').trim(),
    updatedAt: row[16] ? String(row[16]) : '',
    metodoPrestamo: row[17] ? String(row[17]).trim() : '',
    devuelveDinero: row[18] === 'No' ? 'No' : 'Sí',
    metodoCobro: row[19] ? String(row[19]).trim() : '',
    detalleCobro: row[20] ? String(row[20]).trim() : ''
  };
}

function formatDebtNumericColumns(sheet, startRow, numRows) {
  sheet.getRange(startRow, 4, numRows, 4).setNumberFormat('#,##0.00');
  sheet.getRange(startRow, 8, numRows, 3).setNumberFormat('0');
  sheet.getRange(startRow, 11, numRows, 3).setNumberFormat('#,##0.00');
}

function normalizeMovementType(rawTipo) {
  const s = String(rawTipo || '').trim().toLowerCase();
  return s.indexOf('ingreso') === 0 ? 'Ingreso' : 'Egreso';
}

function normalizeMethod(rawMethod) {
  const s = String(rawMethod || '').trim();
  const lower = s.toLowerCase();
  if (!lower || lower === 'efectivo') return 'Efectivo';
  if (lower === 'banco' || lower === 'tarjeta' || lower === 'tarjeta/banco') return 'Banco';
  return s;
}

function extractMethodFromTipo(rawTipo) {
  const s = String(rawTipo || '');
  const match = s.match(/\(([^)]+)\)/);
  return match && match[1] ? match[1].trim() : 'Efectivo';
}

function formatTimestamp(isoString) {
  if (!isoString) return new Date();
  const parsed = new Date(isoString);
  return isNaN(parsed.getTime()) ? String(isoString) : parsed;
}

function parseNumber(val) {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const n = parseFloat(String(val || '0').replace(',', '.'));
  return isNaN(n) ? 0 : n;
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function generateId(prefix) {
  return (prefix || 'id') + '_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
}

function createJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON
  );
}
