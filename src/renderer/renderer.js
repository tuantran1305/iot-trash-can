const mapKeyToClass = {
  id1: 'Thẻ 1 - Lớp 6A',
  id2: 'Thẻ 2 - Lớp 6A',
};

function renderInfoTab(data) {
  // Update info tab with card data
  const card1 = data['id1'] || { point: 0, point_higher: 0 };
  const card2 = data['id2'] || { point: 0, point_higher: 0 };
  
  const card1Point = document.getElementById('card1-point');
  const card1Higher = document.getElementById('card1-higher');
  const card2Point = document.getElementById('card2-point');
  const card2Higher = document.getElementById('card2-higher');
  
  if (card1Point) card1Point.textContent = card1.point || 0;
  if (card1Higher) card1Higher.textContent = card1.point_higher || 0;
  if (card2Point) card2Point.textContent = card2.point || 0;
  if (card2Higher) card2Higher.textContent = card2.point_higher || 0;
}

function renderLeaderboard(data) {
  const arr = Object.keys(data).map(k => ({ key: k, name: mapKeyToClass[k] || k, val: data[k].point_higher || 0 }));
  arr.sort((a, b) => b.val - a.val);
  const medals = ['🥇', '🥈', '🥉'];
  
  // Find max value for chart scaling
  const maxVal = Math.max(...arr.map(e => e.val), 1);
  
  // Render chart
  const chartHtml = arr.map((e, i) => {
    const medal = i < 3 ? medals[i] : '';
    const percentage = (e.val / maxVal) * 100;
    return `
      <div class="chart-bar-container">
        <div class="chart-label">
          <span><span class="chart-medal">${medal}</span>${e.name}</span>
          <span>${e.val} điểm</span>
        </div>
        <div class="chart-bar-bg">
          <div class="chart-bar-fill" style="width: ${percentage}%"></div>
        </div>
      </div>
    `;
  }).join('');
  const chartEl = document.getElementById('chart');
  if (chartEl) chartEl.innerHTML = chartHtml;
  
  // Render list
  const listHtml = arr.map((e, i) => {
    const medal = i < 3 ? medals[i] : '';
    return `<li><strong>${medal} ${e.name}</strong><span>${e.val}</span></li>`;
  }).join('');
  const listEl = document.querySelector('.leaderboard-list');
  if (listEl) listEl.innerHTML = listHtml;
}

// Confirm popup before redeem
function confirmRedeem() {
  return new Promise((resolve) => {
    const ok = confirm('Xác nhận đổi quà?');
    resolve(ok);
  });
}

function setupRedeemButtons() {
  // Info page vouchers
  document.querySelectorAll('.voucher-large .btn-redeem').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const voucher = btn.closest('.voucher-large');
      const cost = parseInt(voucher.getAttribute('data-cost'), 10);
      const ok = await confirmRedeem();
      if (!ok) return;
      document.getElementById('status').textContent = 'Đang đổi voucher...';
      const res = await window.api.redeemVoucher('id1', cost);
      if (!res.ok) {
        alert('Đổi voucher thất bại: ' + res.error);
        document.getElementById('status').textContent = 'Lỗi: ' + res.error;
      } else {
        document.getElementById('status').textContent = 'Đã đổi voucher - điểm đã cập nhật';
      }
    });
  });
}

// Setup event listeners
window.api.onDataUpdate((data) => {
  renderInfoTab(data);
  renderLeaderboard(data);
  document.getElementById('status').textContent = 'Đã tải dữ liệu mới';
});

window.api.onError((err) => {
  document.getElementById('status').textContent = 'Lỗi ThingsBoard: ' + (err?.message || err);
});

// Refresh button
document.getElementById('refresh').addEventListener('click', async () => {
  document.getElementById('status').textContent = 'Đang làm mới...';
  const res = await window.api.refresh();
  if (!res.ok) {
    document.getElementById('status').textContent = 'Làm mới lỗi: ' + res.error;
  }
});

// Tabs - Handle tab switching
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', (e) => {
    e.preventDefault();
    console.log('Tab clicked:', tab.getAttribute('data-tab'));
    
    // Remove active from all tabs
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    // Add active to clicked tab
    tab.classList.add('active');
    
    // Hide all content
    document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    
    // Show selected content
    const tabName = tab.getAttribute('data-tab');
    const targetContent = document.getElementById(`tab-${tabName}`);
    if (targetContent) {
      targetContent.classList.remove('hidden');
    }
  });
});

// Logout button
const btnLogout = document.getElementById('btn-logout');
if (btnLogout) {
  btnLogout.addEventListener('click', async () => {
    const res = await window.api.logout();
    // Main window will close and login window opens
  });
}

// Initialize
setupRedeemButtons();
