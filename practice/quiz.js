// Turns the static questions on a /practice/<exam>/ page into a scored quiz.
// Without JavaScript the page keeps working as plain expandable questions.
(function () {
  'use strict';

  // Analytics hook: a no-op until the site has an analytics tool.
  function track(name, props) {
    try {
      if (typeof window.prodecaTrack === 'function') window.prodecaTrack(name, props || {});
    } catch (e) { /* never break the quiz */ }
  }

  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = list[i]; list[i] = list[j]; list[j] = t;
    }
    return list;
  }

  function answerLetter(body) {
    var strongs = body.querySelectorAll('strong');
    for (var i = 0; i < strongs.length; i++) {
      var m = /^Answer:\s*([A-Z])\b/.exec(strongs[i].textContent.trim());
      if (m) return { letter: m[1], el: strongs[i] };
    }
    return null;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var cards = Array.prototype.slice.call(document.querySelectorAll('details.q'));
    var exam = (location.pathname.split('/').filter(Boolean)[1]) || 'practice';
    var quiz = [];

    cards.forEach(function (card) {
      var body = card.querySelector('.body');
      var list = body && body.querySelector('ol.choices');
      var ans = body && answerLetter(body);
      if (!list || !ans) return;
      var items = Array.prototype.slice.call(list.children);
      var correctIndex = ans.letter.charCodeAt(0) - 65;
      if (!items[correctIndex]) return;
      quiz.push({ card: card, body: body, list: list, items: items, correct: items[correctIndex], ans: ans });
    });
    if (!quiz.length) return;

    var answered = 0, right = 0, started = false;
    var status = document.createElement('div');
    status.className = 'quiz-status';
    status.setAttribute('aria-live', 'polite');
    quiz[0].card.parentNode.insertBefore(status, quiz[0].card);

    var result = document.createElement('section');
    result.className = 'quiz-result';
    result.hidden = true;
    var last = quiz[quiz.length - 1].card;
    last.parentNode.insertBefore(result, last.nextSibling);

    function renderStatus() {
      status.textContent = answered === 0
        ? 'Pick an answer for each question. Your score appears at the end.'
        : 'Answered ' + answered + ' of ' + quiz.length + ' · ' + right + ' correct';
    }

    function showResult() {
      var pct = Math.round((right / quiz.length) * 100);
      var book = document.querySelector('.book-box a[href*="amazon.com"]');
      var msg = pct >= 80 ? 'Strong start. Keep drilling the topics you missed.'
        : pct >= 60 ? 'Close. The questions you missed show where to study next.'
        : 'Good baseline. The book walks through each of these topics.';
      result.innerHTML = '';
      var h = document.createElement('h2'); h.className = 'heading';
      h.textContent = 'Your score: ' + right + ' of ' + quiz.length + ' (' + pct + '%)';
      var p = document.createElement('p'); p.textContent = msg;
      result.appendChild(h); result.appendChild(p);
      var actions = document.createElement('div'); actions.className = 'quiz-actions';
      if (book) {
        var a = document.createElement('a');
        a.className = 'btn btn-amazon'; a.href = book.href; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'Study the missed topics in the book';
        a.addEventListener('click', function () { track('quiz_book_click', { exam: exam, score: pct }); });
        actions.appendChild(a);
      }
      var again = document.createElement('button');
      again.type = 'button'; again.className = 'btn btn-outline'; again.textContent = 'Try again in a new order';
      again.addEventListener('click', function () { track('quiz_retry', { exam: exam }); location.reload(); });
      actions.appendChild(again);
      result.appendChild(actions);
      result.hidden = false;
      track('quiz_complete', { exam: exam, score: pct, correct: right, total: quiz.length });
    }

    quiz.forEach(function (q, n) {
      q.card.classList.add('quiz-ready');
      q.card.open = true;
      q.card.querySelector('summary').addEventListener('click', function (e) { e.preventDefault(); });
      // Hide the answer and explanation until the reader picks.
      var reveal = [];
      for (var el = q.list.nextElementSibling; el; el = el.nextElementSibling) reveal.push(el);
      reveal.forEach(function (el) { el.hidden = true; });
      // The answer key says "Answer: A"; after shuffling, restate it as the answer text.
      shuffle(q.items).forEach(function (li) { q.list.appendChild(li); });
      var t = q.correct.textContent.trim();
      q.ans.el.textContent = 'Answer: ' + t + (/[.?!]$/.test(t) ? '' : '.');

      q.items.forEach(function (li) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice-btn';
        while (li.firstChild) btn.appendChild(li.firstChild);
        li.appendChild(btn);
        btn.addEventListener('click', function () {
          if (q.done) return;
          q.done = true;
          if (!started) { started = true; track('quiz_start', { exam: exam }); }
          var ok = li === q.correct;
          answered++; if (ok) right++;
          li.classList.add(ok ? 'is-right' : 'is-wrong');
          q.correct.classList.add('is-right');
          q.items.forEach(function (x) { x.firstChild.disabled = true; });
          reveal.forEach(function (el) { el.hidden = false; });
          q.card.classList.add(ok ? 'got-right' : 'got-wrong');
          track('quiz_answer', { exam: exam, question: n + 1, correct: ok });
          renderStatus();
          if (answered === quiz.length) showResult();
        });
      });
    });
    renderStatus();
  });
})();
