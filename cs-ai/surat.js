/* Isi email otomatis untuk anggota, tiga bahasa. Dipakai worker.js jalur /notif.
   Jenis dan datanya ditentukan migrasi 0016_email_resend.sql.
   Tiap surat: [subjek, judul, [paragraf], tombol atau null]. */
const SITUS = 'https://catalystsociety.id';
const SUPABASE = 'https://bznjrrzngarmjyfnjszi.supabase.co';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/* Teks dari pengguna: dipendekkan, satu baris, dan titik dua atau titiknya diputus
   supaya aplikasi email tidak mengubahnya menjadi tautan. */
export const aman = (s, n = 60) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n).replace(/([.:/@])(?=\S)/g, '$1\u200c');

const PASPOR = `${SITUS}/passport/`;
const KLAIM = { bootcamp: 'Bootcamp', finder: 'Catalyst Finder', labs: 'Catalyst Labs', founder: 'Founder' };
const besar = (s) => String(s || '').replace(/^./, (c) => c.toUpperCase());
const penyedia = (d) => (d.penyedia ? besar(aman(d.penyedia, 20)) : 'Google');
const HUBUNGI = {
  id: 'Kalau ini bukan Anda, segera atur ulang kata sandi lewat halaman masuk dan hubungi info@catalystsociety.id.',
  en: "If this wasn't you, reset your password from the sign in page right away and contact info@catalystsociety.id.",
  zh: '如果这不是您本人的操作，请立即在登录页面重置密码，并联系 info@catalystsociety.id。',
};
const catatan = (d, l) => (d.catatan ? [`${{ id: 'Catatan dari tim', en: 'Note from the team', zh: '团队备注' }[l]}: ${String(d.catatan).replace(/\s+/g, ' ').trim().slice(0, 500)}`] : []);

