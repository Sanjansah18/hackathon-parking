// public/app.js
// Advanced frontend: slots, booking modal, auth, sockets, search, toasts, stats

// --- Helpers ---
const toastContainer = document.getElementById('toastContainer');
function showToast(title, text, timeout = 3000) {
  const id = Date.now();
  const el = document.createElement('div');
  el.className = 'toast-custom mb-2';
  el.innerHTML = `<div class="icon"><i class="fa-solid fa-bell"></i></div>
    <div>
      <div style="font-weight:600">${title}</div>
      <div style="font-size:.85rem;color:#445">${text}</div>
    </div>`;
  toastContainer.appendChild(el);
  setTimeout(()=> {
    el.style.opacity = 0;
    setTimeout(()=> el.remove(), 300);
  }, timeout);
}

// small fetch wrapper with optional auth
async function api(path, opts = {}) {
  opts.headers = opts.headers || {};
  const token = localStorage.getItem('token');
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  const res = await fetch(path, opts);
  const ct = res.headers.get('content-type') || '';
  let body = null;
  if (ct.includes('application/json')) body = await res.json();
  else body = await res.text();
  if (!res.ok) {
    // bubble up error
    throw body && body.error ? body.error : JSON.stringify(body);
  }
  return body;
}

// --- Socket.IO real-time ---
let socket;
function initSocket() {
  try {
    socket = io();
    socket.on('connect', () => console.log('socket connected'));
    socket.on('slot-updated', (data) => {
      // simply refetch slots to keep UI consistent
      fetchSlots();
      if (data && data.status === 'booked') showToast('Slot booked', `Slot ${data.slotNumber} was booked`);
      if (data && data.status === 'available') showToast('Slot freed', `Slot ${data.slotNumber} is now available`);
    });
    socket.on('reset', () => {
      fetchSlots();
      showToast('Reset', 'All slots have been reset');
    });
  } catch (e) {
    console.warn('Socket init failed', e);
  }
}

// --- UI elements / Bootstrap modal instances ---
const slotsRow = document.getElementById('slotsRow');
const statsEl = document.getElementById('stats');
const searchInput = document.getElementById('searchInput');

const bookingModalEl = document.getElementById('bookingModal');
const bookingModal = new bootstrap.Modal(bookingModalEl, { keyboard: true });
const modalSlotNum = document.getElementById('modalSlotNum');
const nameField = document.getElementById('nameField');
const vehicleField = document.getElementById('vehicleField');
const confirmBookingBtn = document.getElementById('confirmBookingBtn');
const bookingAlertArea = document.getElementById('bookingAlertArea');

const authModalEl = document.getElementById('authModal');
const authModal = new bootstrap.Modal(authModalEl, { keyboard: true });
const btnOpenAuth = document.getElementById('btnOpenAuth');
const authUser = document.getElementById('authUser');
const authPass = document.getElementById('authPass');
const btnRegister = document.getElementById('btnRegister');
const btnLogin = document.getElementById('btnLogin');
const authArea = document.getElementById('authArea');

// search debounce
let searchTerm = '';
let searchTimeout = null;
function debounceSearch(fn, delay = 300) {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(fn, delay);
}

// --- App state ---
let slots = []; // latest slots array
let filteredSlots = [];
let selectedSlot = null;

// --- Auth UI functions ---
function renderAuthArea() {
  const token = localStorage.getItem('token');
  if (token) {
    // show logout + small indicator
    authArea.innerHTML = `
      <div class="d-flex align-items-center gap-2">
        <span class="small-muted">Signed in</span>
        <button id="btnLogout" class="btn btn-outline-danger btn-sm">Logout</button>
      </div>
    `;
    document.getElementById('btnLogout').onclick = () => {
      localStorage.removeItem('token');
      showToast('Logged out', 'You have been logged out');
      renderAuthArea();
    };
  } else {
    authArea.innerHTML = `<button id="btnOpenAuth" class="btn btn-primary btn-sm">Login / Register</button>`;
    document.getElementById('btnOpenAuth').onclick = () => authModal.show();
  }
}

btnOpenAuth?.addEventListener?.('click', () => authModal.show());

btnRegister?.addEventListener?.('click', async () => {
  const u = authUser.value.trim(); const p = authPass.value.trim();
  if (!u || !p) return showToast('Error', 'Enter username and password');
  try {
    await fetch('/api/register', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ username: u, password: p })
    });
    showToast('Registered', 'Now login with your credentials');
  } catch (e) {
    showToast('Register failed', e.toString());
  }
});

btnLogin?.addEventListener?.('click', async () => {
  const u = authUser.value.trim(); const p = authPass.value.trim();
  if (!u || !p) return showToast('Error', 'Enter username and password');
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ username: u, password: p })
    });
    const j = await res.json();
    if (j.token) {
      localStorage.setItem('token', j.token);
      showToast('Logged in', `Welcome ${u}`);
      authModal.hide();
      renderAuthArea();
    } else {
      showToast('Login failed', 'Invalid credentials');
    }
  } catch (e) {
    showToast('Login failed', e.toString());
  }
});

