// Estado de la aplicación
let sessions = [];
let currentAppVersion = '1.3.66'; // Versión actual de la app
let editingSessionId = null; // ID de la sesión que se está editando (null si no hay ninguna)
let currentStatsPeriod = 'year'; // Período actual para las estadísticas: 'all', 'week', 'month', 'year'
let historyViewMode = 'compact'; // 'detailed' | 'compact' para el historial de sesiones
let carrerasView = 'list'; // 'list' | 'chart' en la sección Carreras
let carrerasChartWide = false; // gráfico a pantalla completa, en horizontal si el móvil sigue en vertical
let equipmentView = 'list'; // 'list' | 'chart' en la sección Equipos
let equipmentChartWide = false; // gráfico a pantalla completa, en horizontal si el móvil sigue en vertical
let equipChartDatesBound = false;
let historyTypeFilter = ''; // '' = todos, 'entrenamiento' | 'series' | 'carrera'
let charts = {}; // Objeto para almacenar las instancias de las gráficas
let equipmentList = []; // Lista de equipos disponibles
let marcas = []; // Mejores marcas por carrera (id = session id de tipo carrera)
let records = []; // Récords (incluidos en runmetrics.json)
let editingRecordIndex = null; // Índice en records[] al editar (null = nuevo)
const RUNMETRICS_FILENAME = 'runmetrics.json';
const GITHUB_TOKEN_STORAGE_KEY = 'runningGitHubToken';
const GITHUB_REPO = 'ivanulisescl/running';
let planningPlans = []; // Planificaciones por carrera
let selectedPlanningPlanId = null; // ID del plan seleccionado
let planningOpenBlocks = new Set(); // Bloques abiertos en la vista de planificación
const PLANNING_PLANS_STORAGE_KEY = 'runningPlanningPlans';
const PLANNING_SELECTED_PLAN_STORAGE_KEY = 'runningPlanningSelectedPlanId';
const WEIGHT_STORAGE_KEY = 'runningWeight';
let planningEditingPlanId = null;
let planningFormDayFormat = 'legacy';
let weightEntries = []; // { date, kg } // ID del plan en edición (null = nuevo)
let pesoViewMode = 'table'; // 'table' | 'chart'
let totalDistanceSelectedYear = new Date().getFullYear(); // Año seleccionado para Distancia total (por mes)
let totalElevationSelectedYear = new Date().getFullYear(); // Año seleccionado para Desnivel acumulado (por mes)
let typeSelectedYear = new Date().getFullYear(); // Año seleccionado para Tipo de entrenamiento
let locationsSelectedYear = new Date().getFullYear(); // Año seleccionado para Lugares
let paceSelectedYear = new Date().getFullYear(); // Año seleccionado para Evolución del ritmo (por mes)
let activitiesSelectedMonth = (() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
})(); // Mes seleccionado para Actividades (por día)

// Inicialización
document.addEventListener('DOMContentLoaded', () => {
    loadEquipment();
    loadSessions();
    loadMarcas();
    loadRecords();
    loadPlanningPlans();
    loadWeight();
    loadRunmetricsFromRepoIfEmpty();
    persistSiteStorage();
    loadGitHubToken();
    setupForm();
    setupSessionFormPlanning();
    setupNewSessionButton();
    setupNavigationButtons();
    setupStatsFilters();
    setupTotalDistanceYearSelector();
    setupTotalElevationYearSelector();
    setupTypeYearSelector();
    setupLocationsYearSelector();
    setupPaceYearSelector();
    setupActivitiesMonthSelector();
    setupEquipmentSection();
    setupMarcaForm();
    setupCarrerasChart();
    setupRecordForm();
    setupHistoryViewToggle();
    setupHistoryTypeFilter();
    setupMenu();
    setupVersionsSection();
    setupSync();
    setupGarminImport();
    setupPlanningSection();
    setupPesoSection();
    setupFuerzaSection();
    updateStats();
    setupPWA();
    setupVersionCheck();
    setTodayDate();
    updateSubmitButton();
});

// Hacer deleteEquipment y updateEquipment disponibles globalmente para onclick
window.deleteEquipment = function(index) {
    const eq = equipmentList[index];
    const name = eq ? getEquipmentName(eq) : '';
    if (confirm(`¿Estás seguro de que quieres eliminar "${name}"?`)) {
        equipmentList.splice(index, 1);
        saveEquipment();
        renderEquipmentList();
        updateEquipmentSelect();
    }
};
// updateEquipment ya es global (function declaration). No envolverla: el wrapper
// se llamaba a sí mismo y el cambio de estado no llegaba a guardarse.

// Establecer fecha de hoy por defecto
function setTodayDate() {
    const dateInput = document.getElementById('date');
    const today = new Date().toISOString().split('T')[0];
    dateInput.value = today;
}

// Configurar formulario
function setupForm() {
    const form = document.getElementById('sessionForm');
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        addSession();
    });
    
    // Configurar botón cancelar
    const cancelBtn = document.getElementById('cancelBtn');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            cancelForm();
        });
    }
}

function setupSessionFormPlanning() {
    const root = document.getElementById('sessionPlanningAssign');
    if (!root || root.__planningFormBound) return;
    root.__planningFormBound = true;

    const checkbox = document.getElementById('addToPlanning');
    const planSelect = document.getElementById('sessionPlanningPlan');
    const weekSelect = document.getElementById('sessionPlanningWeek');
    const daySelect = document.getElementById('sessionPlanningDay');
    const dateInput = document.getElementById('date');
    const typeSelect = document.getElementById('type');

    const refresh = (opts = {}) => refreshSessionFormPlanningUI(opts);

    if (checkbox) {
        checkbox.addEventListener('change', () => refresh({ preserveSelection: true }));
    }
    if (planSelect) {
        planSelect.addEventListener('change', () => {
            const planId = Number(planSelect.value);
            if (Number.isFinite(planId) && planId > 0) {
                selectedPlanningPlanId = planId;
                savePlanningPlans();
            }
            refresh({ preserveSelection: false });
        });
    }
    if (weekSelect) {
        weekSelect.addEventListener('change', () => refresh({ preserveSelection: true, weekChanged: true }));
    }
    if (daySelect) {
        daySelect.addEventListener('change', () => refresh({ preserveSelection: true }));
    }
    if (dateInput) {
        dateInput.addEventListener('change', () => refresh({ preserveSelection: false }));
    }
    if (typeSelect) {
        typeSelect.addEventListener('change', () => refresh({ preserveSelection: true }));
    }

    refresh({ preserveSelection: false });
}

function getPlanningWeekIndexForDate(plan, dateIso) {
    if (!plan || !dateIso) return null;
    const start = new Date(plan.startDate + 'T00:00:00');
    const date = new Date(String(dateIso).slice(0, 10) + 'T00:00:00');
    if (Number.isNaN(start.getTime()) || Number.isNaN(date.getTime())) return null;
    const diffDays = Math.floor((date - start) / (24 * 60 * 60 * 1000));
    if (diffDays < 0) return null;
    const weekIndex = Math.floor(diffDays / 7) + 1;
    if (weekIndex < 1 || weekIndex > plan.weeks) return null;
    return weekIndex;
}

function isPlanningSlotFree(plan, week, day) {
    if (!plan) return false;
    const key = planningKey(week, day);
    const sid = Number((plan.assignments || {})[key]);
    return !(Number.isFinite(sid) && sid > 0);
}

/** Primer día libre de una semana del plan (1..daysPerWeek), o null si todos están ocupados. */
function firstFreePlanningDayInWeek(plan, weekIndex) {
    if (!plan || !weekIndex) return null;
    const days = isWorkoutPlan(plan)
        ? clampPlanningDays((plan.schedule?.[weekIndex - 1] || []).length || plan.daysPerWeek)
        : plan.daysPerWeek;
    for (let d = 1; d <= days; d++) {
        if (isPlanningSlotFree(plan, weekIndex, d)) return d;
    }
    return null;
}

/**
 * Propone semana (según la fecha de la sesión) y el primer día de esa semana
 * que aún no tenga un entrenamiento asignado.
 */
function proposePlanningSlot(plan, dateIso) {
    if (!plan) return null;
    const week = getPlanningWeekIndexForDate(plan, dateIso);
    if (!week) return null;
    const day = firstFreePlanningDayInWeek(plan, week);
    return { week, day, free: day !== null };
}

function formatPlanningWeekLabel(weekIndex) {
    return `Semana ${weekIndex}`;
}

function formatPlanningWeekStart(date) {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yy = String(date.getFullYear()).slice(-2);
    return `${dd}/${mm}/${yy}`;
}

function refreshSessionFormPlanningUI(opts = {}) {
    const preserveSelection = !!opts.preserveSelection;
    const weekChanged = !!opts.weekChanged;
    const root = document.getElementById('sessionPlanningAssign');
    const fields = document.getElementById('sessionPlanningFields');
    const checkbox = document.getElementById('addToPlanning');
    const planSelect = document.getElementById('sessionPlanningPlan');
    const weekSelect = document.getElementById('sessionPlanningWeek');
    const daySelect = document.getElementById('sessionPlanningDay');
    if (!root || !fields || !checkbox || !planSelect || !weekSelect || !daySelect) return;

    const isEditing = editingSessionId !== null;
    const plans = (planningPlans || []).slice().sort((a, b) => a.raceDate.localeCompare(b.raceDate));

    if (isEditing || !plans.length) {
        root.style.display = 'none';
        checkbox.checked = false;
        return;
    }

    root.style.display = '';
    const prevPlanId = preserveSelection ? Number(planSelect.value) : null;
    const prevWeek = preserveSelection ? Number(weekSelect.value) : null;
    const prevDay = preserveSelection ? Number(daySelect.value) : null;

    planSelect.innerHTML = plans.map(p => {
        const selected = (prevPlanId && p.id === prevPlanId) || (!prevPlanId && p.id === selectedPlanningPlanId) ? 'selected' : '';
        const label = p.raceName;
        return `<option value="${p.id}" ${selected}>${escapeHtml(label)}</option>`;
    }).join('');

    let plan = plans.find(p => p.id === Number(planSelect.value)) || getSelectedPlanningPlan() || plans[0];
    if (plan && Number(planSelect.value) !== plan.id) planSelect.value = String(plan.id);

    const dateIso = document.getElementById('date')?.value || '';
    const proposal = proposePlanningSlot(plan, dateIso);

    const inRange = !!getPlanningWeekIndexForDate(plan, dateIso);
    if (!preserveSelection) {
        checkbox.checked = inRange;
    }

    fields.style.display = checkbox.checked ? '' : 'none';
    if (!checkbox.checked) return;

    let selectedWeek = 1;
    if (preserveSelection && Number.isFinite(prevWeek) && prevWeek >= 1 && prevWeek <= plan.weeks) {
        selectedWeek = prevWeek;
    } else if (proposal && proposal.week) {
        selectedWeek = proposal.week;
    } else {
        selectedWeek = getPlanningWeekIndexForDate(plan, dateIso) || 1;
    }

    weekSelect.innerHTML = Array.from({ length: plan.weeks }, (_, i) => {
        const w = i + 1;
        const selected = w === selectedWeek ? 'selected' : '';
        return `<option value="${w}" ${selected}>${escapeHtml(formatPlanningWeekLabel(w))}</option>`;
    }).join('');
    weekSelect.value = String(selectedWeek);

    // Día: primer hueco libre de la semana (o el que el usuario ya eligió)
    let selectedDay = 1;
    const weekDays = isWorkoutPlan(plan)
        ? clampPlanningDays((plan.schedule?.[selectedWeek - 1] || []).length || plan.daysPerWeek)
        : plan.daysPerWeek;
    if (preserveSelection && !weekChanged && Number.isFinite(prevDay) && prevDay >= 1 && prevDay <= weekDays) {
        selectedDay = prevDay;
    } else if (!weekChanged && proposal && proposal.week === selectedWeek && proposal.day) {
        selectedDay = proposal.day;
    } else {
        selectedDay = firstFreePlanningDayInWeek(plan, selectedWeek) || 1;
    }

    daySelect.innerHTML = Array.from({ length: weekDays }, (_, i) => {
        const d = i + 1;
        const selected = d === selectedDay ? 'selected' : '';
        return `<option value="${d}" ${selected}>Día ${d}</option>`;
    }).join('');
    daySelect.value = String(selectedDay);
}

function assignSessionToPlanningFromForm(sessionId) {
    const checkbox = document.getElementById('addToPlanning');
    if (!checkbox || !checkbox.checked || editingSessionId !== null) return false;

    const planId = Number(document.getElementById('sessionPlanningPlan')?.value);
    const week = Number(document.getElementById('sessionPlanningWeek')?.value);
    const day = Number(document.getElementById('sessionPlanningDay')?.value);
    const plan = (planningPlans || []).find(p => p.id === planId);
    if (!plan || !Number.isFinite(sessionId) || sessionId <= 0) return false;
    if (!Number.isFinite(week) || week < 1 || week > plan.weeks) return false;
    const weekDays = isWorkoutPlan(plan)
        ? clampPlanningDays((plan.schedule?.[week - 1] || []).length || plan.daysPerWeek)
        : plan.daysPerWeek;
    if (!Number.isFinite(day) || day < 1 || day > weekDays) return false;

    const key = planningKey(week, day);
    plan.assignments = plan.assignments || {};

    // Quitar la sesión si ya estaba en otro hueco del mismo plan
    Object.keys(plan.assignments).forEach(k => {
        if (Number(plan.assignments[k]) === sessionId) delete plan.assignments[k];
    });

    plan.assignments[key] = sessionId;
    selectedPlanningPlanId = plan.id;
    savePlanningPlans();
    if (typeof renderPlanning === 'function') {
        try { renderPlanning(); } catch (_) { /* vista puede no estar montada */ }
    }
    return true;
}

// Secciones que se muestran/ocultan con los botones del header
const MAIN_SECTIONS = {
    newSession: { btnId: 'newSessionBtn', sectionId: 'sessionFormSection' },
    stats: { btnId: 'statsBtn', sectionId: 'statsSection' },
    history: { btnId: 'historyBtn', sectionId: 'historySection' },
    equipment: { btnId: 'equipmentBtn', sectionId: 'equipmentSection' },
    marcas: { btnId: 'marcasBtn', sectionId: 'marcasSection' },
    records: { btnId: 'recordsBtn', sectionId: 'recordsSection' },
    planning: { btnId: 'planningBtn', sectionId: 'planningSection' },
    peso: { btnId: 'pesoBtn', sectionId: 'pesoSection' },
    fuerza: { btnId: 'fuerzaBtn', sectionId: 'fuerzaSection' }
};

function hideAllMainSections() {
    document.querySelectorAll('.main-section').forEach(el => {
        if (el) el.style.display = 'none';
    });
}

function showSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (!section) return;
    hideAllMainSections();
    section.style.display = 'block';
}

function scrollToSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (!section) return;
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Esperar a que el layout aplique el display:block antes de hacer scroll
    requestAnimationFrame(() => {
        section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
}

function toggleSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (!section) return;
    const isVisible = section.style.display !== 'none';
    if (isVisible) {
        section.style.display = 'none';
    } else {
        hideAllMainSections();
        section.style.display = 'block';
        scrollToSection(sectionId);
    }
    closeEquipmentChartWideIfHidden();
}

function setActiveNavButton(activeBtnId) {
    ['newSessionBtn', 'statsBtn', 'historyBtn', 'equipmentBtn', 'marcasBtn', 'recordsBtn', 'planningBtn', 'pesoBtn', 'fuerzaBtn'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.classList.toggle('active', id === activeBtnId);
    });
}

// Configurar botón "Nueva sesión"
function setupNewSessionButton() {
    const newSessionBtn = document.getElementById('newSessionBtn');
    const sessionFormSection = document.getElementById('sessionFormSection');
    if (!newSessionBtn || !sessionFormSection) return;

    newSessionBtn.addEventListener('click', () => {
        if (editingSessionId !== null) {
            editingSessionId = null;
            resetForm();
        }
        const selectedEquipment = localStorage.getItem('selectedEquipment') || '';
        const equipoField = document.getElementById('equipo');
        if (equipoField) equipoField.value = selectedEquipment;
        toggleSection('sessionFormSection');
        setActiveNavButton(sessionFormSection.style.display !== 'none' ? 'newSessionBtn' : null);
        if (sessionFormSection.style.display !== 'none') {
            refreshSessionFormPlanningUI({ preserveSelection: false });
        }
    });
}

// Configurar botones de navegación (Estadísticas, Historial y Equipo)
function setupNavigationButtons() {
    const statsBtn = document.getElementById('statsBtn');
    const historyBtn = document.getElementById('historyBtn');
    const equipmentBtn = document.getElementById('equipmentBtn');
    const recordsBtn = document.getElementById('recordsBtn');
    const planningBtn = document.getElementById('planningBtn');
    const statsSection = document.getElementById('statsSection');
    const historySection = document.getElementById('historySection');
    const equipmentSection = document.getElementById('equipmentSection');
    const recordsSection = document.getElementById('recordsSection');
    const planningSection = document.getElementById('planningSection');

    if (statsBtn && statsSection) {
        statsBtn.addEventListener('click', () => {
            toggleSection('statsSection');
            setActiveNavButton(statsSection.style.display !== 'none' ? 'statsBtn' : null);
        });
    }
    if (historyBtn && historySection) {
        historyBtn.addEventListener('click', () => {
            toggleSection('historySection');
            setActiveNavButton(historySection.style.display !== 'none' ? 'historyBtn' : null);
        });
    }
    if (equipmentBtn && equipmentSection) {
        equipmentBtn.addEventListener('click', () => {
            toggleSection('equipmentSection');
            setActiveNavButton(equipmentSection.style.display !== 'none' ? 'equipmentBtn' : null);
            if (equipmentSection.style.display !== 'none' && equipmentView === 'chart') renderEquipmentChart();
        });
    }
    if (recordsBtn && recordsSection) {
        recordsBtn.addEventListener('click', () => {
            toggleSection('recordsSection');
            setActiveNavButton(recordsSection.style.display !== 'none' ? 'recordsBtn' : null);
            if (recordsSection.style.display !== 'none') renderRecords();
        });
    }
    if (planningBtn && planningSection) {
        planningBtn.addEventListener('click', () => {
            const willOpen = planningSection.style.display === 'none';
            if (willOpen) planningOpenBlocks.clear();
            toggleSection('planningSection');
            setActiveNavButton(planningSection.style.display !== 'none' ? 'planningBtn' : null);
            if (planningSection.style.display !== 'none') renderPlanning();
        });
    }
    const pesoBtn = document.getElementById('pesoBtn');
    const pesoSection = document.getElementById('pesoSection');
    if (pesoBtn && pesoSection) {
        pesoBtn.addEventListener('click', () => {
            toggleSection('pesoSection');
            setActiveNavButton(pesoSection.style.display !== 'none' ? 'pesoBtn' : null);
            if (pesoSection.style.display !== 'none') renderPeso();
        });
    }
    const fuerzaBtn = document.getElementById('fuerzaBtn');
    const fuerzaSection = document.getElementById('fuerzaSection');
    if (fuerzaBtn && fuerzaSection) {
        fuerzaBtn.addEventListener('click', () => {
            toggleSection('fuerzaSection');
            setActiveNavButton(fuerzaSection.style.display !== 'none' ? 'fuerzaBtn' : null);
        });
    }
    const marcasBtn = document.getElementById('marcasBtn');
    const marcasSection = document.getElementById('marcasSection');
    if (marcasBtn && marcasSection) {
        marcasBtn.addEventListener('click', () => {
            toggleSection('marcasSection');
            setActiveNavButton(marcasSection.style.display !== 'none' ? 'marcasBtn' : null);
            renderMarcas();
        });
    }
}

function saveRecords() {
    localStorage.setItem('runningRecords', JSON.stringify(records));
}

function loadRecords() {
    const saved = localStorage.getItem('runningRecords');
    if (!saved) return;
    try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
            records = parsed;
            renderRecords();
        }
    } catch (_) {}
}

function loadWeight() {
    const saved = localStorage.getItem(WEIGHT_STORAGE_KEY);
    if (!saved) return;
    try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
            weightEntries = parsed
                .filter(e => e && typeof e.date === 'string' && typeof e.kg === 'number')
                .map(e => ({ ...e, id: e.id != null ? e.id : Date.now() + Math.random() }));
        }
    } catch (_) {}
}

function saveWeight() {
    localStorage.setItem(WEIGHT_STORAGE_KEY, JSON.stringify(weightEntries));
}

function updatePesoViewButtons() {
    const btnTable = document.getElementById('pesoViewTable');
    const btnChart = document.getElementById('pesoViewChart');
    if (!btnTable || !btnChart) return;
    btnTable.classList.toggle('active', pesoViewMode === 'table');
    btnChart.classList.toggle('active', pesoViewMode === 'chart');
}

function renderPeso() {
    updatePesoViewButtons();
    if (pesoViewMode === 'chart') {
        renderPesoChart();
    } else {
        renderPesoTable();
    }
}

function renderPesoTable() {
    const container = document.getElementById('pesoContent');
    if (!container) return;

    if (charts.pesoChart) {
        charts.pesoChart.destroy();
        charts.pesoChart = null;
    }

    if (!Array.isArray(weightEntries) || weightEntries.length === 0) {
        container.innerHTML = '<p class="empty-state">No hay registros. Pulsa Añadir para registrar tu peso.</p>';
        return;
    }

    const sorted = [...weightEntries].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const rowsHtml = sorted.map((e) => {
        const date = escapeHtml(String(e.date ?? '—'));
        const kg = escapeHtml(String(Number(e.kg).toFixed(1)));
        const id = e.id != null ? String(e.id) : '';
        return `
            <tr>
                <td>${date}</td>
                <td class="peso-col-kg">${kg} kg</td>
                <td class="peso-col-actions">
                    <button type="button" class="peso-delete-btn" data-id="${id}" title="Eliminar">×</button>
                </td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <div class="peso-table-wrapper-inner">
            <table class="peso-table">
                <thead>
                    <tr>
                        <th scope="col">Fecha</th>
                        <th scope="col" class="peso-col-kg">Peso (kg)</th>
                        <th scope="col"></th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>
        </div>
    `;

    container.querySelectorAll('.peso-delete-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-id');
            const origIdx = weightEntries.findIndex(w => String(w.id) === id || (id === '' && w.id == null));
            if (origIdx >= 0) {
                weightEntries.splice(origIdx, 1);
                saveWeight();
                renderPeso();
            }
        });
    });
}

function renderPesoChart() {
    const container = document.getElementById('pesoContent');
    if (!container) return;

    if (!Array.isArray(weightEntries) || weightEntries.length === 0) {
        if (charts.pesoChart) {
            charts.pesoChart.destroy();
            charts.pesoChart = null;
        }
        container.innerHTML = '<p class="empty-state">No hay registros. Pulsa Añadir para registrar tu peso.</p>';
        return;
    }

    container.innerHTML = `
        <div class="peso-chart-wrapper">
            <canvas id="pesoChart" aria-label="Evolución del peso"></canvas>
        </div>
    `;

    const sorted = [...weightEntries]
        .filter(e => e && e.date && Number.isFinite(Number(e.kg)))
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    const labels = sorted.map(e => {
        const d = new Date(e.date + 'T00:00:00');
        if (isNaN(d.getTime())) return String(e.date);
        return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
    });
    const data = sorted.map(e => Number(e.kg));
    const dataMin = Math.min(...data);
    const dataMax = Math.max(...data);
    let yMin = Math.floor(dataMin / 5) * 5;
    const yMax = Math.ceil(dataMax / 5) * 5;
    if (dataMin - yMin < 0.05) yMin -= 5;

    const ctx = document.getElementById('pesoChart');
    if (!ctx) return;

    if (charts.pesoChart) charts.pesoChart.destroy();

    charts.pesoChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'Peso (kg)',
                data,
                borderColor: '#4A90E2',
                backgroundColor: 'rgba(74, 144, 226, 0.15)',
                pointBackgroundColor: '#4A90E2',
                pointBorderColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 5,
                tension: 0.3,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: {
                    min: yMin,
                    max: yMax,
                    title: { display: true, text: 'kg' },
                    ticks: {
                        stepSize: 5,
                        callback: (value) => {
                            const v = typeof value === 'number' ? value : parseFloat(value);
                            return isFinite(v) ? String(Math.round(v)) : value;
                        }
                    }
                },
                x: {
                    ticks: { maxRotation: 45, minRotation: 0 }
                }
            }
        }
    });
}

function setupPesoSection() {
    const addBtn = document.getElementById('pesoAddBtn');
    const btnTable = document.getElementById('pesoViewTable');
    const btnChart = document.getElementById('pesoViewChart');
    const formCard = document.getElementById('pesoFormCard');
    const form = document.getElementById('pesoForm');
    const cancelBtn = document.getElementById('pesoCancelBtn');
    const dateInput = document.getElementById('pesoDate');
    const kgInput = document.getElementById('pesoKg');

    if (btnTable) {
        btnTable.addEventListener('click', () => {
            if (pesoViewMode === 'table') return;
            pesoViewMode = 'table';
            renderPeso();
        });
    }
    if (btnChart) {
        btnChart.addEventListener('click', () => {
            if (pesoViewMode === 'chart') return;
            pesoViewMode = 'chart';
            renderPeso();
        });
    }

    if (addBtn && formCard) {
        addBtn.addEventListener('click', () => {
            formCard.style.display = formCard.style.display === 'none' ? 'block' : 'none';
            if (formCard.style.display === 'block' && dateInput) {
                dateInput.value = new Date().toISOString().split('T')[0];
                if (kgInput) kgInput.value = '';
            }
        });
    }
    if (cancelBtn && formCard) {
        cancelBtn.addEventListener('click', () => {
            formCard.style.display = 'none';
        });
    }
    if (form && dateInput && kgInput) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const date = dateInput.value.trim();
            const kg = parseFloat(kgInput.value);
            if (!date || !Number.isFinite(kg) || kg < 20 || kg > 300) return;
            weightEntries.push({ id: Date.now() + Math.random(), date, kg });
            saveWeight();
            formCard.style.display = 'none';
            renderPeso();
        });
    }
}

function setupFuerzaSection() {
    const abdomenBtn = document.getElementById('fuerzaAbdomenBtn');
    const piernasBtn = document.getElementById('fuerzaPiernasBtn');
    const tecnicaBtn = document.getElementById('fuerzaTecnicaBtn');
    const abdomenPanel = document.getElementById('fuerzaAbdomenPanel');
    const piernasPanel = document.getElementById('fuerzaPiernasPanel');
    const tecnicaPanel = document.getElementById('fuerzaTecnicaPanel');
    const fuerzaSection = document.getElementById('fuerzaSection');
    const fuerzaBtn = document.getElementById('fuerzaBtn');
    const instrStrength = document.getElementById('fuerzaInstrStrength');
    const instrTecnica = document.getElementById('fuerzaInstrTecnica');
    if (!abdomenBtn || !piernasBtn || !tecnicaBtn || !abdomenPanel || !piernasPanel || !tecnicaPanel) return;

    const FUERZA_TIMER_STRENGTH_MS = 30000;
    const FUERZA_TIMER_TECNICA_MS = 15000;
    let fuerzaTimerTotalMs = FUERZA_TIMER_STRENGTH_MS;
    const timerEl = document.getElementById('fuerzaTimer');
    const timerDisplay = document.getElementById('fuerzaTimerDisplay');
    const timerToggle = document.getElementById('fuerzaTimerToggle');
    const timerReset = document.getElementById('fuerzaTimerReset');

    let fuerzaTimerInterval = null;
    let fuerzaTimerEndTime = null;
    let fuerzaTimerRemainingMs = fuerzaTimerTotalMs;
    let fuerzaBeepAudioContext = null;

    function playFuerzaTimerBeep() {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            if (!fuerzaBeepAudioContext || fuerzaBeepAudioContext.state === 'closed') {
                fuerzaBeepAudioContext = new Ctx();
            }
            const ctx = fuerzaBeepAudioContext;
            const runBeep = () => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = 'sine';
                osc.frequency.value = 880;
                const t0 = ctx.currentTime;
                gain.gain.setValueAtTime(0.001, t0);
                gain.gain.linearRampToValueAtTime(0.2, t0 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
                osc.start(t0);
                osc.stop(t0 + 0.3);
            };
            if (ctx.state === 'suspended') {
                ctx.resume().then(runBeep).catch(() => {});
            } else {
                runBeep();
            }
        } catch (e) { /* ignore */ }
    }

    function formatFuerzaTimer(ms) {
        const totalSec = Math.max(0, Math.ceil(ms / 1000));
        const m = Math.floor(totalSec / 60);
        const sec = totalSec % 60;
        return `${m}:${String(sec).padStart(2, '0')}`;
    }

    function refreshFuerzaTimerDisplay() {
        if (!timerDisplay) return;
        const showMs = fuerzaTimerEndTime != null
            ? Math.max(0, fuerzaTimerEndTime - Date.now())
            : fuerzaTimerRemainingMs;
        timerDisplay.textContent = formatFuerzaTimer(showMs);
    }

    function stopFuerzaTimerInterval() {
        if (fuerzaTimerInterval != null) {
            clearInterval(fuerzaTimerInterval);
            fuerzaTimerInterval = null;
        }
    }

    function pauseFuerzaTimer() {
        if (fuerzaTimerEndTime != null) {
            fuerzaTimerRemainingMs = Math.max(0, fuerzaTimerEndTime - Date.now());
            fuerzaTimerEndTime = null;
        }
        stopFuerzaTimerInterval();
        if (timerToggle) timerToggle.textContent = 'Iniciar';
        if (timerEl) timerEl.classList.remove('fuerza-timer--running');
    }

    function resetFuerzaTimer() {
        pauseFuerzaTimer();
        fuerzaTimerRemainingMs = fuerzaTimerTotalMs;
        fuerzaTimerEndTime = null;
        if (timerEl) timerEl.classList.remove('fuerza-timer--done');
        refreshFuerzaTimerDisplay();
    }

    function onFuerzaTimerComplete() {
        pauseFuerzaTimer();
        fuerzaTimerRemainingMs = 0;
        refreshFuerzaTimerDisplay();
        if (timerEl) timerEl.classList.add('fuerza-timer--done');
        playFuerzaTimerBeep();
        try {
            if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
        } catch (e) { /* ignore */ }
    }

    function tickFuerzaTimer() {
        if (fuerzaSection && fuerzaSection.style.display === 'none') {
            pauseFuerzaTimer();
            return;
        }
        const left = fuerzaTimerEndTime != null ? Math.max(0, fuerzaTimerEndTime - Date.now()) : fuerzaTimerRemainingMs;
        refreshFuerzaTimerDisplay();
        if (left <= 0 && fuerzaTimerEndTime != null) {
            onFuerzaTimerComplete();
        }
    }

    function startFuerzaTimer() {
        if (fuerzaTimerEndTime != null) return;
        if (fuerzaTimerRemainingMs <= 0) fuerzaTimerRemainingMs = fuerzaTimerTotalMs;
        fuerzaTimerEndTime = Date.now() + fuerzaTimerRemainingMs;
        if (timerEl) {
            timerEl.classList.add('fuerza-timer--running');
            timerEl.classList.remove('fuerza-timer--done');
        }
        if (timerToggle) timerToggle.textContent = 'Pausar';
        stopFuerzaTimerInterval();
        fuerzaTimerInterval = setInterval(tickFuerzaTimer, 250);
        tickFuerzaTimer();
    }

    if (timerToggle && timerReset && timerDisplay) {
        refreshFuerzaTimerDisplay();
        timerToggle.addEventListener('click', () => {
            if (fuerzaTimerEndTime != null) {
                pauseFuerzaTimer();
            } else {
                startFuerzaTimer();
            }
        });
        timerReset.addEventListener('click', () => resetFuerzaTimer());
    }

    function loadYoutubeEmbedsIn(panel) {
        if (!panel) return;
        panel.querySelectorAll('iframe[data-src]').forEach((iframe) => {
            const url = iframe.getAttribute('data-src');
            if (url && !iframe.getAttribute('src')) {
                iframe.setAttribute('src', url);
            }
        });
    }

    function setFuerzaTab(which) {
        const isAbdomen = which === 'abdomen';
        const isPiernas = which === 'piernas';
        const isTecnica = which === 'tecnica';
        abdomenBtn.classList.toggle('is-active', isAbdomen);
        piernasBtn.classList.toggle('is-active', isPiernas);
        tecnicaBtn.classList.toggle('is-active', isTecnica);
        abdomenBtn.setAttribute('aria-selected', isAbdomen ? 'true' : 'false');
        piernasBtn.setAttribute('aria-selected', isPiernas ? 'true' : 'false');
        tecnicaBtn.setAttribute('aria-selected', isTecnica ? 'true' : 'false');
        abdomenPanel.style.display = isAbdomen ? 'block' : 'none';
        piernasPanel.style.display = isPiernas ? 'block' : 'none';
        tecnicaPanel.style.display = isTecnica ? 'block' : 'none';
        if (instrStrength) instrStrength.style.display = isTecnica ? 'none' : 'block';
        if (instrTecnica) instrTecnica.style.display = isTecnica ? 'block' : 'none';

        fuerzaTimerTotalMs = isTecnica ? FUERZA_TIMER_TECNICA_MS : FUERZA_TIMER_STRENGTH_MS;
        resetFuerzaTimer();

        const panel = isAbdomen ? abdomenPanel : isPiernas ? piernasPanel : tecnicaPanel;
        loadYoutubeEmbedsIn(panel);
    }

    abdomenBtn.addEventListener('click', () => setFuerzaTab('abdomen'));
    piernasBtn.addEventListener('click', () => setFuerzaTab('piernas'));
    tecnicaBtn.addEventListener('click', () => setFuerzaTab('tecnica'));

    if (fuerzaBtn && fuerzaSection) {
        fuerzaBtn.addEventListener('click', () => {
            requestAnimationFrame(() => {
                if (fuerzaSection.style.display === 'none') {
                    pauseFuerzaTimer();
                    return;
                }
                const panel = abdomenPanel.style.display !== 'none'
                    ? abdomenPanel
                    : piernasPanel.style.display !== 'none'
                        ? piernasPanel
                        : tecnicaPanel;
                loadYoutubeEmbedsIn(panel);
            });
        });
    }
}