const SURAT = {
  // ---------- akun ----------
  daftar: {
    id: () => ['Konfirmasi email Anda di Catalyst Society', 'Konfirmasi email Anda', ['Terima kasih sudah mendaftar di Catalyst Society. Klik tombol di bawah untuk mengaktifkan akun Anda.', 'Kalau Anda tidak merasa mendaftar, abaikan email ini.'], 'Konfirmasi email'],
    en: () => ['Confirm your email for Catalyst Society', 'Confirm your email', ['Thanks for signing up for Catalyst Society. Click the button below to activate your account.', "If you didn't sign up, you can ignore this email."], 'Confirm email'],
    zh: () => ['确认您的 Catalyst Society 邮箱', '确认您的邮箱', ['感谢您注册 Catalyst Society。请点击下方按钮激活您的账号。', '如果这不是您本人的操作，请忽略此邮件。'], '确认邮箱'],
  },
  lupa_sandi: {
    id: () => ['Atur ulang kata sandi Catalyst Society', 'Atur ulang kata sandi', ['Kami menerima permintaan untuk mengatur ulang kata sandi akun Catalyst Society Anda. Klik tombol di bawah untuk membuat kata sandi baru.', 'Kalau Anda tidak meminta ini, abaikan email ini. Kata sandi Anda tidak berubah.'], 'Buat kata sandi baru'],
    en: () => ['Reset your Catalyst Society password', 'Reset your password', ['We received a request to reset the password for your Catalyst Society account. Click the button below to choose a new one.', "If you didn't request this, ignore this email. Your password stays the same."], 'Choose a new password'],
    zh: () => ['重置您的 Catalyst Society 密码', '重置密码', ['我们收到了重置您 Catalyst Society 账号密码的请求。请点击下方按钮设置新密码。', '如果这不是您本人的请求，请忽略此邮件，您的密码不会改变。'], '设置新密码'],
  },
  tautan_masuk: {
    id: () => ['Tautan masuk Catalyst Society', 'Masuk ke Catalyst Society', ['Klik tombol di bawah untuk masuk ke akun Anda. Tautan ini hanya bisa dipakai sekali.', 'Kalau Anda tidak meminta tautan ini, abaikan email ini.'], 'Masuk sekarang'],
    en: () => ['Your Catalyst Society sign in link', 'Sign in to Catalyst Society', ['Click the button below to sign in to your account. This link can only be used once.', "If you didn't request this link, ignore this email."], 'Sign in'],
    zh: () => ['Catalyst Society 登录链接', '登录 Catalyst Society', ['请点击下方按钮登录您的账号。此链接仅可使用一次。', '如果这不是您本人的请求，请忽略此邮件。'], '立即登录'],
  },
  undangan: {
    id: () => ['Undangan bergabung di Catalyst Society', 'Anda diundang', ['Anda diundang membuat akun di Catalyst Society. Klik tombol di bawah untuk menerima undangan.', 'Kalau Anda tidak mengenali undangan ini, abaikan email ini.'], 'Terima undangan'],
    en: () => ['You are invited to Catalyst Society', "You're invited", ['You have been invited to create an account at Catalyst Society. Click the button below to accept.', "If you don't recognize this invitation, ignore this email."], 'Accept invitation'],
    zh: () => ['邀请您加入 Catalyst Society', '您收到了邀请', ['您受邀在 Catalyst Society 创建账号。请点击下方按钮接受邀请。', '如果您不认识此邀请，请忽略此邮件。'], '接受邀请'],
  },
  ganti_email: {
    id: (d) => ['Konfirmasi perubahan email Catalyst Society', 'Konfirmasi perubahan email', [`Klik tombol di bawah untuk mengganti email akun Catalyst Society Anda dari ${d.email_lama} ke ${d.email_baru}.`, 'Kalau Anda tidak meminta perubahan ini, abaikan email ini dan hubungi info@catalystsociety.id.'], 'Konfirmasi perubahan'],
    en: (d) => ['Confirm your Catalyst Society email change', 'Confirm your email change', [`Click the button below to change the email on your Catalyst Society account from ${d.email_lama} to ${d.email_baru}.`, "If you didn't request this change, ignore this email and contact info@catalystsociety.id."], 'Confirm change'],
    zh: (d) => ['确认更改 Catalyst Society 邮箱', '确认更改邮箱', [`请点击下方按钮，将您 Catalyst Society 账号的邮箱从 ${d.email_lama} 更改为 ${d.email_baru}。`, '如果这不是您本人的请求，请忽略此邮件并联系 info@catalystsociety.id。'], '确认更改'],
  },
  kode: {
    id: (d) => ['Kode verifikasi Catalyst Society', `Kode Anda: ${d.kode}`, ['Masukkan kode ini untuk melanjutkan. Jangan berikan kode ini kepada siapa pun, termasuk yang mengaku dari Catalyst.', 'Kalau Anda tidak meminta kode ini, abaikan email ini.'], null],
    en: (d) => ['Your Catalyst Society verification code', `Your code: ${d.kode}`, ['Enter this code to continue. Never share it with anyone, including people claiming to be from Catalyst.', "If you didn't request this code, ignore this email."], null],
    zh: (d) => ['Catalyst Society 验证码', `您的验证码：${d.kode}`, ['请输入此验证码以继续。请勿将验证码告诉任何人，包括自称 Catalyst 工作人员的人。', '如果这不是您本人的请求，请忽略此邮件。'], null],
  },
  sandi_diganti: {
    id: () => ['Kata sandi Catalyst Society Anda sudah diganti', 'Kata sandi Anda sudah diganti', ['Kata sandi akun Catalyst Society Anda baru saja diganti. Kalau ini Anda, tidak ada yang perlu dilakukan.', HUBUNGI.id], null],
    en: () => ['Your Catalyst Society password was changed', 'Your password was changed', ['The password for your Catalyst Society account was just changed. If this was you, no action is needed.', HUBUNGI.en], null],
    zh: () => ['您的 Catalyst Society 密码已更改', '您的密码已更改', ['您的 Catalyst Society 账号密码刚刚已更改。如果这是您本人的操作，则无需处理。', HUBUNGI.zh], null],
  },
  email_diganti: {
    id: (d) => ['Email akun Catalyst Society Anda sudah diganti', 'Email akun Anda sudah diganti', [`Email akun Catalyst Society Anda sekarang ${d.email}. Kalau ini Anda, tidak ada yang perlu dilakukan.`, 'Kalau ini bukan Anda, segera hubungi info@catalystsociety.id.'], null],
    en: (d) => ['Your Catalyst Society account email was changed', 'Your account email was changed', [`The email on your Catalyst Society account is now ${d.email}. If this was you, no action is needed.`, "If this wasn't you, contact info@catalystsociety.id right away."], null],
    zh: (d) => ['您的 Catalyst Society 账号邮箱已更改', '您的账号邮箱已更改', [`您的 Catalyst Society 账号邮箱现为 ${d.email}。如果这是您本人的操作，则无需处理。`, '如果这不是您本人的操作，请立即联系 info@catalystsociety.id。'], null],
  },
  masuk_ditautkan: {
    id: (d) => ['Cara masuk baru di akun Catalyst Society Anda', 'Cara masuk baru ditambahkan', [`Akun Catalyst Society Anda sekarang juga bisa dibuka lewat ${penyedia(d)}. Kalau ini Anda, tidak ada yang perlu dilakukan.`, HUBUNGI.id], null],
    en: (d) => ['New sign in method on your Catalyst Society account', 'New sign in method added', [`You can now also sign in to your Catalyst Society account with ${penyedia(d)}. If this was you, no action is needed.`, HUBUNGI.en], null],
    zh: (d) => ['您的 Catalyst Society 账号新增了登录方式', '已添加新的登录方式', [`您现在也可以通过 ${penyedia(d)} 登录 Catalyst Society 账号。如果这是您本人的操作，则无需处理。`, HUBUNGI.zh], null],
  },
  masuk_dilepas: {
    id: (d) => ['Cara masuk akun Catalyst Society Anda berubah', 'Satu cara masuk dilepas', [`${penyedia(d)} tidak lagi terhubung ke akun Catalyst Society Anda. Kalau ini Anda, tidak ada yang perlu dilakukan.`, HUBUNGI.id], null],
    en: (d) => ['A sign in method was removed from your Catalyst Society account', 'A sign in method was removed', [`${penyedia(d)} is no longer linked to your Catalyst Society account. If this was you, no action is needed.`, HUBUNGI.en], null],
    zh: (d) => ['您的 Catalyst Society 账号移除了登录方式', '已移除一种登录方式', [`${penyedia(d)} 已不再关联您的 Catalyst Society 账号。如果这是您本人的操作，则无需处理。`, HUBUNGI.zh], null],
  },
  keamanan: {
    id: () => ['Keamanan akun Catalyst Society Anda berubah', 'Pengaturan keamanan berubah', ['Pengaturan keamanan akun Catalyst Society Anda baru saja berubah. Kalau ini Anda, tidak ada yang perlu dilakukan.', HUBUNGI.id], null],
    en: () => ['Security change on your Catalyst Society account', 'Security settings changed', ['The security settings of your Catalyst Society account were just changed. If this was you, no action is needed.', HUBUNGI.en], null],
    zh: () => ['您的 Catalyst Society 账号安全设置已更改', '安全设置已更改', ['您的 Catalyst Society 账号安全设置刚刚已更改。如果这是您本人的操作，则无需处理。', HUBUNGI.zh], null],
  },
  akun_dihapus: {
    id: () => ['Akun Catalyst Society Anda sudah dihapus', 'Akun Anda sudah dihapus', ['Sesuai permintaan Anda, akun Catalyst Society beserta Passport dan seluruh berkasnya sudah dihapus. Tindakan ini tidak bisa dibatalkan.', 'Kalau Anda tidak merasa menghapus akun, hubungi info@catalystsociety.id. Terima kasih pernah menjadi bagian dari Catalyst Society.'], null],
    en: () => ['Your Catalyst Society account was deleted', 'Your account was deleted', ['As you requested, your Catalyst Society account, Passport, and all files were deleted. This cannot be undone.', "If you didn't delete your account, contact info@catalystsociety.id. Thank you for having been part of Catalyst Society."], null],
    zh: () => ['您的 Catalyst Society 账号已删除', '您的账号已删除', ['根据您的请求，您的 Catalyst Society 账号、Passport 及所有文件均已删除。此操作无法撤销。', '如果这不是您本人的操作，请联系 info@catalystsociety.id。感谢您曾是 Catalyst Society 的一员。'], null],
  },
  // ---------- aktivitas ----------
  klaim_diterima: {
    id: (d) => [`Pengajuan ${KLAIM[d.klaim]} Anda sudah kami terima`, 'Pengajuan Anda sudah kami terima', [`Pengajuan ${KLAIM[d.klaim]} untuk Journey Anda sedang diperiksa tim Catalyst. Hasilnya akan kami kirim lewat email ini.`], 'Lihat Journey'],
    en: (d) => [`We received your ${KLAIM[d.klaim]} submission`, 'We received your submission', [`The Catalyst team is reviewing your ${KLAIM[d.klaim]} submission for your Journey. We will email you the result.`], 'View Journey'],
    zh: (d) => [`我们已收到您的 ${KLAIM[d.klaim]} 申请`, '我们已收到您的申请', [`Catalyst 团队正在审核您的 ${KLAIM[d.klaim]} 申请，结果将通过邮件通知您。`], '查看成长旅程'],
  },
  klaim_disetujui: {
    id: (d) => [`Pengajuan ${KLAIM[d.klaim]} Anda disetujui`, 'Pengajuan Anda disetujui', [`Selamat, tim Catalyst sudah menyetujui pengajuan ${KLAIM[d.klaim]} Anda. Hasilnya sudah tercatat di Journey.`, ...catatan(d, 'id')], 'Lihat Journey'],
    en: (d) => [`Your ${KLAIM[d.klaim]} submission was approved`, 'Your submission was approved', [`Congratulations, the Catalyst team approved your ${KLAIM[d.klaim]} submission. It is now recorded in your Journey.`, ...catatan(d, 'en')], 'View Journey'],
    zh: (d) => [`您的 ${KLAIM[d.klaim]} 申请已通过`, '您的申请已通过', [`恭喜，Catalyst 团队已批准您的 ${KLAIM[d.klaim]} 申请，并已记录在您的成长旅程中。`, ...catatan(d, 'zh')], '查看成长旅程'],
  },
  klaim_ditolak: {
    id: (d) => [`Pengajuan ${KLAIM[d.klaim]} Anda belum disetujui`, 'Pengajuan Anda belum disetujui', [`Tim Catalyst sudah memeriksa pengajuan ${KLAIM[d.klaim]} Anda dan belum bisa menyetujuinya untuk saat ini.`, ...catatan(d, 'id'), 'Anda bisa melengkapi datanya lalu mengajukan lagi kapan saja.'], 'Lihat Journey'],
    en: (d) => [`Your ${KLAIM[d.klaim]} submission was not approved yet`, 'Your submission was not approved yet', [`The Catalyst team reviewed your ${KLAIM[d.klaim]} submission and cannot approve it at this time.`, ...catatan(d, 'en'), 'You can add the missing details and submit again at any time.'], 'View Journey'],
    zh: (d) => [`您的 ${KLAIM[d.klaim]} 申请暂未通过`, '您的申请暂未通过', [`Catalyst 团队已审核您的 ${KLAIM[d.klaim]} 申请，目前暂时无法批准。`, ...catatan(d, 'zh'), '您可以补充资料后随时重新提交。'], '查看成长旅程'],
  },
  tahap: {
    id: (d) => [`Selamat, Anda sekarang ${besar(d.tahap)}`, `Anda naik ke tahap ${besar(d.tahap)}`, [`Journey Anda di Catalyst Society baru saja naik ke tahap ${besar(d.tahap)}. Capaian ini sudah tampil di Passport Anda.`], 'Lihat Journey'],
    en: (d) => [`Congratulations, you are now a ${besar(d.tahap)}`, `You reached the ${besar(d.tahap)} stage`, [`Your Journey at Catalyst Society just moved up to ${besar(d.tahap)}. This achievement now shows on your Passport.`], 'View Journey'],
    zh: (d) => [`恭喜，您现在是 ${besar(d.tahap)}`, `您已晋升至 ${besar(d.tahap)} 阶段`, [`您在 Catalyst Society 的成长旅程刚刚晋升至 ${besar(d.tahap)}。该成就已显示在您的 Passport 中。`], '查看成长旅程'],
  },
  leaderboard: {
    id: (d) => ['Anda masuk 50 besar leaderboard Catalyst', `Anda di peringkat ${Number(d.peringkat) || 50}`, ['Selamat, Anda masuk 50 besar leaderboard Catalyst Society. Buka Passport untuk melihat gelar Anda dan memilih apakah gelar itu tampil di profil publik.'], 'Lihat leaderboard'],
    en: (d) => ['You made the Catalyst leaderboard top 50', `You are number ${Number(d.peringkat) || 50}`, ['Congratulations, you are in the top 50 of the Catalyst Society leaderboard. Open your Passport to see your title and choose whether it shows on your public profile.'], 'View leaderboard'],
    zh: (d) => ['您已进入 Catalyst 排行榜前 50 名', `您目前排名第 ${Number(d.peringkat) || 50}`, ['恭喜，您已进入 Catalyst Society 排行榜前 50 名。打开 Passport 查看您的称号，并选择是否在公开资料中显示。'], '查看排行榜'],
  },
  koneksi: {
    id: (d) => ['Anda punya koneksi baru di Catalyst', 'Anda punya koneksi baru', [`${d.nama ? aman(d.nama) : 'Seorang anggota Catalyst'} baru saja terhubung dengan Anda di Catalyst Passport.`], 'Lihat koneksi'],
    en: (d) => ['You have a new connection on Catalyst', 'You have a new connection', [`${d.nama ? aman(d.nama) : 'A Catalyst member'} just connected with you on Catalyst Passport.`], 'View connections'],
    zh: (d) => ['您在 Catalyst 有新的人脉', '您有新的人脉', [`${d.nama ? aman(d.nama) : '一位 Catalyst 成员'} 刚刚在 Catalyst Passport 上与您建立了联系。`], '查看人脉'],
  },
  masukan_selesai: {
    id: () => ['Masukan Anda sudah ditindaklanjuti', 'Masukan Anda sudah ditindaklanjuti', ['Tim Catalyst sudah menindaklanjuti masukan yang Anda kirim lewat Passport. Terima kasih sudah membantu kami menjadi lebih baik.', 'Kalau masih ada yang perlu disampaikan, balas email ini.'], 'Buka Passport'],
    en: () => ['Your feedback has been addressed', 'Your feedback has been addressed', ['The Catalyst team has followed up on the feedback you sent from your Passport. Thank you for helping us improve.', 'If there is anything else, just reply to this email.'], 'Open Passport'],
    zh: () => ['您的反馈已处理', '您的反馈已处理', ['Catalyst 团队已处理您通过 Passport 提交的反馈。感谢您帮助我们不断改进。', '如果还有其他问题，请直接回复此邮件。'], '打开 Passport'],
  },
  kolaborasi: {
    id: (d) => ['Permintaan kolaborasi Anda sudah kami terima', 'Permintaan kolaborasi Anda sudah kami terima', [`Terima kasih, ${aman(d.nama)}. Permintaan kolaborasi Anda sudah masuk dengan nomor ${d.ref} dan sedang ditinjau tim Catalyst.`, 'Kami akan menghubungi Anda lewat kontak yang Anda tulis di formulir. Kalau ada data yang perlu diperbaiki, balas email ini.'], null],
    en: (d) => ['We received your collaboration request', 'We received your collaboration request', [`Thank you, ${aman(d.nama)}. Your collaboration request is registered as ${d.ref} and the Catalyst team is reviewing it.`, 'We will reach you through the contact details in your form. To correct anything, reply to this email.'], null],
    zh: (d) => ['我们已收到您的合作申请', '我们已收到您的合作申请', [`${aman(d.nama)}，感谢您。您的合作申请编号为 ${d.ref}，Catalyst 团队正在审核。`, '我们将通过您在表单中填写的联系方式与您联系。如需更正信息，请回复此邮件。'], null],
  },
};

