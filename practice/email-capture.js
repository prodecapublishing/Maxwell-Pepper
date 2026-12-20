// Optional cram-sheet signup on /practice/<exam>/ pages.
// The quiz itself stays free with no sign-up.
(function () {
  'use strict';

  function examSlug() {
    var parts = location.pathname.split('/').filter(Boolean);
    return parts[1] || '';
  }

  document.addEventListener('DOMContentLoaded', function () {
    var root = document.querySelector('.email-capture');
    if (!root) return;
    var form = root.querySelector('form');
    var status = root.querySelector('.email-capture-status');
    if (!form || !status) return;

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var email = (form.email && form.email.value || '').trim();
      var tips = !!(form.tips && form.tips.checked);
      var website = (form.website && form.website.value) || '';
      var exam = (form.exam && form.exam.value) || examSlug();
      var button = form.querySelector('button[type="submit"]');

      status.textContent = '';
      status.className = 'email-capture-status';
      if (!email) {
        status.textContent = 'Enter an email address.';
        status.classList.add('is-error');
        return;
      }

      if (button) button.disabled = true;
      fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: email, exam: exam, tips: tips, website: website })
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          return { ok: res.ok && data && data.ok, status: res.status };
        });
      }).then(function (result) {
        if (result.ok) {
          status.textContent = 'Check your inbox for the cram sheet. If it is not there in a few minutes, look in spam.';
          status.classList.add('is-ok');
          form.reset();
        } else if (result.status === 429) {
          status.textContent = 'Too many requests from this network. Try again in a few minutes.';
          status.classList.add('is-error');
        } else {
          status.textContent = 'The cram sheet could not be sent just now. Try again later.';
          status.classList.add('is-error');
        }
      }).catch(function () {
        status.textContent = 'The cram sheet could not be sent just now. Try again later.';
        status.classList.add('is-error');
      }).then(function () {
        if (button) button.disabled = false;
      });
    });
  });
})();