function normalizeSessionFromExternal(s) {
    if (!s || typeof s !== 'object') return null;

    // Migración básica de tiempo
    if (!s.timeInMinutes && typeof s.time === 'number') {
        s.timeInMinutes = s.time;
        s.time = minutesToTime(s.time);
    } else if (!s.timeInMinutes && typeof s.time === 'string') {
        s.timeInMinutes = timeToMinutes(s.time);
    }

    if (s.elevationGain === undefined) s.elevationGain = 0;
    if (s.elevationLoss === undefined) s.elevationLoss = 0;
    if (s.equipo === undefined) s.equipo = '';
    if (!('localizacion' in s) || s.localizacion === undefined) {
        s.localizacion = (s.notes || '').trim();
    }
    return s;
}

function coerceRunmetricsPayload(data) {
    // Formato legacy: array de sesiones
    if (Array.isArray(data)) {
        return { sessionsArr: data, carrerasArr: [], recordsArr: [], weightArr: [] };
    }

    // Formato nuevo: { sessions, carreras, records }
    if (data && typeof data === 'object') {
        const sessionsArr = Array.isArray(data.sessions)
            ? data.sessions
            : (Array.isArray(data.sesiones) ? data.sesiones : []);
        const carrerasArr = Array.isArray(data.carreras) ? data.carreras : [];
        const recordsArr = Array.isArray(data.records) ? data.records : [];
        const weightArr = Array.isArray(data.weight) ? data.weight : [];

        const hasPlanning = !!(data.planning && typeof data.planning === 'object');
        if (!sessionsArr.length && !carrerasArr.length && !recordsArr.length && !hasPlanning) {
            throw new Error(`Archivo inválido: faltan sessions/carreras/records/planning en ${RUNMETRICS_FILENAME}`);
        }

        return { sessionsArr, carrerasArr, recordsArr, weightArr };
    }

    throw new Error(`Archivo inválido: formato no reconocido (${RUNMETRICS_FILENAME})`);
}

async function fetchRunmetricsFromRepo() {
    const cacheBust = '?t=' + Date.now();
    const res = await fetch('./' + RUNMETRICS_FILENAME + cacheBust, { cache: 'no-store' });
    if (!res.ok) throw new Error(`No se encontró ${RUNMETRICS_FILENAME} en el repositorio`);
    return await res.json();
}

// Si el dispositivo está vacío, trae runmetrics.json del repo como "seed"
async function loadRunmetricsFromRepoIfEmpty() {
    const hasLocal =
        (Array.isArray(sessions) && sessions.length > 0) ||
        (Array.isArray(marcas) && marcas.length > 0) ||
        (Array.isArray(records) && records.length > 0) ||
        (Array.isArray(planningPlans) && planningPlans.length > 0);
    if (hasLocal) return;

    try {
        const data = await fetchRunmetricsFromRepo();
        const { sessionsArr, carrerasArr, recordsArr, weightArr } = coerceRunmetricsPayload(data);

        sessions = (sessionsArr || [])
            .map(normalizeSessionFromExternal)
            .filter(Boolean);
        marcas = (carrerasArr || []).filter(Boolean).map(m => ({ ...m }));
        records = (recordsArr || []).filter(Boolean).map(r => ({ ...r }));
        if (weightArr && weightArr.length > 0) {
            weightEntries = weightArr
                .filter(w => w && typeof w.date === 'string' && typeof w.kg === 'number')
                .map(w => ({ id: Date.now() + Math.random(), date: w.date, kg: w.kg }));
            saveWeight();
        }
        if (data && typeof data === 'object' && data.planning && typeof data.planning === 'object') {
            const plansRaw = Array.isArray(data.planning.plans) ? data.planning.plans : [];
            planningPlans = plansRaw.map(normalizePlanningPlan).filter(Boolean);
            selectedPlanningPlanId = data.planning.selectedPlanId ? Number(data.planning.selectedPlanId) : null;
            if (!selectedPlanningPlanId || !planningPlans.some(p => p.id === selectedPlanningPlanId)) {
                selectedPlanningPlanId = planningPlans.length ? planningPlans[planningPlans.length - 1].id : null;
            }
        }
        if (data && typeof data === 'object' && Array.isArray(data.equipment)) {
            equipmentList = data.equipment.map(normalizeEquipmentFromExternal);
        }

        saveSessions();
        saveMarcas();
        saveRecords();
        savePlanningPlans();
        if (data && typeof data === 'object' && Array.isArray(data.equipment)) saveEquipment();

        renderSessions();
        renderEquipmentList();
        updateEquipmentSelect();
        updateStats();
        renderMarcas();
        renderPlanning();
        renderPeso();
    } catch (_) {
        // Silencioso: no bloquear si no hay repo/online
    }
}

function recordDisplayValue(val) {
    return val == null || val === '' ? '—' : String(val);
}

function recordInputToValue(val) {
    const s = (val || '').trim();
    return s === '' ? null : s;
}

function closeRecordForm() {
    const container = document.getElementById('recordFormContainer');
    if (container) container.style.display = 'none';
    editingRecordIndex = null;
    const form = document.getElementById('recordForm');
    if (form) form.reset();
    const deleteBtn = document.getElementById('recordFormDelete');
    if (deleteBtn) deleteBtn.style.display = 'none';
}

function openRecordForm(index) {
    const container = document.getElementById('recordFormContainer');
    const titleEl = document.getElementById('recordFormTitle');
    const deleteBtn = document.getElementById('recordFormDelete');
    const indexInput = document.getElementById('recordEditIndex');
    if (!container || !titleEl) return;

    const isEdit = index != null && index >= 0 && index < records.length;
    editingRecordIndex = isEdit ? index : null;

    if (isEdit) {
        const r = records[index];
        titleEl.textContent = 'Editar récord';
        if (indexInput) indexInput.value = String(index);
        document.getElementById('recordCategoria').value = r.categoria ?? '';
        document.getElementById('recordValor').value = r.record ?? '';
        document.getElementById('recordRitmo').value = r.ritmo ?? '';
        document.getElementById('recordActividad').value = r.actividad ?? '';
        document.getElementById('recordFecha').value = r.fecha ?? '';
        if (deleteBtn) deleteBtn.style.display = '';
    } else {
        titleEl.textContent = 'Añadir récord';
        const form = document.getElementById('recordForm');
        if (form) form.reset();
        if (indexInput) indexInput.value = '';
        if (deleteBtn) deleteBtn.style.display = 'none';
    }

    container.style.display = 'block';
    document.getElementById('recordCategoria')?.focus();
}

function setupRecordForm() {
    const form = document.getElementById('recordForm');
    const container = document.getElementById('recordFormContainer');
    const cancelBtn = document.getElementById('recordFormCancel');
    const deleteBtn = document.getElementById('recordFormDelete');
    const addBtn = document.getElementById('addRecordBtn');
    if (!form || !container) return;

    if (addBtn) {
        addBtn.addEventListener('click', () => openRecordForm(null));
    }

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const categoria = (document.getElementById('recordCategoria').value || '').trim();
        if (!categoria) {
            alert('La categoría es obligatoria.');
            return;
        }
        const entry = {
            categoria,
            record: recordInputToValue(document.getElementById('recordValor').value),
            ritmo: recordInputToValue(document.getElementById('recordRitmo').value),
            actividad: recordInputToValue(document.getElementById('recordActividad').value),
            fecha: recordInputToValue(document.getElementById('recordFecha').value)
        };
        if (editingRecordIndex != null && editingRecordIndex >= 0 && editingRecordIndex < records.length) {
            records[editingRecordIndex] = entry;
        } else {
            records.push(entry);
        }
        saveRecords();
        renderRecords();
        closeRecordForm();
    });

    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => closeRecordForm());
    }

    if (deleteBtn) {
        deleteBtn.addEventListener('click', () => {
            if (editingRecordIndex == null || editingRecordIndex < 0 || editingRecordIndex >= records.length) return;
            const cat = records[editingRecordIndex].categoria || 'este récord';
            if (!confirm(`¿Eliminar el récord «${cat}»?`)) return;
            records.splice(editingRecordIndex, 1);
            saveRecords();
            renderRecords();
            closeRecordForm();
        });
    }
}

function renderRecords() {
    const container = document.getElementById('recordsContent');
    if (!container) return;

    if (!Array.isArray(records) || records.length === 0) {
        container.innerHTML = `
            <p class="empty-state">No hay récords. Pulsa «Añadir récord» o importa <strong>${RUNMETRICS_FILENAME}</strong>.</p>
        `;
        return;
    }

    const rowsHtml = records.map((r, i) => {
        const categoria = escapeHtml(recordDisplayValue(r.categoria));
        const record = escapeHtml(recordDisplayValue(r.record));
        const ritmo = escapeHtml(recordDisplayValue(r.ritmo));
        const actividad = escapeHtml(recordDisplayValue(r.actividad));
        const fecha = escapeHtml(recordDisplayValue(r.fecha));
        return `
            <tr>
                <td>${categoria}</td>
                <td class="records-col-right">${record}</td>
                <td class="records-col-right">${ritmo}</td>
                <td>${actividad}</td>
                <td class="records-col-right">${fecha}</td>
                <td class="records-col-actions">
                    <button type="button" class="edit-btn btn-small btn-edit-record" data-record-index="${i}">Editar</button>
                </td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <div class="records-table-wrapper" role="region" aria-label="Tabla de récords">
            <table class="records-table">
                <thead>
                    <tr>
                        <th scope="col">Categoría</th>
                        <th scope="col" class="records-col-right">Récord</th>
                        <th scope="col" class="records-col-right">Ritmo</th>
                        <th scope="col">Actividad</th>
                        <th scope="col" class="records-col-right">Fecha</th>
                        <th scope="col" class="records-col-actions">Acciones</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>
        </div>
    `;

    container.querySelectorAll('.btn-edit-record').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.getAttribute('data-record-index'), 10);
            if (!isNaN(idx)) openRecordForm(idx);
        });
    });
}

// Estados posibles de un equipo
const EQUIPO_ESTADOS = ['Activo', 'Retirado', 'Activo por defecto'];

const EQUIPMENT_COLOR_TOKENS = new Set([
    'negro', 'negra', 'negros', 'negras',
    'azul', 'azules',
    'gris', 'grises',
    'blanco', 'blanca', 'blancos', 'blancas',
    'rojo', 'roja', 'rojos', 'rojas',
    'verde', 'verdes',
    'amarillo', 'amarilla', 'amarillos', 'amarillas'
]);

function splitLegacyEquipmentName(fullName) {
    const raw = (fullName || '').trim();
    if (!raw) return { name: '', color: '' };
    const parts = raw.split(/\s+/);
    if (parts.length < 2) return { name: raw, color: '' };
    const last = parts[parts.length - 1];
    const looksLikeColor = !/\d/.test(last) && EQUIPMENT_COLOR_TOKENS.has(last.toLowerCase());
    if (!looksLikeColor) return { name: raw, color: '' };
    return { name: parts.slice(0, -1).join(' '), color: last };
}

function getDefaultColorForEquipmentName(name) {
    const n = (name || '').trim().toLowerCase();
    if (/nimbus\s*25/.test(n)) return 'Negras';
    if (/nimbus\s*26/.test(n)) return 'Azules';
    if (/bondi\s*9|hokka/.test(n)) return 'Grises';
    if (/glycerine\s*23|brooks.*glycerine\s*23/.test(n)) return 'Azules';
    return '';
}

function getDefaultSizeForEquipmentName(name) {
    const n = (name || '').trim().toLowerCase();
    if (/nimbus\s*25/.test(n)) return '46.5';
    if (/nimbus\s*26/.test(n)) return 'US 12 / EU 46.5 / 29.5 cm';
    if (/bondi\s*9|hokka/.test(n)) return 'US 12D / EU 46 2/3';
    if (/glycerine\s*23|brooks.*glycerine\s*23/.test(n)) return '12';
    return '';
}

