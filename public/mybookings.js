// public/mybookings.js
// Fetches the logged-in user's bookings and allows canceling

const bookingsArea = document.getElementById('bookingsArea');
const refreshBtn = document.getElementById('refreshBtn');

async function getToken() {
  return localStorage.getItem('token');
}

function renderEmpty() {
  bookingsArea.innerHTML = '<div class="alert alert-info">No bookings found or you are not logged in.</div>';
}

async function fetchMyBookings() {
  const token = await getToken();
  if (!token) {
    renderEmpty();
    return;
  }

  bookingsArea.innerHTML = '<div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div>';

  try {
    const res = await fetch('/api/bookings', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) {
      const txt = await res.text();
      bookingsArea.innerHTML = `<div class="alert alert-danger">Failed to load bookings: ${txt}</div>`;
      return;
    }
    const data = await res.json();
    if (!data || data.length === 0) {
      renderEmpty();
      return;
    }

    let html = `<table class="table table-sm">
      <thead><tr><th>Slot</th><th>Name</th><th>Vehicle</th><th>Time</th><th>Action</th></tr></thead><tbody>`;
    data.forEach(b => {
      html += `<tr>
        <td>${b.slotNumber}</td>
        <td>${escapeHtml(b.name)}</td>
        <td>${escapeHtml(b.vehicleNumber)}</td>
        <td>${new Date(b.timestamp).toLocaleString()}</td>
        <td><button class="btn btn-sm btn-danger" data-slot="${b.slotNumber}" onclick="cancelBookingFromList(${b.slotNumber})">Cancel</button></td>
      </tr>`;
    });
    html += `</tbody></table>`;
    bookingsArea.innerHTML = html;
  } catch (e) {
    bookingsArea.innerHTML = `<div class="alert alert-danger">Error: ${e}</div>`;
  }
}

async function cancelBookingFromList(slotNumber) {
  if (!confirm('Cancel booking for slot ' + slotNumber + '?')) return;
  const token = await getToken();
  if (!token) {
    alert('Please log in first.');
    return;
  }
  try {
    const res = await fetch('/api/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ slotNumber })
    });
    if (!res.ok) {
      const txt = await res.text();
      alert('Cancel failed: ' + txt);
      return;
    }
    alert('Cancelled successfully');
    // refresh both bookings page and main slots (if open)
    fetchMyBookings();
    try { window.opener && window.opener.__reloadSlots && window.opener.__reloadSlots(); } catch {}
  } catch (e) {
    alert('Error: ' + e);
  }
}

// small helper to avoid XSS in rendering
function escapeHtml(s) {
  if (!s) return '';
  return s.replace(/[&<>"']/g, function(m){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]); });
}

refreshBtn?.addEventListener('click', fetchMyBookings);

// run on load
fetchMyBookings();