const BERTAUTAN = ['daftar', 'lupa_sandi', 'tautan_masuk', 'undangan', 'ganti_email'];
// Bisa dimatikan anggota di Pengaturan (p_wajib = false di 0016)
const BISA_MATI = ['tahap', 'leaderboard', 'koneksi', 'masukan_selesai'];
const TUJUAN = { klaim_diterima: 'journey/', klaim_disetujui: 'journey/', klaim_ditolak: 'journey/', tahap: 'journey/', leaderboard: 'leaderboard/', koneksi: 'connections/', masukan_selesai: '' };
const TEKS = {
  id: { cadangan: 'Tombol tidak bisa diklik? Salin tautan ini ke browser:', kaki: 'Email otomatis dari catalystsociety.id.', mati: 'Anda bisa mematikan email aktivitas di Pengaturan Passport.' },
  en: { cadangan: 'Button not working? Copy this link into your browser:', kaki: 'Automatic email from catalystsociety.id.', mati: 'You can turn off activity emails in your Passport settings.' },
  zh: { cadangan: '按钮无法点击？请将此链接复制到浏览器中打开：', kaki: '此邮件由 catalystsociety.id 自动发送。', mati: '您可以在 Passport 设置中关闭动态邮件。' },
};

export const JENIS = Object.keys(SURAT);