function normalizeEquipmentFromExternal(item) {
    let name, color, talla;
    if (typeof item === 'string') {
        const split = splitLegacyEquipmentName(item);
        name = split.name;
        color = split.color;
        talla = '';
    } else {
        name = (item && item.name) || '';
        talla = (item && item.talla != null) ? String(item.talla).trim() : '';
        if (item && item.color != null) {
            color = String(item.color).trim();
            // Si el nombre ya incluye el color al final, quitarlo para evitar duplicados.
            if (color) {
                const re = new RegExp(`\\s+${color.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
                name = name.replace(re, '').trim();
            }
        } else if (name) {
            const split = splitLegacyEquipmentName(name);
            name = split.name;
            color = split.color;
        } else {
            color = '';
        }
    }
    // Reparación automática de datos corruptos: color numérico (p.ej. "25")
    if (/^\d+$/.test(color || '')) {
        name = (name ? name + ' ' : '') + color;
        color = '';
    }
    // Si no hay color explícito, intentar inferirlo para modelos conocidos
    if (!color) color = getDefaultColorForEquipmentName(name);
    if (!talla) talla = getDefaultSizeForEquipmentName(name);
    const displayName = color ? name + ' ' + color : name;
    const estado = typeof item === 'object' && item && item.estado ? item.estado : 'Activo';
    const kilometros = typeof item === 'object' && item && typeof item.kilometros === 'number' ? item.kilometros : 0;
    const desde = typeof item === 'object' && item && item.desde && /^\d{4}-\d{2}-\d{2}$/.test(String(item.desde))
        ? item.desde
        : (getDefaultDesdeForEquipmentName(displayName) || new Date().toISOString().split('T')[0]);
    const limiteKm = typeof item === 'object' && item && typeof item.limiteKm === 'number' && item.limiteKm > 0
        ? item.limiteKm
        : getDefaultLimiteKmForEquipmentName(displayName);
    return { name, color, talla, kilometros, estado, desde, limiteKm };
}

// Fechas "desde" por defecto para equipos conocidos (nombre contiene la clave)
const EQUIPMENT_DESDE_DEFAULTS = [
    { match: (n) => /nimbus\s*25|25\s*negras/i.test(n), desde: '2023-07-30' },
    { match: (n) => /nimbus\s*26|26\s*azules/i.test(n), desde: '2024-09-24' },
    { match: (n) => /hokka|bondi\s*9/i.test(n), desde: '2025-08-02' },
    { match: (n) => /glycerine\s*23|brooks.*glycerine\s*23/i.test(n), desde: '2026-04-06' }
];

function getDefaultDesdeForEquipmentName(name) {
    const n = (name || '').trim();
    for (const { match, desde } of EQUIPMENT_DESDE_DEFAULTS) {
        if (match(n)) return desde;
    }
    return null;
}

function getEquipmentDesde(eq) {
    const item = typeof eq === 'object' && eq !== null ? eq : null;
    if (item && item.desde && /^\d{4}-\d{2}-\d{2}$/.test(String(item.desde))) return item.desde;
    const name = getEquipmentName(eq);
    return getDefaultDesdeForEquipmentName(name) || '1970-01-01';
}

// Límite de km por defecto: Nimbus negras 700, resto 800
const EQUIPMENT_LIMITE_KM_DEFAULT = 800;
function getDefaultLimiteKmForEquipmentName(name) {
    const n = (name || '').trim();
    if (/nimbus\s*25|25\s*negras/i.test(n)) return 700;
    return EQUIPMENT_LIMITE_KM_DEFAULT;
}

function getEquipmentLimiteKm(eq) {
    const item = typeof eq === 'object' && eq !== null ? eq : null;
    if (item && typeof item.limiteKm === 'number' && item.limiteKm > 0) return item.limiteKm;
    return getDefaultLimiteKmForEquipmentName(getEquipmentName(eq));
}

// Cargar equipos desde localStorage
function loadEquipment() {
    const saved = localStorage.getItem('runningEquipment');
    if (saved) {
        const parsed = JSON.parse(saved);
        // Migrar formato antiguo (array de strings) a nuevo (array de objetos)
        equipmentList = parsed.map(normalizeEquipmentFromExternal);
        saveEquipment();
    } else {
        // Equipos iniciales por defecto (desde: cuándo se empezó a usar)
        equipmentList = [
            { name: 'Asics Gel Nimbus 25', color: 'Negras', talla: '46.5', kilometros: 0, estado: 'Retirado', desde: '2023-07-30', limiteKm: 700 },
            { name: 'Asics Gel Nimbus 26', color: 'Azules', talla: 'US 12 / EU 46.5 / 29.5 cm', kilometros: 0, estado: 'Retirado', desde: '2024-09-24', limiteKm: 800 },
            { name: 'Hokka Bondi 9', color: 'Grises', talla: 'US 12D / EU 46 2/3', kilometros: 0, estado: 'Activo por defecto', desde: '2025-08-02', limiteKm: 800 },
            { name: 'Brooks Glycerine 23', color: '', talla: '12', kilometros: 0, estado: 'Activo', desde: '2026-04-06', limiteKm: 800 }
        ];
        saveEquipment();
    }
}

// Guardar equipos en localStorage
function saveEquipment() {
    localStorage.setItem('runningEquipment', JSON.stringify(equipmentList));
}

// Configurar sección de equipos
function setupEquipmentSection() {
    renderEquipmentList();
    updateEquipmentSelect();
    
    // Si no hay equipo seleccionado, usar "Activo por defecto"
    if (!localStorage.getItem('selectedEquipment')) {
        const defaultEq = equipmentList.find(eq => typeof eq === 'object' && eq.estado === 'Activo por defecto');
        if (defaultEq) localStorage.setItem('selectedEquipment', getEquipmentName(defaultEq));
    }
    
    const addBtn = document.getElementById('addEquipmentBtn');
    const input = document.getElementById('newEquipmentInput');
    
    const chartBtn = document.getElementById('equipmentChartBtn');
    if (chartBtn) {
        chartBtn.addEventListener('click', () => {
            equipmentView = equipmentView === 'chart' ? 'list' : 'chart';
            applyEquipmentView();
        });
    }

    if (addBtn && input) {
        addBtn.addEventListener('click', () => {
            addNewEquipment();
        });
        
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                addNewEquipment();
            }
        });
    }
}

// Añadir nuevo equipo
function addNewEquipment() {
    const input = document.getElementById('newEquipmentInput');
    const colorInput = document.getElementById('newEquipmentColor');
    const tallaInput = document.getElementById('newEquipmentSize');
    const equipmentName = input.value.trim();
    const equipmentColor = (colorInput && colorInput.value) ? colorInput.value.trim() : '';
    const equipmentTalla = (tallaInput && tallaInput.value) ? tallaInput.value.trim() : '';
    
    if (!equipmentName) {
        alert('Por favor ingresa un nombre para el equipo');
        return;
    }
    
    const displayName = equipmentColor ? equipmentName + ' ' + equipmentColor : equipmentName;
    if (equipmentList.some(eq => getEquipmentName(eq) === displayName)) {
        alert('Este equipo ya existe');
        return;
    }
    
    const hoy = new Date().toISOString().split('T')[0];
    const desde = getDefaultDesdeForEquipmentName(displayName) || hoy;
    const limiteKm = getDefaultLimiteKmForEquipmentName(displayName);
    equipmentList.push({ name: equipmentName, color: equipmentColor, talla: equipmentTalla, kilometros: 0, estado: 'Activo', desde, limiteKm });
    saveEquipment();
    renderEquipmentList();
    updateEquipmentSelect();
    
    input.value = '';
    if (colorInput) colorInput.value = '';
    if (tallaInput) tallaInput.value = '';
}

function getEquipmentName(eq) {
    if (typeof eq === 'string') return eq;
    const name = (eq && eq.name) || '';
    const color = (eq && eq.color && String(eq.color).trim()) || '';
    const inferredColor = getDefaultColorForEquipmentName(name);
    const finalColor = color || inferredColor;
    return finalColor ? name + ' ' + finalColor : name;
}


// Parsear información del equipo (name + color separados, o nombre antiguo para compatibilidad)
function parseEquipmentInfo(equipment) {
    const name = typeof equipment === 'string' ? equipment : (equipment && equipment.name) || '';
    const color = typeof equipment === 'object' && equipment && equipment.color != null ? String(equipment.color).trim() : '';
    const inferredColor = getDefaultColorForEquipmentName(name);
    const parts = name.trim().split(/\s+/);
    const marca = parts[0] || '';
    const modelo = parts.slice(1).join(' ') || '';
    return { marca, modelo, color: color || inferredColor };
}

// Slug del nombre del equipo para el archivo de foto (equipment-photos/{slug}.jpg o .webp)
function getEquipmentPhotoSlug(equipmentName) {
    if (!equipmentName || typeof equipmentName !== 'string') return '';
    const acentos = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ñ: 'n', Á: 'a', É: 'e', Í: 'i', Ó: 'o', Ú: 'u', Ñ: 'n' };
    let s = equipmentName.trim().toLowerCase();
    s = s.replace(/[áéíóúñ]/gi, c => acentos[c] || c);
    s = s.replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return s;
}

// Base del directorio de la app (terminal con /) para resolver equipment-photos en GitHub Pages y PWA móvil.
function getEquipmentPhotoBaseForAssets() {
    if (typeof window === 'undefined' || !window.location) return '';
    const { origin, pathname } = window.location;
    let path = pathname || '/';
    if (!path.endsWith('/')) {
        if (/\.html?$/i.test(path)) {
            path = path.slice(0, path.lastIndexOf('/') + 1);
        } else {
            path = path + '/';
        }
    }
    return origin + path;
}

// URL absoluta de la foto de un equipo
function getEquipmentPhotoUrl(slug, extension) {
    if (!slug || typeof extension !== 'string') return '';
    if (typeof window === 'undefined' || !window.location) return 'equipment-photos/' + slug + extension;
    try {
        const base = getEquipmentPhotoBaseForAssets();
        return new URL('equipment-photos/' + slug + extension, base).href;
    } catch (_) {
        return 'equipment-photos/' + slug + extension;
    }
}

// Misma foto como ruta relativa (fallback si la absoluta falla en algún WebView)
function getEquipmentPhotoRelativeUrl(slug, extension) {
    if (!slug || typeof extension !== 'string') return '';
    return './equipment-photos/' + slug + extension;
}

function equipmentPhotoOnError(img) {
    if (!img || img.tagName !== 'IMG') return;
    if (img.dataset.triedFallback !== '1' && img.dataset.photoFallback) {
        img.dataset.triedFallback = '1';
        img.src = img.dataset.photoFallback;
        return;
    }
    if (img.dataset.triedRel !== '1' && img.dataset.photoRel) {
        img.dataset.triedRel = '1';
        img.src = img.dataset.photoRel;
        return;
    }
    img.style.display = 'none';
    const ph = img.parentElement && img.parentElement.querySelector('.equipment-photo-placeholder');
    if (ph) ph.style.display = 'block';
}

// Calcular kilómetros y actividades de un equipo desde las sesiones
function getEquipmentStatsFromSessions(equipmentRef) {
    const norm = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const full = typeof equipmentRef === 'string' ? equipmentRef : getEquipmentName(equipmentRef);
    const base = typeof equipmentRef === 'object' && equipmentRef ? String(equipmentRef.name || '').trim() : '';
    const targetFull = norm(full);
    const targetBase = norm(base);
    const matchingSessions = sessions.filter(s => {
        const eq = norm(s.equipo);
        if (!eq) return false;
        if (eq === targetFull) return true;
        if (targetBase && eq === targetBase) return true;
        if (targetBase && eq.startsWith(targetBase + ' ')) return true; // compat legacy: nombre base + color
        return false;
    });
    const kilometros = matchingSessions.reduce((sum, s) => sum + (s.distance || 0), 0);
    const actividades = matchingSessions.length;
    return { kilometros, actividades };
}

// Actualizar un equipo (solo estado; kilómetros y actividades se calculan desde sesiones)
function updateEquipment(index, field, value) {
    if (index < 0 || index >= equipmentList.length) return;
    const eq = equipmentList[index];
    if (typeof eq === 'string') {
        const parts = eq.trim().split(/\s+/);
        const name = parts.length >= 2 ? parts.slice(0, -1).join(' ') : eq;
        const color = parts.length >= 2 ? parts[parts.length - 1] : '';
        const desde = getDefaultDesdeForEquipmentName(eq) || new Date().toISOString().split('T')[0];
        const limiteKm = getDefaultLimiteKmForEquipmentName(eq);
        equipmentList[index] = { name, color, kilometros: 0, estado: 'Activo', desde, limiteKm };
    }
    const item = equipmentList[index];
    if (field === 'estado') item.estado = value;
    saveEquipment();
    updateEquipmentSelect();
}

// Renderizar lista de equipos (orden: de más reciente a más antigua por "desde")
function renderEquipmentList() {
    const container = document.getElementById('equipmentList');
    if (!container) return;
    
    if (equipmentList.length === 0) {
        container.innerHTML = '<p class="empty-state">No hay equipos registrados. Añade tu primer equipo.</p>';
        return;
    }
    
    const withIndex = equipmentList.map((equipment, index) => ({ equipment, index }));
    withIndex.sort((a, b) => getEquipmentDesde(b.equipment).localeCompare(getEquipmentDesde(a.equipment)));
    
    container.innerHTML = withIndex.map(({ equipment, index }) => {
        const name = getEquipmentName(equipment);
        const stats = getEquipmentStatsFromSessions(equipment);
        const estado = typeof equipment === 'object' ? (equipment.estado || 'Activo') : 'Activo';
        const info = parseEquipmentInfo(equipment);
        const talla = (typeof equipment === 'object' && equipment && equipment.talla != null)
            ? String(equipment.talla).trim()
            : '';
        const desdeIso = getEquipmentDesde(equipment);
        const desdeLabel = desdeIso && desdeIso !== '1970-01-01' ? formatDate(desdeIso) : '—';
        const limiteKm = getEquipmentLimiteKm(equipment);
        const kmRealizados = stats.kilometros;
        const progressPct = limiteKm > 0 ? Math.min(100, (kmRealizados / limiteKm) * 100) : 0;
        const estadoOptions = EQUIPO_ESTADOS.map(e => 
            `<option value="${escapeHtml(e)}" ${e === estado ? 'selected' : ''}>${escapeHtml(e)}</option>`
        ).join('');
        const photoSlug = getEquipmentPhotoSlug(name);
        const cacheBust = '?v=' + (typeof currentAppVersion !== 'undefined' ? currentAppVersion : '1');
        const photoJpg = photoSlug ? getEquipmentPhotoUrl(photoSlug, '.jpg') + cacheBust : '';
        const photoWebp = photoSlug ? getEquipmentPhotoUrl(photoSlug, '.webp') + cacheBust : '';
        const photoJpgRel = photoSlug ? getEquipmentPhotoRelativeUrl(photoSlug, '.jpg') + cacheBust : '';
        const photoJpgEsc = photoJpg ? escapeHtml(photoJpg) : '';
        const photoWebpEsc = photoWebp ? escapeHtml(photoWebp) : '';
        const photoJpgRelEsc = photoJpgRel ? escapeHtml(photoJpgRel) : '';
        const photoHtml = photoSlug
            ? `<img class="equipment-photo" src="${photoJpgEsc}" alt="" loading="eager" decoding="async" data-photo-fallback="${photoWebpEsc}" data-photo-rel="${photoJpgRelEsc}" onerror="equipmentPhotoOnError(this)"><span class="equipment-photo-placeholder" style="display:none">Sin foto</span>`
            : '<span class="equipment-photo-placeholder">Sin foto</span>';
        return `
            <div class="equipment-card">
                <button class="equipment-delete-btn" onclick="deleteEquipment(${index})" title="Eliminar">×</button>
                <div class="equipment-card-main">
                    <div class="equipment-photo-wrap" title="Foto: ${escapeHtml(photoSlug || '')}.jpg o .webp">
                        ${photoHtml}
                    </div>
                    <div class="equipment-card-header">
                        <h3 class="equipment-marca">${escapeHtml(name)}</h3>
                    </div>
                    <div class="equipment-card-body">
                    ${info.color ? `<div class="equipment-color">
                        <span class="color-label">Color:</span>
                        <span class="color-value">${escapeHtml(info.color)}</span>
                    </div>` : ''}
                    ${talla ? `<div class="equipment-color">
                        <span class="color-label">Talla:</span>
                        <span class="color-value">${escapeHtml(talla)}</span>
                    </div>` : ''}
                    <div class="equipment-desde">
                        <span class="desde-label">Desde:</span>
                        <span class="desde-value">${escapeHtml(desdeLabel)}</span>
                    </div>
                    <div class="equipment-progress-wrap" title="${escapeHtml(kmRealizados.toFixed(1))} / ${escapeHtml(String(limiteKm))} km">
                        <div class="equipment-progress-bar" role="progressbar" aria-valuenow="${progressPct.toFixed(0)}" aria-valuemin="0" aria-valuemax="100">
                            <div class="equipment-progress-fill" style="width: ${progressPct.toFixed(1)}%"></div>
                            <span class="equipment-progress-pct">${progressPct.toFixed(0)}%</span>
                        </div>
                        <div class="equipment-progress-labels">
                            <span class="equipment-progress-limit">Límite: ${escapeHtml(String(limiteKm))} km</span>
                        </div>
                    </div>
                    <div class="equipment-stats-row">
                        <div class="equipment-stat">
                            <span class="equipment-stat-label">Kilómetros:</span>
                            <span class="equipment-stat-value">${stats.kilometros.toFixed(1)}</span>
                        </div>
                        <div class="equipment-stat">
                            <span class="equipment-stat-label">Nº actividades:</span>
                            <span class="equipment-stat-value">${stats.actividades}</span>
                        </div>
                    </div>
                    <div class="equipment-estado">
                        <span class="estado-label">Estado:</span>
                        <div class="equipment-estado-field">
                            <select class="equipment-estado-select" onchange="updateEquipment(${index}, 'estado', this.value)">
                                ${estadoOptions}
                            </select>
                        </div>
                    </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
    if (equipmentView === 'chart') renderEquipmentChart();
}

function closeEquipmentChartWideIfHidden() {
    const section = document.getElementById('equipmentSection');
    if (!section || section.style.display === 'none') closeEquipmentChartWide();
}

function closeEquipmentChartWide() {
    if (!equipmentChartWide) return;
    equipmentChartWide = false;
    unlockCarrerasChartOrientation();
    const host = document.getElementById('equipmentChart');
    if (host) host.classList.remove('is-wide', 'is-turned');
    document.body.classList.remove('equip-chart-turned');
}

function syncEquipmentChartTurn() {
    const host = document.getElementById('equipmentChart');
    if (!host) return;
    const portrait = window.innerHeight > window.innerWidth;
    host.classList.toggle('is-wide', equipmentChartWide);
    host.classList.toggle('is-turned', equipmentChartWide && portrait);
    document.body.classList.toggle('equip-chart-turned', equipmentChartWide);
}

async function toggleEquipmentChartTurn() {
    equipmentChartWide = !equipmentChartWide;
    if (!equipmentChartWide) unlockCarrerasChartOrientation();
    syncEquipmentChartTurn();
    renderEquipmentChart();
    if (!equipmentChartWide) return;
    try {
        if (screen.orientation && screen.orientation.lock) {
            await screen.orientation.lock('landscape');
        }
    } catch (_) {}
}

function applyEquipmentView() {
    const showChart = equipmentView === 'chart';
    const btn = document.getElementById('equipmentChartBtn');
    const chart = document.getElementById('equipmentChart');
    const box = document.querySelector('#equipmentSection .equipment-container');
    if (!showChart) closeEquipmentChartWide();
    if (btn) {
        btn.classList.toggle('active', showChart);
        btn.setAttribute('aria-pressed', showChart ? 'true' : 'false');
    }
    if (box) box.hidden = showChart;
    if (chart) chart.hidden = !showChart;
    if (showChart) renderEquipmentChart();
}

function equipmentChartName(eq) {
    if (typeof eq === 'object' && eq && String(eq.name || '').trim()) return String(eq.name).trim();
    return getEquipmentName(eq);
}

function getEquipmentUsage(equipmentRef) {
    const norm = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const full = typeof equipmentRef === 'string' ? equipmentRef : getEquipmentName(equipmentRef);
    const base = typeof equipmentRef === 'object' && equipmentRef ? String(equipmentRef.name || '').trim() : '';
    const targetFull = norm(full);
    const targetBase = norm(base);
    let km = 0;
    let start = null;
    let end = null;
    sessions.forEach(s => {
        const eq = norm(s.equipo);
        if (!eq) return;
        const matches = eq === targetFull || (targetBase && (eq === targetBase || eq.startsWith(targetBase + ' ')));
        if (!matches) return;
        km += Number(s.distance) || 0;
        const date = String(s.date || '').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
        if (!start || date < start) start = date;
        if (!end || date > end) end = date;
    });
    if (!start) {
        const desde = getEquipmentDesde(equipmentRef);
        if (desde && desde !== '1970-01-01') start = end = desde;
    }
    return { km, start, end };
}

function formatEquipChartDate(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!match) return '';
    return `${match[3]}/${match[2]}/${match[1].slice(2)}`;
}

function equipChartFraction(iso, rangeStart, rangeEnd) {
    const t = new Date(iso + 'T00:00:00').getTime();
    const a = new Date(rangeStart + 'T00:00:00').getTime();
    const b = new Date(rangeEnd + 'T00:00:00').getTime();
    if (!(b > a)) return 0;
    return Math.min(1, Math.max(0, (t - a) / (b - a)));
}

function renderEquipmentChart() {
    const host = document.getElementById('equipmentChart');
    if (!host) return;
    const rows = equipmentList.map(eq => {
        const usage = getEquipmentUsage(eq);
        const estado = typeof eq === 'object' && eq && eq.estado ? eq.estado : 'Activo';
        return {
            name: equipmentChartName(eq),
            km: usage.km,
            start: usage.start,
            end: usage.end || usage.start,
            inUse: estado !== 'Retirado'
        };
    }).filter(row => row.start);

    if (rows.length === 0) {
        host.innerHTML = '<p class="equip-chart-empty">No hay equipos registrados. Añade tu primer equipo.</p>';
        return;
    }

    rows.sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
    const firstYear = Number(rows[0].start.slice(0, 4));
    const lastYear = rows.reduce((max, row) => Math.max(max, Number(row.end.slice(0, 4))), firstYear);
    const rangeStart = `${firstYear}-01-01`;
    const rangeEnd = `${lastYear + 1}-01-01`;

    const body = rows.map(row => {
        const startF = equipChartFraction(row.start, rangeStart, rangeEnd);
        const endF = equipChartFraction(row.end, rangeStart, rangeEnd);
        const span = endF - startF;
        const tiny = span < 0.012;
        const short = !tiny && span < 0.05;
        const left = startF * 100;
        const width = span * 100;
        const barClass = tiny ? ' is-point' : (short && endF > 0.9 ? ' is-end' : '');
        const kmText = Math.round(row.km).toLocaleString('es-ES');
        const status = row.inUse ? 'En uso' : 'Retirada';
        const startLabel = formatEquipChartDate(row.start);
        const endLabel = formatEquipChartDate(row.end);
        const rangeLabel = row.start === row.end ? startLabel : `${startLabel} — ${endLabel}`;
        const endDate = row.start === row.end
            ? ''
            : `<span class="equip-date equip-date-end">${escapeHtml(endLabel)}</span>`;
        return `
            <div class="equip-row">
                <div class="equip-meta">
                    <div class="equip-name">${escapeHtml(row.name)}</div>
                    <span class="equip-status ${row.inUse ? 'is-active' : 'is-retired'}">${status}</span>
                </div>
                <div class="equip-track">
                    <div class="equip-bar${barClass}" style="left:${left}%;width:${width}%">
                        <span class="equip-date equip-date-start" data-start="${escapeHtml(startLabel)}" data-range="${escapeHtml(rangeLabel)}">${escapeHtml(startLabel)}</span>
                        ${endDate}
                        <span class="equip-km">${kmText} km</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    syncEquipmentChartTurn();
    const turnLabel = equipmentChartWide ? 'Volver' : 'Girar';
    host.innerHTML = `
        <div class="equip-chart-rotator">
            <div class="equip-chart-headbar">
                <h3 class="equip-chart-title">Gráfico de uso de zapatillas</h3>
                <button type="button" class="btn-view-mode equip-chart-turn${equipmentChartWide ? ' active' : ''}" aria-pressed="${equipmentChartWide ? 'true' : 'false'}">${turnLabel}</button>
            </div>
            <div class="equip-chart-scroll">
                <div class="equip-chart-board">
                    ${body}
                </div>
            </div>
        </div>
    `;
    const turnBtn = host.querySelector('.equip-chart-turn');
    if (turnBtn) turnBtn.addEventListener('click', () => toggleEquipmentChartTurn());
    const scroll = host.querySelector('.equip-chart-scroll');
    if (scroll) scroll.addEventListener('scroll', () => layoutEquipChartDates(), { passive: true });
    layoutEquipChartDates();
    requestAnimationFrame(() => layoutEquipChartDates());
}

function layoutEquipChartDates() {
    const host = document.getElementById('equipmentChart');
    if (!host) return;
    host.querySelectorAll('.equip-bar').forEach(bar => {
        const start = bar.querySelector('.equip-date-start');
        const end = bar.querySelector('.equip-date-end');
        if (!start) return;
        bar.classList.remove('is-crowded');
        start.style.marginLeft = '';
        start.textContent = start.dataset.start || start.textContent;
        if (end) end.style.marginLeft = '';
        const track = bar.parentElement.getBoundingClientRect();
        const meta = bar.closest('.equip-row').querySelector('.equip-meta').getBoundingClientRect();
        const scroll = host.querySelector('.equip-chart-scroll').getBoundingClientRect();
        const turned = host.classList.contains('is-turned');
        const limitLeft = turned ? track.left : Math.max(track.left, meta.right);
        const limitRight = turned ? track.right : Math.min(track.right, scroll.right);
        const clamp = (el) => {
            const box = el.getBoundingClientRect();
            if (box.left < limitLeft) el.style.marginLeft = `${limitLeft - box.left}px`;
            else if (box.right > limitRight) el.style.marginLeft = `${limitRight - box.right}px`;
        };
        const overlaps = () => {
            if (!end) return false;
            const a = start.getBoundingClientRect();
            const b = end.getBoundingClientRect();
            return a.right + 4 > b.left;
        };
        if (overlaps()) {
            bar.classList.add('is-crowded');
            start.textContent = start.dataset.range || start.textContent;
        }
        clamp(start);
        if (end && !bar.classList.contains('is-crowded')) {
            clamp(end);
            if (overlaps()) {
                bar.classList.add('is-crowded');
                start.style.marginLeft = '';
                start.textContent = start.dataset.range || start.textContent;
                clamp(start);
            }
        }
        const km = bar.querySelector('.equip-km');
        if (km) {
            km.style.marginLeft = '';
            const box = km.getBoundingClientRect();
            if (box.left < limitLeft) km.style.marginLeft = `${limitLeft - box.left}px`;
            else if (box.right > limitRight) km.style.marginLeft = `${limitRight - box.right}px`;
        }
    });
}

if (!equipChartDatesBound) {
    equipChartDatesBound = true;
    const refreshEquipChart = () => {
        if (equipmentView !== 'chart') return;
        if (equipmentChartWide) {
            syncEquipmentChartTurn();
            renderEquipmentChart();
            return;
        }
        layoutEquipChartDates();
    };
    window.addEventListener('resize', refreshEquipChart);
    window.addEventListener('orientationchange', refreshEquipChart);
}

// Actualizar select de equipos en el formulario
function updateEquipmentSelect() {
    const select = document.getElementById('equipo');
    if (!select) return;
    
    const currentValue = select.value;
    
    select.innerHTML = '<option value="">Sin especificar</option>';
    
    equipmentList.forEach(equipment => {
        const name = getEquipmentName(equipment);
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        select.appendChild(option);
    });
    
    if (currentValue && equipmentList.some(eq => getEquipmentName(eq) === currentValue)) {
        select.value = currentValue;
    } else {
        // Seleccionar "Activo por defecto" si existe
        const defaultEq = equipmentList.find(eq => typeof eq === 'object' && eq.estado === 'Activo por defecto');
        if (defaultEq) select.value = getEquipmentName(defaultEq);
    }
}

// Mostrar formulario (para usar desde editSession)
function showSessionForm() {
    const sessionFormSection = document.getElementById('sessionFormSection');
    if (sessionFormSection) {
        hideAllMainSections();
        sessionFormSection.style.display = 'block';
        setActiveNavButton('newSessionBtn');
        refreshSessionFormPlanningUI({ preserveSelection: false });
    }
}

// Ocultar formulario
function hideSessionForm() {
    const sessionFormSection = document.getElementById('sessionFormSection');
    if (sessionFormSection) {
        sessionFormSection.style.display = 'none';
        setActiveNavButton(null);
    }
}

// Cancelar formulario (cerrar sin guardar)
function cancelForm() {
    editingSessionId = null;
    resetForm();
    hideSessionForm();
}

// Convertir tiempo hh:mm:ss a minutos
function timeToMinutes(timeString) {
    const parts = timeString.split(':');
    if (parts.length !== 3) return 0;
    const hours = parseInt(parts[0]) || 0;
    const minutes = parseInt(parts[1]) || 0;
    const seconds = parseInt(parts[2]) || 0;
    return hours * 60 + minutes + seconds / 60;
}

// Convertir minutos a formato hh:mm:ss
function minutesToTime(minutes) {
    const totalSeconds = Math.round(minutes * 60);
    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// Validar formato de tiempo hh:mm:ss
function validateTimeFormat(timeString) {
    const pattern = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/;
    return pattern.test(timeString);
}

// Agregar nueva sesión o actualizar sesión existente
function addSession() {
    const date = document.getElementById('date').value;
    const distance = parseFloat(parseFloat(document.getElementById('distance').value).toFixed(2));
    const timeHours = parseInt(document.getElementById('timeHours').value) || 0;
    const timeMinutes = parseInt(document.getElementById('timeMinutes').value) || 0;
    const timeSeconds = parseInt(document.getElementById('timeSeconds').value) || 0;
    const type = document.getElementById('type').value;
    const equipo = document.getElementById('equipo').value;
    const localizacion = document.getElementById('localizacion').value.trim();
    const notes = document.getElementById('notes').value.trim();
    const elevationGain = parseFloat(document.getElementById('elevationGain').value) || 0;
    const elevationLoss = parseFloat(document.getElementById('elevationLoss').value) || 0;

    if (!date || !distance) {
        alert('Por favor completa todos los campos requeridos');
        return;
    }

    // Validar que al menos haya algún tiempo ingresado
    if (timeHours === 0 && timeMinutes === 0 && timeSeconds === 0) {
        alert('Por favor ingresa un tiempo válido');
        return;
    }

    // Validar rangos
    if (timeHours < 0 || timeHours > 23) {
        alert('Las horas deben estar entre 0 y 23');
        return;
    }
    if (timeMinutes < 0 || timeMinutes > 59) {
        alert('Los minutos deben estar entre 0 y 59');
        return;
    }
    if (timeSeconds < 0 || timeSeconds > 59) {
        alert('Los segundos deben estar entre 0 y 59');
        return;
    }

    // Formatear tiempo como hh:mm:ss
    const timeString = `${String(timeHours).padStart(2, '0')}:${String(timeMinutes).padStart(2, '0')}:${String(timeSeconds).padStart(2, '0')}`;
    const timeInMinutes = timeToMinutes(timeString);

    if (editingSessionId !== null) {
        // Actualizar sesión existente
        const sessionIndex = sessions.findIndex(s => s.id === editingSessionId);
        if (sessionIndex !== -1) {
            sessions[sessionIndex] = {
                ...sessions[sessionIndex],
                date,
                distance,
                time: timeString,
                timeInMinutes,
                type,
                localizacion,
                notes,
                elevationGain,
                elevationLoss,
                equipo: equipo || '' // Usar el equipo del formulario
            };
            saveSessions();
            renderSessions();
            renderEquipmentList();
            updateStats();
            resetForm();
            editingSessionId = null;
            updateSubmitButton();
            
            // Feedback visual
            const form = document.getElementById('sessionForm');
            form.style.transform = 'scale(0.98)';
            setTimeout(() => {
                form.style.transform = 'scale(1)';
            }, 200);
        }
    } else {
        // Crear nueva sesión
        const session = {
            id: Date.now(),
            date,
            distance,
            time: timeString, // Guardar en formato hh:mm:ss
            timeInMinutes, // Guardar también en minutos para cálculos
            type,
            localizacion,
            notes,
            elevationGain,
            elevationLoss,
            equipo: equipo || '', // Campo para el equipo utilizado
            createdAt: new Date().toISOString()
        };
        
        // Guardar el equipo seleccionado para próximas sesiones
        if (equipo) {
            localStorage.setItem('selectedEquipment', equipo);
        }

        sessions.push(session);
        saveSessions();
        assignSessionToPlanningFromForm(session.id);
        renderSessions();
        renderEquipmentList();
        updateStats();
        resetForm();
        
        // Feedback visual
        const form = document.getElementById('sessionForm');
        form.style.transform = 'scale(0.98)';
        setTimeout(() => {
            form.style.transform = 'scale(1)';
        }, 200);
    }
}

// Resetear formulario
function resetForm() {
    document.getElementById('sessionForm').reset();
    setTodayDate();
    // Resetear campos de tiempo a 0
    document.getElementById('timeHours').value = '';
    document.getElementById('timeMinutes').value = '';
    document.getElementById('timeSeconds').value = '';
    // Limpiar campos de desnivel
    document.getElementById('elevationGain').value = '';
    document.getElementById('elevationLoss').value = '';
    // Establecer equipo por defecto desde localStorage
    const selectedEquipment = localStorage.getItem('selectedEquipment') || '';
    const equipoField = document.getElementById('equipo');
    if (equipoField) {
        equipoField.value = selectedEquipment;
    }
    editingSessionId = null;
    updateSubmitButton();
    refreshSessionFormPlanningUI({ preserveSelection: false });
    // Ocultar formulario después de guardar
    hideSessionForm();
}

// Actualizar texto del botón de submit según si está editando o creando
function updateSubmitButton() {
    const submitBtn = document.querySelector('#sessionForm button[type="submit"]');
    if (submitBtn) {
        if (editingSessionId !== null) {
            submitBtn.textContent = 'Guardar Cambios';
            submitBtn.classList.add('btn-editing');
        } else {
            submitBtn.textContent = 'Guardar';
            submitBtn.classList.remove('btn-editing');
        }
    }
}

// Editar sesión
function editSession(id) {
    const session = sessions.find(s => s.id === id);
    if (!session) return;

    // Cargar datos en el formulario
    document.getElementById('date').value = session.date;
    document.getElementById('distance').value = Number(session.distance).toFixed(2);
    const typeVal = (session.type === 'rodaje' || session.type === 'tirada-larga') ? 'entrenamiento' : (session.type === 'ritmo-carrera' ? 'carrera' : session.type);
    document.getElementById('type').value = ['entrenamiento', 'series', 'carrera'].includes(typeVal) ? typeVal : 'entrenamiento';
    document.getElementById('equipo').value = session.equipo || '';
    document.getElementById('localizacion').value = session.localizacion || '';
    document.getElementById('notes').value = session.notes || '';
    document.getElementById('elevationGain').value = session.elevationGain || '';
    document.getElementById('elevationLoss').value = session.elevationLoss || '';

    // Parsear tiempo hh:mm:ss a horas, minutos, segundos (vacío si es 0)
    const toVal = (n) => (n === 0 ? '' : n);
    const timeParts = session.time.split(':');
    if (timeParts.length === 3) {
        const h = parseInt(timeParts[0]) || 0, m = parseInt(timeParts[1]) || 0, s = parseInt(timeParts[2]) || 0;
        document.getElementById('timeHours').value = toVal(h);
        document.getElementById('timeMinutes').value = toVal(m);
        document.getElementById('timeSeconds').value = toVal(s);
    } else {
        const minutes = session.timeInMinutes || session.time || 0;
        const hours = Math.floor(minutes / 60);
        const mins = Math.floor(minutes % 60);
        const secs = Math.round((minutes % 1) * 60);
        document.getElementById('timeHours').value = toVal(hours);
        document.getElementById('timeMinutes').value = toVal(mins);
        document.getElementById('timeSeconds').value = toVal(secs);
    }

    // Establecer modo edición
    editingSessionId = id;
    updateSubmitButton();
    
    showSessionForm();
    refreshSessionFormPlanningUI({ preserveSelection: false });
}

// Eliminar sesión
function deleteSession(id) {
    if (confirm('¿Estás seguro de que quieres eliminar esta sesión?')) {
        sessions = sessions.filter(session => session.id !== id);
        // Si se estaba editando esta sesión, cancelar edición
        if (editingSessionId === id) {
            editingSessionId = null;
            resetForm();
        }
        saveSessions();
        renderSessions();
        renderEquipmentList();
        updateStats();
    }
}

function setupHistoryViewToggle() {
    const btnDetailed = document.getElementById('historyViewDetailed');
    const btnCompact = document.getElementById('historyViewCompact');
    if (!btnDetailed || !btnCompact) return;
    btnDetailed.addEventListener('click', () => {
        if (historyViewMode === 'detailed') return;
        historyViewMode = 'detailed';
        btnDetailed.classList.add('active');
        btnCompact.classList.remove('active');
        renderSessions();
    });
    btnCompact.addEventListener('click', () => {
        if (historyViewMode === 'compact') return;
        historyViewMode = 'compact';
        btnCompact.classList.add('active');
        btnDetailed.classList.remove('active');
        renderSessions();
    });
}

function setupHistoryTypeFilter() {
    const select = document.getElementById('historyTypeFilter');
    if (!select) return;
    select.addEventListener('change', () => {
        historyTypeFilter = select.value;
        renderSessions();
    });
}

// --- Marcas (mejores marcas por carrera) ---
function loadMarcas() {
    let saved = localStorage.getItem('runningCarreras');
    if (!saved) saved = localStorage.getItem('runningMarcas'); // migración desde nombre antiguo
    if (saved) {
        try {
            marcas = JSON.parse(saved);
        } catch (_) {
            marcas = [];
        }
    }
}

function saveMarcas() {
    localStorage.setItem('runningCarreras', JSON.stringify(marcas));
}

function getMarcaBySessionId(sessionId) {
    const targetId = String(sessionId);
    return marcas.find(m => String(m.id) === targetId);
}

function getCarreraSessions() {
    const normalizeType = (t) => (t === 'rodaje' || t === 'tirada-larga') ? 'entrenamiento' : (t === 'ritmo-carrera' ? 'carrera' : t);
    return sessions
        .filter(s => normalizeType(s.type) === 'carrera')
        .sort((a, b) => new Date(b.date) - new Date(a.date));
}

function renderMarcas() {
    const container = document.getElementById('marcasList');
    if (!container) return;
    const carreras = getCarreraSessions();
    if (carreras.length === 0) {
        container.innerHTML = '<p class="empty-state">No hay sesiones de tipo Carrera. Añade una carrera en Nueva sesión.</p>';
        return;
    }
    container.innerHTML = carreras.map(session => {
        const marca = getMarcaBySessionId(session.id);
        const location = getSessionLocation(session);
        const dateFormatted = formatDate(session.date);
        const timeDisplay = typeof session.time === 'string' ? session.time : minutesToTime(session.timeInMinutes || session.time);
        const timeInMinutes = session.timeInMinutes != null
            ? Number(session.timeInMinutes)
            : (typeof session.time === 'string' ? timeToMinutes(session.time) : Number(session.time));
        const elevationGain = Math.round(Number(session.elevationGain) || 0);
        const elevationLoss = Math.round(Number(session.elevationLoss) || 0);
        const paceText = (() => {
            const dist = Number(session.distance) || 0;
            const mins = Number(timeInMinutes) || 0;
            if (!(dist > 0) || !(mins > 0) || !isFinite(mins)) return '--:--';
            const totalSeconds = Math.round((mins / dist) * 60);
            const mm = Math.floor(totalSeconds / 60);
            const ss = totalSeconds % 60;
            return `${mm}:${String(ss).padStart(2, '0')}`;
        })();
        const raceName = (session.notes || '').trim() || (session.localizacion || '').trim() || 'Carrera';
        const puestoPct = (marca && marca.numParticipantes > 0 && marca.puestoGeneral != null)
            ? Math.round((marca.puestoGeneral / marca.numParticipantes) * 100)
            : null;
        const puestoCatPct = (marca && marca.participantesCategoria > 0 && marca.puestoCategoria != null)
            ? Math.round((marca.puestoCategoria / marca.participantesCategoria) * 100)
            : null;
        const galleryNames = getCarreraPhotoNames(session.id);
        const galleryVideos = galleryNames.filter(isCarreraVideoName).length;
        const galleryImages = galleryNames.length - galleryVideos;
        const hasGallery = galleryNames.length > 0;
        const galleryAttrs = hasGallery ? '' : ' disabled';
        const mediaCount = (n, one, many) => `${n} ${n === 1 ? one : many}`;
        const galleryParts = [];
        if (galleryImages > 0) galleryParts.push(mediaCount(galleryImages, 'imagen', 'imágenes'));
        if (galleryVideos > 0) galleryParts.push(mediaCount(galleryVideos, 'vídeo', 'vídeos'));
        const galleryLabel = galleryParts.length ? galleryParts.join(' y ') : 'Sin imágenes';
        if (marca) {
            const puestoGeneralStr = marca.puestoGeneral != null
                ? (puestoPct != null ? `${marca.puestoGeneral} (${puestoPct}%)` : String(marca.puestoGeneral))
                : '—';
            const puestoCategoriaStr = marca.puestoCategoria != null
                ? (puestoCatPct != null ? `${marca.puestoCategoria} (${puestoCatPct}%)` : String(marca.puestoCategoria))
                : '—';
            const equipoDisplay = (marca.equipo != null && String(marca.equipo).trim()) ? String(marca.equipo).trim() : (session.equipo != null && String(session.equipo).trim()) ? String(session.equipo).trim() : '—';
            return `
                <div class="marca-card" data-session-id="${session.id}">
                    <h3 class="marca-card-name">${escapeHtml(raceName)}</h3>
                    <div class="marca-card-meta">
                        <span class="marca-card-date">${dateFormatted}</span>
                        ${location ? `<span class="marca-card-location">${escapeHtml(location)}</span>` : ''}
                    </div>
                    <div class="marca-card-stats">
                        <div class="marca-card-stat marca-card-km">
                            <span class="marca-card-stat-label">Distancia:</span>
                            <span class="marca-card-stat-value"><strong>${session.distance}</strong> km</span>
                        </div>
                        <div class="marca-card-stat marca-card-elevation">
                            <span class="marca-elevation-row">
                                <span class="marca-card-stat-label">Desnivel +:</span>
                                <strong>+${elevationGain} m</strong>
                            </span>
                            <span class="marca-elevation-row">
                                <span class="marca-card-stat-label">Desnivel -:</span>
                                <strong>-${elevationLoss} m</strong>
                            </span>
                        </div>
                        <div class="marca-card-stat">
                            <span class="marca-card-stat-label">Tiempo:</span>
                            <span class="marca-card-stat-value"><strong>${timeDisplay}</strong></span>
                        </div>
                        <div class="marca-card-stat">
                            <span class="marca-card-stat-label">Ritmo:</span>
                            <span class="marca-card-stat-value"><strong>${paceText}</strong><span class="marca-card-stat-unit">/km</span></span>
                        </div>
                    </div>
                    <div class="marca-card-photos-row">
                        <button type="button" class="marca-card-photos" data-session-id="${session.id}" aria-label="${galleryLabel}" title="${galleryLabel}"${galleryAttrs}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 16-5-5-6 6"/><path d="m14 14-2-2-5 5"/></svg><span>${galleryLabel}</span></button>
                    </div>
                    <div class="marca-card-datos">
                        <p class="marca-card-datos-title">Clasificación</p>
                        <div class="marca-card-dato"><span class="marca-dato-label">Participantes:</span><span>${marca.numParticipantes ?? '—'}</span></div>
                        <div class="marca-card-dato"><span class="marca-dato-label">Puesto general:</span><span>${puestoGeneralStr}</span></div>
                        <div class="marca-card-dato"><span class="marca-dato-label">Categoría:</span><span>${escapeHtml(marca.categoria || '—')}</span></div>
                        <div class="marca-card-dato"><span class="marca-dato-label">Part. categoría:</span><span>${marca.participantesCategoria ?? '—'}</span></div>
                        <div class="marca-card-dato"><span class="marca-dato-label">Puesto categoría:</span><span>${puestoCategoriaStr}</span></div>
                        <div class="marca-card-dato"><span class="marca-dato-label">Equipo:</span><span>${escapeHtml(equipoDisplay)}</span></div>
                    </div>
                    <div class="marca-card-actions">
                        <button type="button" class="btn btn-small btn-edit-marca" data-session-id="${session.id}">Editar</button>
                    </div>
                </div>
            `;
        }
        return `
            <div class="marca-card" data-session-id="${session.id}">
                <h3 class="marca-card-name">${escapeHtml(raceName)}</h3>
                <div class="marca-card-meta">
                    <span class="marca-card-date">${dateFormatted}</span>
                    ${location ? `<span class="marca-card-location">${escapeHtml(location)}</span>` : ''}
                </div>
                <div class="marca-card-stats">
                    <div class="marca-card-stat marca-card-km">
                        <span class="marca-card-stat-label">Distancia:</span>
                        <span class="marca-card-stat-value"><strong>${session.distance}</strong> km</span>
                    </div>
                    <div class="marca-card-stat marca-card-elevation">
                        <span class="marca-elevation-row">
                            <span class="marca-card-stat-label">Desnivel +:</span>
                            <strong>+${elevationGain} m</strong>
                        </span>
                        <span class="marca-elevation-row">
                            <span class="marca-card-stat-label">Desnivel -:</span>
                            <strong>-${elevationLoss} m</strong>
                        </span>
                    </div>
                    <div class="marca-card-stat">
                        <span class="marca-card-stat-label">Tiempo:</span>
                        <span class="marca-card-stat-value"><strong>${timeDisplay}</strong></span>
                    </div>
                    <div class="marca-card-stat">
                        <span class="marca-card-stat-label">Ritmo:</span>
                        <span class="marca-card-stat-value"><strong>${paceText}</strong><span class="marca-card-stat-unit">/km</span></span>
                    </div>
                </div>
                <div class="marca-card-photos-row">
                    <button type="button" class="marca-card-photos" data-session-id="${session.id}" aria-label="${galleryLabel}" title="${galleryLabel}"${galleryAttrs}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 16-5-5-6 6"/><path d="m14 14-2-2-5 5"/></svg><span>${galleryLabel}</span></button>
                </div>
                <div class="marca-card-datos">
                    <div class="marca-card-dato"><span class="marca-dato-label">Equipo:</span><span>${escapeHtml((session.equipo || '').trim() || '—')}</span></div>
                </div>
                <div class="marca-card-actions">
                    <button type="button" class="btn btn-primary btn-small btn-add-marca" data-session-id="${session.id}">Añadir marca</button>
                </div>
            </div>
        `;
    }).join('');
    container.querySelectorAll('.btn-add-marca, .btn-edit-marca').forEach(btn => {
        btn.addEventListener('click', () => openMarcaForm(btn.getAttribute('data-session-id')));
    });
    container.querySelectorAll('.marca-card-photos').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.disabled) return;
            openCarreraPhotos(btn.getAttribute('data-session-id'));
        });
    });
    if (carrerasView === 'chart') renderCarrerasChart();
}

const RACE_CHART_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function raceChartName(session) {
    const notes = (session.notes || '').trim();
    if (notes) return notes;
    const loc = (session.localizacion || '').trim();
    if (loc) return loc;
    const dist = Number(session.distance);
    if (dist > 0) {
        const rounded = Math.round(dist * 10) / 10;
        const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
        return `${text} km`;
    }
    return 'Carrera';
}

function raceChartDateParts(dateStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || ''));
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const utc = Date.UTC(year, month - 1, day);
    const start = Date.UTC(year, 0, 1);
    const end = Date.UTC(year + 1, 0, 1);
    const days = Math.round((end - start) / 86400000);
    const index = Math.round((utc - start) / 86400000);
    if (index < 0 || index >= days) return null;
    return {
        year,
        label: `${day} ${RACE_CHART_MONTHS[month - 1]}`,
        fraction: days <= 1 ? 0 : index / (days - 1)
    };
}

function measureRaceChartLabel(dateLabel, name) {
    const canvas = measureRaceChartLabel._canvas || (measureRaceChartLabel._canvas = document.createElement('canvas'));
    const ctx = canvas.getContext('2d');
    const family = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.font = `600 12px ${family}`;
    const dateW = ctx.measureText(dateLabel).width;
    ctx.font = `700 13px ${family}`;
    const nameW = ctx.measureText(name).width;
    return Math.ceil(Math.max(dateW, nameW));
}

function layoutRaceChartYear(races, plotW) {
    const pad = 12;
    const lanes = [];
    const boxFor = (x, w) => {
        if (x - w >= 0) return { left: x - w, right: x };
        if (x + w <= plotW) return { left: x, right: x + w };
        const left = Math.max(0, Math.min(x - w / 2, plotW - w));
        return { left, right: left + w };
    };
    const overlaps = (a, b) => a.left < b.right + pad && a.right > b.left - pad;
    races.forEach(race => {
        const box = boxFor(race.x, race.labelW);
        let chosenLane = null;
        for (let lane = 0; lane < races.length; lane++) {
            const occupied = lanes[lane] || [];
            if (occupied.some(other => overlaps(box, other))) continue;
            const stemCrossesUpper = lanes.slice(0, lane).some(laneBoxes =>
                laneBoxes.some(other => race.x > other.left + 1 && race.x < other.right - 1)
            );
            if (stemCrossesUpper) continue;
            const coversLowerStem = races.some(other =>
                other.lane != null &&
                other.lane > lane &&
                box.left + 1 < other.x &&
                other.x < box.right - 1
            );
            if (coversLowerStem) continue;
            chosenLane = lane;
            break;
        }
        if (chosenLane == null) {
            chosenLane = lanes.length;
            for (let lane = 0; lane < lanes.length; lane++) {
                if (!(lanes[lane] || []).some(other => overlaps(box, other))) {
                    chosenLane = lane;
                    break;
                }
            }
        }
        if (!lanes[chosenLane]) lanes[chosenLane] = [];
        lanes[chosenLane].push(box);
        race.lane = chosenLane;
        race.left = box.left;
    });
    return Math.max(1, lanes.length);
}

function applyCarrerasView() {
    const showChart = carrerasView === 'chart';
    const btn = document.getElementById('carrerasChartBtn');
    const chart = document.getElementById('carrerasChart');
    const list = document.getElementById('marcasList');
    const intro = document.getElementById('marcasIntro');
    const form = document.getElementById('marcaFormContainer');
    if (!showChart && carrerasChartWide) {
        carrerasChartWide = false;
        unlockCarrerasChartOrientation();
    }
    if (btn) {
        btn.classList.toggle('active', showChart);
        btn.setAttribute('aria-pressed', showChart ? 'true' : 'false');
    }
    if (list) list.hidden = showChart;
    if (intro) intro.hidden = showChart;
    if (chart) chart.hidden = !showChart;
    if (showChart && form) form.style.display = 'none';
    if (showChart) renderCarrerasChart();
    else document.body.classList.remove('race-chart-turned');
}

function unlockCarrerasChartOrientation() {
    try {
        if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
    } catch (_) {}
}

function syncCarrerasChartTurn() {
    const host = document.getElementById('carrerasChart');
    if (!host) return;
    const portrait = window.innerHeight > window.innerWidth;
    host.classList.toggle('is-wide', carrerasChartWide);
    host.classList.toggle('is-turned', carrerasChartWide && portrait);
    document.body.classList.toggle('race-chart-turned', carrerasChartWide);
}

async function toggleCarrerasChartTurn() {
    carrerasChartWide = !carrerasChartWide;
    if (!carrerasChartWide) unlockCarrerasChartOrientation();
    syncCarrerasChartTurn();
    renderCarrerasChart();
    if (!carrerasChartWide) return;
    try {
        if (screen.orientation && screen.orientation.lock) {
            await screen.orientation.lock('landscape');
        }
    } catch (_) {}
}

function setupCarrerasChart() {
    const btn = document.getElementById('carrerasChartBtn');
    if (!btn) return;
    btn.addEventListener('click', () => {
        carrerasView = carrerasView === 'chart' ? 'list' : 'chart';
        applyCarrerasView();
    });
    let resizeTimer = 0;
    const refreshChartAfterRotate = () => {
        if (carrerasView !== 'chart') return;
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(() => renderCarrerasChart(), 200);
    };
    window.addEventListener('resize', refreshChartAfterRotate);
    window.addEventListener('orientationchange', refreshChartAfterRotate);
}

function renderCarrerasChart() {
    const host = document.getElementById('carrerasChart');
    if (!host) return;
    const races = getCarreraSessions()
        .map(session => {
            const parts = raceChartDateParts(session.date);
            if (!parts) return null;
            const name = raceChartName(session);
            return {
                session,
                year: parts.year,
                dateLabel: parts.label,
                fraction: parts.fraction,
                name
            };
        })
        .filter(Boolean)
        .sort((a, b) => a.year - b.year || a.fraction - b.fraction);

    if (races.length === 0) {
        host.innerHTML = '<p class="race-chart-empty">No hay sesiones de tipo Carrera. Añade una carrera en Nueva sesión.</p>';
        return;
    }

    const years = [];
    const firstYear = races[0].year;
    const lastYear = races[races.length - 1].year;
    for (let year = firstYear; year <= lastYear; year++) years.push(year);
    const byYear = new Map(years.map(year => [year, races.filter(race => race.year === year)]));
    const title = firstYear === lastYear
        ? `Carreras realizadas · ${firstYear}`
        : `Carreras realizadas · ${firstYear}–${lastYear}`;

    syncCarrerasChartTurn();
    const scroll = document.createElement('div');
    scroll.className = 'race-chart-scroll';
    host.innerHTML = '';
    const rotator = document.createElement('div');
    rotator.className = 'race-chart-rotator';
    const headbar = document.createElement('div');
    headbar.className = 'race-chart-headbar';
    const titleEl = document.createElement('h3');
    titleEl.className = 'race-chart-title';
    titleEl.textContent = title;
    const turnBtn = document.createElement('button');
    turnBtn.type = 'button';
    turnBtn.className = 'btn-view-mode race-chart-turn' + (carrerasChartWide ? ' active' : '');
    turnBtn.textContent = carrerasChartWide ? 'Volver' : 'Girar';
    turnBtn.setAttribute('aria-pressed', carrerasChartWide ? 'true' : 'false');
    turnBtn.addEventListener('click', () => toggleCarrerasChartTurn());
    headbar.appendChild(titleEl);
    headbar.appendChild(turnBtn);
    rotator.appendChild(headbar);
    rotator.appendChild(scroll);
    host.appendChild(rotator);

    const gutterW = 86;
    const available = Math.max(0, (scroll.clientWidth || 0) - gutterW);
    // En el móvil el año no cabe entero: se mantiene un ancho mínimo y se desplaza.
    const plotW = available >= 520 ? available : 640;

    const inset = 10;
    const axisY = 11;
    const labelH = 32;
    const laneGap = 14;
    const firstGap = 12;
    const span = Math.max(1, plotW - inset * 2);
    const monthHtml = RACE_CHART_MONTHS.map((month, index) => {
        const x = inset + ((index + 0.5) / 12) * span;
        return `<span style="left:${x}px">${month}</span>`;
    }).join('');

    const rowStyle = plotW > available + 1 ? ` style="grid-template-columns:86px ${plotW}px"` : '';
    const rows = [`<div class="race-chart-row race-chart-head"${rowStyle}><div class="race-chart-gutter"></div><div class="race-chart-months">${monthHtml}</div></div>`];
    years.forEach(year => {
        const yearRaces = byYear.get(year) || [];
        yearRaces.forEach(race => {
            race.x = inset + race.fraction * span;
            race.labelW = measureRaceChartLabel(race.dateLabel, race.name);
        });
        const laneCount = yearRaces.length ? layoutRaceChartYear(yearRaces, plotW) : 1;
        const plotH = axisY + firstGap + laneCount * labelH + (laneCount - 1) * laneGap + 18;
        const gutterPad = Math.max(0, axisY - 8);
        const marks = yearRaces.map(race => {
            const top = axisY + firstGap + race.lane * (labelH + laneGap);
            const stemH = Math.max(0, top - axisY);
            return `
                <div class="race-chart-stem" style="left:${race.x}px;top:${axisY}px;height:${stemH}px"></div>
                <div class="race-chart-label" style="left:${race.left}px;top:${top}px">
                    <span class="race-chart-date">${escapeHtml(race.dateLabel)}</span>
                    <span class="race-chart-name">${escapeHtml(race.name)}</span>
                </div>
                <div class="race-chart-dot" style="left:${race.x}px;top:${axisY}px" title="${escapeHtml(`${race.dateLabel} ${race.name}`)}"></div>
            `;
        }).join('');
        const count = yearRaces.length;
        const countText = count === 1 ? '1 prueba' : `${count} pruebas`;
        rows.push(`
            <div class="race-chart-row"${rowStyle}>
                <div class="race-chart-gutter" style="padding-top:${gutterPad}px">
                    <div class="race-chart-year">${year}</div>
                    <div class="race-chart-count">${countText}</div>
                </div>
                <div class="race-chart-plot" style="height:${plotH}px">
                    <div class="race-chart-axis" style="top:${axisY}px"></div>
                    ${marks}
                </div>
            </div>
        `);
    });
    scroll.innerHTML = rows.join('');
}

function openMarcaForm(sessionId) {
    const container = document.getElementById('marcaFormContainer');
    const titleEl = document.getElementById('marcaFormTitle');
    document.getElementById('marcaSessionId').value = sessionId;
    const marca = getMarcaBySessionId(sessionId);
    if (marca) {
        titleEl.textContent = 'Editar marca';
        document.getElementById('marcaNumParticipantes').value = marca.numParticipantes ?? '';
        document.getElementById('marcaPuestoGeneral').value = marca.puestoGeneral ?? '';
        document.getElementById('marcaCategoria').value = marca.categoria ?? '';
        document.getElementById('marcaParticipantesCategoria').value = marca.participantesCategoria ?? '';
        document.getElementById('marcaPuestoCategoria').value = marca.puestoCategoria ?? '';
    } else {
        titleEl.textContent = 'Añadir marca';
        document.getElementById('marcaForm').reset();
        document.getElementById('marcaSessionId').value = sessionId;
    }
    container.style.display = 'block';
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function setupMarcaForm() {
    const form = document.getElementById('marcaForm');
    const container = document.getElementById('marcaFormContainer');
    const cancelBtn = document.getElementById('marcaFormCancel');
    if (!form || !container) return;
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const sessionId = document.getElementById('marcaSessionId').value;
        if (!sessionId) {
            alert('No se pudo identificar la sesión de la carrera.');
            return;
        }
        const numParticipantes = parseInt(document.getElementById('marcaNumParticipantes').value, 10) || null;
        const puestoGeneral = parseInt(document.getElementById('marcaPuestoGeneral').value, 10) || null;
        const categoria = (document.getElementById('marcaCategoria').value || '').trim() || null;
        const participantesCategoria = parseInt(document.getElementById('marcaParticipantesCategoria').value, 10) || null;
        const puestoCategoria = parseInt(document.getElementById('marcaPuestoCategoria').value, 10) || null;
        let marca = getMarcaBySessionId(sessionId);
        if (!marca) {
            marca = { id: sessionId };
            marcas.push(marca);
        }
        marca.numParticipantes = numParticipantes;
        marca.puestoGeneral = puestoGeneral;
        marca.categoria = categoria;
        marca.participantesCategoria = participantesCategoria;
        marca.puestoCategoria = puestoCategoria;
        saveMarcas();
        renderMarcas();
        container.style.display = 'none';
    });
    if (cancelBtn) {
        cancelBtn.addEventListener('click', () => {
            container.style.display = 'none';
        });
    }
    const photosBtn = document.getElementById('marcaPhotosBtn');
    if (photosBtn) {
        photosBtn.addEventListener('click', () => {
            const sessionId = document.getElementById('marcaSessionId').value;
            openCarreraPhotos(sessionId);
        });
    }
    setupCarreraPhotosOverlay();
}

function getCarreraPhotoNames(sessionId) {
    const marca = getMarcaBySessionId(sessionId);
    if (!marca || !Array.isArray(marca.photos)) return [];
    return marca.photos
        .map(name => String(name || '').trim())
        .filter(name => name && !name.includes('/') && !name.includes('\\') && !name.includes('..'));
}

function getCarreraPhotoUrl(sessionId, fileName) {
    const preview = carreraPhotoPreviewUrls.get(`${sessionId}|${fileName}`);
    if (preview) return preview;
    const relative = `carrera-photos/${encodeURIComponent(String(sessionId))}/${encodeURIComponent(fileName)}`;
    try {
        const base = getEquipmentPhotoBaseForAssets();
        return new URL(relative, base || undefined).href;
    } catch (_) {
        return relative;
    }
}

let carreraPhotoUrls = [];
let carreraPhotoNames = [];
let carreraPhotoIndex = 0;
let carreraPhotoSessionId = null;
const carreraPhotoPreviewUrls = new Map();
const CARRERA_VIDEO_MAX_BYTES = 50 * 1024 * 1024;

function ensureCarreraMarca(sessionId) {
    let marca = getMarcaBySessionId(sessionId);
    if (!marca) {
        const session = (sessions || []).find(s => String(s.id) === String(sessionId));
        marca = { id: session ? session.id : sessionId, photos: [] };
        marcas.push(marca);
    }
    if (!Array.isArray(marca.photos)) marca.photos = [];
    return marca;
}

function nextCarreraMediaName(names, extension) {
    let max = 0;
    names.forEach(name => {
        const match = /^(\d+)\./.exec(String(name));
        if (match) max = Math.max(max, Number(match[1]));
    });
    const ext = String(extension || 'jpg').replace(/^\./, '').toLowerCase();
    return `${String(max + 1).padStart(2, '0')}.${ext}`;
}

function isCarreraVideoName(name) {
    return /\.(mp4|webm|mov|m4v)$/i.test(String(name || ''));
}

function isCarreraVideoFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith('video/')) return true;
    return isCarreraVideoName(file.name);
}

function compressCarreraPhoto(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const maxSide = 1600;
            const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round((img.width || 1) * scale));
            canvas.height = Math.max(1, Math.round((img.height || 1) * scale));
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            canvas.toBlob(blob => {
                if (!blob) reject(new Error('No se pudo preparar la foto'));
                else resolve(blob);
            }, 'image/jpeg', 0.82);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('No se pudo leer la foto'));
        };
        img.src = url;
    });
}

function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const data = String(reader.result || '');
            resolve(data.slice(data.indexOf(',') + 1));
        };
        reader.onerror = () => reject(reader.error || new Error('No se pudo leer la foto'));
        reader.readAsDataURL(blob);
    });
}

async function putGitHubFile(path, base64, message) {
    let token = await loadGitHubToken();
    if (!token) {
        token = prompt('Introduce tu GitHub Personal Access Token (permiso repo):');
        if (!token || !token.trim()) throw new Error('Hace falta el token de GitHub para guardar las fotos.');
        token = token.trim();
        await saveGitHubToken(token);
    }
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/${encodedPath}`;
    const headers = {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
    };
    let sha = null;
    const getRes = await fetch(apiUrl, { headers });
    if (getRes.ok) {
        const data = await getRes.json();
        sha = data.sha;
    } else if (getRes.status !== 404) {
        const errData = await getRes.json().catch(() => ({}));
        throw new Error(errData.message || `Error ${getRes.status} al preparar la foto`);
    }
    const body = { message, content: base64 };
    if (sha) body.sha = sha;
    const putRes = await fetch(apiUrl, { method: 'PUT', headers, body: JSON.stringify(body) });
    if (!putRes.ok) {
        const errData = await putRes.json().catch(() => ({}));
        throw new Error(errData.message || `Error ${putRes.status} al guardar la foto`);
    }
}

function setCarreraPhotosStatus(text) {
    const status = document.getElementById('carreraPhotosStatus');
    if (status) status.textContent = text || '';
}

function isCarreraPhotoFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith('image/')) return true;
    return /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i.test(file.name || '');
}

function isCarreraMediaFile(file) {
    return isCarreraPhotoFile(file) || isCarreraVideoFile(file);
}

function carreraVideoExtension(file) {
    const match = /\.([a-z0-9]+)$/i.exec(file && file.name || '');
    const ext = match ? match[1].toLowerCase() : 'mp4';
    return ext === 'm4v' ? 'mp4' : ext;
}

async function uploadCarreraPhotos(fileList) {
    const sessionId = carreraPhotoSessionId;
    const files = Array.from(fileList || []).filter(isCarreraMediaFile);
    if (!sessionId) return;
    if (!files.length) {
        setCarreraPhotosStatus('Elige una foto o un vídeo.');
        return;
    }
    const addBtn = document.getElementById('carreraPhotosAdd');
    const actions = addBtn && addBtn.parentElement;
    if (addBtn) addBtn.disabled = true;
    if (actions) actions.classList.add('is-busy');
    try {
        const marca = ensureCarreraMarca(sessionId);
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const isVideo = isCarreraVideoFile(file);
            if (isVideo && file.size > CARRERA_VIDEO_MAX_BYTES) {
                throw new Error('El vídeo supera 50 MB. Elige uno más corto.');
            }
            let blob = file;
            let extension = 'jpg';
            if (isVideo) {
                extension = carreraVideoExtension(file);
                setCarreraPhotosStatus(`Subiendo ${i + 1} de ${files.length}…`);
            } else {
                setCarreraPhotosStatus(`Preparando ${i + 1} de ${files.length}…`);
                blob = await compressCarreraPhoto(file);
                setCarreraPhotosStatus(`Subiendo ${i + 1} de ${files.length}…`);
            }
            const name = nextCarreraMediaName(marca.photos, extension);
            const base64 = await blobToBase64(blob);
            await putGitHubFile(
                `carrera-photos/${sessionId}/${name}`,
                base64,
                `${isVideo ? 'Vídeo' : 'Foto'} de carrera ${sessionId} (${name})`
            );
            marca.photos.push(name);
            carreraPhotoPreviewUrls.set(`${sessionId}|${name}`, URL.createObjectURL(blob));
            saveMarcas();
        }
        setCarreraPhotosStatus('Actualizando la lista…');
        const payload = buildRunmetricsPayload();
        const jsonBase64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload, null, 2))));
        await putGitHubFile(
            RUNMETRICS_FILENAME,
            jsonBase64,
            `Actualizar ${RUNMETRICS_FILENAME} (${new Date().toISOString().slice(0, 10)})`
        );
        openCarreraPhotos(sessionId);
        renderMarcas();
        setCarreraPhotosStatus('Guardado. En la web publicada puede tardar un minuto en verse.');
    } catch (err) {
        setCarreraPhotosStatus(err.message || 'No se pudo guardar');
    } finally {
        if (addBtn) addBtn.disabled = false;
        if (actions) actions.classList.remove('is-busy');
    }
}

