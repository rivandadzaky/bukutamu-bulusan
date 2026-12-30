/* Halaman publik: form buku tamu. */
(function () {
  'use strict';

  const U = window.Utils;

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('guestForm');
    if (!form) return;

    const dateInput = document.getElementById('tanggal');
    const submit = document.getElementById('submitBtn');
    const formCard = document.getElementById('formCard');
    const successPanel = document.getElementById('successPanel');
    const successName = document.getElementById('successName');
    const successMeta = document.getElementById('successMeta');
    const successDetails = document.getElementById('successDetails');
    const again = document.getElementById('fillAgain');
    const organization = form.elements.asal_instansi;
    const individual = document.getElementById('individual');
    const purpose = form.elements.tujuan;
    const choices = document.querySelectorAll('#purposeOptions button');
    const progress = document.getElementById('formProgress');
    const progressLabel = document.getElementById('progressLabel');
    const today = U.todayISO();
    let savedOrganization = '';

    dateInput.value = today;
    dateInput.max = today;

    const weekday = U.parseISO(today).getDay();
    const schedule = document.querySelectorAll('.schedule-list > div');
    const dayRow = schedule[weekday === 0 ? 3 : weekday <= 4 ? 0 : weekday - 4];
    dayRow.classList.add('current-day');
    document.getElementById('scheduleDay').textContent = 'Hari ini, ' + U.DAYS[weekday];
    const hours = dayRow.querySelector('dd').textContent;
    document.getElementById('scheduleHours').textContent = weekday ? hours + ' WIB' : hours;

    if (DB.isDemo) {
      document.querySelectorAll('[data-demo-note]').forEach((el) => { el.hidden = false; });
    }

    const rules = {
      nama: (v) => {
        const trimmed = v.trim();
        if (!trimmed) return 'Nama wajib diisi.';
        if (trimmed.length < 2) return 'Nama minimal 2 karakter.';
        if (trimmed.length > 120) return 'Nama maksimal 120 karakter.';
        return '';
      },
      asal_instansi: (v) => {
        const trimmed = v.trim();
        if (!trimmed) return 'Asal instansi wajib diisi.';
        if (trimmed.length > 150) return 'Asal instansi maksimal 150 karakter.';
        return '';
      },
      tujuan: (v) => {
        const trimmed = v.trim();
        if (!trimmed) return 'Tujuan kunjungan wajib diisi.';
        if (trimmed.length > 200) return 'Tujuan maksimal 200 karakter.';
        return '';
      },
      tanggal: (v) => {
        if (!v) return 'Tanggal kunjungan wajib diisi.';
        if (v > today) return 'Pilih hari ini atau tanggal sebelumnya.';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(U.parseISO(v).getTime())) {
          return 'Format tanggal tidak valid.';
        }
        return '';
      },
    };

    function validateField(name) {
      const input = form.elements[name];
      const message = rules[name] ? rules[name](input.value) : '';
      U.setFieldError(form, name, message);
      return !message;
    }

    const fields = ['tanggal', 'nama', 'asal_instansi', 'tujuan'];
    function updateProgress() {
      const count = fields.filter(name => !rules[name](form.elements[name].value)).length;
      if (progress.value !== count || !progressLabel.textContent) {
        progress.value = count;
        progressLabel.textContent = count === fields.length ? 'Data lengkap' : count + ' dari 4 lengkap';
      }
      choices.forEach(button => {
        button.setAttribute('aria-pressed', String(purpose.value.trim() === button.textContent));
      });
    }

    individual.addEventListener('change', () => {
      if (individual.checked) savedOrganization = organization.value;
      organization.value = individual.checked ? 'Perorangan' : savedOrganization;
      organization.readOnly = individual.checked;
      U.setFieldError(form, 'asal_instansi', '');
      updateProgress();
      if (!individual.checked) organization.focus();
    });

    choices.forEach(button => button.addEventListener('click', () => {
      purpose.value = button.getAttribute('aria-pressed') === 'true' ? '' : button.textContent;
      U.setFieldError(form, 'tujuan', '');
      updateProgress();
    }));

    updateProgress();
    window.addEventListener('pageshow', updateProgress);
    fields.forEach((name) => {
      const input = form.elements[name];
      input.addEventListener('blur', () => validateField(name));
      input.addEventListener('input', () => {
        updateProgress();
        if (input.classList.contains('is-invalid')) validateField(name);
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      U.clearFieldErrors(form);

      if (submit.disabled) return;
      const valid = fields.map(validateField).every(Boolean);
      if (!valid) {
        const firstInvalid = form.querySelector('.is-invalid');
        if (firstInvalid) firstInvalid.focus();
        U.toast('Periksa kembali data yang Anda isi.', 'error', 'Formulir belum lengkap');
        return;
      }

      const payload = {
        tanggal: dateInput.value,
        nama: form.elements.nama.value.trim(),
        asal_instansi: form.elements.asal_instansi.value.trim(),
        tujuan: form.elements.tujuan.value.trim(),
      };

      U.setButtonLoading(submit, true, 'Menyimpan...');
      try {
        await DB.insertTamu(payload);

        formCard.querySelector('.form-body').hidden = true;
        formCard.querySelector('.card-head').hidden = true;
        successPanel.hidden = false;
        successName.textContent = payload.nama;
        successMeta.textContent = `Kunjungan Anda telah tercatat pada ${U.formatDate(payload.tanggal, 'full')}.`;
        successDetails.innerHTML = `
          <div><span>Nama</span><strong>${U.escapeHtml(payload.nama)}</strong></div>
          <div><span>Asal Instansi</span><strong>${U.escapeHtml(payload.asal_instansi)}</strong></div>
          <div><span>Tujuan</span><strong>${U.escapeHtml(payload.tujuan)}</strong></div>`;
        successPanel.focus?.();
        window.scrollTo({ top: 0 });
        U.toast('Terima kasih, data kunjungan Anda sudah tersimpan.', 'success', 'Buku tamu terkirim');
      } catch (err) {
        U.toast(err.message || 'Data gagal disimpan. Silakan coba lagi.', 'error', 'Gagal menyimpan');
      } finally {
        U.setButtonLoading(submit, false);
      }
    });

    if (again) {
      again.addEventListener('click', () => {
        form.reset();
        U.clearFieldErrors(form);
        dateInput.value = today;
        organization.readOnly = false;
        savedOrganization = '';
        updateProgress();
        successDetails.replaceChildren();
        successName.textContent = '';
        successPanel.hidden = true;
        formCard.querySelector('.form-body').hidden = false;
        formCard.querySelector('.card-head').hidden = false;
        form.elements.nama.focus();
      });
    }

    document.querySelectorAll('[data-today]').forEach((el) => {
      el.textContent = U.formatDate(today, 'full');
    });
  });
})();