function alamat(jenis, d) {
  if (BERTAUTAN.includes(jenis)) {
    return `${SUPABASE}/auth/v1/verify?token=${encodeURIComponent(d.hash)}&type=${encodeURIComponent(d.aksi)}` +
      (d.tujuan ? `&redirect_to=${encodeURIComponent(d.tujuan)}` : '');
  }
  return PASPOR + (TUJUAN[jenis] ?? '');
}

/** null kalau jenisnya tidak dikenal atau tautannya tidak lengkap. */
export function suratNotif(jenis, bahasa, d = {}) {
  const l = TEKS[bahasa] ? bahasa : 'id';
  if (!Object.hasOwn(SURAT, jenis) || (BERTAUTAN.includes(jenis) && !(d.hash && d.aksi))) return null;
  const [subjek, judul, paragraf, tombol] = SURAT[jenis][l](d);
  const t = TEKS[l], url = tombol ? alamat(jenis, d) : null;
  const kaki = BISA_MATI.includes(jenis) ? `${t.kaki} ${t.mati}` : t.kaki;
  const p = (s) => `<p style="margin:0 0 16px 0;font:400 15px/23px Arial,sans-serif;color:#3f4147">${esc(s)}</p>`;
  const cadangan = BERTAUTAN.includes(jenis) ? `
        <p style="margin:24px 0 6px 0;font:400 13px/20px Arial,sans-serif;color:#8a8d94">${esc(t.cadangan)}</p>
        <p style="margin:0;font:400 13px/20px Arial,sans-serif;word-break:break-all"><a href="${esc(url)}" style="color:#3f4147">${esc(url)}</a></p>` : '';
  const html = `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subjek)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f5">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 12px"><tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;border:1px solid #e4e4e7">
      <tr><td style="padding:32px 36px 8px 36px">
        <img src="${SITUS}/apple-icon.png" width="40" height="40" alt="Catalyst Society" style="display:block;border-radius:10px">
        <div style="margin-top:14px;font:700 12px/16px Arial,sans-serif;letter-spacing:3px;color:#0b0b0c">CATALYST SOCIETY</div>
      </td></tr>
      <tr><td style="padding:16px 36px 32px 36px">
        <p style="margin:0 0 12px 0;font:600 20px/28px Arial,sans-serif;color:#0b0b0c">${esc(judul)}</p>
        ${paragraf.map(p).join('\n        ')}
        ${url ? `<a href="${esc(url)}" style="display:inline-block;margin:8px 0 0 0;background:#0b0b0c;color:#ffffff;text-decoration:none;font:600 15px/20px Arial,sans-serif;padding:14px 24px;border-radius:999px">${esc(tombol)}</a>` : ''}${cadangan}
      </td></tr>
    </table>
    <p style="max-width:560px;margin:16px auto 0 auto;font:400 12px/18px Arial,sans-serif;color:#8a8d94">${esc(kaki)}</p>
  </td></tr></table>
</body></html>`;
  const teks = [judul, '', ...paragraf.flatMap((x) => [x, '']), ...(url ? [`${tombol}: ${url}`, ''] : []), kaki].join('\n');
  return { subjek, html, teks };
}