let carreraGalleryAudio = null;
let carreraGalleryMusicActive = false;

function startCarreraGalleryMusic() {
    if (!carreraGalleryAudio) {
        carreraGalleryAudio = new Audio('audio/galeria.m4a');
        carreraGalleryAudio.loop = true;
        carreraGalleryAudio.preload = 'auto';
    }
    carreraGalleryAudio.currentTime = 0;
    const pending = carreraGalleryAudio.play();
    if (pending && pending.catch) pending.catch(() => {});
}

function pauseCarreraGalleryMusic() {
    if (!carreraGalleryAudio) return;
    carreraGalleryAudio.pause();
}

function resumeCarreraGalleryMusic() {
    if (!carreraGalleryAudio) {
        startCarreraGalleryMusic();
        return;
    }
    if (!carreraGalleryAudio.paused) return;
    const pending = carreraGalleryAudio.play();
    if (pending && pending.catch) pending.catch(() => {});
}

function stopCarreraGalleryMusic() {
    carreraGalleryMusicActive = false;
    if (!carreraGalleryAudio) return;
    carreraGalleryAudio.pause();
    carreraGalleryAudio.currentTime = 0;
}

function syncCarreraGalleryMusic(showingVideo) {
    if (!carreraGalleryMusicActive) return;
    if (showingVideo) {
        pauseCarreraGalleryMusic();
        return;
    }
    resumeCarreraGalleryMusic();
}

function openCarreraPhotos(sessionId) {
    const overlay = document.getElementById('carreraPhotosOverlay');
    if (!overlay || !sessionId) return;
    const wasClosed = overlay.hidden;
    carreraPhotoSessionId = sessionId;
    carreraPhotoNames = getCarreraPhotoNames(sessionId);
    carreraPhotoUrls = carreraPhotoNames.map(name => getCarreraPhotoUrl(sessionId, name));
    carreraPhotoIndex = 0;
    if (wasClosed) carreraGalleryMusicActive = true;
    overlay.hidden = false;
    document.body.classList.add('carrera-photos-open');
    renderCarreraPhotoSlide();
}

function closeCarreraPhotos() {
    stopCarreraGalleryMusic();
    const overlay = document.getElementById('carreraPhotosOverlay');
    const img = document.getElementById('carreraPhotosImg');
    const video = document.getElementById('carreraPhotosVideo');
    if (overlay) overlay.hidden = true;
    if (img) img.removeAttribute('src');
    if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
    }
    document.body.classList.remove('carrera-photos-open');
    carreraPhotoUrls = [];
    carreraPhotoNames = [];
    carreraPhotoIndex = 0;
    carreraPhotoSessionId = null;
    setCarreraPhotosStatus('');
}

function renderCarreraPhotoSlide() {
    const empty = document.getElementById('carreraPhotosEmpty');
    const viewer = document.getElementById('carreraPhotosViewer');
    const counter = document.getElementById('carreraPhotosCounter');
    const img = document.getElementById('carreraPhotosImg');
    const video = document.getElementById('carreraPhotosVideo');
    const prev = document.getElementById('carreraPhotosPrev');
    const next = document.getElementById('carreraPhotosNext');
    const hasPhotos = carreraPhotoUrls.length > 0;
    if (empty) empty.hidden = hasPhotos;
    if (viewer) viewer.hidden = !hasPhotos;
    if (counter) counter.hidden = !hasPhotos;
    if (!hasPhotos) {
        if (video) {
            video.pause();
            video.hidden = true;
        }
        syncCarreraGalleryMusic(false);
        return;
    }
    const url = carreraPhotoUrls[carreraPhotoIndex];
    const isVideo = isCarreraVideoName(carreraPhotoNames[carreraPhotoIndex]);
    if (isVideo && video) {
        if (img) {
            img.hidden = true;
            img.removeAttribute('src');
        }
        video.hidden = false;
        if (video.getAttribute('src') !== url) {
            video.src = url;
        }
        video.alt = '';
    } else if (img) {
        if (video) {
            video.pause();
            video.hidden = true;
            video.removeAttribute('src');
            video.load();
        }
        img.hidden = false;
        img.alt = `Elemento ${carreraPhotoIndex + 1} de ${carreraPhotoUrls.length}`;
        img.src = url;
    }
    if (counter) counter.textContent = `${carreraPhotoIndex + 1} / ${carreraPhotoUrls.length}`;
    const single = carreraPhotoUrls.length < 2;
    if (prev) prev.hidden = single;
    if (next) next.hidden = single;
    syncCarreraGalleryMusic(Boolean(isVideo && video));
}

function stepCarreraPhoto(delta) {
    if (carreraPhotoUrls.length < 2) return;
    carreraPhotoIndex = (carreraPhotoIndex + delta + carreraPhotoUrls.length) % carreraPhotoUrls.length;
    renderCarreraPhotoSlide();
}

function bindCarreraPhotoNav(button, delta) {
    if (!button) return;
    let fromPointer = false;
    let startX = 0;
    let startY = 0;
    button.addEventListener('pointerdown', (event) => {
        startX = event.clientX;
        startY = event.clientY;
    });
    button.addEventListener('pointerup', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (Math.abs(event.clientX - startX) > 16 || Math.abs(event.clientY - startY) > 16) return;
        fromPointer = true;
        event.preventDefault();
        event.stopPropagation();
        stepCarreraPhoto(delta);
    });
    button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (fromPointer) {
            fromPointer = false;
            return;
        }
        stepCarreraPhoto(delta);
    });
}

function setupCarreraPhotosOverlay() {
    const overlay = document.getElementById('carreraPhotosOverlay');
    if (!overlay || overlay.dataset.bound === '1') return;
    overlay.dataset.bound = '1';
    const closeBtn = document.getElementById('carreraPhotosClose');
    const prev = document.getElementById('carreraPhotosPrev');
    const next = document.getElementById('carreraPhotosNext');
    const img = document.getElementById('carreraPhotosImg');
    const viewer = document.getElementById('carreraPhotosViewer');
    const addBtn = document.getElementById('carreraPhotosAdd');
    const fileInput = document.getElementById('carreraPhotosInput');
    if (closeBtn) closeBtn.addEventListener('click', closeCarreraPhotos);
    bindCarreraPhotoNav(prev, -1);
    bindCarreraPhotoNav(next, 1);
    if (viewer) {
        let swipeX = null;
        let swipeY = null;
        viewer.addEventListener('touchstart', (event) => {
            if (event.touches.length !== 1) return;
            swipeX = event.touches[0].clientX;
            swipeY = event.touches[0].clientY;
        }, { passive: true });
        viewer.addEventListener('touchend', (event) => {
            if (swipeX == null || !event.changedTouches.length) return;
            const touch = event.changedTouches[0];
            const dx = touch.clientX - swipeX;
            const dy = touch.clientY - swipeY;
            swipeX = null;
            swipeY = null;
            if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
            stepCarreraPhoto(dx < 0 ? 1 : -1);
        }, { passive: true });
    }
    if (addBtn && fileInput) {
        addBtn.addEventListener('click', () => {
            if (!addBtn.disabled) fileInput.click();
        });
        fileInput.addEventListener('change', () => {
            const files = Array.from(fileInput.files || []);
            fileInput.value = '';
            uploadCarreraPhotos(files);
        });
    }
    overlay.addEventListener('click', (event) => {
        if (event.target === overlay) closeCarreraPhotos();
    });
    if (img) {
        img.addEventListener('error', () => {
            img.alt = 'No se pudo cargar';
        });
    }
    document.addEventListener('keydown', (event) => {
        if (overlay.hidden) return;
        if (event.key === 'Escape') closeCarreraPhotos();
        if (event.key === 'ArrowLeft') stepCarreraPhoto(-1);
        if (event.key === 'ArrowRight') stepCarreraPhoto(1);
    });
}

// Traer runmetrics.json del repositorio y reemplazar datos locales (botón Resetear)
async function resetFromRepository() {
    const syncStatus = document.getElementById('syncStatus');
    try {
        if (syncStatus) {
            syncStatus.style.display = 'block';
            syncStatus.innerHTML = `<p style="color: var(--primary-color);">Buscando <code>${RUNMETRICS_FILENAME}</code> en el repositorio...</p>`;
        }

        const data = await fetchRunmetricsFromRepo();
        const { sessionsArr, carrerasArr, recordsArr, weightArr } = coerceRunmetricsPayload(data);

        sessions = (sessionsArr || [])
            .map(normalizeSessionFromExternal)
            .filter(Boolean);
        marcas = (carrerasArr || []).filter(Boolean).map(m => ({ ...m }));
        records = (recordsArr || []).filter(Boolean).map(r => ({ ...r }));

        if (data && typeof data === 'object' && data.planning && typeof data.planning === 'object') {
            const plansRaw = Array.isArray(data.planning.plans) ? data.planning.plans : [];
            planningPlans = plansRaw.map(normalizePlanningPlan).filter(Boolean);
            selectedPlanningPlanId = data.planning.selectedPlanId ? Number(data.planning.selectedPlanId) : null;
            if (!selectedPlanningPlanId || !planningPlans.some(p => p.id === selectedPlanningPlanId)) {
                selectedPlanningPlanId = planningPlans.length ? planningPlans[planningPlans.length - 1].id : null;
            }
        } else {
            planningPlans = [];
            selectedPlanningPlanId = null;
        }
        if (weightArr && weightArr.length > 0) {
            weightEntries = weightArr
                .filter(w => w && typeof w.date === 'string' && typeof w.kg === 'number')
                .map(w => ({ id: Date.now() + Math.random(), date: w.date, kg: w.kg }));
            saveWeight();
        }
        if (data && typeof data === 'object' && Array.isArray(data.equipment)) {
            equipmentList = data.equipment.map(item => {
                const name = typeof item === 'string' ? item : (item.name || '');
                const estado = typeof item === 'object' && item.estado ? item.estado : 'Activo';
                const kilometros = typeof item === 'object' && typeof item.kilometros === 'number' ? item.kilometros : 0;
                const desde = typeof item === 'object' && item.desde && /^\d{4}-\d{2}-\d{2}$/.test(String(item.desde))
                    ? item.desde
                    : (getDefaultDesdeForEquipmentName(name) || new Date().toISOString().split('T')[0]);
                const limiteKm = typeof item === 'object' && typeof item.limiteKm === 'number' && item.limiteKm > 0
                    ? item.limiteKm
                    : getDefaultLimiteKmForEquipmentName(name);
                return { name, kilometros, estado, desde, limiteKm };
            });
            saveEquipment();
        }

        saveSessions();
        saveMarcas();
        saveRecords();
        savePlanningPlans();

        renderSessions();
        renderEquipmentList();
        updateEquipmentSelect();
        updateStats();
        renderMarcas();
        renderRecords();
        renderPlanning();
        renderPeso();

        if (syncStatus) {
            syncStatus.style.display = 'block';
            syncStatus.innerHTML =
                `<p style="color: var(--secondary-color);">✅ Resetear hecho desde <code>${RUNMETRICS_FILENAME}</code>. ` +
                `Sesiones: ${sessions.length}. Carreras: ${marcas.length}. Récords: ${records.length}. Planificaciones: ${planningPlans.length}. Equipos: ${equipmentList.length}. Peso: ${weightEntries.length}.</p>`;
            setTimeout(() => { syncStatus.style.display = 'none'; }, 5000);
        }
    } catch (err) {
        if (syncStatus) {
            syncStatus.style.display = 'block';
            syncStatus.innerHTML = `<p style="color: var(--danger-color);">❌ Error: ${err.message || 'Revisa la conexión'}</p>`;
            setTimeout(() => { syncStatus.style.display = 'none'; }, 5000);
        }
    }
}


// Configurar menú desplegable
function setupMenu() {
    const menuBtn = document.getElementById('menuBtn');
    const menuDropdown = document.getElementById('menuDropdown');
    
    if (!menuBtn || !menuDropdown) {
        console.error('No se encontraron elementos del menú');
        return;
    }
    
    // Asegurar que el menú esté oculto al inicio
    menuDropdown.style.display = 'none';
    
    menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        
        const currentDisplay = menuDropdown.style.display;
        const computedDisplay = window.getComputedStyle(menuDropdown).display;
        const isVisible = currentDisplay === 'block' || computedDisplay === 'block';
        
        console.log('Menú clickeado. Display actual:', currentDisplay, 'Computed:', computedDisplay, 'Visible:', isVisible);
        
        if (isVisible) {
            menuDropdown.style.display = 'none';
        } else {
            menuDropdown.style.display = 'block';
        }
        
        console.log('Display después del cambio:', menuDropdown.style.display);
    });
    
    // Prevenir que el menú se cierre al hacer clic dentro
    menuDropdown.addEventListener('click', (e) => {
        e.stopPropagation();
    });
    
    // Cerrar menú al hacer clic fuera
    document.addEventListener('click', (e) => {
        if (menuDropdown && menuBtn) {
            const clickedInsideMenu = menuDropdown.contains(e.target);
            const clickedOnButton = e.target === menuBtn || menuBtn.contains(e.target);
            
            if (!clickedInsideMenu && !clickedOnButton) {
                menuDropdown.style.display = 'none';
            }
        }
    });
}

function formatVersionDate(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!match) return '';
    return `${match[3]}/${match[2]}/${match[1]}`;
}

function setupVersionsSection() {
    const btn = document.getElementById('versionsBtn');
    const section = document.getElementById('versionsSection');
    const menu = document.getElementById('menuDropdown');
    if (!btn || !section) return;
    btn.addEventListener('click', () => {
        if (menu) menu.style.display = 'none';
        const opening = section.style.display === 'none';
        toggleSection('versionsSection');
        setActiveNavButton(null);
        if (opening) renderVersions();
    });
}

function renderVersions() {
    const intro = document.getElementById('versionsIntro');
    const list = document.getElementById('versionsList');
    if (!list) return;
    if (intro) intro.textContent = `Versión instalada: v${currentAppVersion}`;
    list.innerHTML = '<p class="versions-intro">Cargando…</p>';
    fetch('./version.json?' + Date.now(), { cache: 'no-store' })
        .then(res => res.ok ? res.json() : null)
        .then(data => {
            const releases = Array.isArray(data && data.releases) ? data.releases : [];
            if (!releases.length) {
                const notes = Array.isArray(data && data.changelog) ? data.changelog : [];
                if (!notes.length) {
                    list.innerHTML = '<p class="versions-intro">No hay historial de versiones.</p>';
                    return;
                }
                list.innerHTML = `<ul class="version-changes">${notes.map(note => `<li>${escapeHtml(note)}</li>`).join('')}</ul>`;
                return;
            }
            list.innerHTML = releases.map(release => {
                const version = String(release.version || '');
                const current = version === currentAppVersion;
                const date = formatVersionDate(release.date);
                const changes = Array.isArray(release.changes) ? release.changes : [];
                const title = version === 'anteriores' ? 'Versiones anteriores' : `v${escapeHtml(version)}`;
                return `
                    <article class="version-card${current ? ' is-current' : ''}">
                        <div class="version-head">
                            <span class="version-code">${title}</span>
                            ${date ? `<span class="version-date">${date}</span>` : ''}
                        </div>
                        <ul class="version-changes">
                            ${changes.map(change => `<li>${escapeHtml(change)}</li>`).join('')}
                        </ul>
                    </article>
                `;
            }).join('');
        })
        .catch(() => {
            list.innerHTML = '<p class="versions-intro">No se ha podido cargar el historial de versiones.</p>';
        });
}

// Construir payload runmetrics.json (usado por Exportar y Subir al repo)
function buildRunmetricsPayload() {
    return {
        app: 'RunMetrics',
        version: currentAppVersion,
        exportedAt: new Date().toISOString(),
        sessions: sessions || [],
        carreras: marcas || [],
        records: records || [],
        planning: {
            plans: planningPlans || [],
            selectedPlanId: selectedPlanningPlanId || null
        },
        equipment: (equipmentList || []).map(eq => {
            const name = getEquipmentName(eq);
            const stats = getEquipmentStatsFromSessions(name);
            const item = typeof eq === 'object' && eq !== null ? { ...eq } : { name: String(eq), kilometros: 0, estado: 'Activo' };
            if (!item.desde) item.desde = getEquipmentDesde(eq);
            if (typeof item.limiteKm !== 'number' || item.limiteKm <= 0) item.limiteKm = getEquipmentLimiteKm(eq);
            item.numActividades = stats.actividades;
            return item;
        }),
        weight: (weightEntries || []).map(w => ({ date: w.date, kg: w.kg }))
    };
}

// Chrome en Android puede borrar localStorage si falta espacio. El token se guarda
// también en IndexedDB y se pide almacenamiento persistente para que no lo tire.
function persistSiteStorage() {
    try {
        if (navigator.storage && typeof navigator.storage.persist === 'function') {
            navigator.storage.persist().catch(() => {});
        }
    } catch (_) {}
}

function openGitHubTokenDb() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error('indexedDB'));
            return;
        }
        const req = indexedDB.open('runningGitHubTokenDb', 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function readGitHubTokenFromDb() {
    try {
        const db = await openGitHubTokenDb();
        const value = await new Promise((resolve) => {
            const tx = db.transaction('kv', 'readonly');
            const req = tx.objectStore('kv').get(GITHUB_TOKEN_STORAGE_KEY);
            req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result.trim() : '');
            req.onerror = () => resolve('');
        });
        db.close();
        return value;
    } catch (_) {
        return '';
    }
}

