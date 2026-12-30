(function () {
  'use strict';

  const trash = new URLSearchParams(location.search).get('mode') === 'sampah';
  const byId = id => document.getElementById(id);
  const body = byId('recordsBody');
  const status = byId('recordsStatus');
  const prev = byId('prev');
  const next = byId('next');
  const reload = byId('reload');
  const size = 15;
  const headers = trash
    ? ['Dihapus (WIB)', 'Kunjungan', 'Nama', 'Asal instansi', 'Tujuan', 'Tindakan']
    : ['Waktu (WIB)', 'Admin', 'Aktivitas', 'ID kunjungan'];
  let page = 1;
  const labels = {
    masuk: 'Masuk', keluar: 'Permintaan keluar', password: 'Mengubah password',
    reset: 'Mengatur ulang password', tambah: 'Menambah kunjungan',
    edit: 'Mengedit kunjungan', hapus: 'Memindahkan ke Sampah',
    pulihkan: 'Memulihkan kunjungan', ekspor_tamu: 'Mengekspor buku tamu',
    ekspor_laporan: 'Mengekspor laporan',
  };
  const time = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'medium',
  });

  function addRow(item) {
    const row = body.insertRow();
    const values = trash
      ? [time.format(new Date(item.deleted_at)), Utils.formatDate(item.tanggal), item.nama, item.asal_instansi, item.tujuan]
      : [time.format(new Date(item.waktu)), item.admin_nama || item.admin_id, labels[item.aksi] || item.aksi, item.tamu_id || '—'];
    values.forEach((value, index) => {
      const cell = row.insertCell();
      cell.dataset.label = headers[index];
      cell.textContent = value;
    });

    if (!trash) return;
    const button = document.createElement('button');
    button.className = 'btn btn-primary btn-sm';
    button.textContent = 'Pulihkan';
    button.addEventListener('click', async () => {
      if (!window.confirm('Pulihkan kunjungan ' + item.nama + ' pada ' + Utils.formatDate(item.tanggal) + '?')) return;
      button.disabled = true;
      try {
        await DB.restoreTamu(item.id);
        Utils.toast('Kunjungan kembali ke buku tamu dan laporan.', 'success', 'Data dipulihkan');
        await load();
      } catch (err) {
        button.disabled = false;
        Utils.toast(err.message, 'error', 'Gagal memulihkan');
      }
    });
    const action = row.insertCell();
    action.className = 'restore-action';
    action.append(button);
  }

  async function load() {
    prev.disabled = next.disabled = reload.disabled = true;
    body.replaceChildren();
    status.textContent = 'Memuat data…';
    try {
      const { rows, total } = await DB.adminRecords(trash, page, size);
      const lastPage = Math.max(1, Math.ceil(total / size));
      if (page > lastPage) {
        page = lastPage;
        return await load();
      }
      rows.forEach(addRow);
      const start = (page - 1) * size;
      status.textContent = total
        ? (start + 1) + '–' + (start + rows.length) + ' dari ' + total
        : trash ? 'Sampah kosong.' : 'Belum ada aktivitas.';
      prev.disabled = page === 1;
      next.disabled = start + rows.length >= total;
    } catch (err) {
      status.textContent = err.message || 'Gagal memuat data.';
    } finally {
      reload.disabled = false;
    }
  }

  document.addEventListener('auth:ready', () => {
    byId('recordsTitle').textContent = trash ? 'Sampah' : 'Riwayat Aktivitas Admin';
    byId('recordsInfo').textContent = trash
      ? 'Pulihkan kunjungan agar kembali muncul di buku tamu, statistik, dan laporan.'
      : 'Aktivitas terbaru ditampilkan lebih dulu. Waktu menggunakan WIB.';
    for (const label of headers) {
      const th = document.createElement('th');
      th.textContent = label;
      byId('recordsHead').append(th);
    }
    prev.onclick = () => { page--; load(); };
    next.onclick = () => { page++; load(); };
    reload.onclick = load;
    load();
  });
})();
