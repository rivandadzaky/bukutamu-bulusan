/* Halaman admin: pengelolaan data buku tamu. */
(function () {
  'use strict';

  const U = window.Utils;
  const state = {
    search: '',
    from: '',
    to: '',
    page: 1,
    pageSize: 10,
    total: 0,
    rows: [],
    requestId: 0,
  };

  let els = {};

  function cacheElements() {
    els = {
      search: document.getElementById('tamuSearch'),
      resultCount: document.getElementById('resultCount'),
      quickDates: document.querySelectorAll('#quickDates button'),
      from: document.getElementById('filterFrom'),
      to: document.getElementById('filterTo'),
      reset: document.getElementById('resetFilter'),
      refresh: document.getElementById('refreshBtn'),
      exportBtn: document.getElementById('exportBtn'),
      tbody: document.getElementById('tamuBody'),
      empty: document.getElementById('tamuEmpty'),
      tableWrap: document.getElementById('tamuTableWrap'),
      pagination: document.getElementById('pagination'),
      pageInfo: document.getElementById('pageInfo'),
      dataInfo: document.getElementById('dataInfo'),
      pageSize: document.getElementById('pageSize'),
      editModal: document.getElementById('editModal'),
      editForm: document.getElementById('editForm'),
      editCancel: document.getElementById('editCancel'),
      editClose: document.getElementById('editClose'),
      editSave: document.getElementById('editSave'),
      deleteModal: document.getElementById('deleteModal'),
      deleteName: document.getElementById('deleteName'),
      deleteMeta: document.getElementById('deleteMeta'),
      deleteCancel: document.getElementById('deleteCancel'),
      deleteClose: document.getElementById('deleteClose'),
      deleteConfirm: document.getElementById('deleteConfirm'),
    };
  }

  let previousFocus;

  function openModal(modal) {
    if (!modal) return;
    previousFocus = document.activeElement;
    document.querySelector('.admin-shell').inert = true;
    modal.addEventListener('keydown', U.cycleFocus);
    modal.inert = false;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    // Paksa reflow agar transisi CSS tetap berjalan tanpa requestAnimationFrame.
    void modal.offsetWidth;
    modal.classList.add('is-open');
    const focusable = modal.querySelector('input, button, select, textarea');
    if (focusable) focusable.focus();
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.removeEventListener('keydown', U.cycleFocus);
    modal.inert = true;
    modal.classList.remove('is-open');
    document.body.style.overflow = '';
    document.querySelector('.admin-shell').inert = false;
    previousFocus?.focus();
    setTimeout(() => {
      if (!modal.classList.contains('is-open')) modal.hidden = true;
    }, 180);
  }

  function showTableLoading() {
    els.empty.hidden = true;
    els.tableWrap.hidden = false;
    els.tbody.innerHTML = Array.from({ length: Math.min(state.pageSize, 6) }).map(() => `
      <tr class="skeleton-row"><td colspan="7"><span class="skeleton-line"></span></td></tr>`).join('');
    if (els.pagination) els.pagination.hidden = true;
  }

  function renderRows() {
    const { rows, page, pageSize, total } = state;

    if (!rows.length) {
      els.tableWrap.hidden = true;
      els.empty.hidden = false;
      const hasFilter = !!(state.search || state.from || state.to);
      els.empty.querySelector('h3').textContent = hasFilter ? 'Data tamu tidak ditemukan' : 'Belum ada data buku tamu';
      els.empty.querySelector('p').textContent = hasFilter
        ? 'Coba ubah kata kunci pencarian atau rentang tanggal yang dipilih.'
        : 'Data akan muncul di sini setelah tamu mengisi buku tamu.';
      if (els.pagination) els.pagination.hidden = true;
      if (els.dataInfo) els.dataInfo.textContent = '';
      if (els.pageInfo) els.pageInfo.textContent = '';
      return;
    }

    els.empty.hidden = true;
    els.tableWrap.hidden = false;

    els.tbody.innerHTML = rows.map((row, index) => {
      const no = (page - 1) * pageSize + index + 1;
      return `
        <tr>
          <td class="col-no">${no}</td>
          <td class="col-date" data-label="Kunjungan">
            <span class="cell-strong">${U.formatDate(row.tanggal)}</span>
            <small>${U.DAYS[U.parseISO(row.tanggal).getDay()]}</small>
          </td>
          <td data-label="Nama"><span class="cell-strong">${U.escapeHtml(row.nama)}</span></td>
          <td data-label="Asal instansi">${U.escapeHtml(row.asal_instansi)}</td>
          <td class="col-tujuan" data-label="Tujuan">${U.escapeHtml(row.tujuan)}</td>
          <td class="col-time" data-label="Dicatat"><span>${U.formatDateTime(row.created_at)}</span></td>
          <td class="row-tools">
            <div class="row-actions">
              <button type="button" class="icon-btn" data-action="edit" data-id="${row.id}" title="Edit data" aria-label="Edit data ${U.escapeHtml(row.nama)}">${U.icon('edit', 17)}</button>
              <button type="button" class="icon-btn icon-btn-danger" data-action="delete" data-id="${row.id}" title="Hapus data" aria-label="Hapus data ${U.escapeHtml(row.nama)}">${U.icon('trash', 17)}</button>
            </div>
          </td>
        </tr>`;
    }).join('');

    const startNo = (page - 1) * pageSize + 1;
    const endNo = Math.min(page * pageSize, total);
    if (els.dataInfo) els.dataInfo.textContent = `Menampilkan ${startNo}–${endNo} dari ${U.formatNumber(total)} data`;
    if (els.pageInfo) els.pageInfo.textContent = `Halaman ${page} dari ${Math.max(1, Math.ceil(total / pageSize))}`;
    renderPagination();
  }

  function renderPagination() {
    if (!els.pagination) return;
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    if (state.total === 0) {
      els.pagination.hidden = true;
      return;
    }
    els.pagination.hidden = false;

    const current = state.page;
    let start = Math.max(1, Math.min(current - 2, totalPages - 4));
    const end = Math.min(totalPages, start + 4);
    if (end - start < 4) start = Math.max(1, end - 4);

    const parts = [];
    parts.push(`<button type="button" class="page-btn page-nav" data-page="${current - 1}" ${current === 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">‹</button>`);

    if (start > 1) {
      parts.push(`<button type="button" class="page-btn" data-page="1">1</button>`);
      if (start > 2) parts.push('<span class="page-ellipsis">…</span>');
    }
    for (let page = start; page <= end; page += 1) {
      parts.push(`<button type="button" class="page-btn ${page === current ? 'is-active' : ''}" data-page="${page}" ${page === current ? 'aria-current="page"' : ''}>${page}</button>`);
    }
    if (end < totalPages) {
      if (end < totalPages - 1) parts.push('<span class="page-ellipsis">…</span>');
      parts.push(`<button type="button" class="page-btn" data-page="${totalPages}">${totalPages}</button>`);
    }
    parts.push(`<button type="button" class="page-btn page-nav" data-page="${current + 1}" ${current === totalPages ? 'disabled' : ''} aria-label="Halaman berikutnya">›</button>`);

    els.pagination.innerHTML = parts.join('');
  }

  async function loadData() {
    const request = ++state.requestId;
    state.total = 0;
    state.rows = [];
    state.search = els.search.value.trim();
    updatePeriod();
    if (state.from && state.to && state.from > state.to) {
      els.resultCount.textContent = 'Periksa tanggal';
      els.exportBtn.disabled = true;
      els.tableWrap.hidden = true;
      els.empty.hidden = false;
      els.empty.querySelector('h3').textContent = 'Rentang tanggal tidak valid';
      els.empty.querySelector('p').textContent = 'Pilih tanggal akhir yang sama atau setelah tanggal awal.';
      els.dataInfo.textContent = '';
      els.pagination.hidden = true;
      return;
    }
    els.resultCount.textContent = 'Memuat data…';
    els.exportBtn.disabled = true;
    els.dataInfo.textContent = '';
    showTableLoading();
    try {
      const result = await DB.listTamu({
        search: state.search,
        from: state.from,
        to: state.to,
        page: state.page,
        pageSize: state.pageSize,
      });
      if (request !== state.requestId) return;
      state.rows = result.rows;
      state.total = result.total;
      els.resultCount.textContent = U.formatNumber(state.total) + ' kunjungan';
      if (!els.exportBtn.classList.contains('is-loading')) els.exportBtn.disabled = !state.total;

      if (state.rows.length === 0 && state.page > 1) {
        state.page = Math.max(1, Math.ceil(result.total / state.pageSize));
        return loadData();
      }
      renderRows();
    } catch (err) {
      if (request !== state.requestId) return;
      els.resultCount.textContent = 'Data tidak tersedia';
      els.tbody.innerHTML = '';
      els.tableWrap.hidden = true;
      els.empty.hidden = false;
      els.empty.querySelector('h3').textContent = 'Gagal memuat data';
      els.empty.querySelector('p').textContent = err.message || 'Terjadi kesalahan saat memuat data.';
      U.toast(err.message || 'Gagal memuat data.', 'error', 'Gagal memuat data');
    }
  }

  function findRow(id) {
    return state.rows.find((row) => String(row.id) === String(id));
  }

  function openEdit(row) {
    if (!row) return;
    const form = els.editForm;
    U.clearFieldErrors(form);
    document.getElementById('editId').value = row.id;
    form.elements.tanggal.value = String(row.tanggal).slice(0, 10);
    form.elements.nama.value = row.nama;
    form.elements.asal_instansi.value = row.asal_instansi;
    form.elements.tujuan.value = row.tujuan;
    openModal(els.editModal);
  }

  function openDelete(row) {
    if (!row) return;
    els.deleteName.textContent = row.nama;
    els.deleteMeta.textContent = `${U.formatDate(row.tanggal, 'long')} · ${row.asal_instansi}`;
    els.deleteConfirm.dataset.id = row.id;
    openModal(els.deleteModal);
  }

  function validateEditField(name) {
    const input = els.editForm.elements[name];
    const value = input.value.trim();
    let message = '';
    if (name === 'tanggal') {
      if (!input.value || !/^\d{4}-\d{2}-\d{2}$/.test(input.value) || isNaN(U.parseISO(input.value).getTime())) {
        message = 'Tanggal wajib diisi dengan format yang valid.';
      }
    } else if (!value) {
      message = `${input.dataset.label || 'Kolom ini'} wajib diisi.`;
    } else if (value.length < 2) {
      message = 'Minimal 2 karakter.';
    }
    U.setFieldError(els.editForm, name, message);
    return !message;
  }

  function periods() {
    const today = U.todayISO();
    const year = today.slice(0, 4);
    return {
      semua: ['', ''],
      hari: [today, today],
      pekan: [U.addDays(today, -6), today],
      bulan: [U.startOfMonth(today), U.endOfMonth(today)],
      tahun: [year + '-01-01', year + '-12-31'],
    };
  }

  function updatePeriod() {
    const ranges = periods();
    const params = new URLSearchParams();
    let active;
    els.quickDates.forEach(button => {
      const key = button.dataset.period;
      const [from, to] = ranges[key];
      const selected = from === state.from && to === state.to;
      if (selected) active = key;
      button.setAttribute('aria-pressed', String(selected));
    });
    if (active && active !== 'semua') params.set('periode', active);
    if (!active) {
      if (state.from) params.set('dari', state.from);
      if (state.to) params.set('sampai', state.to);
    }
    const query = params.toString();
    if (location.search.slice(1) !== query) {
      history.replaceState(null, '', location.pathname + (query ? '?' + query : ''));
    }
  }

  function applyRange(from, to) {
    els.from.value = from;
    els.to.value = to;
    state.from = els.from.value;
    state.to = els.to.value;
    state.page = 1;
  }

  function initFilters() {
    const params = new URLSearchParams(location.search);
    const preset = params.get('periode');
    const ranges = periods();
    if (Object.hasOwn(ranges, preset)) applyRange(...ranges[preset]);
    else applyRange(params.get('dari') || '', params.get('sampai') || '');
    els.quickDates.forEach(button => button.addEventListener('click', () => {
      applyRange(...periods()[button.dataset.period]);
      loadData();
    }));
    if (els.search) {
      els.search.addEventListener('input', U.debounce(() => {
        state.search = els.search.value.trim();
        state.page = 1;
        loadData();
      }, 350));
    }
    if (els.from) {
      els.from.addEventListener('change', () => {
        state.from = els.from.value;
        state.page = 1;
        loadData();
      });
    }
    if (els.to) {
      els.to.addEventListener('change', () => {
        state.to = els.to.value;
        state.page = 1;
        loadData();
      });
    }
    if (els.reset) {
      els.reset.addEventListener('click', () => {
        applyRange('', '');
        if (els.search) els.search.value = '';
        loadData();
      });
    }
    if (els.refresh) {
      els.refresh.addEventListener('click', () => loadData());
    }
    if (els.pageSize) {
      els.pageSize.addEventListener('change', () => {
        state.pageSize = Number(els.pageSize.value) || 10;
        state.page = 1;
        loadData();
      });
    }
    if (els.pagination) {
      els.pagination.addEventListener('click', (event) => {
        const button = event.target.closest('[data-page]');
        if (!button || button.disabled) return;
        const page = Number(button.dataset.page);
        const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
        if (!page || page === state.page || page < 1 || page > totalPages) return;
        state.page = page;
        loadData();
        window.scrollTo({ top: 0 });
      });
    }
  }

  function initTableActions() {
    if (!els.tbody) return;
    els.tbody.addEventListener('click', (event) => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const row = findRow(button.dataset.id);
      if (!row) return;
      if (button.dataset.action === 'edit') openEdit(row);
      if (button.dataset.action === 'delete') openDelete(row);
    });
  }

  function initModals() {
    if (els.editForm) {
      els.editForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const fields = ['tanggal', 'nama', 'asal_instansi', 'tujuan'];
        const valid = fields.map(validateEditField).every(Boolean);
        if (!valid) {
          const firstInvalid = els.editForm.querySelector('.is-invalid');
          if (firstInvalid) firstInvalid.focus();
          return;
        }

        const id = document.getElementById('editId').value;
        const payload = {
          tanggal: els.editForm.elements.tanggal.value,
          nama: els.editForm.elements.nama.value.trim(),
          asal_instansi: els.editForm.elements.asal_instansi.value.trim(),
          tujuan: els.editForm.elements.tujuan.value.trim(),
        };

        U.setButtonLoading(els.editSave, true, 'Menyimpan...');
        try {
          await DB.updateTamu(id, payload);
          closeModal(els.editModal);
          U.toast('Perubahan data tamu berhasil disimpan.', 'success', 'Data diperbarui');
          loadData();
        } catch (err) {
          U.toast(err.message || 'Perubahan gagal disimpan.', 'error', 'Gagal menyimpan');
        } finally {
          U.setButtonLoading(els.editSave, false);
        }
      });

      els.editForm.querySelectorAll('input').forEach((input) => {
        input.addEventListener('input', () => {
          if (input.classList.contains('is-invalid')) validateEditField(input.name);
        });
      });
    }

    [els.editCancel, els.editClose].forEach((button) => {
      if (button) button.addEventListener('click', () => closeModal(els.editModal));
    });

    if (els.deleteCancel) {
      els.deleteCancel.addEventListener('click', () => closeModal(els.deleteModal));
    }

    if (els.deleteClose) {
      els.deleteClose.addEventListener('click', () => closeModal(els.deleteModal));
    }

    if (els.deleteConfirm) {
      els.deleteConfirm.addEventListener('click', async () => {
        const id = els.deleteConfirm.dataset.id;
        if (!id) return;
        U.setButtonLoading(els.deleteConfirm, true, 'Menghapus...');
        try {
          await DB.deleteTamu(id);
          closeModal(els.deleteModal);
          U.toast('Data dipindahkan ke Sampah dan dapat dipulihkan.', 'success', 'Data dihapus');
          if (state.rows.length === 1 && state.page > 1) state.page -= 1;
          loadData();
        } catch (err) {
          U.toast(err.message || 'Data gagal dihapus.', 'error', 'Gagal menghapus');
        } finally {
          U.setButtonLoading(els.deleteConfirm, false);
        }
      });
    }

    document.querySelectorAll('.modal-backdrop').forEach((modal) => {
      modal.addEventListener('click', (event) => {
        if (event.target === modal) closeModal(modal);
      });
    });

    window.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      document.querySelectorAll('.modal-backdrop.is-open').forEach((modal) => closeModal(modal));
    });
  }

  function initExport() {
    if (!els.exportBtn) return;
    els.exportBtn.addEventListener('click', async () => {
      U.setButtonLoading(els.exportBtn, true, 'Menyiapkan...');
      try {
        const { from, to } = state;
        const search = els.search.value.trim();
        const rows = await DB.listAll({ search, from, to, order: 'asc' });
        const parts = [];
        if (from || to) {
          parts.push(`Periode ${from ? U.formatDate(from) : 'awal'} – ${to ? U.formatDate(to) : 'akhir'}`);
        }
        if (search) parts.push(`Pencarian: "${search}"`);
        const result = await Export.exportRows({
          rows,
          filename: `Laporan_Buku_Tamu_${U.todayISO()}.xlsx`,
          title: 'Laporan Buku Tamu Digital — Puskesmas Bulusan',
          subtitle: parts.join(' · ') || 'Seluruh data buku tamu',
        });
        await DB.logActivity('ekspor_tamu');
        U.toast(`${U.formatNumber(result.count)} data berhasil diekspor ke ${result.format.toUpperCase()}.`, 'success', 'Ekspor selesai');
      } catch (err) {
        U.toast(err.message || 'Ekspor gagal. Coba lagi.', 'error', 'Gagal mengekspor');
      } finally {
        U.setButtonLoading(els.exportBtn, false);
        els.exportBtn.disabled = !state.total;
      }
    });
  }

  function initTamuPage() {
    cacheElements();
    initFilters();
    initTableActions();
    initModals();
    initExport();
    loadData();
  }

  document.addEventListener('auth:ready', initTamuPage);
})();