async function writeGitHubTokenToDb(token) {
    try {
        const db = await openGitHubTokenDb();
        await new Promise((resolve, reject) => {
            const tx = db.transaction('kv', 'readwrite');
            tx.objectStore('kv').put(token, GITHUB_TOKEN_STORAGE_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    } catch (_) {}
}

async function deleteGitHubTokenFromDb() {
    try {
        const db = await openGitHubTokenDb();
        await new Promise((resolve) => {
            const tx = db.transaction('kv', 'readwrite');
            tx.objectStore('kv').delete(GITHUB_TOKEN_STORAGE_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
        db.close();
    } catch (_) {}
}

function readGitHubTokenFromLocalStorage() {
    try {
        return (localStorage.getItem(GITHUB_TOKEN_STORAGE_KEY) || '').trim();
    } catch (_) {
        return '';
    }
}

async function saveGitHubToken(token) {
    const t = (token || '').trim();
    if (!t) {
        await clearGitHubToken();
        return;
    }
    try {
        localStorage.setItem(GITHUB_TOKEN_STORAGE_KEY, t);
    } catch (_) {}
    await writeGitHubTokenToDb(t);
    persistSiteStorage();
}

async function clearGitHubToken() {
    try {
        localStorage.removeItem(GITHUB_TOKEN_STORAGE_KEY);
    } catch (_) {}
    await deleteGitHubTokenFromDb();
}

async function loadGitHubToken() {
    let token = readGitHubTokenFromLocalStorage();
    if (!token) token = await readGitHubTokenFromDb();
    if (token) await saveGitHubToken(token);
    return token;
}

// Subir runmetrics.json al repositorio vía GitHub Contents API
let uploadToastTimer = null;

function setHeaderUploadBusy(busy) {
    const btn = document.getElementById('uploadToRepoHeaderBtn');
    if (!btn) return;
    const label = btn.querySelector('.upload-repo-label');
    btn.classList.toggle('is-uploading', busy);
    btn.disabled = busy;
    btn.setAttribute('aria-busy', busy ? 'true' : 'false');
    if (label) label.textContent = busy ? 'Subiendo…' : 'Subir al repo';
}

function hideHeaderUploadToast() {
    const toast = document.getElementById('uploadToast');
    if (!toast) return;
    if (uploadToastTimer) {
        clearTimeout(uploadToastTimer);
        uploadToastTimer = null;
    }
    toast.hidden = true;
    toast.classList.remove('is-ok', 'is-error');
}

function showHeaderUploadToast(kind, message) {
    const toast = document.getElementById('uploadToast');
    if (!toast) return;
    if (uploadToastTimer) {
        clearTimeout(uploadToastTimer);
        uploadToastTimer = null;
    }
    const icon = toast.querySelector('.upload-toast-icon');
    const text = toast.querySelector('.upload-toast-text');
    const ok = kind === 'ok';
    toast.classList.remove('is-ok', 'is-error');
    toast.classList.add(ok ? 'is-ok' : 'is-error');
    if (icon) {
        icon.innerHTML = ok
            ? '<path d="M20 6 9 17l-5-5"/>'
            : '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>';
    }
    if (text) text.textContent = message;
    const header = document.querySelector('header');
    const bottom = header ? header.getBoundingClientRect().bottom : 72;
    toast.style.top = Math.min(Math.max(bottom + 8, 12), Math.max(12, window.innerHeight - 88)) + 'px';
    toast.hidden = false;
    if (ok) uploadToastTimer = setTimeout(hideHeaderUploadToast, 4000);
}

async function uploadToRepository(source) {
    const fromHeader = source === 'header';
    const syncStatus = document.getElementById('syncStatus');
    const headerBtn = document.getElementById('uploadToRepoHeaderBtn');
    if (fromHeader && headerBtn && headerBtn.disabled) return;
    let token = await loadGitHubToken();
    if (!token) {
        token = prompt('Introduce tu GitHub Personal Access Token (permiso repo):');
        if (!token || !token.trim()) return;
        token = token.trim();
        await saveGitHubToken(token);
    }

    if (fromHeader) {
        hideHeaderUploadToast();
        setHeaderUploadBusy(true);
    } else if (syncStatus) {
        syncStatus.style.display = 'block';
        syncStatus.innerHTML = `<p style="color: var(--primary-color);">Subiendo <code>${RUNMETRICS_FILENAME}</code>...</p>`;
    }
    try {
        const payload = buildRunmetricsPayload();
        const content = JSON.stringify(payload, null, 2);
        const contentBase64 = btoa(unescape(encodeURIComponent(content)));
        const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/${RUNMETRICS_FILENAME}`;
        const headers = {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'Content-Type': 'application/json'
        };

        let sha = null;
        const getRes = await fetch(apiUrl, { headers });
        if (getRes.ok) {
            const getData = await getRes.json();
            sha = getData.sha;
        } else if (getRes.status !== 404) {
            const errData = await getRes.json().catch(() => ({}));
            if (getRes.status === 401) {
                throw new Error('GitHub ha rechazado el token. Sigue guardado en el móvil. Si en GitHub sigue vigente, vuelve a intentar; si no, pega otro en Configurar token.');
            }
            throw new Error(errData.message || `Error ${getRes.status}: ${getRes.statusText}`);
        }

        const putBody = {
            message: `Actualizar ${RUNMETRICS_FILENAME} (${new Date().toISOString().slice(0, 10)})`,
            content: contentBase64
        };
        if (sha) putBody.sha = sha;

        const putRes = await fetch(apiUrl, {
            method: 'PUT',
            headers,
            body: JSON.stringify(putBody)
        });
        if (!putRes.ok) {
            const errData = await putRes.json().catch(() => ({}));
            if (putRes.status === 401) {
                throw new Error('GitHub ha rechazado el token. Sigue guardado en el móvil. Si en GitHub sigue vigente, vuelve a intentar; si no, pega otro en Configurar token.');
            }
            throw new Error(errData.message || `Error ${putRes.status}: ${putRes.statusText}`);
        }

        if (fromHeader) {
            setHeaderUploadBusy(false);
            showHeaderUploadToast('ok', `${RUNMETRICS_FILENAME} subido`);
        } else if (syncStatus) {
            syncStatus.style.display = 'block';
            syncStatus.innerHTML = `<p style="color: var(--secondary-color);">✅ <code>${RUNMETRICS_FILENAME}</code> subido al repositorio.</p>`;
            setTimeout(() => { syncStatus.style.display = 'none'; }, 4000);
        }
    } catch (err) {
        if (fromHeader) {
            setHeaderUploadBusy(false);
            showHeaderUploadToast('error', err.message || 'Error al subir');
        } else if (syncStatus) {
            syncStatus.style.display = 'block';
            syncStatus.innerHTML = `<p style="color: var(--danger-color);">❌ ${err.message || 'Error al subir'}</p>`;
            setTimeout(() => { syncStatus.style.display = 'none'; }, 6000);
        }
    }
}

// Configurar exportar/importar JSON para sincronización
function setupSync() {
    const exportAllBtn = document.getElementById('exportAllBtnMenu');
    const importAllBtn = document.getElementById('importAllBtnMenu');
    const importAllInput = document.getElementById('importAllFile');
    const syncStatus = document.getElementById('syncStatus');

    if (exportAllBtn) exportAllBtn.addEventListener('click', () => {
        document.getElementById('menuDropdown').style.display = 'none';
        const payload = buildRunmetricsPayload();
        const data = JSON.stringify(payload, null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = RUNMETRICS_FILENAME;
        a.click();
        URL.revokeObjectURL(url);
        if (syncStatus) {
            syncStatus.style.display = 'block';
            syncStatus.innerHTML = `<p style="color: var(--secondary-color);">✅ Exportado <code>${RUNMETRICS_FILENAME}</code>.</p>`;
            setTimeout(() => { syncStatus.style.display = 'none'; }, 3000);
        }
    });

    if (importAllBtn && importAllInput) importAllBtn.addEventListener('click', () => {
        document.getElementById('menuDropdown').style.display = 'none';
        importAllInput.click();
    });

    const resetFromRepoBtn = document.getElementById('resetFromRepoBtn');
    if (resetFromRepoBtn) {
        resetFromRepoBtn.addEventListener('click', () => {
            document.getElementById('menuDropdown').style.display = 'none';
            resetFromRepository();
        });
    }

    const onUploadToRepo = () => {
        const menu = document.getElementById('menuDropdown');
        if (menu) menu.style.display = 'none';
        uploadToRepository();
    };
    const uploadToRepoBtn = document.getElementById('uploadToRepoBtn');
    if (uploadToRepoBtn) uploadToRepoBtn.addEventListener('click', onUploadToRepo);
    const uploadToRepoHeaderBtn = document.getElementById('uploadToRepoHeaderBtn');
    if (uploadToRepoHeaderBtn) {
        uploadToRepoHeaderBtn.addEventListener('click', () => uploadToRepository('header'));
    }
    const uploadToast = document.getElementById('uploadToast');
    if (uploadToast) uploadToast.addEventListener('click', hideHeaderUploadToast);

    const configTokenBtn = document.getElementById('configTokenBtn');
    if (configTokenBtn) {
        configTokenBtn.addEventListener('click', async () => {
            document.getElementById('menuDropdown').style.display = 'none';
            const hasToken = !!(await loadGitHubToken());
            const msg = hasToken
                ? "Token guardado. Pega uno nuevo para cambiar, o escribe 'borrar' para eliminar."
                : "Introduce tu GitHub Personal Access Token (permiso repo):";
            const token = prompt(msg, '');
            if (token === null) return;
            const t = token.trim();
            if (t === '' || t.toLowerCase() === 'borrar') {
                await clearGitHubToken();
                if (syncStatus) {
                    syncStatus.style.display = 'block';
                    syncStatus.innerHTML = '<p style="color: var(--secondary-color);">Token eliminado.</p>';
                    setTimeout(() => { syncStatus.style.display = 'none'; }, 2000);
                }
            } else {
                await saveGitHubToken(t);
                if (syncStatus) {
                    syncStatus.style.display = 'block';
                    syncStatus.innerHTML = '<p style="color: var(--secondary-color);">Token guardado.</p>';
                    setTimeout(() => { syncStatus.style.display = 'none'; }, 2000);
                }
            }
        });
    }

    const forceUpdateBtn = document.getElementById('forceUpdateBtn');
    if (forceUpdateBtn) {
        forceUpdateBtn.addEventListener('click', () => {
            document.getElementById('menuDropdown').style.display = 'none';
            applyUpdate();
        });
    }

    if (importAllInput) importAllInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (syncStatus) {
            syncStatus.style.display = 'block';
            syncStatus.innerHTML = `<p style="color: var(--primary-color);">Procesando <code>${RUNMETRICS_FILENAME}</code>...</p>`;
        }
        try {
            const text = await file.text();
            const data = JSON.parse(text);

            // Formato legacy: array de sesiones (reemplaza sesiones; no toca carreras/records)
            if (Array.isArray(data)) {
                sessions = data
                    .filter(Boolean)
                    .map(normalizeSessionFromExternal)
                    .filter(Boolean);
                saveSessions();
                renderSessions();
                renderEquipmentList();
                updateEquipmentSelect();
                updateStats();
                if (syncStatus) {
                    syncStatus.innerHTML = `<p style="color: var(--secondary-color);">✅ Sesiones reemplazadas: ${sessions.length}.</p>`;
                    setTimeout(() => { syncStatus.style.display = 'none'; }, 3000);
                }
                importAllInput.value = '';
                return;
            }

            // Formato runmetrics.json: { sessions, carreras, records }
            const { sessionsArr, carrerasArr, recordsArr, weightArr } = coerceRunmetricsPayload(data);

            // Reemplazar TODO con el contenido del archivo (si alguna sección falta, se deja vacía)
            sessions = (sessionsArr || [])
                .filter(Boolean)
                .map(normalizeSessionFromExternal)
                .filter(Boolean);
            marcas = (carrerasArr || []).filter(Boolean).map(m => ({ ...m }));
            records = (recordsArr || []).filter(Boolean).map(r => ({ ...r }));
            if (data && typeof data === 'object' && data.planning && typeof data.planning === 'object') {
                const plansRaw = Array.isArray(data.planning.plans) ? data.planning.plans : [];
                planningPlans = plansRaw.map(normalizePlanningPlan).filter(Boolean);
                selectedPlanningPlanId = data.planning.selectedPlanId ? Number(data.planning.selectedPlanId) : null;
                if (!selectedPlanningPlanId || !planningPlans.some(p => p.id === selectedPlanningPlanId)) {
                    selectedPlanningPlanId = planningPlans.length ? planningPlans[planningPlans.length - 1].id : null;
                }
            } else {
                planningPlans = [];
                selectedPlanningPlanId = null;
            }
            if (data && typeof data === 'object' && Array.isArray(data.equipment)) {
                equipmentList = data.equipment.map(normalizeEquipmentFromExternal);
            }
            if (weightArr && weightArr.length > 0) {
                weightEntries = weightArr
                    .filter(w => w && typeof w.date === 'string' && typeof w.kg === 'number')
                    .map(w => ({ id: Date.now() + Math.random(), date: w.date, kg: w.kg }));
                saveWeight();
            }

            saveSessions();
            saveMarcas();
            saveRecords();
            savePlanningPlans();
            if (data && typeof data === 'object' && Array.isArray(data.equipment)) saveEquipment();

            // Refresh UI
            renderSessions();
            renderEquipmentList();
            updateEquipmentSelect();
            updateStats();
            renderMarcas();
            const recordsSection = document.getElementById('recordsSection');
            if (recordsSection && recordsSection.style.display !== 'none') renderRecords();
            renderPlanning();
            renderPeso();

            if (syncStatus) {
                syncStatus.innerHTML = `<p style="color: var(--secondary-color);">✅ Importado <code>${RUNMETRICS_FILENAME}</code> (reemplazado). Sesiones: ${sessions.length}. Carreras: ${marcas.length}. Récords: ${records.length}. Planificaciones: ${planningPlans.length}. Equipos: ${equipmentList.length}. Peso: ${weightEntries.length}.</p>`;
                setTimeout(() => { syncStatus.style.display = 'none'; }, 5000);
            }
        } catch (err) {
            if (syncStatus) {
                syncStatus.style.display = 'block';
                syncStatus.innerHTML = `<p style="color: var(--danger-color);">❌ Error al leer <code>${RUNMETRICS_FILENAME}</code>: ${err.message || err}</p>`;
                setTimeout(() => { syncStatus.style.display = 'none'; }, 5000);
            }
        } finally {
            importAllInput.value = '';
        }
    });
}

// Configurar importación desde Garmin Connect
function setupGarminImport() {
    const importBtn = document.getElementById('importGarminBtnMenu');
    const fileInput = document.getElementById('garminFile');
    const importStatus = document.getElementById('importStatus');

    importBtn.addEventListener('click', () => {
        document.getElementById('menuDropdown').style.display = 'none';
        fileInput.click();
    });

    fileInput.addEventListener('change', async (e) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;

        importStatus.style.display = 'block';
        importStatus.innerHTML = '<p style="color: var(--primary-color);">Procesando archivos...</p>';

        let importedCount = 0;
        let errorCount = 0;

        for (const file of files) {
            try {
                const text = await file.text();
                const isCsv = file.name.toLowerCase().endsWith('.csv');
                const importedSessions = isCsv ? parseGarminCSV(text) : parseGarminFile(text, file.name);
                
                if (importedSessions.length > 0) {
                    importedSessions.forEach(session => {
                        // Verificar si ya existe una sesión con la misma fecha y distancia similar
                        const exists = sessions.some(s => 
                            s.date === session.date && 
                            Math.abs(s.distance - session.distance) < 0.1
                        );
                        
                        if (!exists) {
                            session.id = Date.now() + Math.random();
                            sessions.push(session);
                            importedCount++;
                        }
                    });
                } else {
                    errorCount++;
                }
            } catch (error) {
                console.error('Error procesando archivo:', error);
                errorCount++;
            }
        }

        if (importedCount > 0) {
            saveSessions();
            renderSessions();
            renderEquipmentList();
            updateStats();
            importStatus.style.display = 'block';
            importStatus.innerHTML = `<p style="color: var(--secondary-color);">✅ ${importedCount} sesión(es) importada(s) correctamente${errorCount > 0 ? `. ${errorCount} archivo(s) con errores.` : ''}</p>`;
            setTimeout(() => {
                importStatus.style.display = 'none';
            }, 5000);
        } else {
            importStatus.style.display = 'block';
            importStatus.innerHTML = `<p style="color: var(--danger-color);">❌ No se pudieron importar sesiones. Verifica que los archivos sean TCX, GPX o CSV (Activities.csv) válidos de Garmin Connect.</p>`;
            setTimeout(() => {
                importStatus.style.display = 'none';
            }, 5000);
        }

        // Limpiar el input
        fileInput.value = '';
    });
}

// Parsear archivo TCX o GPX de Garmin
function parseGarminFile(fileContent, fileName) {
    const sessions = [];
    
    try {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(fileContent, 'text/xml');
        
        // Verificar errores de parsing
        const parserError = xmlDoc.querySelector('parsererror');
        if (parserError) {
            throw new Error('Error al parsear el archivo XML');
        }

        // Determinar el tipo de archivo
        if (xmlDoc.documentElement.tagName === 'TrainingCenterDatabase' || xmlDoc.querySelector('TrainingCenterDatabase')) {
            // Es un archivo TCX
            return parseTCX(xmlDoc);
        } else if (xmlDoc.documentElement.tagName === 'gpx' || xmlDoc.querySelector('gpx')) {
            // Es un archivo GPX
            return parseGPX(xmlDoc);
        } else {
            throw new Error('Formato de archivo no reconocido');
        }
    } catch (error) {
        console.error('Error parseando archivo Garmin:', error);
        return [];
    }
}

// Parsear CSV de Garmin Connect (Activities.csv)
function parseGarminCSV(fileContent) {
    const sessions = [];
    const lines = fileContent.split(/\r?\n/).filter(line => line.trim());
    if (lines.length < 2) return sessions;

    // Parsear una línea CSV respetando campos entre comillas
    function parseCSVLine(line) {
        const result = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const c = line[i];
            if (c === '"') {
                inQuotes = !inQuotes;
            } else if ((c === ',' && !inQuotes) || (c === '\n' && !inQuotes)) {
                result.push(current.trim());
                current = '';
            } else {
                current += c;
            }
        }
        result.push(current.trim());
        return result;
    }

    const header = parseCSVLine(lines[0]).map(h => (h || '').replace(/^\uFEFF/, '').trim());
    const colIndex = (name) => {
        const n = (name || '').toLowerCase();
        const i = header.findIndex(h => h && h.toLowerCase() === n);
        return i >= 0 ? i : -1;
    };
    const idxFecha = colIndex('Fecha');
    const idxDistancia = colIndex('Distancia');
    const idxTiempo = colIndex('Tiempo');
    const idxTipo = colIndex('Tipo de actividad');
    const idxAscenso = colIndex('Ascenso total');
    const idxDescenso = colIndex('Descenso total');
    const idxTitulo = colIndex('Título');

    if (idxFecha < 0 || idxDistancia < 0 || idxTiempo < 0) {
        console.warn('CSV no tiene columnas Fecha, Distancia o Tiempo');
        return sessions;
    }

    for (let i = 1; i < lines.length; i++) {
        const cols = parseCSVLine(lines[i]);
        if (cols.length <= Math.max(idxFecha, idxDistancia, idxTiempo)) continue;

        const fechaStr = (cols[idxFecha] || '').trim();
        const distanciaStr = (cols[idxDistancia] || '').replace(',', '.').trim();
        const tiempoStr = (cols[idxTiempo] || '').trim();

        if (!fechaStr || !distanciaStr || !tiempoStr) continue;

        const distance = parseFloat(distanciaStr);
        if (isNaN(distance) || distance <= 0) continue;

        // Fecha: "2026-02-04 17:41:14" -> date YYYY-MM-DD
        const date = fechaStr.split(' ')[0];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

        // Tiempo: "00:38:24" o "00:02:38.4" -> hh:mm:ss (sin decimales)
        const timeParts = tiempoStr.replace(',', '.').split(':');
        if (timeParts.length < 3) continue;
        const hours = parseInt(timeParts[0], 10) || 0;
        const minutes = parseInt(timeParts[1], 10) || 0;
        const secParts = (timeParts[2] || '0').split('.');
        const seconds = Math.floor(parseFloat(secParts[0]) || 0);
        const timeString = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        const timeInMinutes = hours * 60 + minutes + seconds / 60;

        // Desnivel: número o "--"
        const parseElev = (val) => {
            if (val === undefined || val === null) return 0;
            const v = String(val).trim().replace(',', '.');
            if (v === '' || v === '--') return 0;
            const n = parseInt(v, 10);
            return isNaN(n) ? 0 : Math.max(0, n);
        };
        const elevationGain = parseElev(cols[idxAscenso]);
        const elevationLoss = parseElev(cols[idxDescenso]);

        // Tipo: mapear a nuestros tipos
        const tipoStr = (cols[idxTipo] || '').toLowerCase();
        let type = 'entrenamiento';
        if (tipoStr.includes('series') || tipoStr.includes('interval')) type = 'series';
        else if (tipoStr.includes('ritmo') || tipoStr.includes('tempo') || tipoStr.includes('carrera')) type = 'carrera';
        // "Entrenamiento en cinta" etc. -> entrenamiento por defecto

        const title = idxTitulo >= 0 ? (cols[idxTitulo] || '').trim() : '';
        const notes = title ? `Importado desde Garmin Connect: ${title}` : 'Importado desde Garmin Connect (CSV)';

        sessions.push({
            date,
            distance: parseFloat(distance.toFixed(2)),
            time: timeString,
            timeInMinutes,
            type,
            localizacion: title,
            notes,
            elevationGain,
            elevationLoss,
            equipo: ''
        });
    }

    return sessions;
}

// Parsear archivo TCX
function parseTCX(xmlDoc) {
    const sessions = [];
    const activities = xmlDoc.querySelectorAll('Activity');
    
    activities.forEach(activity => {
        try {
            // Fecha de la actividad
            const idElement = activity.querySelector('Id');
            if (!idElement) return;
            
            const dateStr = idElement.textContent;
            const date = new Date(dateStr);
            const dateFormatted = date.toISOString().split('T')[0];

            // Distancia total (en metros, convertir a km)
            const distanceElements = activity.querySelectorAll('DistanceMeters');
            let totalDistance = 0;
            distanceElements.forEach(el => {
                totalDistance += parseFloat(el.textContent) || 0;
            });
            totalDistance = totalDistance / 1000; // Convertir a km

            // Tiempo total (en segundos)
            const totalTimeSeconds = activity.querySelector('TotalTimeSeconds');
            if (!totalTimeSeconds) return;
            
            const seconds = parseFloat(totalTimeSeconds.textContent) || 0;
            const hours = Math.floor(seconds / 3600);
            const minutes = Math.floor((seconds % 3600) / 60);
            const secs = Math.floor(seconds % 60);
            const timeString = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

            // Desnivel (en metros)
            const elevationGain = activity.querySelector('ElevationGain') || 
                                 activity.querySelector('MaximumElevation');
            const elevationLoss = activity.querySelector('ElevationLoss') || 
                                activity.querySelector('MinimumElevation');
            
            let gain = 0;
            let loss = 0;
            
            // Calcular desnivel desde los puntos de track
            const trackPoints = activity.querySelectorAll('Trackpoint');
            if (trackPoints.length > 0) {
                let prevElevation = null;
                trackPoints.forEach(point => {
                    const elevationEl = point.querySelector('AltitudeMeters');
                    if (elevationEl) {
                        const elevation = parseFloat(elevationEl.textContent);
                        if (prevElevation !== null) {
                            const diff = elevation - prevElevation;
                            if (diff > 0) gain += diff;
                            else loss += Math.abs(diff);
                        }
                        prevElevation = elevation;
                    }
                });
            } else {
                // Usar valores directos si existen
                if (elevationGain) gain = parseFloat(elevationGain.textContent) || 0;
                if (elevationLoss) loss = parseFloat(elevationLoss.textContent) || 0;
            }

            // Tipo de actividad (intentar detectar desde el nombre o usar "entrenamiento" por defecto)
            const activityType = activity.getAttribute('Sport') || 'Running';
            let type = 'entrenamiento'; // Por defecto
            
            // Intentar detectar el tipo desde el nombre de la actividad
            const nameEl = activity.querySelector('Name');
            if (nameEl) {
                const name = nameEl.textContent.toLowerCase();
                if (name.includes('series') || name.includes('interval')) type = 'series';
                else if (name.includes('ritmo') || name.includes('tempo') || name.includes('carrera')) type = 'carrera';
            }

            if (totalDistance > 0 && seconds > 0) {
                const nameText = nameEl ? nameEl.textContent.trim() : '';
                sessions.push({
                    date: dateFormatted,
                    distance: parseFloat(totalDistance.toFixed(2)),
                    time: timeString,
                    timeInMinutes: seconds / 60,
                    type: type,
                    localizacion: nameText,
                    notes: `Importado desde Garmin Connect`,
                    elevationGain: Math.round(gain),
                    elevationLoss: Math.round(loss),
                    equipo: ''
                });
            }
        } catch (error) {
            console.error('Error procesando actividad TCX:', error);
        }
    });

    return sessions;
}

// Parsear archivo GPX
function parseGPX(xmlDoc) {
    const sessions = [];
    const tracks = xmlDoc.querySelectorAll('trk');
    
    tracks.forEach(track => {
        try {
            // Fecha (buscar en metadata o en el primer punto)
            let date = new Date();
            const metadata = xmlDoc.querySelector('metadata time');
            const firstTime = track.querySelector('time');
            
            if (metadata) {
                date = new Date(metadata.textContent);
            } else if (firstTime) {
                date = new Date(firstTime.textContent);
            }
            
            const dateFormatted = date.toISOString().split('T')[0];

            // Calcular distancia y tiempo desde los puntos de track
            const trackSegments = track.querySelectorAll('trkseg');
            let totalDistance = 0;
            let startTime = null;
            let endTime = null;
            let elevations = [];

            trackSegments.forEach(segment => {
                const points = segment.querySelectorAll('trkpt');
                let prevPoint = null;

                points.forEach((point, index) => {
                    const lat = parseFloat(point.getAttribute('lat'));
                    const lon = parseFloat(point.getAttribute('lon'));
                    const timeEl = point.querySelector('time');
                    const elevationEl = point.querySelector('ele');

                    if (timeEl) {
                        const pointTime = new Date(timeEl.textContent);
                        if (!startTime) startTime = pointTime;
                        endTime = pointTime;
                    }

                    if (elevationEl) {
                        elevations.push(parseFloat(elevationEl.textContent));
                    }

                    // Calcular distancia usando fórmula de Haversine
                    if (prevPoint) {
                        const prevLat = parseFloat(prevPoint.getAttribute('lat'));
                        const prevLon = parseFloat(prevPoint.getAttribute('lon'));
                        totalDistance += haversineDistance(prevLat, prevLon, lat, lon);
                    }
                    prevPoint = point;
                });
            });

            totalDistance = totalDistance / 1000; // Convertir a km

            // Calcular tiempo total
            let seconds = 0;
            if (startTime && endTime) {
                seconds = (endTime - startTime) / 1000;
            }

            // Calcular desnivel
            let gain = 0;
            let loss = 0;
            for (let i = 1; i < elevations.length; i++) {
                const diff = elevations[i] - elevations[i - 1];
                if (diff > 0) gain += diff;
                else loss += Math.abs(diff);
            }

            // Tipo de actividad
            const typeEl = track.querySelector('type');
            let type = 'entrenamiento';
            if (typeEl) {
                const typeText = typeEl.textContent.toLowerCase();
                if (typeText.includes('series') || typeText.includes('interval')) type = 'series';
                else if (typeText.includes('ritmo') || typeText.includes('tempo') || typeText.includes('carrera')) type = 'carrera';
            }

            const hours = Math.floor(seconds / 3600);
            const minutes = Math.floor((seconds % 3600) / 60);
            const secs = Math.floor(seconds % 60);
            const timeString = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

            if (totalDistance > 0 && seconds > 0) {
                const nameEl = track.querySelector('name');
                const nameText = nameEl ? nameEl.textContent.trim() : '';
                sessions.push({
                    date: dateFormatted,
                    distance: parseFloat(totalDistance.toFixed(2)),
                    time: timeString,
                    timeInMinutes: seconds / 60,
                    type: type,
                    localizacion: nameText,
                    notes: `Importado desde Garmin Connect (GPX)`,
                    elevationGain: Math.round(gain),
                    elevationLoss: Math.round(loss),
                    equipo: ''
                });
            }
        } catch (error) {
            console.error('Error procesando track GPX:', error);
        }
    });

    return sessions;
}

// Calcular distancia entre dos puntos usando fórmula de Haversine
function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radio de la Tierra en km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

// Obtener localización de una sesión (localizacion > Localidad > fallback desde notes)
function getSessionLocation(session) {
    const loc = (session.localizacion != null && String(session.localizacion).trim() !== '') ? String(session.localizacion).trim() : '';
    if (loc) return loc;

    const localidad = (session && session.Localidad != null && String(session.Localidad).trim() !== '')
        ? String(session.Localidad).trim()
        : '';
    if (localidad) return localidad;

    if (!session.notes || !session.notes.trim()) return '';
    const notes = session.notes.trim();
    if (notes.includes(':')) {
        const afterColon = notes.split(':')[1].trim();
        return afterColon ? afterColon.split(/\s+/)[0] : '';
    }
    return notes.split(/\s+/)[0] || '';
}

// Renderizar sesiones (modo detallado o compacto)
function renderSessions() {
    const container = document.getElementById('sessionsList');

    const sortedSessions = [...sessions].sort((a, b) => new Date(b.date) - new Date(a.date));
    const normalizeType = (t) => (t === 'rodaje' || t === 'tirada-larga') ? 'entrenamiento' : (t === 'ritmo-carrera' ? 'carrera' : t);
    const filteredSessions = historyTypeFilter
        ? sortedSessions.filter(s => normalizeType(s.type) === historyTypeFilter)
        : sortedSessions;
    const isCompact = historyViewMode === 'compact';
    const typeLabels = {
        entrenamiento: 'Entrenamiento',
        series: 'Series',
        carrera: 'Carrera',
        rodaje: 'Entrenamiento',
        'tirada-larga': 'Entrenamiento',
        'ritmo-carrera': 'Carrera'
    };

    if (filteredSessions.length === 0) {
        container.innerHTML = sessions.length === 0
            ? '<p class="empty-state">No hay sesiones registradas aún. ¡Agrega tu primera sesión!</p>'
            : '<p class="empty-state">No hay sesiones de este tipo.</p>';
        return;
    }

    container.innerHTML = filteredSessions.map(session => {
        const formattedDate = formatDate(session.date);
        const location = getSessionLocation(session);
        const timeDisplay = typeof session.time === 'string' ? session.time : minutesToTime(session.time);
        const elevationGain = Math.round(Number(session.elevationGain) || 0);
        const elevationLoss = Math.round(Number(session.elevationLoss) || 0);
        const normalizedSessionType = normalizeType(session.type);
        const sessionTypeClass = ` session-type-${normalizedSessionType}`;
        const isSeries = normalizedSessionType === 'series';
        const compactObservation = isSeries
            ? String(session.notes || '').trim()
            : '';

        if (isCompact) {
            return `
                <div class="session-item session-item-compact">
                    <div class="session-compact-row">
                        <span class="session-compact-date">${formattedDate}</span>
                        <span class="session-compact-km">${session.distance} km</span>
                    </div>
                    <div class="session-compact-info">
                        <div class="session-compact-info-left">
                            <span class="session-compact-type${sessionTypeClass}">${escapeHtml(typeLabels[session.type] || session.type)}</span>
                            ${compactObservation ? `<span class="session-compact-observation">${escapeHtml(compactObservation)}</span>` : ''}
                        </div>
                        <div class="session-compact-info-right">
                            <span class="session-compact-time">${timeDisplay}</span>
                            <span class="session-compact-elevation">+${elevationGain} m / -${elevationLoss} m</span>
                        </div>
                    </div>
                </div>
            `;
        }

        const timeInMinutes = session.timeInMinutes || (typeof session.time === 'string' ? timeToMinutes(session.time) : session.time);
        const paceMinPerKm = session.distance > 0 ? timeInMinutes / session.distance : 0;
        const paceMin = Math.floor(paceMinPerKm);
        const paceSec = Math.round((paceMinPerKm - paceMin) * 60);
        const pace = `${paceMin}:${String(paceSec).padStart(2, '0')}`;
        const distanceKm = Number(session.distance) || 0;
        const elevationPerKm = distanceKm > 0 && elevationGain > 0
            ? Math.round(elevationGain / distanceKm)
            : 0;
        return `
            <div class="session-item">
                <div class="session-header">
                    <div class="session-header-left">
                        <span class="session-date">${formattedDate}</span>
                        ${location ? `<span class="session-location">📍 ${escapeHtml(location)}</span>` : ''}
                    </div>
                    <div class="session-type-wrap">
                        <span class="session-type${sessionTypeClass}">${typeLabels[session.type] || session.type}</span>
                        ${compactObservation ? `<span class="session-detail-observation">${escapeHtml(compactObservation)}</span>` : ''}
                    </div>
                </div>
                <div class="session-details">
                    <div class="session-detail">
                        <span class="session-detail-label">Distancia</span>
                        <span class="session-detail-value">${session.distance} km</span>
                    </div>
                    <div class="session-detail">
                        <span class="session-detail-label">Tiempo</span>
                        <span class="session-detail-value">${timeDisplay}</span>
                    </div>
                    <div class="session-detail">
                        <span class="session-detail-label">Ritmo</span>
                        <span class="session-detail-value">${pace} min/km</span>
                    </div>
                    ${session.elevationGain > 0 || session.elevationLoss > 0 ? `
                    <div class="session-detail">
                        <span class="session-detail-label">Desnivel</span>
                        <span class="session-detail-value">
                            ${session.elevationGain > 0 ? `+${session.elevationGain}m` : ''}
                            ${session.elevationGain > 0 && session.elevationLoss > 0 ? ' / ' : ''}
                            ${session.elevationLoss > 0 ? `-${session.elevationLoss}m` : ''}
                        </span>
                    </div>
                    ` : ''}
                    ${elevationPerKm > 0 ? `
                    <div class="session-detail">
                        <span class="session-detail-label">Desnivel/km</span>
                        <span class="session-detail-value">${elevationPerKm} m/km</span>
                    </div>
                    ` : ''}
                    ${(session.equipo || '').trim() ? `
                    <div class="session-detail session-detail-equipo">
                        <span class="session-detail-label">Equipo</span>
                        <span class="session-detail-value">${escapeHtml((session.equipo || '').trim())}</span>
                    </div>
                    ` : ''}
                </div>
                ${session.notes && !isSeries ? `
                <div class="session-notes-row">
                    <span class="session-notes">${escapeHtml(session.notes)}</span>
                </div>` : ''}
                <div class="session-actions">
                    <button class="edit-btn" onclick="editSession(${session.id})">Editar</button>
                    <button class="delete-btn" onclick="deleteSession(${session.id})">Eliminar</button>
                </div>
            </div>
        `;
    }).join('');
}

// Series: no entran en el ritmo medio ni en la gráfica de evolución del ritmo
function isSessionTypeSeries(s) {
    if (!s) return false;
    const t = String(s.type || '').toLowerCase();
    return t === 'series' || t === 'serie';
}

// Filtrar sesiones por período
function filterSessionsByPeriod(period) {
    if (period === 'all') {
        return sessions;
    }
    
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let startDate;
    
    switch (period) {
        case 'week':
            startDate = new Date(today);
            startDate.setDate(today.getDate() - 7);
            break;
        case 'month':
            startDate = new Date(today);
            startDate.setMonth(today.getMonth() - 1);
            break;
        case 'year':
            startDate = new Date(today);
            startDate.setFullYear(today.getFullYear() - 1);
            break;
        default:
            return sessions;
    }
    
    return sessions.filter(session => {
        const sessionDate = new Date(session.date + 'T00:00:00');
        return sessionDate >= startDate && sessionDate <= today;
    });
}

// Configurar filtros de estadísticas
function setupStatsFilters() {
    const filterButtons = document.querySelectorAll('.stats-filter-btn');
    
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remover clase active de todos los botones
            filterButtons.forEach(b => b.classList.remove('active'));
            // Añadir clase active al botón clickeado
            btn.classList.add('active');
            // Actualizar período actual
            currentStatsPeriod = btn.getAttribute('data-period');
            // Solo cambian los 4 globos; las gráficas no dependen del período
            updateStatsSummary();
        });
    });
}

// Los 4 globos (sesiones, km, horas, ritmo) según el período seleccionado
function updateStatsSummary() {
    const filteredSessions = filterSessionsByPeriod(currentStatsPeriod);
    
    const totalSessions = filteredSessions.length;
    const totalDistance = filteredSessions.reduce((sum, s) => sum + s.distance, 0);
    
    // Calcular tiempo total en minutos (compatibilidad con datos antiguos)
    const totalTimeInMinutes = filteredSessions.reduce((sum, s) => {
        if (s.timeInMinutes) return sum + s.timeInMinutes;
        if (typeof s.time === 'string') return sum + timeToMinutes(s.time);
        return sum + s.time;
    }, 0);

    const paceSessions = filteredSessions.filter(s => !isSessionTypeSeries(s));
    const paceDistance = paceSessions.reduce((sum, s) => sum + (s.distance || 0), 0);
    const paceTimeInMinutes = paceSessions.reduce((sum, s) => {
        if (s.timeInMinutes) return sum + s.timeInMinutes;
        if (typeof s.time === 'string') return sum + timeToMinutes(s.time);
        return sum + (s.time || 0);
    }, 0);
    
    const avgPace = (() => {
        if (paceDistance <= 0) return '--';
        const paceMinPerKm = paceTimeInMinutes / paceDistance;
        const totalSeconds = Math.round(paceMinPerKm * 60);
        const mm = Math.floor(totalSeconds / 60);
        const ss = totalSeconds % 60;
        return `${mm}:${String(ss).padStart(2, '0')}`;
    })();
    const totalHours = Math.round(totalTimeInMinutes / 60);

    document.getElementById('totalSessions').textContent = totalSessions;
    document.getElementById('totalDistance').textContent = String(Math.round(totalDistance));
    document.getElementById('totalTime').textContent = String(totalHours);
    document.getElementById('avgPace').textContent = avgPace;
}

// Actualizar estadísticas y gráficas (cuando cambian las sesiones)
function updateStats() {
    updateStatsSummary();

    // Selector de año (Distancia total por mes) es independiente del período
    refreshTotalDistanceYearOptions();
    refreshTotalElevationYearOptions();
    refreshTypeYearOptions();
    refreshLocationsYearOptions();
    refreshPaceYearOptions();

    // Actualizar gráficas
    updateCharts();
    // Si planificación está abierta, refrescar el marcado de entrenado
    const planningSection = document.getElementById('planningSection');
    if (planningSection && planningSection.style.display !== 'none') renderPlanning();
}

function normalizePlanningSessionType(type) {
    const t = String(type || '').toLowerCase().trim();
    if (t === 'series' || t === 'serie') return 'series';
    if (t === 'carrera') return 'carrera';
    return 'entrenamiento';
}

function normalizeWorkoutType(type) {
    const t = String(type || '').toLowerCase().trim();
    if (t === 'series' || t === 'serie') return 'series';
    if (t === 'tirada-larga' || t === 'tirada larga' || t === 'tirada') return 'tirada-larga';
    return 'rodaje-suave';
}

function planningTypeLabel(type) {
    if (type === 'rodaje-suave') return 'Rodaje suave';
    if (type === 'tirada-larga') return 'Tirada larga';
    if (type === 'series') return 'Series';
    if (type === 'entrenamiento') return 'Entrenamiento';
    if (type === 'carrera') return 'Carrera';
    return String(type || '');
}

function isWorkoutPlan(plan) {
    return plan && plan.dayFormat === 'workout';
}

function clampPlanningDays(value, fallback = 3) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(1, Math.min(7, Math.round(n)));
}

function planningWeekDayCount(plan, schedule, weekIndex) {
    if (isWorkoutPlan(plan)) {
        const row = schedule?.[weekIndex];
        if (Array.isArray(row) && row.length) return clampPlanningDays(row.length);
    }
    return clampPlanningDays(plan?.daysPerWeek, 3);
}

const PLANNING_RACE_KEY = 'RACE';
function planningKey(weekIndex, dayIndex) {
    return `W${weekIndex}D${dayIndex}`;
}

function normalizePlanningCell(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const plannedKm = raw.plannedKm === null || raw.plannedKm === undefined ? null : Number(raw.plannedKm);
    const type = normalizePlanningSessionType(raw.type);
    if (plannedKm !== null && (!Number.isFinite(plannedKm) || plannedKm < 0)) return null;
    return { plannedKm, type };
}

function normalizeWorkoutCell(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const type = normalizeWorkoutType(source.type);
    if (type === 'series') {
        const note = typeof source.note === 'string' ? source.note.trim() : '';
        return { type, plannedKm: 0, note };
    }
    const plannedKm = source.plannedKm === null || source.plannedKm === undefined || source.plannedKm === ''
        ? 0
        : Number(source.plannedKm);
    if (!Number.isFinite(plannedKm) || plannedKm < 0) return null;
    let plannedElevation = source.plannedElevation === null || source.plannedElevation === undefined || source.plannedElevation === ''
        ? 0
        : Number(source.plannedElevation);
    if (!Number.isFinite(plannedElevation) || plannedElevation < 0) plannedElevation = 0;
    return { type, plannedKm, plannedElevation };
}

function normalizePlanningSchedule(rawSchedule, weeks, daysPerWeek, dayFormat) {
    if (!Array.isArray(rawSchedule)) return null;
    if (!Number.isFinite(weeks) || weeks < 1 || weeks > 52) return null;
    if (!Number.isFinite(daysPerWeek) || daysPerWeek < 1 || daysPerWeek > 7) return null;
    const workout = dayFormat === 'workout';

    const schedule = [];
    for (let w = 0; w < weeks; w++) {
        const row = rawSchedule[w];
        if (!Array.isArray(row)) return null;
        const dayCount = workout ? clampPlanningDays(row.length || daysPerWeek || 3) : daysPerWeek;
        const outRow = [];
        for (let d = 0; d < dayCount; d++) {
            const cell = workout ? normalizeWorkoutCell(row[d] || {}) : normalizePlanningCell(row[d] || {});
            if (!cell) return null;
            outRow.push(cell);
        }
        schedule.push(outRow);
    }
    return schedule;
}

function normalizePlanningPlan(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = Number(raw.id);
    const raceName = typeof raw.raceName === 'string' ? raw.raceName.trim() : '';
    const weeks = Number(raw.weeks);
    const daysPerWeek = Number(raw.daysPerWeek ?? (Array.isArray(raw.dayTemplates) ? raw.dayTemplates.length : (raw.schedule?.[0]?.length)));
    const startDate = typeof raw.startDate === 'string' ? raw.startDate : '';
    const raceDate = typeof raw.raceDate === 'string' ? raw.raceDate : '';
    const raceDistanceKm = (raw.raceDistanceKm === null || raw.raceDistanceKm === undefined || raw.raceDistanceKm === '')
        ? null
        : Number(raw.raceDistanceKm);
    const dayFormat = raw.dayFormat === 'workout' ? 'workout' : null;
    if (!Number.isFinite(id) || id <= 0) return null;
    if (!raceName) return null;
    if (!Number.isFinite(weeks) || weeks < 1 || weeks > 52) return null;
    if (!Number.isFinite(daysPerWeek) || daysPerWeek < 1 || daysPerWeek > 7) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raceDate)) return null;
    if (raceDistanceKm !== null && (!Number.isFinite(raceDistanceKm) || raceDistanceKm < 0)) return null;

    // schedule (nuevo formato). Migrar desde dayTemplates o desde legacy.
    let schedule = null;
    if (Array.isArray(raw.schedule)) {
        schedule = normalizePlanningSchedule(raw.schedule, weeks, daysPerWeek, dayFormat);
    }
    if (!schedule && dayFormat === 'workout') return null;
    if (!schedule && Array.isArray(raw.dayTemplates)) {
        // Migración de formato anterior "template": repetir en todas las semanas
        const templates = raw.dayTemplates
            .map((t, idx) => {
                const plannedKm = t?.plannedKm === null || t?.plannedKm === undefined ? 0 : Number(t.plannedKm);
                const type = normalizePlanningSessionType(t?.type);
                if (!Number.isFinite(plannedKm) || plannedKm < 0) return null;
                return { plannedKm, type };
            })
            .filter(Boolean);
        if (templates.length !== daysPerWeek) return null;
        schedule = Array.from({ length: weeks }, () => templates.map(c => ({ ...c })));
    }
    if (!schedule) {
        // legacy: daysPerWeek + sessionType
        const sessionType = normalizePlanningSessionType(raw.sessionType);
        const baseRow = Array.from({ length: daysPerWeek }, () => ({ plannedKm: 0, type: sessionType }));
        schedule = Array.from({ length: weeks }, () => baseRow.map(c => ({ ...c })));
    }

    // assignments: { key -> sessionId }
    const assignmentsRaw = raw.assignments && typeof raw.assignments === 'object' ? raw.assignments : {};
    const assignments = {};
    Object.keys(assignmentsRaw).forEach(k => {
        const v = Number(assignmentsRaw[k]);
        if (Number.isFinite(v) && v > 0) assignments[k] = v;
    });

    const storedDays = dayFormat === 'workout' && Array.isArray(schedule) && schedule.length
        ? Math.max(...schedule.map(row => row.length))
        : daysPerWeek;
    const plan = {
        id,
        raceName,
        weeks,
        daysPerWeek: storedDays,
        startDate,
        raceDate,
        raceDistanceKm: raceDistanceKm === null ? null : Number(raceDistanceKm.toFixed(1)),
        schedule,
        assignments
    };
    if (dayFormat) plan.dayFormat = 'workout';
    return plan;
}

function hardcodedHalfMarathon12w3dSchedule() {
    // Plan 12 semanas × 3 días (tabla de referencia del usuario). Semana 12: taper + 21.1 km.
    const day1 = [5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.0, 8.0, 8.0, 8.0, 6.5];
    const day2 = [5.0, 5.5, 6.0, 6.5, 7.0, 7.5, 8.0, 8.0, 8.0, 8.0, 8.0, 3.0];
    const day3 = [7.0, 8.0, 9.0, 10.0, 11.0, 12.0, 13.0, 14.0, 15.0, 16.0, 17.0, 21.1];
    return Array.from({ length: 12 }, (_, i) => ([
        { plannedKm: day1[i], type: 'entrenamiento' },
        { plannedKm: day2[i], type: 'series' },
        { plannedKm: day3[i], type: i === 11 ? 'carrera' : 'entrenamiento' }
    ]));
}

function hardcodedHalfMarathon14w3dSchedule() {
    // Plan 14 semanas × 3 días (editable después).
    const day1 = [7.3, 6.0, 6.0, 6.5, 8.0, 8.0, 6.0, 7.5, 7.5, 8.0, 8.0, 8.0, 8.0, 6.5];
    const day2 = [7.2, 6.0, 6.0, 6.5, 6.0, 6.0, 3.0, 7.5, 7.5, 8.0, 8.0, 8.0, 8.0, 3.0];
    const day3 = [6.0, 7.0, 8.0, 9.0, 10.0, 11.0, 11.8, 12.0, 13.0, 14.0, 15.0, 16.0, 17.0, 21.1];
    return Array.from({ length: 14 }, (_, i) => ([
        { plannedKm: day1[i], type: 'entrenamiento' },
        { plannedKm: day2[i], type: 'series' },
        { plannedKm: day3[i], type: 'entrenamiento' }
    ]));
}

function generateBaseSchedule(weeks, daysPerWeek, raceDistanceKm, dayFormat) {
    const W = Math.max(1, Math.min(52, Number(weeks) || 1));
    const D = Math.max(1, Math.min(7, Number(daysPerWeek) || 1));
    const dist = (raceDistanceKm === null || raceDistanceKm === undefined || raceDistanceKm === '')
        ? null
        : Number(raceDistanceKm);
    const asWorkoutSchedule = (rows) => rows.map(row => row.map((cell, index) => {
        const isLong = index === row.length - 1;
        const isSeries = !isLong && cell.type === 'series';
        if (isSeries) return { type: 'series', plannedKm: 0, note: '' };
        return {
            type: isLong ? 'tirada-larga' : 'rodaje-suave',
            plannedKm: Number(cell.plannedKm) || 0,
            plannedElevation: 0
        };
    }));

    // Plan 12 semanas × 3 días (tabla de referencia del usuario)
    if (W === 12 && D === 3 && (dist === null || Math.abs(dist - 21.1) < 0.3)) {
        const base = hardcodedHalfMarathon12w3dSchedule();
        return dayFormat === 'workout' ? asWorkoutSchedule(base) : base;
    }
    // Plan 14 semanas × 3 días
    if (W === 14 && D === 3 && (dist === null || Math.abs(dist - 21.1) < 0.3)) {
        const base = hardcodedHalfMarathon14w3dSchedule();
        return dayFormat === 'workout' ? asWorkoutSchedule(base) : base;
    }

    // Genérico: progresión suave, último día más largo. Mínimos razonables para no proponer 3–4 km.
    const MIN_KM_SHORT = 5;   // mínimo por día corto (evita 3.7 km en semana 1)
    const MIN_KM_LONG = 6;    // mínimo tirada larga
    const baseWeekly = Math.max(20, computeBaselineWeeklyKm()); // base mínima 20 km/sem para semana 1
    const schedule = [];
    for (let w = 0; w < W; w++) {
        const factor = Math.min(1.55, 1 + 0.05 * w);
        const weeklyKm = baseWeekly * factor;
        const row = [];
        for (let d = 0; d < D; d++) {
            const isLong = d === D - 1;
            let km = isLong ? weeklyKm * 0.38 : (weeklyKm * 0.62) / Math.max(1, D - 1);
            km = isLong ? Math.max(MIN_KM_LONG, km) : Math.max(MIN_KM_SHORT, km);
            row.push({
                plannedKm: Number(km.toFixed(1)),
                type: (d === 1 && D >= 3) ? 'series' : 'entrenamiento'
            });
        }
        schedule.push(row);
    }
    // Si hay distancia de carrera, aproximar el último día de la última semana
    if (dist && schedule.length) {
        schedule[W - 1][D - 1].plannedKm = Number(dist.toFixed(1));
        schedule[W - 1][D - 1].type = 'carrera';
    }
    return dayFormat === 'workout' ? asWorkoutSchedule(schedule) : schedule;
}

function loadPlanningPlans() {
    const saved = localStorage.getItem(PLANNING_PLANS_STORAGE_KEY);
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) {
                planningPlans = parsed.map(normalizePlanningPlan).filter(Boolean);
            }
        } catch (_) {
            planningPlans = [];
        }
    }
    const selected = localStorage.getItem(PLANNING_SELECTED_PLAN_STORAGE_KEY);
    selectedPlanningPlanId = selected ? Number(selected) : null;
    if (!selectedPlanningPlanId || !planningPlans.some(p => p.id === selectedPlanningPlanId)) {
        selectedPlanningPlanId = planningPlans.length ? planningPlans[planningPlans.length - 1].id : null;
    }
}

function savePlanningPlans() {
    localStorage.setItem(PLANNING_PLANS_STORAGE_KEY, JSON.stringify(planningPlans));
    if (selectedPlanningPlanId) {
        localStorage.setItem(PLANNING_SELECTED_PLAN_STORAGE_KEY, String(selectedPlanningPlanId));
    } else {
        localStorage.removeItem(PLANNING_SELECTED_PLAN_STORAGE_KEY);
    }
}

function getSelectedPlanningPlan() {
    if (!selectedPlanningPlanId) return null;
    return planningPlans.find(p => p.id === selectedPlanningPlanId) || null;
}

function setupPlanningSection() {
    const select = document.getElementById('planningPlanSelect');
    const newBtn = document.getElementById('planningNewBtn');
    const editBtn = document.getElementById('planningEditBtn');
    const delBtn = document.getElementById('planningDeleteBtn');
    const formCard = document.getElementById('planningFormCard');
    const cancelBtn = document.getElementById('planningCancelBtn');
    const form = document.getElementById('planningForm');
    const scheduleGrid = document.getElementById('planningScheduleGrid');
    const generateBtn = document.getElementById('planningGenerateBtn');
    const formTitle = document.getElementById('planningFormTitle');
    const submitBtn = document.getElementById('planningSubmitBtn');

    if (!select || !newBtn || !editBtn || !delBtn || !formCard || !cancelBtn || !form || !scheduleGrid || !generateBtn || !formTitle || !submitBtn) return;

    const startInput = document.getElementById('planningStartDate');
    const raceInput = document.getElementById('planningRaceDate');
    const daysPerWeekInput = document.getElementById('planningDaysPerWeek');
    const weeksInput = document.getElementById('planningWeeks');
    const distanceInput = document.getElementById('planningRaceDistanceKm');

    // Defaults de fechas
    const today = new Date().toISOString().split('T')[0];
    if (startInput && !startInput.value) startInput.value = today;
    if (raceInput && !raceInput.value) {
        const d = new Date();
        d.setDate(d.getDate() + 56); // 8 semanas por defecto
        raceInput.value = d.toISOString().split('T')[0];
    }

    const daysField = document.getElementById('planningDaysPerWeekField');
    const setDaysFieldVisible = (visible) => {
        if (daysField) daysField.classList.toggle('is-visible', !!visible);
    };

    const readWeekCounts = (W) => {
        const inputs = Array.from(scheduleGrid.querySelectorAll('.planning-week-days'));
        return Array.from({ length: W }, (_, index) => {
            const input = inputs.find(el => Number(el.getAttribute('data-week')) === index + 1);
            return clampPlanningDays(input ? input.value : 3, 3);
        });
    };

    const readScheduleFromGrid = () => {
        const W = Math.max(1, Math.min(52, Number(weeksInput?.value) || 1));
        const workout = planningFormDayFormat === 'workout';
        const D = workout
            ? 3
            : Math.max(1, Math.min(7, Number(daysPerWeekInput?.value) || 1));
        const counts = workout ? readWeekCounts(W) : Array.from({ length: W }, () => D);
        const emptyCell = workout
            ? { type: 'rodaje-suave', plannedKm: 0, plannedElevation: 0 }
            : { plannedKm: 0, type: 'entrenamiento' };
        const schedule = counts.map(count => Array.from({ length: count }, () => ({ ...emptyCell })));
        const cells = Array.from(scheduleGrid.querySelectorAll('.planning-schedule-cell'));
        cells.forEach(cell => {
            const w = Number(cell.getAttribute('data-week'));
            const d = Number(cell.getAttribute('data-day'));
            if (!Number.isFinite(w) || !Number.isFinite(d)) return;
            if (w < 1 || w > W || d < 1 || d > counts[w - 1]) return;
            if (workout) {
                const type = normalizeWorkoutType(cell.querySelector('select')?.value);
                if (type === 'series') {
                    schedule[w - 1][d - 1] = {
                        type,
                        plannedKm: 0,
                        note: (cell.querySelector('.planning-cell-note')?.value || '').trim()
                    };
                    return;
                }
                const kmRaw = cell.querySelector('.planning-cell-km')?.value;
                const elevRaw = cell.querySelector('.planning-cell-elev')?.value;
                const plannedKm = (kmRaw === '' || kmRaw === null || kmRaw === undefined) ? 0 : Number(kmRaw);
                const plannedElevation = (elevRaw === '' || elevRaw === null || elevRaw === undefined) ? 0 : Number(elevRaw);
                schedule[w - 1][d - 1] = {
                    type,
                    plannedKm: Number.isFinite(plannedKm) ? plannedKm : 0,
                    plannedElevation: Number.isFinite(plannedElevation) && plannedElevation >= 0 ? plannedElevation : 0
                };
                return;
            }
            const kmRaw = cell.querySelector('input')?.value;
            const typeRaw = cell.querySelector('select')?.value;
            const plannedKm = (kmRaw === '' || kmRaw === null || kmRaw === undefined) ? 0 : Number(kmRaw);
            schedule[w - 1][d - 1] = {
                plannedKm: Number.isFinite(plannedKm) ? plannedKm : 0,
                type: normalizePlanningSessionType(typeRaw)
            };
        });
        return schedule;
    };

    const renderScheduleGrid = (W, D, schedule) => {
        const weeks = Math.max(1, Math.min(52, Number(W) || 1));
        const workout = planningFormDayFormat === 'workout';
        let safeSchedule;
        let days;
        if (workout) {
            const generated = generateBaseSchedule(weeks, 3, distanceInput?.value || null, 'workout');
            if (Array.isArray(schedule) && schedule.length === weeks) {
                safeSchedule = schedule.map((row, index) => {
                    const source = Array.isArray(row) ? row : [];
                    const count = source.length ? clampPlanningDays(source.length) : 3;
                    const fallback = generated[index] || [];
                    return Array.from({ length: count }, (_, day) => normalizeWorkoutCell(source[day] || fallback[day] || {}));
                });
            } else {
                safeSchedule = generated;
            }
            days = Math.max(...safeSchedule.map(row => row.length));
        } else {
            days = Math.max(1, Math.min(7, Number(D) || 1));
            safeSchedule = normalizePlanningSchedule(schedule, weeks, days, null)
                || generateBaseSchedule(weeks, days, distanceInput?.value || null, null);
        }

        const theadDays = Array.from({ length: days }, (_, i) => `<th>Día ${i + 1}</th>`).join('');
        const tbody = Array.from({ length: weeks }, (_, wi) => {
            const tds = Array.from({ length: days }, (_, di) => {
                if (workout && di >= safeSchedule[wi].length) return '<td></td>';
                const cell = safeSchedule[wi]?.[di] || { plannedKm: 0, type: 'entrenamiento' };
                if (workout) {
                    const type = normalizeWorkoutType(cell.type);
                    const km = cell.plannedKm ?? 0;
                    const elev = cell.plannedElevation ?? 0;
                    const note = cell.note || '';
                    return `
                    <td>
                        <div class="planning-schedule-cell${type === 'series' ? ' is-series' : ''}" data-week="${wi + 1}" data-day="${di + 1}">
                            <select class="planning-cell-type">
                                <option value="rodaje-suave" ${type === 'rodaje-suave' ? 'selected' : ''}>Rodaje suave</option>
                                <option value="series" ${type === 'series' ? 'selected' : ''}>Series</option>
                                <option value="tirada-larga" ${type === 'tirada-larga' ? 'selected' : ''}>Tirada larga</option>
                            </select>
                            <div class="planning-cell-metrics">
                                <label class="planning-cell-field">
                                    <input class="planning-cell-km" type="number" step="0.1" min="0" value="${escapeHtml(String(km))}" aria-label="Distancia en kilómetros">
                                    <span class="planning-cell-unit">km</span>
                                </label>
                                <label class="planning-cell-field">
                                    <input class="planning-cell-elev" type="number" step="50" min="0" value="${escapeHtml(String(elev))}" aria-label="Desnivel en metros">
                                    <span class="planning-cell-unit">m</span>
                                </label>
                            </div>
                            <input class="planning-cell-note" type="text" placeholder="Observación" value="${escapeHtml(note)}" aria-label="Observación de las series">
                        </div>
                    </td>
                `;
                }
                const km = (cell.plannedKm ?? 0);
                const type = normalizePlanningSessionType(cell.type);
                return `
                    <td>
                        <div class="planning-schedule-cell" data-week="${wi + 1}" data-day="${di + 1}">
                            <label class="planning-cell-field">
                                <input type="number" step="0.1" min="0" value="${escapeHtml(String(km))}" aria-label="Distancia en kilómetros">
                                <span class="planning-cell-unit">km</span>
                            </label>
                            <select>
                                <option value="entrenamiento" ${type === 'entrenamiento' ? 'selected' : ''}>Entrenamiento</option>
                                <option value="series" ${type === 'series' ? 'selected' : ''}>Series</option>
                                <option value="carrera" ${type === 'carrera' ? 'selected' : ''}>Carrera</option>
                            </select>
                        </div>
                    </td>
                `;
            }).join('');
            const weekLabel = workout
                ? `<div>Semana ${wi + 1}</div><label class="planning-week-count">Nº entrenamientos<input class="planning-week-days" type="number" min="1" max="7" value="${safeSchedule[wi].length}" data-week="${wi + 1}" aria-label="Número de entrenamientos de la semana ${wi + 1}"></label>`
                : `Semana ${wi + 1}`;
            return `<tr><td class="planning-schedule-weekcell">${weekLabel}</td>${tds}</tr>`;
        }).join('');

        scheduleGrid.innerHTML = `
            <div class="planning-schedule-grid">
                <table class="planning-schedule-table">
                    <thead>
                        <tr>
                            <th>Semana</th>
                            ${theadDays}
                        </tr>
                    </thead>
                    <tbody>
                        ${tbody}
                    </tbody>
                </table>
            </div>
        `;
    };

    const currentDims = () => {
        const W = Math.max(1, Math.min(52, Number(weeksInput?.value) || 1));
        const D = Math.max(1, Math.min(7, Number(daysPerWeekInput?.value) || 1));
        return { W, D };
    };

    // Inicializar grid con valores por defecto
    const initW = weeksInput?.value ? Number(weeksInput.value) : 12;
    const initD = daysPerWeekInput?.value ? Number(daysPerWeekInput.value) : 3;
    renderScheduleGrid(initW, initD, null);

    const refreshSelect = () => {
        select.innerHTML = `<option value="">— Selecciona una planificación —</option>` +
            planningPlans
                .slice()
                .sort((a, b) => a.raceDate.localeCompare(b.raceDate))
                .map(p => {
                    const label = p.raceName;
                    const selectedAttr = (p.id === selectedPlanningPlanId) ? 'selected' : '';
                    return `<option value="${p.id}" ${selectedAttr}>${escapeHtml(label)}</option>`;
                })
                .join('');
    };

    refreshSelect();

    select.addEventListener('change', () => {
        const v = select.value ? Number(select.value) : null;
        selectedPlanningPlanId = (v && Number.isFinite(v)) ? v : null;
        savePlanningPlans();
        if (selectedPlanningPlanId) formCard.style.display = 'none';
        planningEditingPlanId = null;
        renderPlanning();
    });

    if (!scheduleGrid.__workoutBound) {
        scheduleGrid.__workoutBound = true;
        scheduleGrid.addEventListener('change', (ev) => {
            const sel = ev.target.closest?.('select.planning-cell-type');
            if (!sel) return;
            const cell = sel.closest('.planning-schedule-cell');
            if (cell) cell.classList.toggle('is-series', sel.value === 'series');
        });
        scheduleGrid.addEventListener('input', (ev) => {
            if (!ev.target.classList?.contains('planning-week-days')) return;
            rerenderPreserving();
        });
    }

    const openFormForNew = () => {
        planningEditingPlanId = null;
        planningFormDayFormat = 'workout';
        form.reset();
        formTitle.textContent = 'Nueva planificación';
        submitBtn.textContent = 'Crear planificación';
        if (startInput) startInput.value = today;
        if (raceInput) {
            const d = new Date();
            d.setDate(d.getDate() + 56);
            raceInput.value = d.toISOString().split('T')[0];
        }
        if (weeksInput && !weeksInput.value) weeksInput.value = '12';
        setDaysFieldVisible(false);
        renderScheduleGrid(currentDims().W, 3, null);
        formCard.style.display = 'block';
        select.value = '';
        selectedPlanningPlanId = null;
        savePlanningPlans();
        renderPlanning();
    };

    const openFormForEdit = (plan) => {
        if (!plan) return;
        planningEditingPlanId = plan.id;
        planningFormDayFormat = isWorkoutPlan(plan) ? 'workout' : 'legacy';
        formTitle.textContent = 'Editar planificación';
        submitBtn.textContent = 'Guardar cambios';
        document.getElementById('planningRaceName').value = plan.raceName || '';
        weeksInput.value = String(plan.weeks || 1);
        setDaysFieldVisible(!isWorkoutPlan(plan));
        if (daysPerWeekInput) daysPerWeekInput.value = String(plan.daysPerWeek || (plan.schedule?.[0]?.length || 1));
        if (startInput) startInput.value = plan.startDate || today;
        if (raceInput) raceInput.value = plan.raceDate || today;
        if (distanceInput) distanceInput.value = plan.raceDistanceKm === null || plan.raceDistanceKm === undefined ? '' : String(plan.raceDistanceKm);
        renderScheduleGrid(plan.weeks, plan.daysPerWeek, plan.schedule);
        formCard.style.display = 'block';
    };

    newBtn.addEventListener('click', () => {
        openFormForNew();
    });

    editBtn.addEventListener('click', () => {
        const plan = getSelectedPlanningPlan();
        if (!plan) return alert('Selecciona una planificación para editar.');
        openFormForEdit(plan);
    });

    cancelBtn.addEventListener('click', () => {
        formCard.style.display = 'none';
        planningEditingPlanId = null;
        refreshSelect();
        renderPlanning();
    });

    delBtn.addEventListener('click', () => {
        const plan = getSelectedPlanningPlan();
        if (!plan) {
            alert('Selecciona una planificación para eliminar.');
            return;
        }
        if (!confirm(`¿Eliminar la planificación "${plan.raceName}"?`)) return;
        planningPlans = planningPlans.filter(p => p.id !== plan.id);
        selectedPlanningPlanId = planningPlans.length ? planningPlans[planningPlans.length - 1].id : null;
        savePlanningPlans();
        refreshSelect();
        renderPlanning();
    });

    const rerenderPreserving = () => {
        const prev = readScheduleFromGrid();
        const { W, D } = currentDims();
        const workout = planningFormDayFormat === 'workout';
        const counts = workout ? readWeekCounts(W) : Array.from({ length: W }, () => D);
        const next = counts.map((count, wi) =>
            Array.from({ length: count }, (_, di) => {
                const cell = prev?.[wi]?.[di];
                if (cell) return workout ? normalizeWorkoutCell(cell) : { plannedKm: Number(cell.plannedKm) || 0, type: normalizePlanningSessionType(cell.type) };
                return workout
                    ? { type: 'rodaje-suave', plannedKm: 0, plannedElevation: 0 }
                    : { plannedKm: 0, type: 'entrenamiento' };
            })
        );
        renderScheduleGrid(W, D, next);
    };

    if (weeksInput) {
        weeksInput.addEventListener('change', rerenderPreserving);
        weeksInput.addEventListener('input', rerenderPreserving);
    }
    if (daysPerWeekInput) {
        daysPerWeekInput.addEventListener('change', rerenderPreserving);
        daysPerWeekInput.addEventListener('input', rerenderPreserving);
    }

    generateBtn.addEventListener('click', () => {
        const { W, D } = currentDims();
        const dist = distanceInput?.value || null;
        const workout = planningFormDayFormat === 'workout';
        const base = generateBaseSchedule(W, workout ? 3 : D, dist, workout ? 'workout' : null);
        renderScheduleGrid(W, workout ? 3 : D, base);
    });

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const raceName = (document.getElementById('planningRaceName')?.value || '').trim();
        const weeks = Number(document.getElementById('planningWeeks')?.value || '');
        const workoutForm = planningFormDayFormat === 'workout';
        const scheduleForDays = workoutForm ? readScheduleFromGrid() : null;
        const daysPerWeek = workoutForm
            ? Math.max(...scheduleForDays.map(row => row.length))
            : Number(document.getElementById('planningDaysPerWeek')?.value || '');
        const startDate = (document.getElementById('planningStartDate')?.value || '').trim();
        const raceDate = (document.getElementById('planningRaceDate')?.value || '').trim();
        const raceDistanceKmRaw = (document.getElementById('planningRaceDistanceKm')?.value || '').trim();
        const raceDistanceKm = raceDistanceKmRaw ? Number(raceDistanceKmRaw) : null;

        if (!raceName) return alert('Indica el nombre de la carrera.');
        if (!Number.isFinite(weeks) || weeks < 1 || weeks > 52) return alert('Semanas de entrenamiento inválidas.');
        if (!Number.isFinite(daysPerWeek) || daysPerWeek < 1 || daysPerWeek > 7) return alert('Días por semana inválidos.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return alert('Fecha de comienzo inválida.');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(raceDate)) return alert('Día de carrera inválido.');
        if (raceDistanceKm !== null && (!Number.isFinite(raceDistanceKm) || raceDistanceKm <= 0)) {
            return alert('Distancia de carrera inválida (si la rellenas, debe ser > 0).');
        }

        const start = new Date(startDate + 'T00:00:00');
        const race = new Date(raceDate + 'T00:00:00');
        if (race < start) return alert('El día de la carrera no puede ser anterior al comienzo del entrenamiento.');

        const schedule = scheduleForDays || readScheduleFromGrid();
        // Validación mínima: km no negativos y tipos válidos
        for (let w = 0; w < weeks; w++) {
            const dayCount = workoutForm ? schedule[w].length : daysPerWeek;
            for (let d = 0; d < dayCount; d++) {
                const cell = schedule?.[w]?.[d];
                if (!cell) return alert('Plan por semanas inválido.');
                const km = Number(cell.plannedKm);
                if (!Number.isFinite(km) || km < 0) return alert('Hay kilómetros inválidos (usa valores >= 0).');
                if (planningFormDayFormat === 'workout' && cell.type !== 'series') {
                    const elev = Number(cell.plannedElevation);
                    if (!Number.isFinite(elev) || elev < 0) return alert('Hay desniveles inválidos (usa valores >= 0).');
                }
            }
        }

        const id = planningEditingPlanId ? Number(planningEditingPlanId) : Date.now();
        const existing = planningEditingPlanId ? (planningPlans.find(p => p.id === id) || null) : null;

        // Si cambian semanas/días, podar asignaciones fuera de rango
        const assignments = { ...(existing?.assignments || {}) };
        Object.keys(assignments).forEach(k => {
            if (k === PLANNING_RACE_KEY) return;
            const m = /^W(\d+)D(\d+)$/.exec(k);
            if (!m) return;
            const wk = Number(m[1]);
            const dy = Number(m[2]);
            const weekDays = workoutForm ? (schedule[wk - 1]?.length || 0) : daysPerWeek;
            if (wk > weeks || dy > weekDays) delete assignments[k];
        });

        const planPayload = {
            id,
            raceName,
            weeks,
            daysPerWeek,
            startDate,
            raceDate,
            raceDistanceKm: raceDistanceKm === null ? null : raceDistanceKm,
            schedule,
            assignments
        };
        if (planningFormDayFormat === 'workout') planPayload.dayFormat = 'workout';
        const plan = normalizePlanningPlan(planPayload);
        if (!plan) return alert('No se pudo crear la planificación (datos inválidos).');

        if (planningEditingPlanId && existing) {
            planningPlans = planningPlans.map(p => (p.id === existing.id ? plan : p));
        } else {
            planningPlans.push(plan);
        }
        selectedPlanningPlanId = plan.id;
        planningEditingPlanId = null;
        savePlanningPlans();
        formCard.style.display = 'none';
        refreshSelect();
        renderPlanning();
    });

    // Delegación de eventos para asignar/quitar sesiones a días planificados
    const view = document.getElementById('planningView');
    if (view && !view.__planningBound) {
        view.__planningBound = true;
        view.addEventListener('click', (ev) => {
            const btn = ev.target?.closest?.('button');
            if (!btn) return;
            const key = btn.getAttribute('data-key');
            const plan = getSelectedPlanningPlan();
            if (!plan || !key) return;

            if (btn.classList.contains('planning-assign-btn')) {
                const row = btn.closest('.planning-session');
                const sel = row ? row.querySelector('select[data-key="' + key + '"]') : null;
                const sessionId = sel && sel.value ? Number(sel.value) : null;
                if (!sessionId || !Number.isFinite(sessionId)) {
                    alert('Selecciona una sesión para asignar.');
                    return;
                }
                // No permitir reutilizar la misma sesión en otro día del mismo plan
                const used = Object.keys(plan.assignments || {}).some(k => k !== key && Number(plan.assignments[k]) === sessionId);
                if (used) {
                    alert('Esa sesión ya está asignada a otro día de esta planificación.');
                    return;
                }
                plan.assignments = plan.assignments || {};
                plan.assignments[key] = sessionId;
                savePlanningPlans();
                renderPlanning();
            }

            if (btn.classList.contains('planning-unassign-btn')) {
                if (plan.assignments && plan.assignments[key]) {
                    delete plan.assignments[key];
                    savePlanningPlans();
                    renderPlanning();
                }
            }
        });
    }
}

function startOfWeekMonday(dateObj) {
    const d = new Date(dateObj);
    d.setHours(0, 0, 0, 0);
    const day = d.getDay(); // 0=domingo
    const diff = (day === 0 ? -6 : 1) - day;
    d.setDate(d.getDate() + diff);
    return d;
}

function addDays(dateObj, n) {
    const d = new Date(dateObj);
    d.setDate(d.getDate() + n);
    d.setHours(0, 0, 0, 0);
    return d;
}

function toIsoDate(d) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function computeBaselineWeeklyKm() {
    // Promedio de km/semana en las últimas 4 semanas (lun-dom). Si no hay, valor base.
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = addDays(today, -28);
    const totals = new Map();

    (sessions || []).forEach(s => {
        if (!s || !s.date) return;
        const d = new Date(String(s.date).slice(0, 10) + 'T00:00:00');
        if (Number.isNaN(d.getTime()) || d < start || d > today) return;
        const wk = toIsoDate(startOfWeekMonday(d));
        totals.set(wk, (totals.get(wk) || 0) + (Number(s.distance) || 0));
    });

    const vals = Array.from(totals.values()).filter(v => Number.isFinite(v) && v > 0);
    if (!vals.length) return 15; // base razonable si no hay histórico
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return Math.max(8, avg);
}

function getSessionTimeDisplay(s) {
    if (!s) return '—';
    if (typeof s.time === 'string') return s.time;
    if (typeof s.timeInMinutes === 'number') return minutesToTime(s.timeInMinutes);
    if (typeof s.time === 'number') return minutesToTime(s.time);
    return '—';
}

function getSessionMinutesValue(s) {
    if (!s) return null;
    if (typeof s.timeInMinutes === 'number' && Number.isFinite(s.timeInMinutes)) return s.timeInMinutes;
    if (typeof s.time === 'number' && Number.isFinite(s.time)) return s.time;
    if (typeof s.time === 'string') {
        const mins = timeToMinutes(s.time);
        return Number.isFinite(mins) ? mins : null;
    }
    return null;
}

function getSessionPaceShort(s) {
    if (!s) return '';
    const dist = Number(s.distance) || 0;
    const mins = getSessionMinutesValue(s);
    if (!(dist > 0) || !(mins > 0) || !Number.isFinite(mins)) return '';
    const totalSeconds = Math.round((mins / dist) * 60);
    const mm = Math.floor(totalSeconds / 60);
    const ss = totalSeconds % 60;
    return `${mm}:${String(ss).padStart(2, '0')}`;
}

function getSessionElevationText(s) {
    const up = Number(s?.elevationGain) || 0;
    const down = Number(s?.elevationLoss) || 0;
    if (!up && !down) return '';
    return `+${up.toFixed(0)}m / -${down.toFixed(0)}m`;
}

function getSessionPaceText(s) {
    const pace = getSessionPaceShort(s);
    return pace ? `${pace} min/km` : '';
}

function sessionOptionLabel(s) {
    const date = s?.date ? String(s.date).slice(0, 10) : '';
    const km = Number(s?.distance) || 0;
    const time = getSessionTimeDisplay(s);
    const type = normalizePlanningSessionType(s?.type);
    return `${date} · ${km.toFixed(2)} km · ${time} · ${type}`;
}

function getSessionsInRange(startDateIso, endDateIso) {
    const start = new Date(startDateIso + 'T00:00:00');
    const end = new Date(endDateIso + 'T23:59:59');
    return (sessions || [])
        .filter(s => s && s.date)
        .map(s => ({ ...s, _d: new Date(String(s.date).slice(0, 10) + 'T00:00:00') }))
        .filter(s => s._d instanceof Date && !Number.isNaN(s._d.getTime()) && s._d >= start && s._d <= end)
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function renderPlanning() {
    const container = document.getElementById('planningView');
    const select = document.getElementById('planningPlanSelect');
    const delBtn = document.getElementById('planningDeleteBtn');
    if (!container) return;

    // Mantener el selector en sync aunque el estado cambie por import/reset
    if (select) {
        const expectedOptions = (planningPlans?.length || 0) + 1;
        if (select.options.length !== expectedOptions) {
            select.innerHTML = `<option value="">— Selecciona una planificación —</option>` +
                (planningPlans || [])
                    .slice()
                    .sort((a, b) => a.raceDate.localeCompare(b.raceDate))
                    .map(p => {
                        const label = p.raceName;
                        const selectedAttr = (p.id === selectedPlanningPlanId) ? 'selected' : '';
                        return `<option value="${p.id}" ${selectedAttr}>${escapeHtml(label)}</option>`;
                    })
                    .join('');
        }
    }

    const plan = getSelectedPlanningPlan();
    if (delBtn) delBtn.disabled = !plan;
    if (select && plan) select.value = String(plan.id);
    if (select && !plan) select.value = '';

    if (!plan) {
        if (charts.planningSummaryChart) {
            charts.planningSummaryChart.destroy();
            charts.planningSummaryChart = null;
        }
        container.innerHTML = `<p class="empty-state">Crea o selecciona una planificación para ver tu semana a semana.</p>`;
        return;
    }

    const start = new Date(plan.startDate + 'T00:00:00');
    const race = new Date(plan.raceDate + 'T00:00:00');
    const schedule = normalizePlanningSchedule(plan.schedule, plan.weeks, plan.daysPerWeek, plan.dayFormat) || generateBaseSchedule(plan.weeks, plan.daysPerWeek, plan.raceDistanceKm, plan.dayFormat);
    const weeks = Array.from({ length: plan.weeks }, (_, idx) => {
        const weekIndex = idx + 1;
        const weekStart = addDays(start, idx * 7);
        const weekEnd = addDays(weekStart, 6);
        const plannedKm = (schedule[idx] || []).reduce((sum, c) => sum + (Number(c?.plannedKm) || 0), 0);
        return { weekIndex, weekStart, weekEnd, plannedKm: Number(plannedKm.toFixed(1)) };
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const planSessions = getSessionsInRange(plan.startDate, plan.raceDate);
    const allSessions = (sessions || [])
        .filter(s => s && s.id)
        .map(s => ({ ...s, _d: new Date(String(s.date).slice(0, 10) + 'T00:00:00') }))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const sessionById = new Map(allSessions.map(s => [Number(s.id), s]));

    const assignments = plan.assignments || {};
    const usedSessionIds = new Set(Object.keys(assignments).map(k => Number(assignments[k])).filter(v => Number.isFinite(v) && v > 0));

    let plannedCount = 0;      // nº de días planificados (entrenamiento/series/carrera dentro de la semana)
    let doneCount = 0;         // nº de días con sesión asignada
    let actualKmTotal = 0;     // suma de km hechos (sesiones asignadas)
    let actualElevUpTotal = 0; // desnivel positivo acumulado (sesiones asignadas)
    let actualElevDownTotal = 0; // desnivel negativo acumulado (sesiones asignadas)

    weeks.forEach(w => {
        const dayCount = planningWeekDayCount(plan, schedule, w.weekIndex - 1);
        for (let dayIdx = 0; dayIdx < dayCount; dayIdx++) {
            plannedCount++;
            const key = planningKey(w.weekIndex, dayIdx + 1);
            const sid = Number(assignments[key]);
            if (sid && sessionById.has(sid)) {
                doneCount++;
                const assigned = sessionById.get(sid);
                actualKmTotal += Number(assigned.distance) || 0;
                actualElevUpTotal += Number(assigned.elevationGain) || 0;
                actualElevDownTotal += Number(assigned.elevationLoss) || 0;
            }
        }
    });

    const progress = plannedCount ? Math.round((doneCount / plannedCount) * 100) : 0;
    const startLabel = formatDate(plan.startDate);
    const raceLabel = formatDate(plan.raceDate);

    // Realizado por semana (km) para la gráfica
    const actualKmByWeek = Array.from({ length: plan.weeks }, () => 0);
    weeks.forEach(w => {
        const dayCount = planningWeekDayCount(plan, schedule, w.weekIndex - 1);
        for (let dayIdx = 0; dayIdx < dayCount; dayIdx++) {
            const key = planningKey(w.weekIndex, dayIdx + 1);
            const sid = Number(assignments[key]);
            if (sid && sessionById.has(sid)) {
                actualKmByWeek[w.weekIndex - 1] += Number(sessionById.get(sid).distance) || 0;
            }
        }
    });
    const raceSid = Number(assignments[PLANNING_RACE_KEY]);
    if (raceSid && sessionById.has(raceSid)) {
        const raceKm = Number(sessionById.get(raceSid).distance) || 0;
        if (plan.weeks > 0) actualKmByWeek[plan.weeks - 1] += raceKm;
    }

    const summaryHtml = `
        <div class="planning-summary">
            <div class="planning-kpi">
                <div class="planning-kpi-value">${escapeHtml(String(progress))}%</div>
                <div class="planning-kpi-label">Completado</div>
            </div>
            <div class="planning-kpi">
                <div class="planning-kpi-value">${escapeHtml(String(doneCount))}/${escapeHtml(String(plannedCount))}</div>
                <div class="planning-kpi-label">Sesiones</div>
            </div>
            <div class="planning-kpi">
                <div class="planning-kpi-value">${escapeHtml(actualKmTotal.toFixed(1))} km</div>
                <div class="planning-kpi-sub"><span class="planning-kpi-elev-up">+${escapeHtml(String(Math.round(actualElevUpTotal)))} m</span> / <span class="planning-kpi-elev-down">-${escapeHtml(String(Math.round(actualElevDownTotal)))} m</span></div>
                <div class="planning-kpi-label">Hecho</div>
            </div>
        </div>
    `;

    const buildOptionsHtml = (allowedIdsSet, currentId) => {
        const opts = [`<option value="">— Selecciona sesión —</option>`];
        allSessions.forEach(s => {
            const sid = Number(s.id);
            if (!sid) return;
            const usedElsewhere = usedSessionIds.has(sid) && sid !== currentId;
            if (usedElsewhere) return;
            if (allowedIdsSet && !allowedIdsSet.has(sid) && sid !== currentId) return;
            const selected = sid === currentId ? 'selected' : '';
            opts.push(`<option value="${sid}" ${selected}>${escapeHtml(sessionOptionLabel(s))}</option>`);
        });
        return opts.join('');
    };

    const weeksHtml = weeks.map(w => {
        const range = `${w.weekStart.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })} – ${w.weekEnd.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })}`;
        const overdue = w.weekEnd < today;

        // Sesiones disponibles para esta semana (por rango de fecha)
        const allowedIds = new Set(
            planSessions
                .filter(s => s._d >= w.weekStart && s._d <= w.weekEnd)
                .map(s => Number(s.id))
                .filter(v => Number.isFinite(v) && v > 0)
        );

        let weekPlannedKm = 0;
        let weekActualKm = 0;

        const sessionsHtml = Array.from({ length: planningWeekDayCount(plan, schedule, w.weekIndex - 1) }, (_, di) => {
            const t = schedule[w.weekIndex - 1]?.[di] || { plannedKm: 0, type: 'entrenamiento' };
            const key = planningKey(w.weekIndex, di + 1);
            const assignedId = Number(assignments[key]) || null;
            const assignedSession = assignedId ? sessionById.get(assignedId) : null;
            const isDone = !!assignedSession;
            const dayDateObj = addDays(w.weekStart, di);
            const isToday = toIsoDate(dayDateObj) === toIsoDate(today);
            if (t.plannedKm) weekPlannedKm += Number(t.plannedKm) || 0;
            if (assignedSession) weekActualKm += Number(assignedSession.distance) || 0;

            const klass = isDone ? 'planning-done' : (overdue ? 'planning-missed' : '');
            const statusText = isDone ? 'Hecho' : (isToday ? 'Hoy' : (overdue ? 'Pendiente' : 'Por hacer'));
            const statusClass = isDone
                ? 'planning-status--done'
                : (isToday ? 'planning-status--today' : (overdue ? 'planning-status--missed' : 'planning-status--planned'));

            const plannedKm = Number(t.plannedKm) || 0;
            const plannedElev = Number(t.plannedElevation) || 0;
            const workout = isWorkoutPlan(plan);
            const seriesNote = workout && t.type === 'series' ? String(t.note || '').trim() : '';
            const actualKm = assignedSession ? (Number(assignedSession.distance) || 0) : 0;
            const timeText = assignedSession ? getSessionTimeDisplay(assignedSession) : '';
            const paceText = assignedSession ? getSessionPaceText(assignedSession) : '';
            const elevText = assignedSession ? getSessionElevationText(assignedSession) : '';

            const assignControls = assignedSession
                ? `
                    <div class="planning-assign">
                        <span class="planning-session-actual">${escapeHtml(String(assignedSession.date).slice(0, 10))}</span>
                        <button type="button" class="btn btn-secondary btn-small planning-unassign-btn" data-key="${escapeHtml(key)}">Quitar</button>
                    </div>
                `
                : `
                    <div class="planning-assign">
                        <select data-key="${escapeHtml(key)}">
                            ${buildOptionsHtml(allowedIds.size ? allowedIds : null, null)}
                        </select>
                        <button type="button" class="btn btn-primary btn-small planning-assign-btn" data-key="${escapeHtml(key)}">Asignar</button>
                    </div>
                `;

            return `
                <div class="planning-session ${klass}${isDone ? '' : ' planning-session-unassigned'}">
                    <div class="planning-session-header">
                        <div class="planning-session-day">Día ${escapeHtml(String(di + 1))}</div>
                        <div class="planning-status ${statusClass}">${escapeHtml(statusText)}</div>
                    </div>
                    <div class="planning-session-chips">
                        <span class="planning-chip planning-chip-type">${escapeHtml(planningTypeLabel(t.type))}</span>
                        ${workout && t.type === 'series'
                            ? (seriesNote ? `<span class="planning-chip planning-chip-plan">${escapeHtml(seriesNote)}</span>` : '')
                            : `<span class="planning-chip planning-chip-plan">Plan ${escapeHtml(plannedKm.toFixed(1))} km</span>`}
                        ${workout && t.type !== 'series' ? `<span class="planning-chip planning-chip-elev">+${escapeHtml(String(Math.round(plannedElev)))} m</span>` : ''}
                        ${assignedSession ? `<span class="planning-chip planning-chip-real">Real ${escapeHtml(actualKm.toFixed(2))} km</span>` : ''}
                        ${assignedSession && timeText ? `<span class="planning-chip planning-chip-time">${escapeHtml(timeText)}</span>` : ''}
                        ${assignedSession && paceText ? `<span class="planning-chip planning-chip-pace">${escapeHtml(paceText)}</span>` : ''}
                        ${assignedSession && elevText ? `<span class="planning-chip planning-chip-elev">${escapeHtml(elevText)}</span>` : ''}
                    </div>
                    ${assignControls}
                </div>
            `;
        }).join('');

        return `
            <div class="planning-week">
                <div class="planning-week-header">
                    <div>
                        <div class="planning-week-title">Semana ${escapeHtml(String(w.weekIndex))}</div>
                        <div class="planning-week-meta">${escapeHtml(range)}</div>
                    </div>
                    <div class="planning-week-km">${escapeHtml(weekActualKm.toFixed(1))}/${escapeHtml(weekPlannedKm.toFixed(1))} km</div>
                </div>
                <div class="planning-sessions">
                    ${sessionsHtml}
                </div>
            </div>
        `;
    }).join('');

    // Carrera (asignable también)
    const raceAssignedId = Number(assignments[PLANNING_RACE_KEY]) || null;
    const raceSession = raceAssignedId ? sessionById.get(raceAssignedId) : null;
    const raceTimeText = raceSession ? getSessionTimeDisplay(raceSession) : '';
    const racePaceText = raceSession ? getSessionPaceText(raceSession) : '';
    const raceElevText = raceSession ? getSessionElevationText(raceSession) : '';
    const raceAllowedIds = new Set(
        planSessions
            .filter(s => String(s.date).slice(0, 10) === plan.raceDate)
            .map(s => Number(s.id))
            .filter(v => Number.isFinite(v) && v > 0)
    );
    const raceControls = raceSession
        ? `
            <div class="planning-assign">
                <span class="planning-session-actual">${escapeHtml(String(raceSession.date).slice(0, 10))}</span>
                <button type="button" class="btn btn-secondary btn-small planning-unassign-btn" data-key="${escapeHtml(PLANNING_RACE_KEY)}">Quitar</button>
            </div>
        `
        : `
            <div class="planning-assign">
                <select data-key="${escapeHtml(PLANNING_RACE_KEY)}">
                    ${buildOptionsHtml(raceAllowedIds.size ? raceAllowedIds : null, null)}
                </select>
                <button type="button" class="btn btn-primary btn-small planning-assign-btn" data-key="${escapeHtml(PLANNING_RACE_KEY)}">Asignar</button>
            </div>
        `;
    const raceRow = `
        <div class="planning-week">
            <div class="planning-week-header">
                <div>
                    <div class="planning-week-title">Carrera</div>
                    <div class="planning-week-meta">${escapeHtml(formatDate(plan.raceDate))}</div>
                </div>
                <div class="planning-week-km">${raceSession ? escapeHtml((Number(raceSession.distance) || 0).toFixed(2)) + ' km' : '—'}</div>
            </div>
            <div class="planning-sessions">
                <div class="planning-session ${raceSession ? 'planning-done' : 'planning-session-unassigned'}">
                    <div class="planning-session-left">
                        <div class="planning-session-date">${escapeHtml(plan.raceName)}</div>
                        <div class="planning-session-sub">
                            <span class="planning-badge">carrera</span>
                            <span>${raceSession ? escapeHtml(`Hecho: ${(Number(raceSession.distance) || 0).toFixed(2)} km · ${raceTimeText}${racePaceText ? ` · ${racePaceText}` : ''}${raceElevText ? ` · ${raceElevText}` : ''}`) : 'Asigna la sesión de carrera cuando la tengas.'}</span>
                        </div>
                    </div>
                    <div class="planning-status">${raceSession ? 'Finalizado' : '—'}</div>
                    ${raceControls}
                </div>
            </div>
        </div>
    `;

    const chartLabels = weeks.map(w => String(w.weekIndex));
    const chartPlanned = weeks.map(w => w.plannedKm);
    const chartRealized = actualKmByWeek.map(k => Number(k.toFixed(1)));
    const chartDiffPct = chartPlanned.map((p, i) => {
        if (!p || p <= 0) return null;
        const r = chartRealized[i] || 0;
        return Number((((r - p) / p) * 100).toFixed(1));
    });

    const maxPlanDays = Math.max(...schedule.map((_, index) => planningWeekDayCount(plan, schedule, index)));
    const tableHeaderCells = Array.from({ length: maxPlanDays }, (_, i) => `<th scope="col">Día ${i + 1}</th>`).join('');
    const tableRows = Array.from({ length: plan.weeks }, (_, idx) => {
        const row = schedule[idx] || [];
        const dayCount = planningWeekDayCount(plan, schedule, idx);
        const cells = Array.from({ length: maxPlanDays }, (_, d) => {
            if (d >= dayCount) return '<td class="planning-table-empty">—</td>';
            const cell = row[d] || {};
            const typeLabel = `<div class="planning-table-type">${escapeHtml(planningTypeLabel(cell.type))}</div>`;
            if (isWorkoutPlan(plan) && cell.type === 'series') {
                const note = String(cell.note || '').trim();
                return `<td>${typeLabel}${note ? `<div class="planning-table-note">${escapeHtml(note)}</div>` : ''}</td>`;
            }
            const km = Number(cell.plannedKm) || 0;
            const elev = isWorkoutPlan(plan) ? Math.round(Number(cell.plannedElevation) || 0) : 0;
            return `<td>${typeLabel}<div class="planning-table-km">${km.toFixed(1)} <span class="planning-table-km-unit">km</span></div>${isWorkoutPlan(plan) ? `<div class="planning-table-elev">+${elev} m</div>` : ''}</td>`;
        }).join('');
        const weekStartLabel = formatPlanningWeekStart(weeks[idx].weekStart);
        return `<tr><td class="planning-week-label"><span class="planning-week-no">${idx + 1}</span><span class="planning-week-date">${escapeHtml(weekStartLabel)}</span></td>${cells}</tr>`;
    }).join('');
    const tableHtml = `
        <div id="planningBlockTabla" class="planning-block planning-block-tabla" style="display: none;">
            <div class="planning-km-table-wrap">
            <table class="planning-km-table" aria-label="Kilómetros planificados por semana y día">
                <thead>
                    <tr>
                        <th scope="col">Sem.</th>
                        ${tableHeaderCells}
                    </tr>
                </thead>
                <tbody>${tableRows}</tbody>
            </table>
            </div>
        </div>`;

    const realHeaderCells = Array.from({ length: maxPlanDays }, (_, i) => `<th scope="col">Día ${i + 1}</th>`).join('');
    const realRows = weeks.map(w => {
        let weekKm = 0;
        let weekSessions = 0;
        let weekMinutes = 0;
        let weekUp = 0;
        let weekDown = 0;
        const realDayCount = planningWeekDayCount(plan, schedule, w.weekIndex - 1);
        const dayCells = Array.from({ length: maxPlanDays }, (_, di) => {
            if (di >= realDayCount) return '<td class="planning-real-empty">—</td>';
            const key = planningKey(w.weekIndex, di + 1);
            const sid = Number(assignments[key]) || null;
            const s = sid ? sessionById.get(sid) : null;
            if (!s) return `<td class="planning-real-empty">—</td>`;
            const km = Number(s.distance) || 0;
            const mins = getSessionMinutesValue(s);
            const pace = getSessionPaceShort(s);
            const type = normalizePlanningSessionType(s.type || 'entrenamiento');
            const up = Math.round(Number(s.elevationGain) || 0);
            const down = Math.round(Number(s.elevationLoss) || 0);
            const elevPerKm = km > 0 && up > 0 ? Math.round(up / km) : 0;
            const seriesNote = type === 'series' ? String(s.notes || '').trim() : '';
            const typeLine = type === 'series'
                ? (seriesNote ? `<div class="planning-real-type"><span class="planning-real-series">${escapeHtml(seriesNote)}</span></div>` : '')
                : `<div class="planning-real-type">${escapeHtml(type)}</div>`;
            weekKm += km;
            weekSessions += 1;
            if (mins && Number.isFinite(mins)) weekMinutes += mins;
            weekUp += up;
            weekDown += down;
            return `
                <td>
                    <div class="planning-real-cell">
                        <div class="planning-real-km">${escapeHtml(km.toFixed(1))} <span class="planning-real-km-unit">km</span></div>
                        ${typeLine}
                        <div class="planning-real-time">${escapeHtml(getSessionTimeDisplay(s))}</div>
                        <div class="planning-real-pace">${pace ? escapeHtml(pace) : '—'}</div>
                        <div class="planning-real-elev">
                            <span class="planning-real-elev-up">+${escapeHtml(String(up))} m</span>
                            <span class="planning-real-elev-sep">|</span>
                            <span class="planning-real-elev-down">-${escapeHtml(String(down))} m</span>
                        </div>
                        ${elevPerKm > 0 ? `<div class="planning-real-elev-km">${elevPerKm} m/km</div>` : ''}
                    </div>
                </td>
            `;
        }).join('');
        const startDdMm = w.weekStart.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
        const endDdMm = w.weekEnd.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
        const rangeLabelTop = `Del ${startDdMm}`;
        const rangeLabelBottom = `al ${endDdMm}`;
        const weekTime = weekKm > 0 ? minutesToTime(weekMinutes) : '—';
        const weekPace = weekKm > 0 && weekMinutes > 0
            ? (() => {
                const totalSeconds = Math.round((weekMinutes / weekKm) * 60);
                const mm = Math.floor(totalSeconds / 60);
                const ss = totalSeconds % 60;
                return `${mm}:${String(ss).padStart(2, '0')}`;
            })()
            : '—';
        const weekUpRounded = Math.round(weekUp);
        const weekDownRounded = Math.round(weekDown);
        const weekElevPerKm = weekKm > 0 && weekUpRounded > 0 ? Math.round(weekUpRounded / weekKm) : 0;
        return `
            <tr>
                <td class="planning-real-weekno planning-week-label"><span class="planning-week-no">${w.weekIndex}</span><span class="planning-week-date">${escapeHtml(formatPlanningWeekStart(w.weekStart))}</span></td>
                <td class="planning-real-weeklabel"><span>${escapeHtml(rangeLabelTop)}</span><span>${escapeHtml(rangeLabelBottom)}</span></td>
                ${dayCells}
                <td>
                    <div class="planning-real-cell planning-real-sum">
                        <div class="planning-real-km">${escapeHtml(weekKm.toFixed(1))} <span class="planning-real-km-unit">km</span></div>
                        <div class="planning-real-sessions">${weekSessions} ${weekSessions === 1 ? 'sesión' : 'sesiones'}</div>
                        <div class="planning-real-time">${escapeHtml(weekTime)}</div>
                        <div class="planning-real-pace">${escapeHtml(weekPace)}</div>
                        <div class="planning-real-elev">
                            <span class="planning-real-elev-up">+${escapeHtml(String(weekUpRounded))} m</span>
                            <span class="planning-real-elev-sep">|</span>
                            <span class="planning-real-elev-down">-${escapeHtml(String(weekDownRounded))} m</span>
                        </div>
                        ${weekElevPerKm > 0 ? `<div class="planning-real-elev-km">${weekElevPerKm} m/km</div>` : ''}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
    const realTableHtml = `
        <div id="planningBlockTablaReal" class="planning-block planning-block-tabla-real" style="display: none;">
            <div class="planning-real-table-wrap">
                <table class="planning-real-table" aria-label="Tabla real por semana y día">
                    <thead>
                        <tr>
                            <th scope="col">Sem.</th>
                            <th scope="col">Semana</th>
                            ${realHeaderCells}
                            <th scope="col">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${realRows}
                    </tbody>
                </table>
            </div>
        </div>`;

    if (charts.planningSummaryChart) {
        charts.planningSummaryChart.destroy();
        charts.planningSummaryChart = null;
    }
    container.innerHTML = `
        <div class="planning-selected-bar">
            <div class="planning-selected-title">${escapeHtml(plan.raceName)}</div>
            <div class="planning-selected-meta">${escapeHtml(startLabel)} → ${escapeHtml(raceLabel)} · ${escapeHtml(String(plan.weeks))} semanas${(() => {
                const counts = schedule.map((_, index) => planningWeekDayCount(plan, schedule, index));
                return counts.every(count => count === counts[0]) ? ` · ${escapeHtml(String(counts[0]))} días/sem.` : '';
            })()}${plan.raceDistanceKm ? ` · ${escapeHtml(String(plan.raceDistanceKm))} km` : ''}</div>
            <div class="planning-view-toggles">
                <button type="button" class="btn btn-secondary btn-small planning-toggle-btn" data-block="resumen" aria-pressed="false">Resumen</button>
                <button type="button" class="btn btn-secondary btn-small planning-toggle-btn" data-block="grafica" aria-pressed="false">Gráfica</button>
                <button type="button" class="btn btn-secondary btn-small planning-toggle-btn" data-block="tabla" aria-pressed="false">Tabla</button>
                <button type="button" class="btn btn-secondary btn-small planning-toggle-btn" data-block="tablareal" aria-pressed="false">Tabla real</button>
                <button type="button" class="btn btn-secondary btn-small planning-toggle-btn" data-block="planning" aria-pressed="false">Planning</button>
            </div>
        </div>
        <div id="planningBlockResumen" class="planning-block planning-block-resumen" style="display: none;">
            ${summaryHtml}
        </div>
        <div id="planningBlockGrafica" class="planning-block planning-block-grafica" style="display: none;">
            <div class="planning-chart-wrap">
                <canvas id="planningSummaryChart" aria-label="Resumen por semana: planificado, realizado y diferencia porcentual"></canvas>
            </div>
        </div>
        ${tableHtml}
        ${realTableHtml}
        <div id="planningBlockPlanning" class="planning-block planning-block-planning" style="display: none;">
            ${weeksHtml}
            ${raceRow}
        </div>
    `;

    const blockIdToEl = { resumen: 'Resumen', grafica: 'Grafica', tabla: 'Tabla', tablareal: 'TablaReal', planning: 'Planning' };
    const toggleIds = Object.keys(blockIdToEl);
    const applyBlockState = (blockId, visible) => {
        const block = document.getElementById('planningBlock' + (blockIdToEl[blockId] || blockId));
        const btn = container.querySelector(`.planning-toggle-btn[data-block="${blockId}"]`);
        if (block) block.style.display = visible ? 'block' : 'none';
        if (btn) {
            btn.classList.toggle('is-active', visible);
            btn.setAttribute('aria-pressed', visible ? 'true' : 'false');
        }
    };
    toggleIds.forEach(id => applyBlockState(id, planningOpenBlocks.has(id)));
    container.querySelectorAll('.planning-toggle-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const blockId = btn.getAttribute('data-block');
            if (!blockId || !blockIdToEl[blockId]) return;
            const willOpen = !planningOpenBlocks.has(blockId);
            if (willOpen) planningOpenBlocks.add(blockId);
            else planningOpenBlocks.delete(blockId);
            const scrollYBeforeClose = willOpen ? null : window.scrollY;
            applyBlockState(blockId, willOpen);
            if (willOpen) {
                requestAnimationFrame(() => {
                    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    const behavior = reduceMotion ? 'auto' : 'smooth';
                    const unassigned = blockId === 'planning'
                        ? container.querySelector('#planningBlockPlanning .planning-session-unassigned')
                        : null;
                    const target = unassigned || container.querySelector('.planning-selected-bar');
                    if (target) target.scrollIntoView({ behavior, block: 'start' });
                });
            } else if (scrollYBeforeClose != null) {
                btn.blur();
                const keep = () => window.scrollTo({ top: scrollYBeforeClose, behavior: 'auto' });
                requestAnimationFrame(keep);
                setTimeout(keep, 0);
                setTimeout(keep, 60);
            }
        });
    });

    // Crear el gráfico después del layout para que el contenedor tenga su ancho real
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            updatePlanningSummaryChart(plan.raceName, chartLabels, chartPlanned, chartRealized, chartDiffPct);
        });
    });
}

