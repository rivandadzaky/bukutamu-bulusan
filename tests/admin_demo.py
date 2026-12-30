"""Uji alur admin tanpa koneksi Supabase. Jalankan dengan Python Playwright dan Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_guest_form(page):
    page.goto('/')
    assert page.evaluate('DB.isDemo')
    expect(page.locator('#progressLabel')).to_have_text('1 dari 4 lengkap')
    page.locator('.info-details summary').press('Enter')
    hours = page.locator('.schedule-list .current-day dd')
    expect(hours).to_be_visible()
    expect(page.locator('#scheduleHours')).to_contain_text(hours.inner_text())
    page.locator('.visit-guide summary').press('Space')
    expect(page.locator('.visit-guide ol')).to_be_visible()
    page.fill('#nama', 'Tamu Uji')
    page.fill('#asal_instansi', 'Instansi Uji')
    page.check('#individual')
    expect(page.locator('#asal_instansi')).to_have_value('Perorangan')
    expect(page.locator('#asal_instansi')).not_to_be_editable()
    page.uncheck('#individual')
    expect(page.locator('#asal_instansi')).to_have_value('Instansi Uji')
    page.check('#individual')
    choice = page.locator('#purposeOptions button').first
    choice.click()
    expect(page.locator('#tujuan')).to_have_value(choice.inner_text())
    expect(choice).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('#progressLabel')).to_have_text('Data lengkap')
    page.fill('#tujuan', 'Kunjungan uji')
    expect(choice).to_have_attribute('aria-pressed', 'false')
    page.click('#submitBtn')
    expect(page.locator('#successDetails')).to_contain_text('Kunjungan uji')
    page.click('#fillAgain')
    expect(page.locator('#progressLabel')).to_have_text('1 dari 4 lengkap')
    expect(page.locator('#asal_instansi')).to_be_editable()
    expect(page.locator('#asal_instansi')).to_have_value('')


def check_visit_filters(page):
    page.click('a[href="dashboard.html"]')
    # Dengan CDN diblokir, rincian tetap bisa dibuka lewat keyboard.
    links = page.locator('#chartBreakdown a')
    expect(links).to_have_count(7)
    expect(links.last).to_be_visible()
    count = page.locator('#statToday').inner_text() + ' kunjungan'
    expect(links.last.locator('strong')).to_have_text(count)
    links.last.press('Enter')
    expect(page.locator('#resultCount')).to_have_text(count)
    today = page.evaluate('Utils.todayISO()')
    expect(page.locator('#filterFrom')).to_have_value(today)
    expect(page.locator('#filterTo')).to_have_value(today)
    for period in ['pekan', 'bulan', 'tahun', 'semua']:
        button = page.locator(f'#quickDates [data-period="{period}"]')
        button.click()
        expect(button).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('#exportBtn')).to_be_enabled()
    page.fill('#filterFrom', today)
    page.fill('#filterTo', page.evaluate('Utils.addDays(Utils.todayISO(), -1)'))
    expect(page.locator('#tamuEmpty')).to_contain_text('Rentang tanggal tidak valid')
    expect(page.locator('#exportBtn')).to_be_disabled()
    page.click('#resetFilter')
    expect(page.locator('#exportBtn')).to_be_enabled()
    page.evaluate("""() => {
        const list = DB.listTamu;
        DB.listTamu = () => new Promise(resolve => {
            window.finishWeek = () => resolve({rows: [], total: 0});
            DB.listTamu = list;
        });
    }""")
    page.click('[data-period="pekan"]')
    expect(page.locator('#exportBtn')).to_be_disabled()
    page.click('[data-period="hari"]')
    expect(page.locator('#resultCount')).to_have_text(count)
    page.evaluate('finishWeek()')
    expect(page.locator('#resultCount')).to_have_text(count)
    expect(page.locator('#tamuBody tr').first).to_be_visible()
    page.fill('#tamuSearch', 'Tamu Uji')
    expect(page.locator('#resultCount')).to_have_text('1 kunjungan')
    assert page.url.endswith('tamu.html?periode=hari')
    page.click('#resetFilter')


def test_admin(page):
    errors = []
    page.on('pageerror', lambda error: errors.append(error))
    page.on('dialog', lambda dialog: dialog.accept())
    page.route('https://**/*', lambda route: route.abort())
    page.route('**/js/config.js', lambda route: route.fulfill(
        body='window.APP_CONFIG = {};', content_type='application/javascript'))
    check_guest_form(page)
    page.goto('/aktivitas.html')
    page.wait_for_url('**/login.html?next=*')
    assert page.evaluate('DB.isDemo')
    page.click('#demoFill')
    page.click('#loginBtn')
    page.wait_for_url('**/aktivitas.html')
    expect(page.locator('#recordsBody')).to_contain_text('Masuk')
    check_visit_filters(page)

    page.click('a[href="tamu.html"]')
    page.set_viewport_size({'width': 375, 'height': 812})
    expect(page.locator('#sidebar')).to_have_js_property('inert', True)
    page.click('#menuToggle')
    expect(page.locator('.sidebar-close')).to_be_focused()
    page.keyboard.press('Shift+Tab')
    expect(page.locator('#logoutBtn')).to_be_focused()
    page.keyboard.press('Escape')
    expect(page.locator('#menuToggle')).to_be_focused()
    assert page.locator('#tamuTableWrap').evaluate('el => el.scrollWidth <= el.clientWidth')
    edit = page.locator('[data-action="edit"]').first
    edit.click()
    page.keyboard.press('Shift+Tab')
    expect(page.locator('#editSave')).to_be_focused()
    page.keyboard.press('Tab')
    expect(page.locator('#editClose')).to_be_focused()
    page.keyboard.press('Escape')
    expect(edit).to_be_focused()
    page.set_viewport_size({'width': 1280, 'height': 800})
    expect(page.locator('#sidebar')).to_have_js_property('inert', False)
    page.locator('[data-action="edit"]').first.click()
    page.fill('#editNama', 'Uji Pemulihan')
    page.click('#editSave')
    guest = page.locator('#tamuBody tr').filter(has_text='Uji Pemulihan')
    expect(guest).to_have_count(1)
    before = page.evaluate('DB.getStats()')
    guest.locator('[data-action="delete"]').click()
    page.click('#deleteConfirm')
    expect(guest).to_have_count(0)
    assert page.evaluate('DB.getStats()')['total'] == before['total'] - 1
    assert not page.evaluate("DB.listAll({search:'Uji Pemulihan'})")
    page.click('a[href*="mode=sampah"]')
    page.set_viewport_size({'width': 375, 'height': 812})
    page.reload()
    expect(page.locator('#recordsBody')).to_contain_text('Uji Pemulihan')
    expect(page.locator('#recordsBody button')).to_be_in_viewport()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.click('#recordsBody button')
    expect(page.locator('#recordsStatus')).to_have_text('Sampah kosong.')
    assert page.evaluate('DB.getStats()') == before
    assert len(page.evaluate("DB.listAll({search:'Uji Pemulihan'})")) == 1
    page.click('#menuToggle')
    page.click('a[href="aktivitas.html"]')
    for label in ['Mengedit', 'Memindahkan', 'Memulihkan']:
        expect(page.locator('#recordsBody')).to_contain_text(label)

    page.set_viewport_size({'width': 1280, 'height': 800})
    page.click('a[href="password.html"]')
    page.fill('#currentPassword', 'salah')
    page.fill('#newPassword', 'DemoTest2026')
    page.fill('#confirmPassword', 'tidak cocok')
    page.click('#savePassword')
    expect(page.locator('#passwordError')).to_contain_text('tidak cocok')
    page.fill('#confirmPassword', 'DemoTest2026')
    page.click('#savePassword')
    expect(page.locator('#passwordError')).to_contain_text('saat ini salah')
    page.fill('#currentPassword', 'admin123')
    page.click('#savePassword')
    expect(page.locator('#passwordInfo')).to_contain_text('berhasil diubah')
    page.click('#passwordBack')
    page.click('#logoutBtn')
    page.fill('#loginEmail', 'admin@puskesmas.test')
    page.fill('#loginPassword', 'admin123')
    page.click('#loginBtn')
    expect(page.locator('#loginError')).to_be_visible()
    page.fill('#loginPassword', 'DemoTest2026')
    page.click('#loginBtn')
    page.wait_for_url('**/dashboard.html')
    page.click('a[href="laporan.html"]')
    expect(page.locator('#reportTitle')).to_have_text('Laporan Harian')
    page.evaluate("""() => {
        const list = DB.listAll;
        DB.listAll = options => new Promise(resolve => {
            window.finishMonthly = () => resolve([]);
            DB.listAll = list;
        });
    }""")
    page.locator('[data-mode="harian"]').press('ArrowRight')
    expect(page.locator('#exportReport')).to_be_disabled()
    page.locator('[data-mode="bulanan"]').press('ArrowRight')
    expect(page.locator('#rekapBody tr')).to_have_count(12)
    page.evaluate('finishMonthly()')
    expect(page.locator('#reportTitle')).to_have_text('Laporan Tahunan')
    expect(page.locator('#reportBody tr').first).to_be_visible()
    page.click('#logoutBtn')
    page.click('a[href*="mode=lupa"]')
    page.fill('#resetEmail', 'admin@puskesmas.test')
    page.click('#savePassword')
    expect(page.locator('#passwordInfo')).to_contain_text('dipulihkan')
    page.click('#passwordBack')
    page.click('#demoFill')
    page.click('#loginBtn')
    page.wait_for_url('**/dashboard.html')
    page.goto('/password.html?mode=reset')
    expect(page.locator('#passwordInfo')).to_contain_text('tidak valid')
    expect(page.locator('#passwordForm')).to_be_hidden()
    page.goto('/dashboard.html')
    page.click('#logoutBtn')
    page.wait_for_url('**/login.html*')
    page.goto('/tamu.html?periode=pekan')
    page.wait_for_url('**/login.html?next=*')
    page.click('#demoFill')
    page.click('#loginBtn')
    page.wait_for_url('**/tamu.html?periode=pekan')
    expect(page.locator('[data-period="pekan"]')).to_have_attribute('aria-pressed', 'true')
    assert not errors, errors


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1] / 'buku-tamu'
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(root))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=which('chromium'))
            page = browser.new_page(base_url=f'http://127.0.0.1:{server.server_port}')
            page.set_default_timeout(8000)
            test_admin(page)
            browser.close()
            print('Uji admin demo berhasil.')
