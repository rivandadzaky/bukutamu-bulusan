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


def test_admin(page):
    errors = []
    page.on('pageerror', lambda error: errors.append(error))
    page.on('dialog', lambda dialog: dialog.accept())
    page.route('https://**/*', lambda route: route.abort())
    page.route('**/js/config.js', lambda route: route.fulfill(
        body='window.APP_CONFIG = {};', content_type='application/javascript'))
    page.goto('/aktivitas.html')
    page.wait_for_url('**/login.html?next=*')
    assert page.evaluate('DB.isDemo')
    page.click('#demoFill')
    page.click('#loginBtn')
    page.wait_for_url('**/aktivitas.html')
    expect(page.locator('#recordsBody')).to_contain_text('Masuk')

    page.click('a[href="tamu.html"]')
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