// --- Fetch and render slots ---
async function fetchSlots() {
  try {
    // show minimal loading skeleton
    slotsRow.innerHTML = Array.from({length:8}).map(()=>`<div class="col-12 col-sm-6 col-md-4 col-lg-3"><div class="skeleton"></div></div>`).join('');
    const data = await api('/api/slots');
    slots = data || [];
    applySearchFilter();
    updateStats();
  } catch (err) {
    console.error('fetchSlots error', err);
    slotsRow.innerHTML = `<div class="col-12"><div class="alert alert-danger">Failed to load slots: ${err}</div></div>`;
  }
}

function applySearchFilter() {
  const q = (searchTerm || '').toLowerCase().trim();
  if (!q) filteredSlots = slots.slice();
  else {
    filteredSlots = slots.filter(s => {
      const slotText = `slot ${s.slotNumber} ${s.status}`.toLowerCase();
      // naive vehicle search: check bookings? we don't have vehicle in slot object. just search slot number for now
      return slotText.includes(q) || String(s.slotNumber).includes(q);
    });
  }
  renderSlots();
}

function renderSlots() {
  if (!filteredSlots.length) {
    slotsRow.innerHTML = `<div class="col-12"><div class="alert alert-info">No slots match your search.</div></div>`;
    return;
  }
  slotsRow.innerHTML = '';
  filteredSlots.forEach(s => {
    const col = document.createElement('div');
    col.className = 'col-12 col-sm-6 col-md-4 col-lg-3';
    const bookedClass = s.status === 'booked' ? 'bg-booked' : '';
    const statusBadge = s.status === 'available'
      ? `<span class="badge-status status-available">Available</span>`
      : `<span class="badge-status status-booked">Booked</span>`;

    col.innerHTML = `
      <div class="card card-slot ${bookedClass}">
        <div class="card-body text-center">
          <h5 class="card-title mb-1">Slot ${s.slotNumber}</h5>
          <div class="mb-2">${statusBadge}</div>
          <div class="d-grid gap-2">
            ${s.status === 'available' ? `<button class="btn btn-sm btn-primary" data-slot="${s.slotNumber}" onclick="openBooking(${s.slotNumber})">Book Now</button>` : `<button class="btn btn-sm btn-warning" data-slot="${s.slotNumber}" onclick="cancelBooking(${s.slotNumber})">Cancel</button>`}
          </div>
        </div>
      </div>
    `;
    slotsRow.appendChild(col);
  });
}

// attach openBooking to window so inline onclick works
window.openBooking = function(slotNumber) {
  selectedSlot = slotNumber;
  modalSlotNum.textContent = slotNumber;
  nameField.value = '';
  vehicleField.value = '';
  bookingAlertArea.innerHTML = '';
  bookingModal.show();
};

// confirm booking
confirmBookingBtn.addEventListener('click', async () => {
  const name = nameField.value.trim();
  const vehicle = vehicleField.value.trim();
  const token = localStorage.getItem('token');
  if (!token) {
    bookingAlertArea.innerHTML = `<div class="alert alert-warning">Please login first.</div>`;
    return;
  }
  if (!name || !vehicle) {
    bookingAlertArea.innerHTML = `<div class="alert alert-danger">Enter name and vehicle number.</div>`;
    return;
  }
  try {
    await api('/api/book', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ slotNumber: selectedSlot, name, vehicleNumber: vehicle })
    });
    bookingModal.hide();
    showToast('Booked', `Slot ${selectedSlot} booked successfully`);
    fetchSlots();
  } catch (e) {
    bookingAlertArea.innerHTML = `<div class="alert alert-danger">${e}</div>`;
  }
});

// cancel booking
window.cancelBooking = async function(slotNumber) {
  const token = localStorage.getItem('token');
  if (!token) return showToast('Error', 'Please login to cancel bookings');
  if (!confirm('Cancel booking for slot ' + slotNumber + '?')) return;
  try {
    await api('/api/cancel', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ slotNumber })
    });
    showToast('Cancelled', `Slot ${slotNumber} is now available`);
    fetchSlots();
  } catch (e) {
    showToast('Cancel failed', e);
  }
};

// --- Search handling ---
searchInput.addEventListener('input', (e) => {
  searchTerm = e.target.value;
  debounceSearch(() => applySearchFilter(), 250);
});

// --- Stats ---
function updateStats() {
  const total = slots.length;
  const booked = slots.filter(s => s.status === 'booked').length;
  const available = total - booked;
  statsEl.innerHTML = `<strong>${available}</strong> available / <span class="text-muted">${booked} booked</span>`;
}

// --- My Bookings link (quick visual state) ---
const myBookingsLink = document.getElementById('myBookingsLink');
myBookingsLink?.addEventListener?.('click', () => {
  // nothing special here — page will handle auth check
});

// --- Initial setup ---
renderAuthArea();
initSocket();
fetchSlots();

// expose a debug fetch for console if needed
window.__reloadSlots = fetchSlots;

