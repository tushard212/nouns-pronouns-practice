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
      const line = el("p", "segments");
      question.segments.forEach((text, index) => {
        const part = el("span", "segment");
        part.append(el("b", "", `(${letters[index]})`), document.createTextNode(text));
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
    feedback.replaceChildren();
    feedback.hidden = !locked;
    if (!locked) return;

    const correct = question.options[question.answer];
    // In error-finding questions the right choice is itself bad English, so say so explicitly.
    const letter = letters[question.answer];
    const answerText = question.segments ? `the error is in part (${letter}), "${correct.text}"`
      : question.answerLead ? `${question.answerLead} (${letter}), "${correct.text}"`
      : question.type === "Identify the incorrect sentence" ? `the incorrect sentence is (${letter}), "${correct.text}"`
        : `(${letter}) ${correct.text}`;
    const conceptLink = el("a", "", `Revise concept ${question.concept.toUpperCase()}: ${question.conceptName}`);
    conceptLink.href = `#concept-${question.concept}`;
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
    const revise = el("a", "revise", `Concept ${question.concept.toUpperCase()}: ${question.conceptName}`);
    revise.href = `#concept-${question.concept}`;
    meta.append(revise);
    card.append(meta);
    renderPrompt(question, card);

    const fieldset = el("fieldset");
    fieldset.append(el("legend", "", `Question ${number} options`));
    const options = el("div", "options");
    question.options.forEach((option, index) => {
      const button = el("button", "option");
      button.type = "button";
      button.append(el("span", "label", `(${letters[index]})`), el("span", "option-text", option.text), el("span", "mark"));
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
    card.append(el("strong", "", `Case ${index + 1}`), el("span", "", title.replace(/^\d+\.\s*/, "")));
    caseList.append(card);
  });
  const trickyNodes = siblingsUntil(trickyTitle, node => node === cases[0]);
  trickyNodes.push(caseList, byId("takeaways"));
  makeView("tricky", trickyNodes, "Tricky cases");
  cases.forEach((item, index) => {
    const view = makeView(item.id, [item], `Tricky case ${index + 1}`);
    const link = c => c && { id: c.id, label: `Case ${cases.indexOf(c) + 1}` };
    const nav = () => viewNav("#tricky", "All tricky cases", `Case ${index + 1} of ${cases.length}`, link(cases[index - 1]), link(cases[index + 1]));
    view.prepend(nav());
    view.append(nav());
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
  const blocks = [...document.querySelectorAll(".section-practice")].map(node => ({
    node,
    items: questions.filter(question => node.dataset.concept.split(" ").includes(question.concept)),
    head: [...document.querySelectorAll(".section-head")].filter(head =>
      head.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).pop(),
  }));
  const ordered = blocks.flatMap(block => block.items);
  const numberOf = question => ordered.indexOf(question) + 1;
  const sectionOf = block => ({ id: block.head?.id, label: block.head?.querySelector("span")?.textContent || "", title: block.head?.dataset.title || "" });

  const tally = items => ({
    total: items.length,
    done: items.filter(question => answers[question.id] !== undefined).length,
    right: items.filter(question => answers[question.id] === question.answer).length,
  });

  const currentBlock = () => blocks.find(block => currentView.contains(block.node));

  // The bar at the top describes the open section; on other pages it covers the whole practice.
  function updateStatus() {
    const block = currentBlock();
    const section = block && sectionOf(block);
    const { total, done, right } = tally(block ? block.items : questions);
    byId("status-title").textContent = section ? `${section.label}: ${section.title}` : "All sections";
    byId("status-detail").textContent = `${done}/${total} attempted · ${right} correct`;
    byId("progress").max = total || 1;
    byId("progress").value = done;
    byId("reset").textContent = section ? `Reset ${section.label}` : "Reset all answers";
    byId("reset").disabled = done === 0;

    const tabs = byId("section-tabs");
    tabs.replaceChildren();
    blocks.forEach((entry, index) => {
      const info = sectionOf(entry);
      const count = tally(entry.items);
      const tab = el("a", count.done === count.total ? "tab done" : "tab");
      tab.href = `#${info.id}`;
      tab.title = info.title;
      tab.setAttribute("aria-label", `${info.label}: ${info.title}, ${count.done} of ${count.total} attempted`);
      if (entry === block) tab.setAttribute("aria-current", "page");
      tab.append(el("b", "", String(index + 1)), el("span", "", `${count.done}/${count.total}`));
      tabs.append(tab);
    });
  }

  function renderSections() {
    for (const block of blocks) {
      const items = block.items;
      const section = sectionOf(block);
      const heading = el("div", "practice-head");
      heading.append(
        el("h3", "", `Practice · ${section.label}`),
        el("span", "section-score", ""),
      );
      block.node.replaceChildren(heading);
      items.forEach(question => block.node.append(renderQuestion(question, numberOf(question))));
      const index = blocks.indexOf(block);
      const link = entry => entry && { id: sectionOf(entry).id, label: sectionOf(entry).label };
      const next = link(blocks[index + 1]) || { id: "tricky", label: "Tricky cases" };
      block.node.append(viewNav("#home", "All sections", "", link(blocks[index - 1]), next));
    }
  }

  function updateProgress() {
    const attempted = questions.filter(question => answers[question.id] !== undefined);
    const correct = attempted.filter(question => answers[question.id] === question.answer);
    updateStatus();

    const map = byId("section-map");
    map.replaceChildren();
    for (const block of blocks) {
      const { total, done, right } = tally(block.items);
      const status = done === total ? `${right}/${total} correct` : `${done}/${total} attempted`;
      block.node.querySelector(".section-score").textContent = status;
      const section = sectionOf(block);
      const link = el("a", done === total ? "map-item done" : "map-item");
      link.href = `#${section.id}`;
      link.append(el("strong", "", section.label), el("span", "", section.title), el("small", "", status));
      map.append(link);
    }
    const tricky = el("a", "map-item tricky-card");
    tricky.href = "#tricky";
    tricky.append(el("strong", "", "Bonus"), el("span", "", "Tricky cases: SSC CGL vs SBI/IBPS PO"), el("small", "", `${cases.length} cases + comparison`));
    map.append(tricky);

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
      summary.append(el("p", "", "Excellent: every answer is correct. Move on to the tricky cases to cover the exam-specific exceptions."));
    } else {
      summary.append(el("p", "", "Revise these sections, then reset and try again:"));
      const list = el("ul");
      for (const question of missed) {
        const item = el("li");
        const jump = el("a", "", `Q${numberOf(question)}`);
        jump.href = `#${question.id}`;
        const block = blocks.find(entry => entry.items.includes(question));
        const section = sectionOf(block);
        const revise = el("a", "", `${section.label}: ${section.title}`);
        revise.href = `#${section.id}`;
        item.append(jump, document.createTextNode(" – "), revise);
        list.append(item);
      }
      summary.append(list);
    }
    const next = el("a", "button", "Continue to tricky cases");
    next.href = "#tricky";
    summary.append(next);
  }

  document.querySelector(".skip-link").addEventListener("click", event => {
    // #main is not a page, so move focus without changing the current section.
    event.preventDefault();
    main.tabIndex = -1;
    main.focus();
  });
  // Let learners who have already revised jump straight to the questions.
  blocks.forEach((block, index) => {
    block.node.id = `practice-${index + 1}`;
    const jump = el("a", "button jump", `Go to ${block.items.length} questions ↓`);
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
    const name = block ? sectionOf(block).label : "";
    if (!confirm(block ? `Clear your answers in ${name}? Other sections will not change.` : "Clear your answers in all sections?")) return;
    if (block) block.items.forEach(question => { delete answers[question.id]; });
    else answers = {};
    save();
    renderSections();
    updateProgress();
  });
})();