// Gráfica de resumen semanal en Planificación: planificado, realizado y diferencia %
function updatePlanningSummaryChart(raceName, labels, plannedKm, realizedKm, diffPct) {
    const canvas = document.getElementById('planningSummaryChart');
    if (!canvas) return;
    if (charts.planningSummaryChart) {
        if (charts.planningSummaryChart._resizeObserver) {
            charts.planningSummaryChart._resizeObserver.disconnect();
        }
        charts.planningSummaryChart.destroy();
        charts.planningSummaryChart = null;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const maxKm = Math.max(...plannedKm, ...realizedKm, 1);
    const suggestedMaxKm = Math.ceil(maxKm / 5) * 5 + 5;
    const valsPct = diffPct.filter(v => v != null);
    const minPct = valsPct.length ? Math.min(...valsPct) : 0;
    const maxPct = valsPct.length ? Math.max(...valsPct) : 0;
    const rangePct = Math.max(10, Math.ceil(Math.max(-minPct, maxPct) / 5) * 5 + 5);
    const y1Min = -rangePct;
    const y1Max = rangePct;

    charts.planningSummaryChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                {
                    label: 'Km planificado',
                    data: plannedKm,
                    type: 'bar',
                    yAxisID: 'y',
                    backgroundColor: 'rgba(148, 163, 184, 0.85)',
                    borderColor: 'rgb(100, 116, 139)',
                    borderWidth: 1,
                    barPercentage: 0.75,
                    categoryPercentage: 0.8,
                    order: 2
                },
                {
                    label: 'Km realizado',
                    data: realizedKm,
                    type: 'bar',
                    yAxisID: 'y',
                    backgroundColor: 'rgba(52, 211, 153, 0.85)',
                    borderColor: 'rgb(16, 185, 129)',
                    borderWidth: 1,
                    barPercentage: 0.75,
                    categoryPercentage: 0.8,
                    order: 1
                },
                {
                    label: 'Diferencia %',
                    data: diffPct,
                    type: 'line',
                    yAxisID: 'y1',
                    borderColor: 'rgb(96, 165, 250)',
                    backgroundColor: 'rgba(96, 165, 250, 0.15)',
                    fill: false,
                    tension: 0.25,
                    pointRadius: 5,
                    pointHoverRadius: 7,
                    pointBackgroundColor: 'rgb(96, 165, 250)',
                    pointBorderColor: 'rgba(255, 255, 255, 0.9)',
                    pointBorderWidth: 1.5,
                    borderWidth: 2.5,
                    spanGaps: false,
                    order: 0
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            layout: {
                padding: { top: 8, bottom: 8, left: 0, right: 0 }
            },
            plugins: {
                title: {
                    display: true,
                    text: `Entrenamiento ${raceName || 'Plan'}`,
                    color: 'rgba(255, 255, 255, 0.95)',
                    font: { size: 17, weight: 'bold' }
                },
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(30, 41, 59, 0.95)',
                    titleColor: 'rgba(255, 255, 255, 0.95)',
                    bodyColor: 'rgba(255, 255, 255, 0.9)',
                    padding: 12,
                    displayColors: true,
                    callbacks: {
                        title: (items) => items.length && items[0].label != null ? `Semana ${items[0].label}` : '',
                        label: function (ctx) {
                            const v = ctx.raw;
                            if (ctx.dataset.yAxisID === 'y1') {
                                return v != null ? `Diferencia: ${Number(v).toFixed(1)}%` : '';
                            }
                            return v != null ? `${ctx.dataset.label}: ${Number(v).toFixed(1)} km` : '';
                        }
                    }
                }
            },
            scales: {
                x: {
                    ticks: {
                        color: 'rgba(255, 255, 255, 0.9)',
                        maxRotation: 0,
                        font: { size: 12 },
                        autoSkip: true,
                        maxTicksLimit: 18
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.12)' }
                },
                y: {
                    type: 'linear',
                    position: 'left',
                    title: { display: false },
                    beginAtZero: true,
                    suggestedMax: suggestedMaxKm,
                    ticks: {
                        color: 'rgba(255, 255, 255, 0.9)',
                        font: { size: 11 },
                        maxTicksLimit: 8,
                        stepSize: suggestedMaxKm <= 25 ? 5 : 10
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.12)' }
                },
                y1: {
                    type: 'linear',
                    position: 'right',
                    title: { display: false },
                    min: y1Min,
                    max: y1Max,
                    ticks: {
                        color: 'rgba(255, 255, 255, 0.9)',
                        font: { size: 11 },
                        maxTicksLimit: 8,
                        stepSize: 5,
                        callback: (v) => (v != null ? `${v}%` : '')
                    },
                    grid: { drawOnChartArea: false }
                }
            }
        }
    });

    // Redimensionar cuando el contenedor cambie de tamaño (p. ej. al mostrar la sección)
    const wrap = canvas.closest('.planning-chart-wrap');
    if (wrap && typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => {
            if (charts.planningSummaryChart) charts.planningSummaryChart.resize();
        });
        ro.observe(wrap);
        charts.planningSummaryChart._resizeObserver = ro;
    }
    requestAnimationFrame(() => {
        if (charts.planningSummaryChart) charts.planningSummaryChart.resize();
    });
}

