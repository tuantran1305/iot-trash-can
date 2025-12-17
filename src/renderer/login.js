const btnLogin = document.getElementById('btn-login');
const loginStatus = document.getElementById('login-status');

btnLogin.addEventListener('click', async () => {
  const username = document.getElementById('tb-user').value.trim();
  const password = document.getElementById('tb-pass').value.trim();

  if (!username || !password) {
    loginStatus.textContent = 'Vui lòng nhập đầy đủ thông tin';
    return;
  }

  loginStatus.textContent = 'Đang đăng nhập...';
  loginStatus.style.color = '#3b82f6';
  btnLogin.disabled = true;

  const res = await window.api.login(username, password);

  if (!res.ok) {
    loginStatus.textContent = 'Đăng nhập thất bại: ' + res.error;
    loginStatus.style.color = '#ef4444';
    btnLogin.disabled = false;
  }
  // On success, main window opens and login window closes automatically
});

// Allow Enter key to submit
document.getElementById('tb-pass').addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    btnLogin.click();
  }
});
