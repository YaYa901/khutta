(() => {
  const csrf = () => document.querySelector('input[name="_csrf"]')?.value || document.querySelector('meta[name="csrf"]')?.content || '';
  const planId = () => document.querySelector('[data-plan-id]')?.dataset.planId || '';

  // ---------- بانى الخطة ----------
  const form = document.getElementById('plan-form');
  if (form) {
    const subjectsBox = document.getElementById('subjects');
    const subjectTpl = document.getElementById('subject-template');
    const topicTpl = document.getElementById('topic-template');
    const errorsBox = document.getElementById('form-errors');
    const statusBox = document.getElementById('form-status');

    const addTopic = (block, { name = '', minutes = 45 } = {}) => {
      const node = topicTpl.content.firstElementChild.cloneNode(true);
      node.querySelector('.topic-name').value = name;
      node.querySelector('.topic-minutes').value = minutes;
      node.querySelector('.remove-topic').addEventListener('click', () => {
        const topics = block.querySelector('.topics');
        node.remove();
        if (!topics.children.length) addTopic(block);
      });
      block.querySelector('.topics').appendChild(node);
      return node;
    };

    const addSubject = ({ name = '', weight = 3, topics = [{}, {}] } = {}) => {
      const block = subjectTpl.content.firstElementChild.cloneNode(true);
      block.querySelector('.subject-name').value = name;
      block.querySelector('.subject-weight').value = String(weight);
      block.querySelector('.add-topic').addEventListener('click', () => addTopic(block));
      block.querySelector('.remove-subject').addEventListener('click', () => {
        block.remove();
        if (!subjectsBox.children.length) addSubject();
      });
      block.querySelector('.topics').innerHTML = '';
      subjectsBox.appendChild(block);
      topics.forEach((topic) => addTopic(block, topic));
      return block;
    };

    document.getElementById('add-subject').addEventListener('click', () => addSubject());
    addSubject({ topics: [{}, {}] });

    const collect = () => ({
      name: form.querySelector('[name="name"]').value.trim(),
      examDate: form.querySelector('[name="examDate"]').value,
      dailyMinutes: Number(form.querySelector('[name="dailyMinutes"]').value),
      subjects: [...subjectsBox.querySelectorAll('.subject-block')].map((block) => ({
        name: block.querySelector('.subject-name').value.trim(),
        weight: Number(block.querySelector('.subject-weight').value),
        topics: [...block.querySelectorAll('.topic-row')]
          .map((row) => ({ name: row.querySelector('.topic-name').value.trim(), minutes: Number(row.querySelector('.topic-minutes').value) }))
          .filter((topic) => topic.name),
      })),
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorsBox.hidden = true;
      errorsBox.innerHTML = '';
      statusBox.textContent = 'بنحسب الخطة…';
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        const response = await fetch('/api/plans', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-csrf': csrf() },
          body: JSON.stringify(collect()),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const messages = data.errors?.length ? data.errors : [data.message || 'حصلت مشكلة، جرّب تاني.'];
          errorsBox.replaceChildren(...messages.map((message) => {
            const item = document.createElement('li');
            item.textContent = String(message);
            return item;
          }));
          errorsBox.hidden = false;
          statusBox.textContent = '';
          errorsBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        window.location.href = data.url;
      } catch (error) {
        const item = document.createElement('li');
        item.textContent = 'مفيش اتصال بالسيرفر. جرّب تاني.';
        errorsBox.replaceChildren(item);
        errorsBox.hidden = false;
        statusBox.textContent = '';
      } finally {
        button.disabled = false;
      }
    });
  }

  // ---------- تعليم المواضيع ----------
  document.querySelectorAll('.task-form').forEach((taskForm) => {
    taskForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = taskForm.querySelector('.task-toggle');
      button.disabled = true;
      try {
        const response = await fetch(taskForm.action, {
          method: 'POST',
          headers: { 'x-csrf': csrf(), 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(new FormData(taskForm)).toString(),
        });
        if (!response.ok) throw new Error('failed');
        window.location.reload();
      } catch (error) {
        button.disabled = false;
        const note = document.querySelector('.today-note');
        if (note) note.textContent = 'معلّمش، جرّب تاني.';
      }
    });
  });

  // ---------- لينك المشاركة ----------
  const shareButton = document.getElementById('make-share');
  if (shareButton) {
    shareButton.addEventListener('click', async () => {
      shareButton.disabled = true;
      try {
        const response = await fetch(`/app/p/${planId()}/share`, { method: 'POST', headers: { 'x-csrf': csrf() } });
        const data = await response.json();
        if (!response.ok) throw new Error('failed');
        const box = document.createElement('div');
        box.className = 'share-box';
        const input = document.createElement('input');
        input.className = 'share-input';
        input.dir = 'ltr';
        input.readOnly = true;
        input.value = data.url;
        const copy = document.createElement('button');
        copy.className = 'btn btn-small copy';
        copy.type = 'button';
        copy.textContent = 'نسخ';
        copy.addEventListener('click', () => copyLink(data.url, copy));
        box.append(input, copy);
        shareButton.replaceWith(box);
      } catch (error) {
        shareButton.disabled = false;
        shareButton.textContent = 'معلش، جرّب تاني';
      }
    });
  }

  const copyLink = async (text, button) => {
    const full = new URL(text, window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(full);
      button.textContent = 'اتنسخ';
    } catch (error) {
      button.textContent = full;
    }
    setTimeout(() => {
      button.textContent = 'نسخ';
    }, 2200);
  };

  document.querySelectorAll('.copy[data-copy]').forEach((button) => {
    button.addEventListener('click', () => copyLink(button.dataset.copy, button));
  });
})();