// Actualizar todas las gráficas
function updateCharts() {
    updateTotalDistanceByYearChart();
    updateTotalElevationByYearChart();
    updateTotalDistanceYearChart();
    updateTotalElevationYearChart();
    updateTypeYearChart();
    updateLocationsYearChart();
    updatePaceYearChart();
    updateActivitiesMonthChart();
}

function formatMonthValue(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
}

function parseMonthValue(value) {
    if (!value || !/^\d{4}-\d{2}$/.test(value)) return null;
    const [yy, mm] = value.split('-').map(Number);
    if (!yy || !mm) return null;
    const d = new Date(yy, mm - 1, 1);
    d.setHours(0, 0, 0, 0);
    return d;
}

function shiftMonth(d, deltaMonths) {
    const nd = new Date(d);
    nd.setDate(1);
    nd.setMonth(nd.getMonth() + deltaMonths);
    nd.setHours(0, 0, 0, 0);
    return nd;
}

function setupActivitiesMonthSelector() {
    const picker = document.getElementById('activitiesMonthPicker');
    if (!picker) return;

    const saved = localStorage.getItem('activitiesSelectedMonth'); // YYYY-MM
    const parsed = parseMonthValue(saved);
    if (parsed) activitiesSelectedMonth = parsed;

    picker.value = formatMonthValue(activitiesSelectedMonth);

    const prevBtn = document.getElementById('activitiesMonthPrev');
    const nextBtn = document.getElementById('activitiesMonthNext');

    const apply = (newMonth) => {
        activitiesSelectedMonth = newMonth;
        const v = formatMonthValue(activitiesSelectedMonth);
        picker.value = v;
        localStorage.setItem('activitiesSelectedMonth', v);
        updateActivitiesMonthChart();
    };

    picker.addEventListener('change', () => {
        const d = parseMonthValue(picker.value);
        if (d) apply(d);
    });

    if (prevBtn) prevBtn.addEventListener('click', () => apply(shiftMonth(activitiesSelectedMonth, -1)));
    if (nextBtn) nextBtn.addEventListener('click', () => apply(shiftMonth(activitiesSelectedMonth, 1)));
}

