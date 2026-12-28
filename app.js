(function () {
  "use strict";

  const STORAGE_KEY = "nouns-pronouns-practice:v1";
  const questions = globalThis.PRACTICE_QUESTIONS || [];
  const letters = ["A", "B", "C", "D", "E"];
  const byId = id => document.getElementById(id);
  let answers = {};
  let canSave = true;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      // Keep only valid answers so an old or edited save cannot break the page.
      for (const question of questions) {
        const choice = saved[question.id];
        if (Number.isInteger(choice) && choice >= 0 && choice < question.options.length) answers[question.id] = choice;
      }
    } catch (error) {
      canSave = false;
      byId("save-note").textContent = "Your browser blocked saving, so answers will reset when you close this page.";
    }
  }

  function save() {
    if (!canSave) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
    } catch (error) {
      canSave = false;
      byId("save-note").textContent = "Your answers could not be saved in this browser. They will reset when you close this page.";
    }
  }

  function renderPrompt(question, card) {
    card.append(el("p", "instruction", question.instruction));
    if (question.segments) {
      // Exam format: part (A) / part (B) / part (C) / part (D) / No error (E)
      const line = el("p", "prompt error-line");
      question.options.forEach((option, index) => {
        if (index) line.append(el("span", "slash", " / "));
        const part = el("span", "segment", `${option.text} `);
        part.append(el("b", "", `(${letters[index]})`));
        line.append(part);
      });
      card.append(line);
    }
    if (question.statements) {
      const list = el("ul", "statements");
      question.statements.forEach(text => list.append(el("li", "", text)));
      card.append(list);
    }
    if (question.prompt) {
      const prompt = el("p", "prompt");
      question.prompt.forEach(part => prompt.append(typeof part === "string" ? document.createTextNode(part) : el("span", "highlight", part.hl)));
      card.append(prompt);
    }
  }

  // Section questions link to a concept; tricky-case questions (t1-t10) link to their case page.
  function conceptRef(question) {
    const caseNumber = /^t(\d+)$/.exec(question.concept)?.[1];
    return caseNumber ? { label: `case ${caseNumber}`, href: `#case-${caseNumber}` }
      : { label: `concept ${question.concept.toUpperCase()}`, href: `#concept-${question.concept}` };
  }

  function renderFeedback(question, card) {
    const choice = answers[question.id];
    const feedback = card.querySelector(".feedback");
    const locked = choice !== undefined;
    card.classList.toggle("locked", locked);
    card.classList.toggle("is-correct", locked && choice === question.answer);
    card.classList.toggle("is-wrong", locked && choice !== question.answer);
    card.querySelectorAll(".option").forEach((button, index) => {
      // aria-disabled keeps keyboard focus on the chosen option after it is locked.
      button.setAttribute("aria-disabled", String(locked));
      button.setAttribute("aria-pressed", String(index === choice));
      button.classList.toggle("correct-answer", locked && index === question.answer);
      button.classList.toggle("picked-wrong", locked && index === choice && choice !== question.answer);
      button.querySelector(".mark").textContent = !locked ? "" : index === question.answer ? "✓ Answer" : index === choice ? "✗ Your choice" : "";
    });
    card.querySelectorAll(".segment").forEach((part, index) => {
      part.classList.toggle("error-part", locked && index === question.answer && index < question.segments.length);
    });
    feedback.replaceChildren();
    feedback.hidden = !locked;
    if (!locked) return;

    const correct = question.options[question.answer];
    // In error-finding questions the right choice is itself bad English, so say so explicitly.
    const letter = letters[question.answer];
    const answerText = question.segments && question.answer === question.segments.length ? `there is no error (${letter})`
      : question.segments ? `the error is in part (${letter}), "${correct.text}"`
      : question.answerLead ? `${question.answerLead} (${letter}), "${correct.text}"`
      : question.type === "Identify the incorrect sentence" ? `the incorrect sentence is (${letter}), "${correct.text}"`
        : `(${letter}) ${correct.text}`;
    const ref = conceptRef(question);
    const conceptLink = el("a", "", `Revise ${ref.label}: ${question.conceptName}`);
    conceptLink.href = ref.href;
    if (choice === question.answer) {
      feedback.className = "feedback correct";
      feedback.append(
        el("h4", "", `Correct! ${answerText[0].toUpperCase()}${answerText.slice(1)}`),
        el("p", "rule", question.explanation),
      );
    } else {
      const picked = question.options[choice];
      const why = el("div", "why");
      why.append(el("strong", "", `Why (${letters[choice]}) "${picked.text}" is not the answer: `), document.createTextNode(picked.why));
      const right = el("div", "why");
      right.append(el("strong", "", `Correct answer: ${answerText}. `), document.createTextNode(question.explanation));
      feedback.className = "feedback wrong";
      feedback.append(el("h4", "", "Not quite. Here's what went wrong."), why, right);
    }
    const revise = el("p", "rule");
    revise.append(conceptLink);
    feedback.append(revise);
  }

  function renderQuestion(question, number) {
    const card = el("article", "question");
    card.id = question.id;
    const meta = el("div", "q-meta");
    meta.append(
      el("span", "q-num", `Q${number}`),
      el("span", "tag exam", question.exam),
      el("span", `tag ${question.level.toLowerCase()}`, question.level),
      el("span", "tag", question.type),
    );
    const ref = conceptRef(question);
    const revise = el("a", "revise", `${ref.label[0].toUpperCase()}${ref.label.slice(1)}: ${question.conceptName}`);
    revise.href = ref.href;
    meta.append(revise);
    card.append(meta);
    renderPrompt(question, card);

    const fieldset = el("fieldset");
    fieldset.append(el("legend", "", `Question ${number} options`));
    const options = el("div", question.segments ? "options letters" : "options");
    question.options.forEach((option, index) => {
      const button = el("button", "option");
      button.type = "button";
      button.append(el("span", "label", `(${letters[index]})`), el("span", "option-text", option.text), el("span", "mark"));
      if (question.segments) button.setAttribute("aria-label", `(${letters[index]}) ${option.text}`);
      button.addEventListener("click", () => {
        if (answers[question.id] !== undefined) return;
        answers[question.id] = index;
        save();
        renderFeedback(question, card);
        updateProgress();
      });
      options.append(button);
    });
    fieldset.append(options);
    card.append(fieldset);

    const feedback = el("div", "feedback");
    feedback.setAttribute("aria-live", "polite");
    feedback.hidden = true;
    card.append(feedback);
    renderFeedback(question, card);
    return card;
  }

  // Split the single document into clickable pages (views). Without JavaScript the page stays readable as one long page.
  const main = byId("main");
  const viewList = [];

  function makeView(name, nodes, title) {
    const view = el("div", "view");
    view.dataset.view = name;
    view.dataset.title = title;
    nodes[0].before(view);
    view.append(...nodes);
    viewList.push(view);
    return view;
  }

  function siblingsUntil(start, stop) {
    const nodes = [];
    for (let node = start; node && !stop(node); node = node.nextSibling) nodes.push(node);
    return nodes;
  }

  function viewNav(back, backLabel, position, prev, next) {
    const nav = el("nav", "view-nav");
    nav.setAttribute("aria-label", "Page navigation");
    const home = el("a", "back-link", `← ${backLabel}`);
    home.href = back;
    nav.append(home);
    if (position) nav.append(el("span", "position", position));
    const pager = el("span", "pager");
    for (const [link, isNext] of [[prev, false], [next, true]]) {
      if (!link) continue;
      const a = el("a", "button secondary", isNext ? `Next: ${link.label} →` : `← Previous: ${link.label}`);
      a.href = `#${link.id}`;
      pager.append(a);
    }
    nav.append(pager);
    return nav;
  }

  const firstHead = main.querySelector(".section-head");
  const homeView = makeView("home", siblingsUntil(main.firstChild, node => node === firstHead), "Home");
  homeView.append(byId("summary"));
  const heads = [...main.querySelectorAll(".section-head")];
  const trickyTitle = byId("tricky");
  heads.forEach((head, index) => {
    const nodes = siblingsUntil(head, node => node === heads[index + 1] || node === trickyTitle);
    const view = makeView(head.id, nodes, `${head.querySelector("span").textContent}: ${head.dataset.title}`);
    view.prepend(viewNav("#home", "All sections", `${head.querySelector("span").textContent} of ${heads.length}`));
  });

  const cases = [...main.querySelectorAll('.case[id^="case-"]')];
  const caseList = el("div", "case-list");
  cases.forEach((item, index) => {
    const title = item.querySelector("h3").textContent;
    const card = el("a", "map-item");
    card.href = `#${item.id}`;
    card.append(el("strong", "", `Case ${index + 1}`), el("span", "", title.replace(/^\d+\.\s*/, "")), el("small"));
    caseList.append(card);
  });
  const trickyNodes = siblingsUntil(trickyTitle, node => node === cases[0]);
  trickyNodes.push(caseList, byId("takeaways"));
  makeView("tricky", trickyNodes, "Tricky cases");
  cases.forEach((item, index) => {
    const view = makeView(item.id, [item], `Tricky case ${index + 1}`);
    const link = c => c && { id: c.id, label: `Case ${cases.indexOf(c) + 1}` };
    const nav = () => viewNav("#tricky", "All tricky cases", `Case ${index + 1} of ${cases.length}`, link(cases[index - 1]), link(cases[index + 1]));
    const practice = el("div", "section-practice case-practice");
    practice.dataset.concept = `t${index + 1}`;
    view.prepend(nav());
    view.append(practice, nav());
  });

  let currentView = homeView;

  function route() {
    const id = decodeURIComponent(location.hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    const view = target?.closest(".view") || homeView;
    currentView = view;
    viewList.forEach(item => { item.hidden = item !== view; });
    updateStatus();
    document.title = `${view.dataset.title} | Nouns & Pronouns practice`;
    document.querySelectorAll(".steps a").forEach(link => {
      const active = (link.getAttribute("href") === "#tricky") === (view.dataset.view === "tricky" || view.dataset.view.startsWith("case-"));
      if (active) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    const isViewStart = !target || target === view || target.classList.contains("section-head") || target.classList.contains("case") || target.id === "top" || target.id === "tricky";
    if (isViewStart) window.scrollTo(0, 0);
    else target.scrollIntoView({ block: "start" });
  }

  // Questions are shown in page order: each section's questions sit right below its concept.
  const itemsFor = node => node.dataset.concept.split(" ").flatMap(concept => questions.filter(question => question.concept === concept));
  const blocks = [...document.querySelectorAll(".section-practice:not(.case-practice)")].map(node => {
    const head = node.closest(".view").querySelector(".section-head");
    return { node, items: itemsFor(node), id: head.id, label: head.querySelector("span").textContent, title: head.dataset.title };
  });
  const caseBlocks = [...document.querySelectorAll(".case-practice")].map((node, index) => ({
    node, items: itemsFor(node), id: cases[index].id, label: `Case ${index + 1}`,
    title: cases[index].querySelector("h3").textContent.replace(/^\d+\.\s*/, ""),
  }));
  const allBlocks = [...blocks, ...caseBlocks];
  const ordered = allBlocks.flatMap(block => block.items);
  const numberOf = question => ordered.indexOf(question) + 1;
  const trickyGroup = { id: "tricky", label: "Tricky cases", title: "SSC CGL vs SBI/IBPS PO", items: caseBlocks.flatMap(block => block.items) };

  const tally = items => ({
    total: items.length,
    done: items.filter(question => answers[question.id] !== undefined).length,
    right: items.filter(question => answers[question.id] === question.answer).length,
  });

  // The section, case or group that the score and the reset button apply to; undefined means everything.
  const currentBlock = () => allBlocks.find(block => currentView.contains(block.node)) ||
    (currentView.dataset.view === "tricky" ? trickyGroup : undefined);

  // The bar at the top describes the open section; on other pages it covers the whole practice.
  function updateStatus() {
    const block = currentBlock();
    const { total, done, right } = tally(block ? block.items : questions);
    byId("status-title").textContent = block ? `${block.label}: ${block.title}` : "All sections";
    byId("status-detail").textContent = `${done}/${total} attempted · ${right} correct`;
    byId("progress").max = total || 1;
    byId("progress").value = done;
    byId("reset").textContent = block ? `Reset ${block.label}` : "Reset all answers";
    byId("reset").disabled = done === 0;

    const tabs = byId("section-tabs");
    tabs.replaceChildren();
    [...blocks, trickyGroup].forEach((entry, index) => {
      const count = tally(entry.items);
      const tab = el("a", count.done === count.total ? "tab done" : "tab");
      tab.href = `#${entry.id}`;
      tab.title = entry.title;
      tab.setAttribute("aria-label", `${entry.label}: ${entry.title}, ${count.done} of ${count.total} attempted`);
      if (entry === block || (entry === trickyGroup && caseBlocks.includes(block))) tab.setAttribute("aria-current", "page");
      tab.append(el("b", "", entry === trickyGroup ? "Tricky" : String(index + 1)), el("span", "", `${count.done}/${count.total}`));
      tabs.append(tab);
    });
  }

  function renderSections() {
    for (const block of allBlocks) {
      const items = block.items;
      const heading = el("div", "practice-head");
      heading.append(
        el("h3", "", `Practice · ${block.label}`),
        el("span", "section-score", ""),
      );
      block.node.replaceChildren(heading);
      items.forEach(question => block.node.append(renderQuestion(question, numberOf(question))));
      if (caseBlocks.includes(block)) continue;
      const index = blocks.indexOf(block);
      block.node.append(viewNav("#home", "All sections", "", blocks[index - 1], blocks[index + 1] || trickyGroup));
    }
  }

  function updateProgress() {
    const attempted = questions.filter(question => answers[question.id] !== undefined);
    const correct = attempted.filter(question => answers[question.id] === question.answer);
    updateStatus();

    const map = byId("section-map");
    map.replaceChildren();
    for (const block of [...allBlocks, trickyGroup]) {
      const { total, done, right } = tally(block.items);
      const status = done === total ? `${right}/${total} correct` : `${done}/${total} attempted`;
      if (block.node) block.node.querySelector(".section-score").textContent = status;
      if (caseBlocks.includes(block)) {
        const card = caseList.children[caseBlocks.indexOf(block)];
        card.classList.toggle("done", done === total);
        card.querySelector("small").textContent = status;
        continue;
      }
      const link = el("a", done === total ? "map-item done" : "map-item");
      link.classList.toggle("tricky-card", block === trickyGroup);
      link.href = `#${block.id}`;
      link.append(el("strong", "", block.label), el("span", "", block.title), el("small", "", status));
      map.append(link);
    }

    const summary = byId("summary");
    summary.replaceChildren();
    summary.hidden = attempted.length !== questions.length;
    if (summary.hidden) return;
    summary.append(
      el("h3", "", "All sections complete"),
      el("p", "big", `${correct.length} / ${questions.length}`),
    );
    const missed = ordered.filter(question => answers[question.id] !== question.answer);
    if (!missed.length) {
      summary.append(el("p", "", "Excellent: every answer is correct, including the tricky cases."));
    } else {
      summary.append(el("p", "", "Revise these sections, then reset and try again:"));
      const list = el("ul");
      for (const question of missed) {
        const item = el("li");
        const jump = el("a", "", `Q${numberOf(question)}`);
        jump.href = `#${question.id}`;
        const block = allBlocks.find(entry => entry.items.includes(question));
        const revise = el("a", "", `${block.label}: ${block.title}`);
        revise.href = `#${block.id}`;
        item.append(jump, document.createTextNode(" – "), revise);
        list.append(item);
      }
      summary.append(list);
    }
  }

  document.querySelector(".skip-link").addEventListener("click", event => {
    // #main is not a page, so move focus without changing the current section.
    event.preventDefault();
    main.tabIndex = -1;
    main.focus();
  });
  // Let learners who have already revised jump straight to the questions.
  allBlocks.forEach(block => {
    block.node.id = `practice-${block.id}`;
    const count = block.items.length;
    const jump = el("a", "button jump", `Go to ${count} ${count === 1 ? "question" : "questions"} ↓`);
    jump.href = `#${block.node.id}`;
    block.node.closest(".view").querySelector(".view-nav").append(jump);
  });

  window.addEventListener("hashchange", route);
  route();

  if (!questions.length || !blocks.length || ordered.length !== questions.length) {
    const target = blocks[0]?.node || byId("summary");
    target.hidden = false;
    target.append(el("p", "tip", "The practice questions could not be loaded. Keep questions.js in the same folder as index.html."));
    return;
  }

  load();
  renderSections();
  updateProgress();

  byId("reset").addEventListener("click", () => {
    const block = currentBlock();
    if (!confirm(block ? `Clear your answers in ${block.label}? Other sections will not change.` : "Clear your answers in all sections?")) return;
    if (block) block.items.forEach(question => { delete answers[question.id]; });
    else answers = {};
    save();
    renderSections();
    updateProgress();
  });
})();