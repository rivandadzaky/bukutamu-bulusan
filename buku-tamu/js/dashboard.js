/* Dashboard admin: statistik, grafik, dan kunjungan terbaru. */
(function () {
  'use strict';

  const U = window.Utils;
  let chart = null;
  let chartRequest = 0;

  function animateNumber(el, value) {
    if (!el) return;
    // Nilai langsung ditampilkan agar tetap benar walau animasi browser tidak berjalan
    // (mis. tab tidak aktif atau prefers-reduced-motion).
    el.textContent = U.formatNumber(value);
    el.classList.remove('is-updated');
    // Memicu animasi halus setiap kali data dimuat ulang.
    void el.offsetWidth;
    el.classList.add('is-updated');
  }

  function rangeFor(period) {
    const today = U.todayISO();
    if (period === '7d') return { start: U.addDays(today, -6), end: today, mode: 'day' };
    if (period === 'prev') {
      const d = U.parseISO(today);
      const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
      const iso = U.isoDate(prev);
      return { start: U.startOfMonth(iso), end: U.endOfMonth(iso), mode: 'day' };
    }
    if (period === 'month') return { start: U.startOfMonth(today), end: U.endOfMonth(today), mode: 'day' };
    return {
      start: `${today.slice(0, 4)}-01-01`,
      end: `${today.slice(0, 4)}-12-31`,
      mode: 'month',
      year: Number(today.slice(0, 4)),
    };
  }

  function periodLabel(period, range) {
    if (period === '7d') return '7 hari terakhir';
    if (period === 'prev') return `Bulan ${U.monthLabel(U.parseISO(range.start).getMonth())} ${range.start.slice(0, 4)}`;
    if (period === 'month') return `Bulan ${U.monthLabel(U.parseISO(range.start).getMonth())} ${range.start.slice(0, 4)}`;
    return `Tahun ${range.year}`;
  }

  async function loadStats() {
    try {
      const stats = await DB.getStats();
      animateNumber(document.getElementById('statToday'), stats.today);
      animateNumber(document.getElementById('statMonth'), stats.month);
      animateNumber(document.getElementById('statYear'), stats.year);
      animateNumber(document.getElementById('statTotal'), stats.total);
    } catch (err) {
      document.querySelectorAll('.stat-value').forEach(el => { el.textContent = 'N/A'; });
      U.toast(err.message || 'Statistik gagal dimuat.', 'error', 'Gagal memuat statistik');
    }
  }

  function setBreakdown(open) {
    const button = document.getElementById('showBreakdown');
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Grafik' : 'Rincian';
    document.getElementById('chartBreakdown').hidden = !open;
    document.getElementById('chartPlot').hidden = open;
    document.getElementById('chartHint').hidden = open;
    if (!open) chart?.resize();
  }

  function renderBreakdown(points) {
    const links = points.map(point => {
      const link = document.createElement('a');
      link.href = point.href;
      link.textContent = point.full;
      const total = document.createElement('strong');
      total.textContent = U.formatNumber(point.value) + ' kunjungan';
      link.append(total);
      return link;
    });
    document.getElementById('chartBreakdown').replaceChildren(...links);
  }

  async function loadChart(period) {
    const canvas = document.getElementById('visitChart');
    const sub = document.getElementById('chartSub');
    const summary = document.getElementById('chartSummary');
    if (!canvas) return;
    const request = ++chartRequest;
    const toggle = document.getElementById('showBreakdown');
    const showList = toggle.getAttribute('aria-expanded') === 'true';
    toggle.disabled = true;
    chart?.destroy();
    chart = null;
    summary.replaceChildren();
    document.getElementById('chartBreakdown').replaceChildren();
    document.getElementById('chartHint').hidden = true;
    if (sub) sub.textContent = 'Memuat data...';

    const range = rangeFor(period);
    try {
      let points;
      if (range.mode === 'month') {
        const monthly = await DB.countByMonth(range.year);
        points = monthly.map(row => {
          const start = range.year + '-' + U.pad(row.bulan) + '-01';
          return {
            label: U.monthLabelShort(row.bulan - 1),
            value: row.jumlah,
            full: U.monthLabel(row.bulan - 1) + ' ' + range.year,
            href: 'tamu.html?dari=' + start + '&sampai=' + U.endOfMonth(start),
          };
        });
      } else {
        const daily = await DB.countByDay(range.start, range.end);
        points = daily.map((row) => {
          const d = U.parseISO(row.tanggal);
          const isShort = period === '7d';
          return {
            label: isShort
              ? `${U.DAYS[d.getDay()].slice(0, 3)} ${d.getDate()}`
              : String(d.getDate()),
            value: row.jumlah,
            full: U.formatDate(row.tanggal, 'full'),
            href: 'tamu.html?dari=' + row.tanggal + '&sampai=' + row.tanggal,
          };
        });
      }

      if (request !== chartRequest) return;
      if (sub) sub.textContent = `${periodLabel(period, range)} · ${U.formatDate(range.start)} – ${U.formatDate(range.end)}`;

      const values = points.map((p) => p.value);
      const total = values.reduce((a, b) => a + b, 0);
      const divisor = range.mode === 'month' ? 12 : Math.max(1, points.length);
      const average = Math.round((total / divisor) * 10) / 10;
      const maxValue = Math.max(0, ...values);
      const maxPoint = points.find((p) => p.value === maxValue);

      if (summary) {
        const unit = range.mode === 'month' ? 'bulan' : 'hari';
        summary.innerHTML = `
          <span class="chart-kpi"><strong>${U.formatNumber(total)}</strong> kunjungan</span>
          <span class="chart-kpi"><strong>${U.formatNumber(average)}</strong> rata-rata per ${unit}</span>
          <span class="chart-kpi"><strong>${maxPoint ? U.formatNumber(maxValue) : '0'}</strong> tertinggi${maxPoint ? ` · ${U.escapeHtml(maxPoint.full)}` : ''}</span>`;
      }

      renderBreakdown(points);
      toggle.hidden = !window.Chart;
      setBreakdown(showList || !window.Chart);
      if (!window.Chart) {
        sub.textContent += ' · Grafik tidak tersedia. Pilih periode di bawah.';
        return;
      }

      toggle.disabled = false;
      const ctx = canvas.getContext('2d');

      Chart.defaults.font.family = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', 'Segoe UI', system-ui, sans-serif";
      Chart.defaults.color = '#606066';

      chart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: points.map((p) => p.label),
          datasets: [{
            label: 'Kunjungan',
            data: values,
            backgroundColor: '#0066cc',
            hoverBackgroundColor: '#0071e3',
            borderRadius: 8,
            borderSkipped: false,
            maxBarThickness: 42,
          }],
        },
        options: {
          onHover(event, items) {
            canvas.style.cursor = items.length ? 'pointer' : 'default';
          },
          onClick(event, items) {
            if (items.length) location.assign(points[items[0].index].href);
          },
          responsive: true,
          maintainAspectRatio: false,
          animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 300 },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#1d1d1f',
              titleColor: '#ffffff',
              bodyColor: '#cccccc',
              padding: 12,
              cornerRadius: 10,
              displayColors: false,
              titleFont: { weight: '600' },
              callbacks: {
                title: (items) => (points[items[0].dataIndex] ? points[items[0].dataIndex].full : ''),
                label: (item) => `${U.formatNumber(item.raw)} kunjungan`,
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: range.mode === 'month' ? 12 : 16, font: { size: 11 } },
            },
            y: {
              beginAtZero: true,
              border: { display: false },
              grid: { color: 'rgba(0, 0, 0, 0.06)' },
              ticks: { precision: 0, font: { size: 11 } },
            },
          },
        },
      });
    } catch (err) {
      if (request !== chartRequest) return;
      if (summary) summary.textContent = '';
      if (sub) sub.textContent = 'Grafik gagal dimuat.';
      U.toast(err.message || 'Grafik gagal dimuat.', 'error', 'Gagal memuat grafik');
    }
  }

  async function loadRecent() {
    const tbody = document.getElementById('recentBody');
    const empty = document.getElementById('recentEmpty');
    const wrap = document.getElementById('recentTableWrap');
    if (!tbody) return;

    tbody.innerHTML = `<tr class="skeleton-row"><td colspan="5"><span class="skeleton-line"></span></td></tr>`;
    try {
      const rows = await DB.getRecent(5);
      if (!rows.length) {
        if (wrap) wrap.hidden = true;
        if (empty) empty.hidden = false;
        return;
      }
      tbody.innerHTML = rows.map((row, index) => `
        <tr>
          <td class="col-no">${index + 1}</td>
          <td data-label="Nama"><span class="cell-strong">${U.escapeHtml(row.nama)}</span></td>
          <td data-label="Asal instansi">${U.escapeHtml(row.asal_instansi)}</td>
          <td data-label="Tujuan" class="col-tujuan">${U.escapeHtml(row.tujuan)}</td>
          <td data-label="Kunjungan" class="col-date"><span>${U.formatDate(row.tanggal)}</span><small>${U.formatDateTime(row.created_at).split(' · ')[1] || ''}</small></td>
        </tr>`).join('');
    } catch (err) {
      tbody.innerHTML = '';
      if (empty) {
        empty.hidden = false;
        empty.querySelector('p').textContent = err.message || 'Data terbaru gagal dimuat.';
      }
      U.toast(err.message || 'Data terbaru gagal dimuat.', 'error', 'Gagal memuat data');
    }
  }

  function initDashboard() {
    const today = U.todayISO();
    const todayLabel = document.getElementById('todayLabel');
    if (todayLabel) todayLabel.textContent = U.formatDate(today, 'full');

    const periodSelect = document.getElementById('chartPeriod');
    const toggle = document.getElementById('showBreakdown');
    toggle.addEventListener('click', () => setBreakdown(toggle.getAttribute('aria-expanded') !== 'true'));
    if (periodSelect) {
      periodSelect.value = '7d';
      periodSelect.addEventListener('change', () => loadChart(periodSelect.value));
    }

    loadStats();
    loadChart(periodSelect ? periodSelect.value : '7d');
    loadRecent();
  }

  document.addEventListener('auth:ready', initDashboard);
})();
