# Membuat template email Auth Supabase tiga bahasa (Indonesia bawaan, en, zh).
# Bahasa dibaca dari user_metadata.bahasa yang diisi halaman daftar (login.html).
# Jalankan: python buat_template.py  -> confirmation.html, recovery.html, magic_link.html, email_change.html
import html

SITUS = 'https://catalystsociety.id'
JENIS = {
    'confirmation': {
        'subjek': 'Konfirmasi email Anda di Catalyst Society',
        'id': ('Konfirmasi email Anda', 'Terima kasih sudah mendaftar di Catalyst Society. Klik tombol di bawah untuk mengaktifkan akun Anda.', 'Konfirmasi email', 'Kalau Anda tidak merasa mendaftar, abaikan email ini.'),
        'en': ('Confirm your email', 'Thanks for signing up for Catalyst Society. Click the button below to activate your account.', 'Confirm email', "If you didn't sign up, you can ignore this email."),
        'zh': ('确认您的邮箱', '感谢您注册 Catalyst Society。请点击下方按钮激活您的账号。', '确认邮箱', '如果这不是您本人的操作，请忽略此邮件。'),
    },
    'recovery': {
        'subjek': 'Atur ulang kata sandi Catalyst Society',
        'id': ('Atur ulang kata sandi', 'Kami menerima permintaan untuk mengatur ulang kata sandi akun Catalyst Society Anda. Klik tombol di bawah untuk membuat kata sandi baru.', 'Buat kata sandi baru', 'Kalau Anda tidak meminta ini, abaikan email ini. Kata sandi Anda tidak berubah.'),
        'en': ('Reset your password', 'We received a request to reset the password for your Catalyst Society account. Click the button below to choose a new one.', 'Choose a new password', "If you didn't request this, ignore this email. Your password stays the same."),
        'zh': ('重置密码', '我们收到了重置您 Catalyst Society 账号密码的请求。请点击下方按钮设置新密码。', '设置新密码', '如果这不是您本人的请求，请忽略此邮件，您的密码不会改变。'),
    },
    'magic_link': {
        'subjek': 'Tautan masuk Catalyst Society',
        'id': ('Masuk ke Catalyst Society', 'Klik tombol di bawah untuk masuk ke akun Anda. Tautan ini hanya bisa dipakai sekali.', 'Masuk sekarang', 'Kalau Anda tidak meminta tautan ini, abaikan email ini.'),
        'en': ('Sign in to Catalyst Society', 'Click the button below to sign in to your account. This link can only be used once.', 'Sign in', "If you didn't request this link, ignore this email."),
        'zh': ('登录 Catalyst Society', '请点击下方按钮登录您的账号。此链接仅可使用一次。', '立即登录', '如果这不是您本人的请求，请忽略此邮件。'),
    },
    'email_change': {
        'subjek': 'Konfirmasi perubahan email Catalyst Society',
        'id': ('Konfirmasi perubahan email', 'Klik tombol di bawah untuk mengganti email akun Catalyst Society Anda dari {{ .Email }} ke {{ .NewEmail }}.', 'Konfirmasi perubahan', 'Kalau Anda tidak meminta perubahan ini, abaikan email ini dan hubungi info@catalystsociety.id.'),
        'en': ('Confirm your email change', 'Click the button below to change the email on your Catalyst Society account from {{ .Email }} to {{ .NewEmail }}.', 'Confirm change', "If you didn't request this change, ignore this email and contact info@catalystsociety.id."),
        'zh': ('确认更改邮箱', '请点击下方按钮，将您 Catalyst Society 账号的邮箱从 {{ .Email }} 更改为 {{ .NewEmail }}。', '确认更改', '如果这不是您本人的请求，请忽略此邮件并联系 info@catalystsociety.id。'),
    },
}
CADANGAN = {
    'id': 'Tombol tidak bisa diklik? Salin tautan ini ke browser:',
    'en': 'Button not working? Copy this link into your browser:',
    'zh': '按钮无法点击？请将此链接复制到浏览器中打开：',
}

def isi(k, t):
    judul, teks, tombol, catatan = (html.escape(x, quote=False) for x in t)
    return f'''
        <p style="margin:0 0 12px 0;font:600 20px/28px Arial,sans-serif;color:#0b0b0c">{judul}</p>
        <p style="margin:0 0 24px 0;font:400 15px/23px Arial,sans-serif;color:#3f4147">{teks}</p>
        <a href="{{{{ .ConfirmationURL }}}}" style="display:inline-block;background:#0b0b0c;color:#ffffff;text-decoration:none;font:600 15px/20px Arial,sans-serif;padding:14px 24px;border-radius:999px">{tombol}</a>
        <p style="margin:24px 0 6px 0;font:400 13px/20px Arial,sans-serif;color:#8a8d94">{html.escape(CADANGAN[k], quote=False)}</p>
        <p style="margin:0 0 20px 0;font:400 13px/20px Arial,sans-serif;word-break:break-all"><a href="{{{{ .ConfirmationURL }}}}" style="color:#3f4147">{{{{ .ConfirmationURL }}}}</a></p>
        <p style="margin:0;font:400 14px/21px Arial,sans-serif;color:#55585f">{catatan}</p>'''

def surat(j):
    return f'''<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;border:1px solid #e4e4e7">
      <tr><td style="padding:32px 36px 8px 36px">
        <img src="{SITUS}/apple-icon.png" width="40" height="40" alt="Catalyst Society" style="display:block;border-radius:10px">
        <div style="margin-top:14px;font:700 12px/16px Arial,sans-serif;letter-spacing:3px;color:#0b0b0c">CATALYST SOCIETY</div>
      </td></tr>
      <tr><td style="padding:16px 36px 32px 36px">{{{{ if eq .Data.bahasa "en" }}}}{isi('en', j['en'])}
        {{{{ else if eq .Data.bahasa "zh" }}}}{isi('zh', j['zh'])}
        {{{{ else }}}}{isi('id', j['id'])}
        {{{{ end }}}}
      </td></tr>
    </table>
    <p style="max-width:560px;margin:16px auto 0 auto;font:400 12px/18px Arial,sans-serif;color:#8a8d94">Catalyst Society · <a href="{SITUS}" style="color:#8a8d94">catalystsociety.id</a></p>
  </td></tr></table>
</body></html>
'''

if __name__ == '__main__':
    for nama, j in JENIS.items():
        s = surat(j)
        assert s.count('{{ if ') == 1 and s.count('{{ end }}') == 1 and s.count('{{ else') == 2, nama
        assert s.count('{{ .ConfirmationURL }}') == 9, nama
        open(f'{nama}.html', 'w', encoding='utf-8', newline='\n').write(s)
        print(nama, len(s), '|', j['subjek'])
