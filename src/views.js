const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

const toDate = (iso) => new Date(`${iso}T00:00:00Z`);

export function dayLabel(iso) {
  const date = toDate(iso);
  return WEEKDAYS[date.getUTCDay()];
}
export function shortDate(iso) {
  const date = toDate(iso);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}
export function fullDate(iso) {
  return `${dayLabel(iso)} ${shortDate(iso)}`;
}
export function formatMinutes(total) {
  const minutes = Math.round(Number(total) || 0);
  if (minutes < 60) return `${minutes} دقيقة`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const hoursText = hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتين' : `${hours} ساعات`;
  if (!rest) return hoursText;
  const restText = rest === 1 ? 'دقيقة' : rest === 2 ? 'دقيقتين' : rest <= 10 ? `${rest} دقائق` : `${rest} دقيقة`;
  return `${hoursText} و${restText}`;
}
/** 1 يوم / يومين / 4 أيام / 11 يوم */
export function daysText(count) {
  const n = Math.abs(Math.round(Number(count) || 0));
  if (n === 0) return '0 يوم';
  if (n === 1) return 'يوم واحد';
  if (n === 2) return 'يومين';
  if (n <= 10) return `${n} أيام`;
  return `${n} يوم`;
}
export function daysUntil(today, examDate) {
  return Math.round((toDate(examDate) - toDate(today)) / 86400000);
}

const csrfField = (csrf) => `<input type="hidden" name="_csrf" value="${esc(csrf)}">`;

