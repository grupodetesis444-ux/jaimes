// fiestas.js
// Página "solo fiestas".
// Intenta cargar eventos desde admin_api.php (POST action=list), si no existe, intenta data/events.json,
// si tampoco existe, usa datos de ejemplo embebidos.
// Compra: si admin_api.php está disponible se intentará llamar a action=sell; si no, se simula en localStorage.

/* Helper: elementos */
const listEl = document.getElementById('events-list');
const searchEl = document.getElementById('search');
const filterDateEl = document.getElementById('filter-date');
const statsEl = document.getElementById('overall-stats');
const yearEl = document.getElementById('year');

yearEl && (yearEl.textContent = new Date().getFullYear());

let EVENTS = []; // datos actuales
let apiAvailable = false; // si detectamos admin_api.php
const OVERRIDES_KEY = 'fiestas_overrides_v1'; // guarda ventas locales si no hay API

// Intenta llamar a admin_api.php con action=list (POST).
async function tryApiList() {
  try {
    const data = new FormData();
    data.append('action', 'list');
    const res = await fetch('admin_api.php', { method: 'POST', body: data });
    if (!res.ok) throw new Error('no api');
    const j = await res.json();
    if (j && j.ok && Array.isArray(j.events)) {
      apiAvailable = true;
      return j.events;
    }
    throw new Error('api response invalid');
  } catch (err) {
    apiAvailable = false;
    return null;
  }
}

// Intenta cargar data/events.json (GET)
async function tryJsonFile() {
  try {
    const res = await fetch('data/events.json');
    if (!res.ok) throw new Error('no json');
    const j = await res.json();
    if (j && Array.isArray(j.events)) return j.events;
    return null;
  } catch (err) {
    return null;
  }
}

// Valores de ejemplo si no hay fuente
function sampleEvents() {
  return [
    { id: 's1', name: 'Fiesta Playa Primavera', date: '2025-06-12', total: 300, sold: 180, price: 15.00, desc: 'Música, DJ y food trucks en la playa.' },
    { id: 's2', name: 'Noche Electrónica', date: '2025-07-05', total: 500, sold: 450, price: 22.50, desc: 'Line up internacional y zona VIP.' },
    { id: 's3', name: 'Rumba Urbana', date: '2025-05-20', total: 200, sold: 50, price: 10.00, desc: 'Ritmos latinos y ambiente familiar.' }
  ];
}

// Cargar overrides de localStorage (ventas simuladas)
function loadOverrides() {
  try {
    const raw = localStorage.getItem(OVERRIDES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}
function saveOverrides(obj) {
  try { localStorage.setItem(OVERRIDES_KEY, JSON.stringify(obj)); } catch(e) {}
}

// Aplicar overrides (solo aumenta sold)
function applyOverrides(events) {
  const o = loadOverrides();
  return events.map(ev => {
    const copy = Object.assign({}, ev);
    if (o[ev.id] != null) {
      // override holds sold count (absolute)
      copy.sold = o[ev.id];
      if (copy.sold > copy.total) copy.sold = copy.total;
    }
    return copy;
  });
}

// Renderizar lista y stats
function render(events) {
  EVENTS = events;
  listEl.innerHTML = '';
  if (!events || events.length === 0) {
    listEl.innerHTML = '<p style="color:#6b7280">No hay fiestas programadas.</p>';
    statsEl.textContent = '';
    return;
  }
  // stats: totales y entradas disponibles
  const totalTickets = events.reduce((s,e)=>s+Number(e.total||0),0);
  const soldTickets = events.reduce((s,e)=>s+Number(e.sold||0),0);
  const availTickets = totalTickets - soldTickets;
  statsEl.textContent = `Total eventos: ${events.length} • Entradas vendidas: ${soldTickets} • Disponibles: ${availTickets}`;

  events.forEach(ev => {
    const available = Math.max(0, (ev.total || 0) - (ev.sold || 0));
    const div = document.createElement('article');
    div.className = 'card';
    div.innerHTML = `
      <h3>${escapeHtml(ev.name)}</h3>
      <div class="meta">${escapeHtml(ev.date)} • ${escapeHtml(ev.desc || '')}</div>
      <div class="badges" aria-hidden="true">
        <span class="badge">Totales: ${ev.total}</span>
        <span class="badge">Vendidas: ${ev.sold}</span>
        <span class="badge">Disponibles: ${available}</span>
      </div>
      <div class="row">
        <div class="price">${Number(ev.price).toFixed(2)} €</div>
        <div class="actions">
          <button class="btn primary" data-id="${ev.id}" ${available<=0? 'disabled':''}>Comprar</button>
          <button class="btn ghost" onclick="alert('Contacto: organiza@fiestas.example')">Contacto</button>
        </div>
      </div>
    `;
    listEl.appendChild(div);
  });

  // listeners comprar
  listEl.querySelectorAll('.btn.primary').forEach(b => {
    b.addEventListener('click', () => {
      const id = b.getAttribute('data-id');
      openBuyModal(id);
    });
  });
}

// escape básico para insertar texto en HTML
function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, function(m){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]; });
}