function updateActivitiesMonthChart() {
    const ctx = document.getElementById('activitiesChart');
    if (!ctx) return;

    const year = activitiesSelectedMonth.getFullYear();
    const month = activitiesSelectedMonth.getMonth(); // 0-11
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const labels = Array.from({ length: daysInMonth }, (_, i) => String(i + 1));
    const data = Array(daysInMonth).fill(0);

    (sessions || []).forEach(s => {
        if (!s || !s.date) return;
        const d = new Date(s.date + 'T00:00:00');
        if (d.getFullYear() !== year || d.getMonth() !== month) return;
        const dayIdx = d.getDate() - 1;
        if (dayIdx < 0 || dayIdx >= data.length) return;
        data[dayIdx] += s.distance || 0;
    });

    if (charts.activitiesChart) charts.activitiesChart.destroy();

    charts.activitiesChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Km',
                data,
                backgroundColor: 'rgba(255, 255, 255, 0.7)',
                borderColor: 'rgba(255, 255, 255, 0.9)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${(ctx.raw || 0).toFixed(2)} km`
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { color: 'white' },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                },
                x: {
                    ticks: {
                        color: 'white',
                        maxRotation: 0,
                        autoSkip: true,
                        maxTicksLimit: 16
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                }
            }
        }
    });
}

function getAvailableStatsYears() {
    const currentYear = new Date().getFullYear();
    const yearsSet = new Set([currentYear]);
    (sessions || []).forEach(s => {
        if (!s || !s.date) return;
        const y = new Date(s.date + 'T00:00:00').getFullYear();
        if (!isNaN(y)) yearsSet.add(y);
    });
    return { currentYear, years: Array.from(yearsSet).sort((a, b) => b - a) };
}

function setupTotalDistanceYearSelector() {
    const select = document.getElementById('totalDistanceYearSelect');
    if (!select) return;
    const saved = localStorage.getItem('totalDistanceSelectedYear');
    if (saved && /^\d{4}$/.test(saved)) totalDistanceSelectedYear = parseInt(saved, 10);
    select.addEventListener('change', () => {
        const y = parseInt(select.value, 10);
        if (!isNaN(y)) {
            totalDistanceSelectedYear = y;
            localStorage.setItem('totalDistanceSelectedYear', String(y));
            updateTotalDistanceYearChart();
        }
    });
}

function refreshTotalDistanceYearOptions() {
    const select = document.getElementById('totalDistanceYearSelect');
    if (!select) return;
    const { currentYear, years } = getAvailableStatsYears();
    if (!years.includes(totalDistanceSelectedYear)) totalDistanceSelectedYear = years[0] || currentYear;

    const existing = new Set(Array.from(select.options).map(o => parseInt(o.value, 10)));
    const shouldRebuild = years.length !== select.options.length || years.some(y => !existing.has(y));
    if (!shouldRebuild) {
        select.value = String(totalDistanceSelectedYear);
        return;
    }

    select.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
    select.value = String(totalDistanceSelectedYear);
}

function setupTotalElevationYearSelector() {
    const select = document.getElementById('totalElevationYearSelect');
    if (!select) return;
    const saved = localStorage.getItem('totalElevationSelectedYear');
    if (saved && /^\d{4}$/.test(saved)) totalElevationSelectedYear = parseInt(saved, 10);
    select.addEventListener('change', () => {
        const y = parseInt(select.value, 10);
        if (!isNaN(y)) {
            totalElevationSelectedYear = y;
            localStorage.setItem('totalElevationSelectedYear', String(y));
            updateTotalElevationYearChart();
        }
    });
}

function refreshTotalElevationYearOptions() {
    const select = document.getElementById('totalElevationYearSelect');
    if (!select) return;
    const { currentYear, years } = getAvailableStatsYears();
    if (!years.includes(totalElevationSelectedYear)) totalElevationSelectedYear = years[0] || currentYear;

    const existing = new Set(Array.from(select.options).map(o => parseInt(o.value, 10)));
    const shouldRebuild = years.length !== select.options.length || years.some(y => !existing.has(y));
    if (!shouldRebuild) {
        select.value = String(totalElevationSelectedYear);
        return;
    }

    select.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
    select.value = String(totalElevationSelectedYear);
}

function setupTypeYearSelector() {
    const select = document.getElementById('typeYearSelect');
    if (!select) return;
    const saved = localStorage.getItem('typeSelectedYear');
    if (saved && /^\d{4}$/.test(saved)) typeSelectedYear = parseInt(saved, 10);
    select.addEventListener('change', () => {
        const y = parseInt(select.value, 10);
        if (!isNaN(y)) {
            typeSelectedYear = y;
            localStorage.setItem('typeSelectedYear', String(y));
            updateTypeYearChart();
        }
    });
}

function refreshTypeYearOptions() {
    const select = document.getElementById('typeYearSelect');
    if (!select) return;
    const { currentYear, years } = getAvailableStatsYears();
    if (!years.includes(typeSelectedYear)) typeSelectedYear = years[0] || currentYear;

    const existing = new Set(Array.from(select.options).map(o => parseInt(o.value, 10)));
    const shouldRebuild = years.length !== select.options.length || years.some(y => !existing.has(y));
    if (!shouldRebuild) {
        select.value = String(typeSelectedYear);
        return;
    }

    select.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
    select.value = String(typeSelectedYear);
}

function setupLocationsYearSelector() {
    const select = document.getElementById('locationsYearSelect');
    if (!select) return;
    const saved = localStorage.getItem('locationsSelectedYear');
    if (saved && /^\d{4}$/.test(saved)) locationsSelectedYear = parseInt(saved, 10);
    select.addEventListener('change', () => {
        const y = parseInt(select.value, 10);
        if (!isNaN(y)) {
            locationsSelectedYear = y;
            localStorage.setItem('locationsSelectedYear', String(y));
            updateLocationsYearChart();
        }
    });
}

function refreshLocationsYearOptions() {
    const select = document.getElementById('locationsYearSelect');
    if (!select) return;
    const { currentYear, years } = getAvailableStatsYears();
    if (!years.includes(locationsSelectedYear)) locationsSelectedYear = years[0] || currentYear;
    const existing = new Set(Array.from(select.options).map(o => parseInt(o.value, 10)));
    const shouldRebuild = years.length !== select.options.length || years.some(y => !existing.has(y));
    if (!shouldRebuild) {
        select.value = String(locationsSelectedYear);
        return;
    }
    select.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
    select.value = String(locationsSelectedYear);
}

function setupPaceYearSelector() {
    const select = document.getElementById('paceYearSelect');
    if (!select) return;
    const saved = localStorage.getItem('paceSelectedYear');
    if (saved && /^\d{4}$/.test(saved)) paceSelectedYear = parseInt(saved, 10);
    select.addEventListener('change', () => {
        const y = parseInt(select.value, 10);
        if (!isNaN(y)) {
            paceSelectedYear = y;
            localStorage.setItem('paceSelectedYear', String(y));
            updatePaceYearChart();
        }
    });
}

function refreshPaceYearOptions() {
    const select = document.getElementById('paceYearSelect');
    if (!select) return;
    const { currentYear, years } = getAvailableStatsYears();
    if (!years.includes(paceSelectedYear)) paceSelectedYear = years[0] || currentYear;

    const existing = new Set(Array.from(select.options).map(o => parseInt(o.value, 10)));
    const shouldRebuild = years.length !== select.options.length || years.some(y => !existing.has(y));
    if (!shouldRebuild) {
        select.value = String(paceSelectedYear);
        return;
    }

    select.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
    select.value = String(paceSelectedYear);
}

// Gráfica de barras: Distancia total por mes del año seleccionado (independiente del filtro de período)
function updateTotalDistanceYearChart() {
    const ctx = document.getElementById('totalDistanceChart');
    if (!ctx) return;
    
    const labels = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const data = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    (sessions || []).forEach(s => {
        if (!s || !s.date) return;
        const d = new Date(s.date + 'T00:00:00');
        if (d.getFullYear() !== totalDistanceSelectedYear) return;
        data[d.getMonth()] += s.distance || 0;
    });
    
    if (charts.totalDistanceChart) {
        charts.totalDistanceChart.destroy();
    }
    
    charts.totalDistanceChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: `Km (${totalDistanceSelectedYear})`,
                data: data,
                backgroundColor: 'rgba(255, 255, 255, 0.7)',
                borderColor: 'rgba(255, 255, 255, 0.9)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { color: 'white', maxTicksLimit: 6 },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                },
                x: {
                    ticks: { color: 'white', maxRotation: 45, autoSkip: true },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                }
            }
        }
    });
}

// Etiquetas de valor encima de cada barra
const barValueLabelsPlugin = {
    id: 'barValueLabels',
    afterDatasetsDraw(chart, _args, pluginOptions) {
        const { ctx } = chart;
        const suffix = (pluginOptions && pluginOptions.suffix) || '';
        chart.data.datasets.forEach((dataset, datasetIndex) => {
            const meta = chart.getDatasetMeta(datasetIndex);
            if (!meta || meta.hidden) return;
            meta.data.forEach((bar, index) => {
                const raw = Number(dataset.data[index]);
                if (!Number.isFinite(raw)) return;
                const value = Math.round(raw);
                if (pluginOptions && pluginOptions.hideZero && value === 0) return;
                const { x, y } = bar.getProps(['x', 'y'], true);
                const below = value < 0;
                ctx.save();
                ctx.fillStyle = 'white';
                ctx.font = '700 12px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = below ? 'top' : 'bottom';
                ctx.fillText(`${value}${suffix}`, x, below ? y + 4 : y - 4);
                ctx.restore();
            });
        });
    }
};

// Porcentaje de cada porción en gráficas de quesito
const piePercentLabelsPlugin = {
    id: 'piePercentLabels',
    afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const dataset = chart.data.datasets[0];
        if (!dataset) return;
        const values = (dataset.data || []).map(Number);
        const total = values.reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0);
        if (total <= 0) return;
        const meta = chart.getDatasetMeta(0);
        if (!meta || meta.hidden) return;
        meta.data.forEach((arc, index) => {
            const value = values[index];
            if (!Number.isFinite(value) || value <= 0) return;
            const pct = Math.round((value / total) * 100);
            if (pct < 1) return;
            const props = arc.getProps(['x', 'y', 'startAngle', 'endAngle', 'outerRadius', 'innerRadius'], true);
            const sliceAngle = props.endAngle - props.startAngle;
            if (sliceAngle < 0.22) return;
            const angle = (props.startAngle + props.endAngle) / 2;
            const radius = props.innerRadius + (props.outerRadius - props.innerRadius) * 0.62;
            const x = props.x + Math.cos(angle) * radius;
            const y = props.y + Math.sin(angle) * radius;
            const text = `${pct}%`;
            const sliceColor = Array.isArray(dataset.backgroundColor) ? dataset.backgroundColor[index] : dataset.backgroundColor;
            const labelColors = pieSliceLabelColors(sliceColor);
            ctx.save();
            ctx.font = '700 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.lineWidth = 3;
            ctx.strokeStyle = labelColors.stroke;
            ctx.fillStyle = labelColors.fill;
            ctx.strokeText(text, x, y);
            ctx.fillText(text, x, y);
            ctx.restore();
        });
    }
};

// Gráfica de barras: Distancia total por año (independiente del filtro de período)
function updateTotalDistanceByYearChart() {
    const ctx = document.getElementById('totalDistanceByYearChart');
    if (!ctx) return;

    const { years } = getAvailableStatsYears();
    const labels = [...years].sort((a, b) => a - b);
    const data = labels.map(() => 0);

    (sessions || []).forEach(s => {
        if (!s || !s.date) return;
        const y = new Date(s.date + 'T00:00:00').getFullYear();
        const idx = labels.indexOf(y);
        if (idx < 0) return;
        data[idx] += s.distance || 0;
    });

    if (charts.totalDistanceByYearChart) {
        charts.totalDistanceByYearChart.destroy();
    }

    charts.totalDistanceByYearChart = new Chart(ctx, {
        type: 'bar',
        plugins: [barValueLabelsPlugin],
        data: {
            labels: labels.map(String),
            datasets: [{
                label: 'Km',
                data: data,
                backgroundColor: 'rgba(255, 255, 255, 0.7)',
                borderColor: 'rgba(255, 255, 255, 0.9)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: {
                padding: { top: 22 }
            },
            plugins: {
                legend: {
                    display: false
                },
                barValueLabels: {
                    suffix: ' km'
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grace: '12%',
                    display: false,
                    ticks: { display: false },
                    grid: { display: false },
                    border: { display: false }
                },
                x: {
                    ticks: { color: 'white' },
                    grid: { display: false }
                }
            }
        }
    });
}

// Gráfica de barras: Desnivel total (+/-) por año (independiente del filtro de período)
function updateTotalElevationByYearChart() {
    const ctx = document.getElementById('totalElevationByYearChart');
    if (!ctx) return;

    const { years } = getAvailableStatsYears();
    const labels = [...years].sort((a, b) => a - b);
    const gainData = labels.map(() => 0);
    const lossData = labels.map(() => 0);

    (sessions || []).forEach(s => {
        if (!s || !s.date) return;
        const y = new Date(s.date + 'T00:00:00').getFullYear();
        const idx = labels.indexOf(y);
        if (idx < 0) return;
        gainData[idx] += s.elevationGain || 0;
        lossData[idx] += s.elevationLoss || 0;
    });

    if (charts.totalElevationByYearChart) {
        charts.totalElevationByYearChart.destroy();
    }

    charts.totalElevationByYearChart = new Chart(ctx, {
        type: 'bar',
        plugins: [barValueLabelsPlugin],
        data: {
            labels: labels.map(String),
            datasets: [{
                label: 'Desnivel + (m)',
                data: gainData,
                backgroundColor: 'rgba(255, 255, 255, 0.7)',
                borderColor: 'rgba(255, 255, 255, 0.9)',
                borderWidth: 2
            }, {
                label: 'Desnivel - (m)',
                data: lossData.map(v => -v),
                backgroundColor: 'rgba(239, 68, 68, 0.85)',
                borderColor: 'rgb(239, 68, 68)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: {
                padding: { top: 20, bottom: 20 }
            },
            plugins: {
                legend: {
                    display: false
                },
                barValueLabels: {
                    suffix: ' m',
                    hideZero: true
                }
            },
            scales: {
                y: {
                    stacked: true,
                    grace: '18%',
                    display: false,
                    ticks: { display: false },
                    grid: { display: false },
                    border: { display: false }
                },
                x: {
                    stacked: true,
                    ticks: { color: 'white', maxRotation: 45 },
                    grid: { display: false }
                }
            }
        }
    });
}

// Gráfica de barras: Desnivel acumulado (+/-) por mes del año seleccionado (independiente del filtro de período)
function updateTotalElevationYearChart() {
    const ctx = document.getElementById('totalElevationChart');
    if (!ctx) return;

    const labels = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const gainData = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const lossData = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

    (sessions || []).forEach(s => {
        if (!s || !s.date) return;
        const d = new Date(s.date + 'T00:00:00');
        if (d.getFullYear() !== totalElevationSelectedYear) return;
        const m = d.getMonth();
        gainData[m] += s.elevationGain || 0;
        lossData[m] += s.elevationLoss || 0;
    });

    if (charts.totalElevationChart) {
        charts.totalElevationChart.destroy();
    }

    charts.totalElevationChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: `Desnivel + (m) (${totalElevationSelectedYear})`,
                data: gainData,
                backgroundColor: 'rgba(255, 255, 255, 0.7)',
                borderColor: 'rgba(255, 255, 255, 0.9)',
                borderWidth: 2
            }, {
                label: `Desnivel - (m) (${totalElevationSelectedYear})`,
                data: lossData.map(v => -v),
                backgroundColor: 'rgba(239, 68, 68, 0.85)',
                borderColor: 'rgb(239, 68, 68)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    stacked: true,
                    ticks: { color: 'white' },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                },
                x: {
                    stacked: true,
                    ticks: { color: 'white', maxRotation: 45 },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                }
            }
        }
    });
}

// Gráfica de evolución de distancia
function updateDistanceChart(sessions) {
    const ctx = document.getElementById('distanceChart');
    if (!ctx) return;
    
    // Ordenar sesiones por fecha
    const sortedSessions = [...sessions].sort((a, b) => new Date(a.date) - new Date(b.date));
    
    const labels = sortedSessions.map(s => {
        const date = new Date(s.date + 'T00:00:00');
        return date.toLocaleDateString('es-ES', { month: 'short', day: 'numeric' });
    });
    
    const distances = sortedSessions.map(s => s.distance);
    
    if (charts.distanceChart) {
        charts.distanceChart.destroy();
    }
    
    charts.distanceChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Distancia (km)',
                data: distances,
                borderColor: 'rgba(255, 255, 255, 0.9)',
                backgroundColor: 'rgba(255, 255, 255, 0.2)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: 'white' }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { color: 'white' },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                },
                x: {
                    ticks: { color: 'white' },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                }
            }
        }
    });
}

// Gráfica de tipos de entrenamiento (pie chart) por año (independiente del filtro de período)
function updateTypeYearChart() {
    const ctx = document.getElementById('typeChart');
    if (!ctx) return;
    
    const typeCounts = {
        'entrenamiento': 0,
        'series': 0,
        'carrera': 0
    };
    
    (sessions || []).forEach(session => {
        if (!session || !session.date) return;
        const d = new Date(session.date + 'T00:00:00');
        if (d.getFullYear() !== typeSelectedYear) return;
        const t = (session.type === 'rodaje' || session.type === 'tirada-larga') ? 'entrenamiento' : (session.type === 'ritmo-carrera' ? 'carrera' : session.type);
        if (typeCounts.hasOwnProperty(t)) typeCounts[t]++;
    });
    
    const labels = ['Entrenamiento', 'Series', 'Carrera'];
    const data = [
        typeCounts['entrenamiento'],
        typeCounts['series'],
        typeCounts['carrera']
    ];
    
    if (charts.typeChart) {
        charts.typeChart.destroy();
    }
    
    charts.typeChart = new Chart(ctx, {
        type: 'pie',
        plugins: [piePercentLabelsPlugin],
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: [
                    '#F97316', // Entrenamiento — naranja
                    '#F1C40F', // Series — amarillo
                    '#FFFFFF'  // Carrera — blanco
                ],
                borderColor: 'rgba(255, 255, 255, 0.9)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: 'white', padding: 15 }
                }
            }
        }
    });
}

function pieSliceLabelColors(color) {
    const hex = typeof color === 'string' ? color.trim() : '';
    const match = /^#([0-9a-f]{6})$/i.exec(hex);
    if (!match) return { fill: 'white', stroke: 'rgba(20, 60, 110, 0.55)' };
    const n = parseInt(match[1], 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (luminance > 0.7) return { fill: '#1B3A4B', stroke: 'rgba(255, 255, 255, 0.92)' };
    return { fill: 'white', stroke: 'rgba(20, 60, 110, 0.55)' };
}

function normalizeLocationName(name) {
    return String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

const LOCATION_FIXED_COLORS = {
    gijon: '#E74C3C',
    colunga: '#87CEEB'
};

// Paleta de colores para gráfico de lugares (pie)
const LOCATIONS_CHART_COLORS = [
    '#1B4F72', // azul
    '#E74C3C', // rojo
    '#117A65', // verde azulado
    '#B7950B', // dorado
    '#2C3E50', // carbón
    '#1E8449', // verde
    '#A04000', // terracota
    '#5D6D7E', // pizarra
    '#1A5276', // azul medio
    '#922B21', // granate
    '#0E6655', // verde oscuro
    '#7E5109', // ocre
    '#34495E', // grafito
    '#C0392B', // rojo oscuro
    '#1B4F4A', // petróleo
    '#6E2C00'  // marrón
];

// Gráfica de lugares (pie) por año
function updateLocationsYearChart() {
    const ctx = document.getElementById('locationsChart');
    if (!ctx) return;

    const countsByLocation = {};
    (sessions || []).forEach(session => {
        if (!session || !session.date) return;
        const d = new Date(session.date + 'T00:00:00');
        if (d.getFullYear() !== locationsSelectedYear) return;
        const loc = getSessionLocation(session);
        const key = (loc && loc.trim()) ? loc.trim() : 'Sin lugar';
        countsByLocation[key] = (countsByLocation[key] || 0) + 1;
    });

    const labels = Object.keys(countsByLocation).sort((a, b) => countsByLocation[b] - countsByLocation[a]);
    const data = labels.map(l => countsByLocation[l]);
    const reservedColors = new Set(Object.values(LOCATION_FIXED_COLORS).map(c => c.toLowerCase()));
    const genericColors = LOCATIONS_CHART_COLORS.filter(c => !reservedColors.has(c.toLowerCase()));
    let genericIndex = 0;
    const colors = labels.map(label => {
        const fixed = LOCATION_FIXED_COLORS[normalizeLocationName(label)];
        if (fixed) return fixed;
        const color = genericColors[genericIndex % genericColors.length];
        genericIndex++;
        return color;
    });

    if (charts.locationsChart) charts.locationsChart.destroy();

    if (labels.length === 0) {
        charts.locationsChart = new Chart(ctx, {
            type: 'pie',
            data: {
                labels: ['Sin datos'],
                datasets: [{
                    data: [1],
                    backgroundColor: ['rgba(255, 255, 255, 0.3)'],
                    borderColor: 'rgba(255, 255, 255, 0.5)',
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom', labels: { color: 'white', padding: 15 } }
                }
            }
        });
        return;
    }

    charts.locationsChart = new Chart(ctx, {
        type: 'pie',
        plugins: [piePercentLabelsPlugin],
        data: {
            labels: labels,
            datasets: [{
                data: data,
                backgroundColor: colors,
                borderColor: 'rgba(255, 255, 255, 0.9)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: 'white', padding: 15 }
                }
            }
        }
    });
}

function getSessionTimeMinutes(session) {
    if (!session) return 0;
    if (typeof session.timeInMinutes === 'number' && !isNaN(session.timeInMinutes)) return session.timeInMinutes;
    if (typeof session.time === 'string') return timeToMinutes(session.time);
    if (typeof session.time === 'number') return session.time;
    return 0;
}

// Evolución del ritmo por mes del año seleccionado (independiente del filtro de período)
function updatePaceYearChart() {
    const ctx = document.getElementById('paceChart');
    if (!ctx) return;

    const labels = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const totalKmByMonth = Array(12).fill(0);
    const totalMinByMonth = Array(12).fill(0);

    (sessions || []).forEach(s => {
        if (!s || !s.date) return;
        if (isSessionTypeSeries(s)) return;
        const d = new Date(s.date + 'T00:00:00');
        if (d.getFullYear() !== paceSelectedYear) return;
        const km = s.distance || 0;
        if (km <= 0) return;
        const minutes = getSessionTimeMinutes(s);
        if (minutes <= 0) return;
        const m = d.getMonth();
        totalKmByMonth[m] += km;
        totalMinByMonth[m] += minutes;
    });

    const paceMinPerKm = totalKmByMonth.map((km, i) => (km > 0 ? (totalMinByMonth[i] / km) : null));

    if (charts.paceChart) charts.paceChart.destroy();

    charts.paceChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: `Ritmo (mm:ss/km) (${paceSelectedYear})`,
                data: paceMinPerKm,
                borderColor: 'rgba(255, 255, 255, 0.9)',
                backgroundColor: 'rgba(255, 255, 255, 0.2)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: 'white' }
                }
            },
            scales: {
                y: {
                    reverse: true, // Menor ritmo es mejor, así que invertimos el eje
                    ticks: {
                        color: 'white',
                        callback: (value) => {
                            const v = typeof value === 'number' ? value : parseFloat(value);
                            if (!isFinite(v)) return value;
                            const mins = Math.floor(v);
                            const secs = Math.round((v - mins) * 60);
                            return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
                        }
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                },
                x: {
                    ticks: { color: 'white' },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                }
            }
        }
    });
}

// Gráfica de desnivel acumulado
function updateElevationChart(sessions) {
    const ctx = document.getElementById('elevationChart');
    if (!ctx) return;
    
    // Ordenar sesiones por fecha
    const sortedSessions = [...sessions].sort((a, b) => new Date(a.date) - new Date(b.date));
    
    const labels = sortedSessions.map(s => {
        const date = new Date(s.date + 'T00:00:00');
        return date.toLocaleDateString('es-ES', { month: 'short', day: 'numeric' });
    });
    
    const elevationGain = sortedSessions.map(s => s.elevationGain || 0);
    const elevationLoss = sortedSessions.map(s => s.elevationLoss || 0);
    
    if (charts.elevationChart) {
        charts.elevationChart.destroy();
    }
    
    charts.elevationChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Desnivel + (m)',
                data: elevationGain,
                backgroundColor: 'rgba(255, 255, 255, 0.7)',
                borderColor: 'rgba(255, 255, 255, 0.9)',
                borderWidth: 2
            }, {
                label: 'Desnivel - (m)',
                data: elevationLoss.map(v => -v), // Negativo para mostrar hacia abajo
                backgroundColor: 'rgba(239, 68, 68, 0.85)',
                borderColor: 'rgb(239, 68, 68)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: { color: 'white' }
                }
            },
            scales: {
                y: {
                    ticks: { color: 'white' },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                },
                x: {
                    ticks: { color: 'white' },
                    grid: { color: 'rgba(255, 255, 255, 0.2)' }
                }
            }
        }
    });
}

// Formatear fecha
function formatDate(dateString) {
    const date = new Date(dateString + 'T00:00:00');
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return date.toLocaleDateString('es-ES', options);
}

// Escapar HTML para prevenir XSS
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Guardar sesiones en localStorage
function saveSessions() {
    localStorage.setItem('runningSessions', JSON.stringify(sessions));
}

// Cargar sesiones de localStorage
function loadSessions() {
    const saved = localStorage.getItem('runningSessions');
    if (saved) {
        sessions = JSON.parse(saved);
        // Migrar datos antiguos: convertir tiempo en minutos a formato hh:mm:ss
        sessions = sessions.map(session => {
            if (!session.timeInMinutes && typeof session.time === 'number') {
                // Es un dato antiguo con tiempo en minutos
                session.timeInMinutes = session.time;
                session.time = minutesToTime(session.time);
            } else if (!session.timeInMinutes && typeof session.time === 'string') {
                // Ya está en formato hh:mm:ss, calcular minutos
                session.timeInMinutes = timeToMinutes(session.time);
            }
            // Asegurar que los desniveles existan
            if (session.elevationGain === undefined) session.elevationGain = 0;
            if (session.elevationLoss === undefined) session.elevationLoss = 0;
            // Asegurar que el campo equipo exista
            if (session.equipo === undefined) session.equipo = '';
            // Migrar: campo localizacion desde notes si no existe
            if (!('localizacion' in session) || session.localizacion === undefined) {
                session.localizacion = (session.notes || '').trim();
            }
            return session;
        });
        saveSessions(); // Guardar datos migrados
        renderSessions();
    }
}

// Aplicar actualización: desregistrar SW, vaciar cachés y recargar (forzar versión nueva en móvil)
function applyUpdate() {
    sessionStorage.setItem('updateReloadTime', String(Date.now()));
    if ('serviceWorker' in navigator) {
        Promise.all([
            navigator.serviceWorker.getRegistrations().then(regs =>
                Promise.all(regs.map(r => r.unregister()))
            ),
            caches.keys().then(names => Promise.all(names.map(name => caches.delete(name))))
        ]).then(goToFreshPage).catch(goToFreshPage);
    } else {
        goToFreshPage();
    }
}

function goToFreshPage() {
    const url = window.location.origin + window.location.pathname + '?nocache=' + Date.now();
    window.location.href = url;
}

// Aviso de nueva versión (evita recarga automática y parpadeo 14/15)
function showUpdateBanner(serverVersion) {
    const key = 'updateBannerDismissed';
    if (sessionStorage.getItem(key)) return;
    let el = document.getElementById('updateBanner');
    if (!el) {
        el = document.createElement('div');
        el.id = 'updateBanner';
        el.className = 'update-banner';
        el.innerHTML = '<span class="update-banner-text">Nueva versión disponible<span id="updateBannerVersion"></span>. </span><button type="button" class="update-banner-btn" id="updateBannerBtn">Actualizar ahora</button>';
        document.body.insertBefore(el, document.body.firstChild);
        document.getElementById('updateBannerBtn').addEventListener('click', () => {
            sessionStorage.removeItem('updateReloadTime');
            applyUpdate();
        });
    }
    const verEl = document.getElementById('updateBannerVersion');
    if (verEl) verEl.textContent = serverVersion ? ` (v${serverVersion})` : '';
    el.style.display = 'flex';
}

// Configurar verificación de versiones (sin recarga automática para evitar parpadeo)
function setupVersionCheck() {
    const versionElement = document.getElementById('currentVersion');
    if (!versionElement) return;

    versionElement.textContent = `v${currentAppVersion}`;

    // No intentar applyUpdate justo después de una recarga por actualización (evita bucle)
    const reloadTime = sessionStorage.getItem('updateReloadTime');
    if (reloadTime && (Date.now() - parseInt(reloadTime, 10)) < 45000) {
        versionElement.textContent = `v${currentAppVersion} ✓`;
        versionElement.style.color = 'var(--secondary-color)';
        return;
    }
    sessionStorage.removeItem('updateReloadTime');

    fetch('./version.json?' + Date.now(), { cache: 'no-store' })
        .then(res => res.ok ? res.json() : null)
        .then(versionData => {
            if (!versionData || !versionData.version) return;
            const serverVersion = versionData.version;
            if (compareVersions(serverVersion, currentAppVersion) > 0) {
                showUpdateBanner(serverVersion);
                return;
            }
            versionElement.textContent = `v${currentAppVersion} ✓`;
            versionElement.style.color = 'var(--secondary-color)';
        })
        .catch(() => {});

    setInterval(() => {
        fetch('./version.json?' + Date.now(), { cache: 'no-store' })
            .then(res => res.ok ? res.json() : null)
            .then(versionData => {
                if (!versionData || !versionData.version) return;
                const serverVersion = versionData.version;
                if (compareVersions(serverVersion, currentAppVersion) > 0) showUpdateBanner(serverVersion);
            })
            .catch(() => {});
    }, 3600000);
}

// Comparar versiones (retorna: 1 si v1 > v2, -1 si v1 < v2, 0 si iguales)
function compareVersions(v1, v2) {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);
    const maxLength = Math.max(parts1.length, parts2.length);
    
    for (let i = 0; i < maxLength; i++) {
        const part1 = parts1[i] || 0;
        const part2 = parts2[i] || 0;
        if (part1 > part2) return 1;
        if (part1 < part2) return -1;
    }
    return 0;
}

// Configurar PWA
function setupPWA() {
    // Registrar service worker
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./service-worker.js?v=' + currentAppVersion)
                .then(registration => {
                    console.log('Service Worker registrado:', registration);
                    registration.update();
                    document.addEventListener('visibilitychange', () => {
                        if (document.visibilityState === 'visible') registration.update();
                    });
                })
                .catch(error => {
                    console.log('Error al registrar Service Worker:', error);
                });
        });
    }

    // Manejar instalación de PWA
    let deferredPrompt;
    const installPrompt = document.createElement('div');
    installPrompt.className = 'install-prompt';
    installPrompt.innerHTML = `
        <p>¿Instalar RunCode como app?</p>
        <button class="btn btn-primary btn-small" id="installBtn">Instalar</button>
        <button class="btn btn-danger btn-small" id="cancelInstall">Cancelar</button>
    `;
    document.body.appendChild(installPrompt);

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        installPrompt.classList.add('show');
    });

    document.getElementById('installBtn')?.addEventListener('click', async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            console.log('Resultado de instalación:', outcome);
            deferredPrompt = null;
            installPrompt.classList.remove('show');
        }
    });

    document.getElementById('cancelInstall')?.addEventListener('click', () => {
        installPrompt.classList.remove('show');
    });
}









