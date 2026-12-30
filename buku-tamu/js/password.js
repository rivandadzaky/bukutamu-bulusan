(function () {
  'use strict';

  const mode = new URLSearchParams(location.search).get('mode');
  const forgot = mode === 'lupa';
  const recovery = mode === 'reset';
  const byId = id => document.getElementById(id);
  const form = byId('passwordForm');
  const title = byId('passwordTitle');
  const info = byId('passwordInfo');
  const error = byId('passwordError');
  const back = byId('passwordBack');
  const save = byId('savePassword');
  const email = byId('resetEmail');
  const current = byId('currentPassword');
  const password = byId('newPassword');
  const confirm = byId('confirmPassword');

  function enable(input) {
    input.disabled = false;
    input.parentElement.hidden = false;
  }

  async function init() {
    const hash = location.hash;
    if (hash) history.replaceState(null, '', location.pathname + location.search);
    title.textContent = forgot ? 'Lupa password?' : recovery ? 'Atur ulang password' : 'Ubah password';
    if (DB.isDemo && window.APP_CONFIG?.SUPABASE_URL) {
      info.textContent = 'Layanan akun tidak tersedia. Periksa koneksi lalu muat ulang halaman.';
      return;
    }
    if (forgot) {
      info.textContent = DB.isDemo
        ? 'Mode demo tanpa email. Masukkan ' + DB.demoAccount.email + ' untuk mengembalikan password bawaan di browser ini.'
        : 'Masukkan email admin untuk menerima tautan pengaturan ulang password.';
      save.textContent = DB.isDemo ? 'Pulihkan password demo' : 'Kirim tautan';
      enable(email);
    } else {
      if (recovery) {
        if (!(await DB.openRecovery(hash))) {
          info.textContent = 'Tautan tidak valid, sudah kedaluwarsa, atau akun tidak memiliki akses admin.';
          back.href = 'password.html?mode=lupa';
          back.textContent = 'Minta tautan baru';
          return;
        }
        info.textContent = 'Masukkan password baru untuk akun admin Anda.';
      } else {
        const session = await Auth.requireAdmin();
        if (!session) return;
        info.textContent = DB.isDemo ? 'Mode demo lokal. Jangan gunakan password asli.' : session.user.email;
        back.href = 'dashboard.html';
        back.textContent = 'Kembali ke dashboard';
        enable(current);
      }
      enable(password);
      enable(confirm);
    }
    form.hidden = false;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled || form.hidden) return;
    error.hidden = true;
    Utils.setButtonLoading(save, true);
    try {
      if (forgot) {
        await DB.requestPasswordReset(email.value.trim());
        info.textContent = DB.isDemo
          ? 'Password demo dipulihkan. Gunakan tombol Isi otomatis di halaman login.'
          : 'Jika email terdaftar, tautan akan dikirim. Periksa kotak masuk dan folder spam.';
      } else {
        if (password.value !== confirm.value) throw new Error('Konfirmasi password tidak cocok.');
        if (password.value === current.value) throw new Error('Password baru harus berbeda dari password saat ini.');
        await DB.changePassword(current.value, password.value, recovery);
        info.textContent = recovery ? 'Password berhasil diatur ulang. Silakan masuk dengan password baru.' : 'Password berhasil diubah.';
        if (recovery) await window.SB.auth.signOut({ scope: 'local' });
      }
      form.reset();
      form.hidden = true;
      back.focus();
    } catch (err) {
      error.textContent = err.message || 'Permintaan gagal. Silakan coba lagi.';
      error.hidden = false;
    } finally {
      Utils.setButtonLoading(save, false);
    }
  });

  init().catch(() => {
    info.textContent = 'Gagal memeriksa sesi. Periksa koneksi dan coba lagi.';
  });
})();
