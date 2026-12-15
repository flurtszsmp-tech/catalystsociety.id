/* Terjemahan halaman program Catalyst Passport (/catalystpassport/) ke English dan 中文.
   Teks Indonesia tidak ditulis ulang di sini: diambil dari HTML saat halaman dimuat,
   jadi cukup diubah di satu tempat. Dimuat sesudah i18n.js dan i18n-plus.js, sebelum
   terapkanBahasa pertama berjalan (saat DOMContentLoaded). Teks yang diisi skrip
   (tahap Journey, kartu nama) ada di passport-page.js. */
(function () {
  var K = window.CATALYST_I18N;
  if (!K || !K.id || !K.en || !K.zh) return;
  var T = {
    'ppg.title': ['Catalyst Passport · The professional identity for Indonesia\'s young builders', 'Catalyst Passport · 印尼青年 builder 的职业身份'],
    'ppg.kicker': ['Free · Catalyst ID issued instantly', '免费 · Catalyst ID 即时发放'],
    'ppg.h1': ['This is your Passport. <span>Just claim it.</span>', '这是您的 Passport。<span>只待领取。</span>'],
    'ppg.lead': ['One professional identity for Indonesia\'s young builders. Your profile, work, certificates, communities, and journey live in one link that\'s ready to share.', '专为印尼青年 builder 打造的职业身份。您的个人资料、作品、证书、社群和成长旅程，都集中在一个随时可分享的链接里。'],
    'ppg.labelNama': ['Try it now: type your name', '现在就试试，输入您的名字'],
    'ppg.phNama': ['Full name', '全名'],
    'ppg.industri': ['Choose an industry', '选择行业'],
    'ppg.klaim': ['Claim this Passport', '领取这个 Passport'],
    'ppg.lihatFitur': ['See all features', '查看全部功能'],
    'ppg.pratinjau': ['Preview of your Catalyst Passport', '您的 Catalyst Passport 预览'],
    'ppg.kartuJourney': ['Journey 1 of 7', '旅程 1/7'],
    'ppg.f1': ['<b>+20</b> CATA points for a complete profile', '资料完整即得 <b>+20</b> CATA 积分'],
    'ppg.f2': ['<i class="pp-centang"></i>Verified certificate', '<i class="pp-centang"></i>已认证证书'],
    'ppg.f3': ['5 communities · 12 connections', '5 个社群 · 12 位联系人'],

    'ppg.angka': ['Catalyst Passport in numbers', '数说 Catalyst Passport'],
    'ppg.fk1': ['link for your entire professional profile', '个链接，汇集您的全部职业档案'],
    'ppg.fk2': ['Journey stages, from Explorer to Founder', '个旅程阶段，从 Explorer 到 Founder'],
    'ppg.fk3': ['partner communities across 5 industry channels', '个合作社群，横跨 5 大行业频道'],
    'ppg.fk4': ['cost to create and use your Passport', '创建和使用 Passport 的费用'],

    'ppg.fiturK': ['Catalyst Passport features', 'Catalyst Passport 功能'],
    'ppg.fiturJ': ['Everything that gets you noticed, in one place.', '让您被看见的一切，尽在一处。'],
    'ppg.fiturP': ['Pick a feature to see how it works. Every feature below is ready to use as soon as you sign in.', '选择一项功能，看看它如何运作。登录后即可使用以下所有功能。'],
    'ppg.fiturAria': ['Passport features', 'Passport 功能'],
    'ppg.t1': ['Professional profile', '职业档案'], 'ppg.t1s': ['A clean, complete identity', '整洁完整的身份'],
    'ppg.t2': ['Personal branding', '个人品牌'], 'ppg.t2s': ['One link, ready to share', '一个链接，随时分享'],
    'ppg.t3': ['Journey &amp; CATA Points', '旅程与 CATA 积分'], 'ppg.t3s': ['Move up and celebrate every step', '逐级晋升，庆祝每一步'],
    'ppg.t4': ['Communities', '社群'], 'ppg.t4s': ['Join 19+ partner communities', '加入 19+ 个合作社群'],
    'ppg.t5': ['Projects &amp; Certificates', '项目与证书'], 'ppg.t5s': ['Real proof of your skills', '能力的真实证明'],
    'ppg.t6': ['Connections', '人脉'], 'ppg.t6s': ['Find the right people', '找到对的人'],
    'ppg.t7': ['CV, analytics &amp; privacy', '简历、分析与隐私'], 'ppg.t7s': ['Full control in your hands', '一切由您掌控'],

    'ppg.p1j': ['A profile that tells your story', '讲述您故事的个人资料'],
    'ppg.p1p': ['Your photo, name, headline, location, and a short story about you, neatly on one page. Add skills and roles so other members and partners can find you easily.', '照片、姓名、头衔、所在地和一段简短的自我介绍，整齐呈现在同一页面。添加技能和角色，让其他成员和合作伙伴轻松找到您。'],
    'ppg.p1a': ['Headline, location, and an About Me section', '头衔、所在地和“关于我”栏目'],
    'ppg.p1b': ['Skills &amp; Roles that are searchable in Connections', '可在人脉中被搜索到的技能与角色'],
    'ppg.p1c': ['Ten link types: LinkedIn, Instagram, X, YouTube, TikTok, GitHub, Facebook, Telegram, website, and portfolio', '十种链接：LinkedIn、Instagram、X、YouTube、TikTok、GitHub、Facebook、Telegram、网站和作品集'],
    'ppg.p1d': ['A +20 CATA point bonus for a complete profile', '资料完整可获 +20 CATA 积分奖励'],

    'ppg.p2j': ['One link for your bio, CV, and applications', '一个链接，搞定个人简介、简历和求职申请'],
    'ppg.p2p': ['Every member gets a Catalyst ID and a public profile with an easy-to-remember address. Share it with recruiters, partners, or potential co-founders: they see your profile, work, communities, and Journey stage without needing an account.', '每位成员都会获得 Catalyst ID 和一个好记的公开主页地址。分享给招聘方、合作伙伴或潜在联合创始人：他们无需注册账号，就能看到您的资料、作品、社群和旅程阶段。'],
    'ppg.p2a': ['Custom address catalystsociety.id/pass/your-name', '自定义地址 catalystsociety.id/pass/your-name'],
    'ppg.p2b': ['QR code for events and business cards', '用于活动和名片的二维码'],
    'ppg.p2c': ['Share button that opens apps on your phone', '一键分享到手机上的应用'],
    'ppg.p2d': ['Your public profile shows your Journey stage and what it means', '公开主页会显示您的旅程阶段及其含义'],
    'ppg.mSalin': ['Copy', '复制'], 'ppg.mSalinT': ['Copy link', '复制链接'],

    'ppg.p3j': ['A journey that is recorded and celebrated', '被记录、被庆祝的成长旅程'],
    'ppg.p3p': ['Seven stages from Explorer to Founder. You move up automatically once the requirements are met, or after team verification for key milestones such as bootcamps, contributions on Finder, Labs projects, and Founder status.', '从 Explorer 到 Founder 共七个阶段。满足条件后自动晋升；训练营、Finder 贡献、Labs 项目和 Founder 身份等重要成就则由团队审核认证。'],
    'ppg.p3a': ['A celebration card for every new stage, ready to download and share', '每次晋升都有一张可下载、可分享的庆祝卡'],
    'ppg.p3b': ['From +25 to +300 CATA points per stage', '每个阶段 +25 至 +300 CATA 积分'],
    'ppg.p3c': ['Requirements and steps for every stage are explained on the Journey page', '每个阶段的条件和步骤都在旅程页面中说明'],
    'ppg.p3d': ['Founders receive exclusive Catalyst merchandise', 'Founder 可获得 Catalyst 专属周边'],
    'ppg.mTahap2': ['Stage 2 of 7', '第 2 阶段，共 7 个'], 'ppg.mPoin25': ['+25 CATA points', '+25 CATA 积分'],

    'ppg.p4j': ['Get into the right communities, directly', '直接加入合适的社群'],
    'ppg.p4p': ['Choose from 19+ Catalyst partner communities across five channels: Business, Investments, AI &amp; Technology, Builders, and Social Impact. The Add button opens the community\'s official group directly, and your memberships appear on your profile.', '从 19+ 个 Catalyst 合作社群中选择，覆盖五大频道：Business、Investments、AI &amp; Technology、Builders 和 Social Impact。点击“添加”即可直接打开社群官方群组，您的成员身份也会显示在个人资料中。'],
    'ppg.p4a': ['A directory with channel filters and search', '支持频道筛选和搜索的社群目录'],
    'ppg.p4b': ['Join via WhatsApp, Discord, or the community\'s official site', '通过 WhatsApp、Discord 或社群官网加入'],
    'ppg.p4c': ['Five communities take you to the Connector stage', '加入五个社群即可迈向 Connector 阶段'],
    'ppg.mTambah': ['Add', '添加'], 'ppg.mGabung': ['Joined', '已加入'],

    'ppg.p5j': ['Show proof, not just claims', '用证据说话，而不只是声称'],
    'ppg.p5p': ['Save the projects, products, or communities you have built, complete with your role and links. Certificates with a credential ID or proof link are marked verified right away; the rest still show, with an honest label.', '保存您打造过的项目、产品或社群，附上您的角色和链接。带有凭证 ID 或证明链接的证书会立即标为已认证；其余证书照常显示，并如实标注。'],
    'ppg.p5a': ['A project portfolio with roles, dates, and links', '包含角色、时间和链接的项目作品集'],
    'ppg.p5b': ['Upload certificate images (JPG, PNG, or WebP, up to 5 MB)', '上传证书图片（JPG、PNG 或 WebP，最大 5 MB）'],
    'ppg.p5c': ['A blue Verified or yellow Not yet verified label on every certificate', '每张证书都带有蓝色“已认证”或黄色“未认证”标记'],
    'ppg.mVerif': ['Verified', '已认证'], 'ppg.mBelum': ['Not yet verified', '未认证'],
    'ppg.mKred': ['Coursera · Credential ID attached', 'Coursera · 已附凭证 ID'],
    'ppg.mJuara': ['1st place, Business Case', '商业案例大赛冠军'], 'ppg.mKampus': ['Campus competition', '校园竞赛'],

    'ppg.p6j': ['Find peers, mentors, and teammates', '找到伙伴、导师和团队'],
    'ppg.p6p': ['Search Catalyst members by name or role, then filter by industry, Journey stage, and the badges, skills, and roles you share. Follow the people who matter and see who follows you.', '按姓名或角色搜索 Catalyst 成员，再按行业、旅程阶段以及与您相同的徽章、技能和角色进行筛选。关注相关的人，并查看谁关注了您。'],
    'ppg.p6a': ['Filters for industry, stage, and things in common', '按行业、阶段和共同点筛选'],
    'ppg.p6b': ['Sort by most relevant or highest points', '按最相关或积分最高排序'],
    'ppg.p6c': ['Five connections help you reach the Connector stage', '五位联系人助您迈向 Connector 阶段'],
    'ppg.mCari': ['<span></span>Search name, headline, or role', '<span></span>搜索姓名、头衔或角色'],
    'ppg.mTahapJ': ['Journey stage', '旅程阶段'], 'ppg.mSama': ['In common · 2', '共同点 · 2'],
    'ppg.mIkuti': ['Follow', '关注'], 'ppg.mMengikuti': ['Following', '已关注'],

    'ppg.p7j': ['CV, analytics, and privacy controls', '简历、数据分析与隐私控制'],
    'ppg.p7p': ['Attach your CV as a PDF or a Google Drive link; visitors see it as a preview without downloading. Track how often your profile is viewed and where your CATA points come from. You control all of it.', '以 PDF 或 Google Drive 链接附上简历，访客无需下载即可预览。查看您的主页被浏览的次数以及 CATA 积分的来源。一切都由您自己设置。'],
    'ppg.p7a': ['PDF CV up to 5 MB or a Google Drive link', 'PDF 简历最大 5 MB，或 Google Drive 链接'],
    'ppg.p7b': ['Analytics for profile visits and point sources', '主页访问与积分来源分析'],
    'ppg.p7c': ['Set your profile to public or private, and choose whether your CV is shown', '设置公开或私密主页，并决定是否展示简历'],
    'ppg.p7d': ['Delete your account anytime from Settings', '随时可在设置中删除账号'],
    'ppg.mKunjungan': ['Profile visits', '主页访问量'], 'ppg.mPublik': ['Public profile', '公开主页'],
    'ppg.mTampilCV': ['Show CV on public profile', '在公开主页展示简历'],

    'ppg.jyK': ['Catalyst Journey · 7 stages', 'Catalyst Journey · 7 个阶段'],
    'ppg.jyJ': ['How far do you want to go?', '您想走多远？'],
    'ppg.jyP': ['Pick a stage to see your role, how to get there, and what you gain. Every member starts as an Explorer.', '选择一个阶段，了解您的角色、达成方式和可获得的权益。所有成员都从 Explorer 起步。'],
    'ppg.dari7': ['of 7', '共 7 个'],
    'ppg.sebelum': ['Previous stage', '上一阶段'], 'ppg.berikut': ['Next stage', '下一阶段'],
    'ppg.cara': ['How to get there', '达成方式'], 'ppg.dapat': ['What you get', '您将获得'], 'ppg.dukung': ['Powered by', '支持项目'],
    'ppg.mulai': ['Start as an Explorer', '从 Explorer 开始'],

    'ppg.siapaK': ['Who it is for', '适合谁'],
    'ppg.siapaJ': ['Made for builders, read by opportunities.', '为 builder 而生，被机会看见。'],
    'ppg.s1k': ['Students &amp; young talent', '学生与青年人才'], 'ppg.s1j': ['Build your reputation early', '尽早建立声誉'],
    'ppg.s1p': ['Gather your work, certificates, and communities in one profile you can attach to every internship, scholarship, or competition application.', '把作品、证书和社群汇集到一个档案中，每次申请实习、奖学金或比赛时都能附上。'],
    'ppg.s2k': ['Builders &amp; founders', 'Builder 与创始人'], 'ppg.s2j': ['Find a team and mentors', '找到团队和导师'],
    'ppg.s2p': ['Show the project you are building, find teammates through Connections, and move up to Labs and Ventures with Catalyst.', '展示您正在打造的项目，通过人脉找到伙伴，并与 Catalyst 一起进阶到 Labs 和 Ventures。'],
    'ppg.s3k': ['Recruiters &amp; partners', '招聘方与合作伙伴'], 'ppg.s3j': ['See verified talent', '发现经过认证的人才'],
    'ppg.s3p': ['Public profiles show Journey stage, work, and certificates along with their verification status, so you can assess faster and more accurately.', '公开主页展示旅程阶段、作品和证书及其认证状态，让评估更快、更准。'],
    'ppg.s3a': ['Propose a collaboration', '提出合作'],

    'ppg.caraK': ['How it works', '如何运作'],
    'ppg.caraJ': ['Three steps, under five minutes.', '三个步骤，不到五分钟。'],
    'ppg.c1j': ['Sign up', '注册'], 'ppg.c1p': ['Create an account with your email and choose your industry. Your Catalyst ID is issued instantly.', '用邮箱创建账号并选择您的行业，Catalyst ID 即时发放。'],
    'ppg.c2j': ['Complete your profile', '完善资料'], 'ppg.c2p': ['Add your photo, headline, skills, links, communities, and work. A complete profile earns +20 CATA points.', '添加照片、头衔、技能、链接、社群和作品。资料完整可获 +20 CATA 积分。'],
    'ppg.c3j': ['Share and grow', '分享与成长'], 'ppg.c3p': ['Share your Passport link, connect with other members, and move up your Journey.', '分享您的 Passport 链接，与其他成员建立联系，在旅程中不断晋升。'],

    'ppg.faqK': ['FAQ', '常见问题'],
    'ppg.faqJ': ['Frequently asked.', '大家常问的问题。'],
    'ppg.q1': ['Is Catalyst Passport free?', 'Catalyst Passport 免费吗？'],
    'ppg.a1': ['Yes. Creating and using Catalyst Passport costs nothing.', '是的。创建和使用 Catalyst Passport 完全免费。'],
    'ppg.q2': ['What is a Catalyst ID?', '什么是 Catalyst ID？'],
    'ppg.a2': ['A unique member number in the CP-00001 format, issued automatically when you sign up. It appears on your Passport and Journey cards.', '格式为 CP-00001 的唯一会员编号，注册时自动发放，并显示在您的 Passport 和旅程卡片上。'],
    'ppg.q3': ['How does a certificate get verified?', '证书如何获得认证？'],
    'ppg.a3': ['Fill in a credential ID or proof link when you add a certificate. Certificates with either one are automatically marked Verified. Without both, the certificate still shows, labeled Not yet verified.', '添加证书时填写凭证 ID 或证明链接。有其中任意一项的证书会自动标为“已认证”；两者都没有时，证书仍会显示，并标注“未认证”。'],
    'ppg.q4': ['What are CATA Points for?', 'CATA 积分有什么用？'],
    'ppg.a4': ['CATA points record your activity, such as completing your profile and moving up a stage. Moving up your Journey depends on each stage\'s requirements, not on how many points you have.', 'CATA 积分记录您的活动，例如完善资料和晋升阶段。旅程阶段的晋升取决于各阶段的条件，而不是积分多少。'],
    'ppg.q5': ['Can I make my profile private?', '可以把我的主页设为私密吗？'],
    'ppg.a5': ['Yes. In Settings you can turn off your public profile and choose whether your CV appears on it.', '可以。您可以在设置中关闭公开主页，并决定简历是否在公开主页上显示。'],
    'ppg.q6': ['Can I change my profile address?', '可以更改我的主页地址吗？'],
    'ppg.a6': ['Yes. Your custom address catalystsociety.id/pass/your-name can be changed in Settings. The old link stops working once the address changes.', '可以。自定义地址 catalystsociety.id/pass/your-name 可在设置中修改。地址更改后，旧链接将失效。'],
    'ppg.q7': ['Who can see my data?', '谁可以看到我的数据？'],
    'ppg.a7': ['Only you can change your Passport data. Visitors see the parts you show on your public profile, and you can delete your account anytime.', '只有您可以修改自己的 Passport 数据。访客只能看到您在公开主页上展示的部分，您也可以随时删除账号。'],

    'ppg.akhirJ': ['Your Passport is waiting.', '您的 Passport 已准备就绪。'],
    'ppg.akhirP': ['Join for free, get your Catalyst ID, and start your journey in Indonesia\'s builder ecosystem.', '免费加入，获取 Catalyst ID，在印尼 builder 生态中开启您的旅程。'],
    'ppg.buatGratis': ['Create your free Passport', '免费创建 Passport'],
    'ppg.kembali': ['Back to catalystsociety.id', '返回 catalystsociety.id']
  };

  /* Indonesia: isi asli dari HTML dan judul tab */
  K.id['ppg.title'] = document.title;
  document.querySelectorAll('[data-i18n^="ppg."]').forEach(function (el) { K.id[el.dataset.i18n] = el.innerHTML; });
  document.querySelectorAll('[data-i18n-ph^="ppg."]').forEach(function (el) { K.id[el.getAttribute('data-i18n-ph')] = el.getAttribute('placeholder'); });
  document.querySelectorAll('[data-i18n-aria^="ppg."]').forEach(function (el) { K.id[el.getAttribute('data-i18n-aria')] = el.getAttribute('aria-label'); });
  Object.keys(T).forEach(function (k) { K.en[k] = T[k][0]; K.zh[k] = T[k][1]; });

  document.addEventListener('bahasa-berubah', function (e) {
    document.title = (K[e.detail] || K.id)['ppg.title'];
  });
})();