/* Compra: modal y lógica */
const modal = document.getElementById('buy-modal');
const modalName = document.getElementById('buy-event-name');
const modalAvail = document.getElementById('buy-available');
const qtyInput = document.getElementById('buy-qty');
const statusEl = document.getElementById('buy-status');
let currentBuyId = null;

function openBuyModal(id) {
  const ev = EVENTS.find(x=>x.id===id);
  if (!ev) return;
  currentBuyId = id;
  modalName.textContent = ev.name;
  modalAvail.textContent = Math.max(0, (ev.total||0) - (ev.sold||0));
  qtyInput.value = 1;
  statusEl.textContent = '';
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden','false');
}

function closeBuyModal() {
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden','true');
  currentBuyId = null;
}

// confirmar compra
document.getElementById('confirm-buy').addEventListener('click', async () => {
  if (!currentBuyId) return;
  const qty = Math.max(1, parseInt(qtyInput.value,10) || 1);
  const ev = EVENTS.find(x=>x.id===currentBuyId);
  const available = Math.max(0, (ev.total||0) - (ev.sold||0));
  if (qty > available) {
    statusEl.textContent = 'No hay suficientes entradas disponibles.';
    return;
  }
  statusEl.textContent = 'Procesando...';

  // Si existe API, llamar a admin_api.php?action=sell
  if (apiAvailable) {
    try {
      const form = new FormData();
      form.append('action', 'sell');
      form.append('id', currentBuyId);
      form.append('qty', String(qty));
      const res = await fetch('admin_api.php', { method: 'POST', body: form });
      const j = await res.json();
      if (j && j.ok) {
        statusEl.textContent = 'Compra registrada.';
        // recargar desde API
        await loadAndRender();
        setTimeout(closeBuyModal, 900);
        return;
      } else {
        statusEl.textContent = 'Error en la compra: ' + (j.error || 'desconocido');
        return;
      }
    } catch (err) {
      statusEl.textContent = 'Error comunicando con el servidor.';
      return;
    }
  }

  // Si no hay API: simular en localStorage (persistente en este navegador)
  const overrides = loadOverrides();
  const currentSold = overrides[currentBuyId] != null ? overrides[currentBuyId] : (ev.sold || 0);
  const newSold = Math.min(ev.total || 0, currentSold + qty);
  overrides[currentBuyId] = newSold;
  saveOverrides(overrides);
  statusEl.textContent = 'Compra simulada (local).';
  // Reaplicar overrides y rerender
  const updated = applyOverrides(EVENTS);
  render(updated);
  setTimeout(closeBuyModal, 900);
});

document.getElementById('cancel-buy').addEventListener('click', closeBuyModal);
document.getElementById('buy-close').addEventListener('click', closeBuyModal);
modal.addEventListener('click', (e)=> { if (e.target === modal) closeBuyModal(); });

/* Filtros y búsqueda */
function applyFiltersAndRender(originalEvents) {
  const q = (searchEl.value || '').toLowerCase().trim();
  const filter = filterDateEl.value;

  const today = (new Date()).toISOString().slice(0,10);
  let filtered = originalEvents.filter(ev => {
    let ok = true;
    if (q) {
      const text = (ev.name + ' ' + (ev.desc||'')).toLowerCase();
      ok = text.includes(q);
    }
    if (ok && filter === 'upcoming') ok = ev.date >= today;
    if (ok && filter === 'past') ok = ev.date < today;
    return ok;
  });

  render(filtered);
}

searchEl.addEventListener('input', ()=> applyFiltersAndRender(EVENTS));
filterDateEl.addEventListener('change', ()=> applyFiltersAndRender(EVENTS));

/* Cargar datos: preferir API -> data/events.json -> samples. */
async function loadAndRender() {
  // try API
  const apiList = await tryApiList();
  if (apiList && apiAvailable) {
    const applied = applyOverrides(apiList);
    EVENTS = applied;
    applyFiltersAndRender(EVENTS);
    return;
  }

  // try file
  const jsonList = await tryJsonFile();
  if (jsonList) {
    const applied = applyOverrides(jsonList);
    EVENTS = applied;
    applyFiltersAndRender(EVENTS);
    return;
  }

  // fallback sample
  const sample = sampleEvents();
  const applied = applyOverrides(sample);
  EVENTS = applied;
  applyFiltersAndRender(EVENTS);
}

// inicio
loadAndRender();