function layout({ title, description, body, user = null, active = '', page = '', scripts = true }) {
  const navLink = (href, label, key) =>
    `<a class="nav-link${active === key ? ' is-active' : ''}" href="${href}">${label}</a>`;
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#24332c">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%2324332c'/%3E%3Cpath d='M10 9h12M10 16h12M10 23h7' stroke='%23e9dfc9' stroke-width='2.4' stroke-linecap='round'/%3E%3Cpath d='M23 22.5l2 2 3.5-4' stroke='%23c2603f' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' fill='none'/%3E%3C/svg%3E">
<link rel="stylesheet" href="/styles.css">
</head>
<body data-page="${esc(page)}">
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/">
      <span class="brand-mark">خطة</span>
      <span class="brand-note">مذاكرة بتعيد ترتيب نفسها</span>
    </a>
    <nav class="nav">
      ${user
        ? `${navLink('/app', 'خططي', 'app')}
      <form method="post" action="/logout">${csrfField(user.csrf ?? '')}<button class="link-button" type="submit">خروج</button></form>`
        : `${navLink('/login', 'دخول', 'login')}
      <a class="btn btn-small" href="/signup">ابدأ خطة</a>`}
    </nav>
  </div>
</header>
<main class="${page}">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <p class="small muted">خطة أداة تنظيم مذاكرة، مش مصدر شرح للمناهج. <a href="/privacy">الخصوصية</a></p>
  </div>
</footer>
${scripts ? '<script src="/app.js" defer></script>' : ''}
</body>
</html>`;
}

function progressBar(done, total) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return `<progress class="bar" value="${Number(done) || 0}" max="${Number(total) || 1}" aria-label="خلصت ${percent}%"></progress>`;
}

function samplePlan() {
  const rows = [
    { day: 'الخميس 24 ديسمبر', items: ['النهايات والاتصال — 60 د', 'المشتقة وتطبيقاتها — 45 د'], total: '105 دقايق' },
    { day: 'الجمعة 25 ديسمبر', items: ['قواعد النحو: الممنوع من الصرف — 40 د', 'الهندسة التحليلية — 50 د'], total: '90 دقيقة' },
    { day: 'السبت 26 ديسمبر', items: ['مراجعة التفاضل — 35 د', 'الأدب: المدرسة الواقعية — 30 د'], total: '65 دقيقة' },
  ];
  return `<div class="sample">
    <div class="sample-head">
      <span class="tag">مثال</span>
      <strong>امتحان التفاضل والعربي</strong>
      <span class="small muted">باقي 6 أيام · 120 دقيقة في اليوم</span>
    </div>
    <ul class="sample-rows">
      ${rows.map((row) => `<li><span class="sample-day">${row.day}</span><span class="sample-items">${row.items.map((item) => `<span>${item}</span>`).join('')}</span><span class="sample-total">${row.total}</span></li>`).join('')}
    </ul>
    <p class="sample-note">فوّتت يوم؟ المواضيع اللي فيه بتتوزع على الأيام الباقية لوحدها، والخطة بتتحسب من جديد.</p>
  </div>`;
}

export function landingPage({ user }) {
  const body = `
  <section class="hero wrap">
    <div class="hero-copy">
      <span class="eyebrow">لطلبة المدارس والجامعات</span>
      <h1>خطة مذاكرة تتوزّع على الأيام، وتتظبط لوحدها لما تتأخر.</h1>
      <p class="lead">اكتب المواد والمواضيع والوقت اللي تقدر تذاكر فيه كل يوم، وحدّد يوم الامتحان. خطة تقسم الباقي على الأيام وتفضل ماشية معاك، وكل مرة تتأخر بتحسب نفسها من جديد بدل ما تفضل شايل همّ خطة قديمة.</p>
      <div class="hero-actions">
        <a class="btn" href="${user ? '/app/new' : '/signup'}">اعمل خطتك</a>
        ${user ? '' : '<a class="btn btn-ghost" href="/login">عندي حساب</a>'}
      </div>
      <p class="small muted hero-note">مجاني، ومحتاج بس بريد وكلمة مرور. بياناتك ملكك وتقدر تحذف الخطة في أي وقت.</p>
    </div>
    ${samplePlan()}
  </section>

  <section class="wrap section">
    <h2 class="section-title">المشكلة اللي بتوقف معظم الناس</h2>
    <div class="cards">
      <article class="card">
        <h3>الجدول بيتكتب مرة ويفضل مكانه</h3>
        <p>بتعمل جدول حلو أول يوم، تغيب يومين، وبعدها الجدول بقى كذبة. الفرق بين اللي انت مخططه واللي بتعمله فعلاً بيكبر كل يوم.</p>
      </article>
      <article class="card">
        <h3>مش عارف إيه اللي فاتك</h3>
        <p>لما تسيب يوم، صعب تعرف إيه المواضيع اللي اتأجلت، ولا إيه اللي لازم يتشال عشان الوقت يكفي لحد الامتحان.</p>
      </article>
      <article class="card">
        <h3>الوقت مش متساوي بين المواد</h3>
        <p>مادة تقيلة محتاجة ضعف وقت مادة سهلة. التوزيع اللي بيقسّم المواضيع بالتساوي بيظلم المادة اللي عليها درجات أكتر.</p>
      </article>
    </div>
  </section>

  <section class="wrap section">
    <h2 class="section-title">إزاي خطة بتشتغل</h2>
    <ol class="steps">
      <li><span class="step-num">1</span><div><h3>اكتب موادك ومواضيعك</h3><p>كل مادة بوزن من 1 لـ 5 (قد إيه هي مهمة أو تقيلة)، وكل موضوع بالوقت اللي بياخده تقريباً.</p></div></li>
      <li><span class="step-num">2</span><div><h3>حدّد يوم الامتحان ووقتك اليومي</h3><p>الخطة بتتوزّع على الأيام الباقية، والمواد الأثقل بتاخد نصيب أكبر من الأيام.</p></div></li>
      <li><span class="step-num">3</span><div><h3>علّم على اللي خلصته</h3><p>كل مرة تعلّم على موضوع، الخطة بتتحسب من جديد على الباقي. فوّتت يوم؟ المواضيع بتتوزع على الأيام اللي بعده وانت شايف الرقم الجديد.</p></div></li>
    </ol>
  </section>

  <section class="wrap section">
    <div class="limits">
      <h2 class="section-title">اللي الأداة مش بتعمله (بصراحة)</h2>
      <ul class="check-list">
        <li>مش بتشرح لك المنهج ولا بتلخّصه، هي بس بتنظّم وقتك.</li>
        <li>مش محرك تكرار متباعد (spaced repetition) — بتوزّع مواضيع، مش بتولّد كروت مراجعة.</li>
        <li>جودة الخطة بتعتمد على الأوقات والأوزان اللي انت بتكتبها. لو الأرقام مش واقعية، الخطة هتطلع مش واقعية.</li>
        <li>مفيش ذكاء اصطناعي بيقرا كتابك؛ المواضيع انت اللي بتكتبها.</li>
      </ul>
    </div>
  </section>`;
  return layout({ title: 'خطة — خطة مذاكرة بتعيد ترتيب نفسها', description: 'اكتب موادك ويوم امتحانك، وخد خطة مذاكرة موزّعة على الأيام بتتظبط لوحدها لما تتأخر.', body, user, page: 'landing' });
}

export function authPage({ mode, csrf, errors = [], value = {} }) {
  const isSignup = mode === 'signup';
  const body = `
  <section class="auth wrap">
    <div class="auth-card">
      <h1>${isSignup ? 'اعمل حساب وابدأ خطة' : 'ادخل على خططك'}</h1>
      <p class="muted">${isSignup ? 'محتاج بس اسم وبريد وكلمة مرور.' : 'بريدك وكلمة المرور اللي سجلت بيهم.'}</p>
      ${errors.length ? `<ul class="errors">${errors.map((error) => `<li>${esc(error)}</li>`).join('')}</ul>` : ''}
      <form method="post" action="${isSignup ? '/signup' : '/login'}" class="stack">
        ${csrfField(csrf)}
        ${isSignup ? `<label class="field"><span>الاسم</span><input name="name" autocomplete="name" required maxlength="60" value="${esc(value.name ?? '')}"></label>` : ''}
        <label class="field"><span>البريد الإلكتروني</span><input type="email" name="email" autocomplete="email" required maxlength="120" dir="ltr" value="${esc(value.email ?? '')}"></label>
        <label class="field"><span>كلمة المرور</span><input type="password" name="password" autocomplete="${isSignup ? 'new-password' : 'current-password'}" required minlength="8" maxlength="200"></label>
        <button class="btn btn-block" type="submit">${isSignup ? 'إنشاء الحساب' : 'دخول'}</button>
      </form>
      <p class="small muted auth-switch">${isSignup ? 'عندك حساب؟ <a href="/login">ادخل</a>' : 'جديد هنا؟ <a href="/signup">اعمل حساب</a>'}</p>
    </div>
  </section>`;
  return layout({ title: isSignup ? 'حساب جديد — خطة' : 'دخول — خطة', description: 'دخول أو إنشاء حساب على خطة.', body, page: 'auth', scripts: false });
}

export function dashboardPage({ user, csrf, plans, today }) {
  const body = `
  <section class="wrap section-tight">
    <div class="page-head">
      <div>
        <h1>خططك</h1>
        <p class="muted">${plans.length ? 'كل خطة بتتحسب من الباقي كل مرة تفتحها.' : 'لسه مفيش خطط. ابدأ بخطة واحدة.'}</p>
      </div>
      <a class="btn" href="/app/new">خطة جديدة</a>
    </div>
    ${plans.length
      ? `<ul class="plan-list">
        ${plans.map((plan) => {
          const left = daysUntil(today, plan.exam_date);
          const percent = plan.topic_count ? Math.round((plan.done_count / plan.topic_count) * 100) : 0;
          return `<li class="plan-row">
            <a class="plan-row-main" href="/app/p/${plan.id}">
              <span class="plan-row-title">${esc(plan.name)}</span>
              <span class="small muted">${esc(fullDate(plan.exam_date))} · ${left < 0 ? 'الامتحان عدّى' : left === 0 ? 'الامتحان النهارده' : `باقي ${daysText(left)}`} · ${plan.daily_minutes} دقيقة/يوم</span>
            </a>
            <div class="plan-row-progress">
              ${progressBar(plan.done_count, plan.topic_count)}
              <span class="small num">${plan.done_count} / ${plan.topic_count} موضوع</span>
              <span class="small muted num">${percent}%</span>
            </div>
          </li>`;
        }).join('')}
      </ul>`
      : `<div class="empty">
        <p>خطتك الأولى بتاخد دقيقتين: اسم الامتحان، المواد، والمواضيع.</p>
        <a class="btn" href="/app/new">اعمل خطة</a>
      </div>`}
  </section>`;
  return layout({ title: 'خططي — خطة', description: 'خطط المذاكرة بتاعتك.', body, user, active: 'app', page: 'dashboard' });
}

export function newPlanPage({ user, csrf, today }) {
  const body = `
  <section class="wrap section-tight narrow">
    <div class="page-head">
      <div>
        <h1>خطة جديدة</h1>
        <p class="muted">اكتب المواد والمواضيع ووقتها التقريبي. تقدر تزوّد مواد ومواضيع بالزرار.</p>
      </div>
    </div>
    <form id="plan-form" class="stack card card-pad" novalidate>
      <input type="hidden" name="_csrf" value="${esc(csrf)}">
      <label class="field"><span>اسم الخطة أو الامتحان</span><input name="name" required maxlength="80" placeholder="مثال: امتحان الفسيولوجي — ترم أول" value=""></label>
      <div class="row-2">
        <label class="field"><span>يوم الامتحان</span><input type="date" name="examDate" required min="${esc(today)}"><span class="hint">السنة/الشهر/اليوم</span></label>
        <label class="field"><span>وقتك في اليوم (دقايق)</span><input type="number" name="dailyMinutes" required min="15" max="720" step="5" value="120" inputmode="numeric"></label>
      </div>

      <div class="subjects" id="subjects"></div>
      <button class="btn btn-ghost btn-block" type="button" id="add-subject">+ ضيف مادة</button>

      <p class="small muted">الوزن من 1 لـ 5: 1 يعني مادة خفيفة أو درجاتها قليلة، 5 يعني مادة تقيلة أو عليها درجات كبيرة.</p>
      <ul class="errors" id="form-errors" hidden></ul>
      <button class="btn btn-block" type="submit">اعمل الخطة</button>
      <p class="small muted" id="form-status" role="status"></p>
    </form>
  </section>
  <template id="subject-template">
    <fieldset class="subject-block">
      <legend>مادة</legend>
      <div class="subject-head">
        <label class="field"><span>اسم المادة</span><input class="subject-name" required maxlength="60" placeholder="مثال: رياضة"></label>
        <label class="field field-small"><span>الوزن</span><select class="subject-weight">${[1, 2, 3, 4, 5].map((weight) => `<option value="${weight}"${weight === 3 ? ' selected' : ''}>${weight}</option>`).join('')}</select></label>
      </div>
      <div class="topics"></div>
      <div class="subject-actions">
        <button class="btn btn-ghost btn-small add-topic" type="button">+ ضيف موضوع</button>
        <button class="link-button remove-subject" type="button">شيل المادة</button>
      </div>
    </fieldset>
  </template>
  <template id="topic-template">
    <div class="topic-row">
      <input class="topic-name" placeholder="اسم الموضوع" maxlength="120">
      <input class="topic-minutes" type="number" min="10" max="600" step="5" value="45" inputmode="numeric" aria-label="دقايق الموضوع">
      <span class="topic-unit small muted">دقيقة</span>
      <button class="link-button remove-topic" type="button" aria-label="شيل الموضوع">×</button>
    </div>
  </template>`;
  return layout({ title: 'خطة جديدة — خطة', description: 'اعمل خطة مذاكرة جديدة.', body, user, active: 'app', page: 'new-plan' });
}

function statusChip(computed, left) {
  if (left < 0) return '<span class="chip chip-warn">الامتحان عدّى</span>';
  if (left === 0) return '<span class="chip chip-warn">الامتحان النهارده</span>';
  if (computed.deficit > 0) return `<span class="chip chip-warn">محتاج ${formatMinutes(computed.deficit)} زيادة في اليوم</span>`;
  if (computed.heavyDays > 0) return `<span class="chip chip-warn">${computed.heavyDays === 1 ? 'يوم واحد' : `${computed.heavyDays} أيام`} أطول من وقتك</span>`;
  return '<span class="chip chip-ok">ماشية على الخطة</span>';
}

function planBody({ plan, computed, subjects, topics, doneRows, today, readOnly = false, csrf, shareUrl = null }) {
  const left = daysUntil(today, plan.exam_date);
  const doneSet = new Set(doneRows.map((row) => Number(row.topic_id)));
  const todayPlan = computed.days[0] ?? { items: [], totalMinutes: 0 };
  const nextDays = computed.days.slice(1);
  const percent = computed.totalCount ? Math.round((computed.doneCount / computed.totalCount) * 100) : 0;
  const toggle = (topicId, label, minutes, subject) => readOnly
    ? `<li class="task is-static"><span class="task-text"><span class="task-subject">${esc(subject)}</span>${esc(label)}<span class="task-min">${minutes} د</span></span></li>`
    : `<li class="task">
        <form method="post" action="/app/p/${plan.id}/toggle" class="task-form">
          ${csrfField(csrf)}
          <input type="hidden" name="topicId" value="${topicId}">
          <button class="task-toggle" type="submit" aria-pressed="false" aria-label="علّم على ${esc(label)}"><span></span></button>
          <span class="task-text"><span class="task-subject">${esc(subject)}</span>${esc(label)}<span class="task-min">${minutes} د</span></span>
        </form>
      </li>`;

  const todayItems = todayPlan.items.length
    ? todayPlan.items.map((item) => toggle(item.topicId, item.name, item.minutes, item.subject)).join('')
    : '<li class="task-empty">مفيش مواضيع متبقية في الخطة. خلصت كل حاجة قبل الامتحان.</li>';

  return `
  <div class="plan-top" data-plan-id="${plan.id}">
    <div>
      <a class="back" href="${readOnly ? '/signup' : '/app'}">${readOnly ? 'اعمل خطتك بنفسك' : '→ كل الخطط'}</a>
      <h1>${esc(plan.name)}</h1>
      <p class="muted plan-meta">${esc(fullDate(plan.exam_date))} · ${left > 0 ? `باقي ${daysText(left)}` : left === 0 ? 'الامتحان النهارده' : 'الامتحان عدّى'} · ${formatMinutes(plan.daily_minutes)} في اليوم</p>
    </div>
    <div class="plan-top-side">${statusChip(computed, left)}</div>
  </div>

  ${readOnly ? '<p class="share-banner">ده لينك مشاركة للقراءة فقط. صاحب الخطة هو اللي بيعلّم على المواضيع.</p>' : ''}

  <div class="plan-grid">
    <div class="plan-main">
      <section class="card card-pad today-card">
        <div class="today-head">
          <div>
            <h2>النهارده — ${esc(fullDate(today))}</h2>
            <p class="small muted">${todayPlan.items.length ? `${todayPlan.items.length} موضوع · ${formatMinutes(todayPlan.totalMinutes)}` : 'مفيش مواضيع لليوم'}</p>
          </div>
          <span class="today-quota">${formatMinutes(todayPlan.totalMinutes)}</span>
        </div>
        <ul class="task-list">${todayItems}</ul>
        ${readOnly ? '' : '<p class="small muted today-note">علّم على اللي خلصته، والخطة هتتحسب من جديد على الباقي.</p>'}
      </section>

      <section class="card card-pad">
        <h2>باقي الأيام</h2>
        ${nextDays.length
          ? `<table class="day-table">
            <thead><tr><th>اليوم</th><th>المواضيع</th><th class="col-min">الوقت</th></tr></thead>
            <tbody>
              ${nextDays.map((day) => `<tr${day.items.length ? '' : ' class="is-empty"'}>
                <td class="day-cell"><strong>${esc(dayLabel(day.date))}</strong><span class="small muted">${esc(shortDate(day.date))}</span></td>
                <td>${day.items.length ? day.items.map((item) => `<span class="pill">${esc(item.name)}<em>${item.minutes} د</em></span>`).join('') : '<span class="small muted">يوم راحة</span>'}</td>
                <td class="col-min num">${day.totalMinutes ? `${day.totalMinutes} د` : '—'}</td>
              </tr>`).join('')}
            </tbody>
            <tfoot><tr><td>الإجمالي</td><td class="small muted">${nextDays.reduce((sum, day) => sum + day.items.length, 0) + todayPlan.items.length} موضوع</td><td class="col-min num">${nextDays.reduce((sum, day) => sum + day.totalMinutes, 0) + todayPlan.totalMinutes} د</td></tr></tfoot>
          </table>
          <p class="small muted table-note">الجدول بيبدأ من بكرة. مواضيع النهارده فوق في الكارت.</p>`
          : '<p class="muted">مفيش أيام جاية قبل الامتحان.</p>'}
      </section>
    </div>

    <aside class="plan-side">
      <section class="card card-pad">
        <h2>التقدّم</h2>
        <div class="big-num num">${percent}%</div>
        ${progressBar(computed.doneCount, computed.totalCount)}
        <p class="small muted">${computed.doneCount} من ${computed.totalCount} موضوع خلصوا.</p>
        <dl class="stat-list">
          <div><dt>الباقي</dt><dd class="num">${formatMinutes(computed.remainingMinutes)}</dd></div>
          <div><dt>الأيام الباقية</dt><dd class="num">${daysText(computed.daysLeft)}</dd></div>
          <div><dt>المطلوب في اليوم</dt><dd class="num">${formatMinutes(computed.neededPerDay)}</dd></div>
        </dl>
        <p class="small muted math">${formatMinutes(computed.remainingMinutes)} ÷ ${daysText(computed.daysLeft)} = ${formatMinutes(computed.neededPerDay)} في اليوم.</p>
      </section>

      <section class="card card-pad">
        <h2>المواد</h2>
        <ul class="subject-list">
          ${computed.subjectStats.map((stat) => `<li>
            <div class="subject-line"><span>${esc(stat.name)}</span><span class="small muted num">${stat.done}/${stat.total}</span></div>
            ${progressBar(stat.done, stat.total)}
            <span class="small muted">باقي ${formatMinutes(stat.remainingMinutes)} · وزن ${stat.weight}</span>
          </li>`).join('')}
        </ul>
      </section>

      ${readOnly ? '' : `<section class="card card-pad">
        <h2>شارك الخطة</h2>
        <p class="small muted">لينك للقراءة فقط، تشوف بيه الخطة من غير ما تقدر تعدّل حاجة.</p>
        ${shareUrl
          ? `<div class="share-box"><code class="share-link" dir="ltr">${esc(shareUrl.slice(0, 10))}…${esc(shareUrl.slice(-6))}</code><button class="btn btn-small copy" type="button" data-copy="${esc(shareUrl)}">انسخ اللينك</button></div>
            <p class="small muted share-hint">الزرار بينسخ اللينك كامل، واللي معاه يقدر يشوف الخطة بس مش يعدّل فيها.</p>`
          : `<button class="btn btn-small" id="make-share" type="button">اعمل لينك مشاركة</button>`}
      </section>

      <section class="card card-pad danger-zone">
        <h2>حذف الخطة</h2>
        <p class="small muted">بيتمسح كل حاجة فيها نهائي.</p>
        <form method="post" action="/app/p/${plan.id}/delete" onsubmit="return confirm('متأكد إنك عايز تحذف الخطة؟')">
          ${csrfField(csrf)}
          <button class="btn btn-danger btn-small" type="submit">احذف الخطة</button>
        </form>
      </section>`}
    </aside>
  </div>`;
}

export function planPage({ user, csrf, plan, computed, subjects, topics, doneRows, today, shareUrl }) {
  const behind = computed.behind ?? null;
  const behindLine = behind && behind.missedTopics > 0
    ? `<p class="behind">${behind.missedTopics === 1 ? 'فاتك موضوع واحد كان مقرر' : `فاتك ${behind.missedTopics} مواضيع كانوا مقررين`} في ${daysText(behind.missedDays)} قبل النهارده (${formatMinutes(behind.missedMinutes)}). الخطة تحت متحسبة على الباقي بس، فمفيش حاجة ضاعت.</p>`
    : '';
  const body = `<section class="wrap section-tight">
    ${behindLine}
    ${planBody({ plan, computed, subjects, topics, doneRows, today, csrf, shareUrl })}
  </section>`;
  return layout({ title: `${plan.name} — خطة`, description: 'خطة المذاكرة بتاعتك.', body, user, active: 'app', page: 'plan' });
}

export function sharePage({ plan, computed, subjects, topics, doneRows, today }) {
  const body = `<section class="wrap section-tight">
    ${planBody({ plan, computed, subjects, topics, doneRows, today, readOnly: true })}
  </section>`;
  return layout({ title: `${plan.name} — خطة مشاركة`, description: 'خطة مذاكرة للقراءة فقط.', body, page: 'share' });
}

export function privacyPage({ user }) {
  const body = `<section class="wrap section-tight narrow prose">
    <h1>الخصوصية</h1>
    <p>خطة بتجمع أقل قدر ممكن من البيانات عشان تشتغل:</p>
    <ul class="check-list">
      <li><strong>الحساب:</strong> اسمك وبريدك الإلكتروني وكلمة مرور متخزنة مشفّرة (scrypt). مفيش تأكيد بريد ولا رسائل تسويقية.</li>
      <li><strong>خططك:</strong> أسماء المواد والمواضيع والأوقات اللي بتكتبها، والمواضيع اللي علّمت إنها خلصت. دي بياناتك، وبتتقري في حسابك بس.</li>
      <li><strong>لينك المشاركة:</strong> لما تعمل لينك مشاركة، أي حد معاه اللينك يقدر يشوف الخطة للقراءة فقط. تقدر تحذف الخطة في أي وقت فيتمسح اللينك معاها.</li>
      <li><strong>الكوكيز:</strong> كوكي جلسة للدخول، وكوكي حماية من الطلبات المزوّرة. مفيش تتبّع ولا إعلانات.</li>
      <li><strong>الحذف:</strong> حذف الخطة بيمسح مواضيعها وسجلّها نهائي من قاعدة البيانات.</li>
    </ul>
    <p class="small muted">لو عايز حسابك يتمسح بالكامل، ابعت من البريد المسجّل بيه.</p>
  </section>`;
  return layout({ title: 'الخصوصية — خطة', description: 'إيه البيانات اللي بتتجمع وإزاي بتتخزن.', body, user, page: 'privacy', scripts: false });
}

export function notFoundPage({ user }) {
  const body = `<section class="wrap section-tight narrow center">
    <h1>الصفحة مش موجودة</h1>
    <p class="muted">يمكن اللينك قديم أو الخطة اتحذفت.</p>
    <a class="btn" href="${user ? '/app' : '/'}">${user ? 'خططي' : 'الصفحة الرئيسية'}</a>
  </section>`;
  return layout({ title: 'مش موجودة — خطة', description: 'الصفحة مش موجودة.', body, user, page: 'notfound', scripts: false });
}
