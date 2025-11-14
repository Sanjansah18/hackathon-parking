// public/admin.js
const resetBtn = document.getElementById('resetBtn');
const adminPassInput = document.getElementById('adminPass');
const adminMsg = document.getElementById('adminMsg');
const slotsPreview = document.getElementById('slotsPreview');
const viewSlotsBtn = document.getElementById('viewSlotsBtn');

resetBtn.addEventListener('click', async () => {
  const pass = adminPassInput.value.trim();
  if (!pass) return alert('Enter admin password');
  if (!confirm('This will reset all slots and delete bookings. Continue?')) return;

  try {
    const res = await fetch('/api/admin/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminPassword: pass })
    });
    const j = await res.json();
    if (j.ok) {
      adminMsg.innerHTML = '<div class="alert alert-success">Reset successful.</div>';
      slotsPreview.innerHTML = '';
    } else {
      adminMsg.innerHTML = '<div class="alert alert-danger">Reset failed.</div>';
    }
  } catch (e) {
    adminMsg.innerHTML = `<div class="alert alert-danger">Error: ${e}</div>`;
  }
});

viewSlotsBtn.addEventListener('click', async () => {
  slotsPreview.innerHTML = '<div class="spinner-border" role="status"><span class="visually-hidden">Loading...</span></div>';
  try {
    const res = await fetch('/api/slots');
    const data = await res.json();
    if (!data) { slotsPreview.innerHTML = '<div>No data</div>'; return; }
    let html = '<div class="row g-2">';
    data.forEach(s => {
      html += `<div class="col-3"><div class="card p-2"><strong>Slot ${s.slotNumber}</strong><div class="small-muted">${s.status}</div></div></div>`;
    });
    html += '</div>';
    slotsPreview.innerHTML = html;
  } catch (e) {
    slotsPreview.innerHTML = `<div class="alert alert-danger">Failed to load slots: ${e}</div>`;
  }
});
