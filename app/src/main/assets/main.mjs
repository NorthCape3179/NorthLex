import { bookAnnotations } from './book-annotations.mjs';
import { demoPack } from './demo.mjs';
import { calendarMonth, clozeOptions, dueCards, indexPacks, localDay, makeCloze, monthForDay, normalizeAnswer, pickCard,
  readPack, studiedWordsByDay } from './model.mjs';
import { statsView } from './stats-view.mjs';
import { addGuess, importPack, installBundledPacks, loadStorage, markFavorite, openStorage, saveNote, saveRating, saveSelection } from './storage.mjs';

const root = document.querySelector('#app');
const notice = document.querySelector('#announcement');
const fileInput = document.querySelector('#pack-file');
const navigation = [...document.querySelectorAll('.nav button')];
const number = new Intl.NumberFormat('zh-CN');
const bundledPackIds = ['northlex-cet6', 'northlex-exam-common'];
const timestamp = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
});
const state = {
  view: 'home', mode: 'mixed', tab: 'misses', savedLimit: 40, skipped: new Set(),
  preferences: { slow: false }, busy: false
};
const modeNames = { mixed: '词卡', review: '到期复习', quick: '熟词快筛', cloze: '例句填空', single: '生词本' };
const partNames = { noun: '名词', verb: '动词', adjective: '形容词', adverb: '副词',
  pronoun: '代词', preposition: '介词', conjunction: '连词', interjection: '感叹词',
  phrase: '短语', article: '冠词', auxiliary: '助动词', determiner: '限定词', numeral: '数词', abbreviation: '缩写' };
let db;
let noticeTimer;

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value = '') => String(value).replace(/[&<>"']/g, character => entities[character]);
const button = (name, action, css = '', attributes = '') =>
  `<button type="button" class="button ${css}" data-action="${action}" ${attributes}>${name}</button>`;
const dataValue = value => `data-value="${escape(value)}"`;
const reserve = visible => visible ? '' : 'data-reserved aria-hidden="true"';

function message(text, error = false) {
  clearTimeout(noticeTimer);
  notice.textContent = text;
  notice.classList.toggle('error', error);
  notice.hidden = !text;
  if (text) noticeTimer = setTimeout(() => { notice.hidden = true; }, error ? 8000 : 3400);
}

function homeView() {
  const byId = new Map(state.packs.map(pack => [pack.packId, pack]));
  const checked = state.selection.packs.filter(item => byId.has(item.packId));
  const count = checked.length;
  const names = checked.map(item => byId.get(item.packId).name);
  const day = localDay();
  const due = dueCards(state.index.all, state.progress, day, state.session.turn).length;
  const canResume = count || due;
  const title = count > 1 ? `已勾选 ${count} 套词包` : names[0] ?? '选择词包';
  const scope = count > 1 ? names.join(' · ') : (checked[0]?.unit || (count ? '全部单元' : '勾选想学的词包，下次就从里面抽新词。'));
  return `
    <div class="heading"><div><h1>学习</h1></div></div>
    <div class="home-layout">
      <section class="hero" aria-label="新词词包">
        <div class="hero-copy">
          <p class="meta">${state.selection.order === 'sequence' ? '顺序出词' : '随机抽词'}</p>
          <h2>${escape(title)}</h2>
          <p class="meta">${escape(scope)}</p>
        </div>
        <div class="hero-actions">
          ${canResume ? button('继续学习 <span aria-hidden="true">→</span>', 'study', 'on-hero', dataValue('mixed'))
            : button('勾选词包', 'library', 'on-hero')}
          ${canResume ? button('选择词包', 'library', 'ghost hero-switch') : button('导入 JSON', 'import', 'ghost hero-switch')}
        </div>
      </section>
      <div class="stat-stack">
        <button type="button" class="panel stat stat-link" data-action="stats" data-value="daily" aria-label="累计已学，查看每日学习记录">
          <span class="meta">累计已学</span><strong data-stat="learned">${number.format(studiedWordsByDay(state.progress).total)}</strong>
          <span class="meta">个单词</span><span class="stat-arrow" aria-hidden="true">›</span>
        </button>
        <button type="button" class="panel stat stat-link" data-action="stats" data-value="calendar" aria-label="今日打卡，查看打卡日历">
          <span class="meta">今日打卡</span><strong class="status-text">${state.days.has(day) ? '已打卡' : '尚无记录'}</strong>
          <span class="meta check-detail">累计 ${number.format(state.days.size)} 天</span><span class="stat-arrow" aria-hidden="true">›</span>
        </button>
      </div>
    </div>
    <section class="modes" aria-label="学习模式">
      <button type="button" class="panel mode" data-action="study" data-value="review"><span>到期复习</span><span class="meta">${number.format(due)} 张到期词卡</span></button>
      <button type="button" class="panel mode" data-action="study" data-value="quick" ${count ? '' : 'disabled'}><span>熟词快筛</span><span class="meta">找出还没掌握的词</span></button>
      <button type="button" class="panel mode" data-action="study" data-value="cloze" ${count ? '' : 'disabled'}><span>例句填空</span><span class="meta">在句子里回想用法</span></button>
    </section>`;
}

function libraryView() {
  const chosen = new Map(state.selection.packs.map(item => [item.packId, item]));
  const items = state.packs.map(pack => {
    const current = chosen.get(pack.packId);
    const units = [...new Set(pack.words.map(word => word.unit).filter(Boolean))];
    const options = units.map(unit => `<option value="${escape(unit)}" ${unit === current?.unit ? 'selected' : ''}>${escape(unit)}</option>`).join('');
    return `<li class="panel pack-row ${current ? 'is-active' : ''}">
      <div><h2>${escape(pack.name)}</h2><p class="meta">${number.format(pack.words.length)} 词 · 第 ${pack.revision} 版</p>
        ${typeof pack.sourceLabel === 'string' ? `<p class="meta source-label">${escape(pack.sourceLabel)}</p>` : ''}</div>
      <label class="pack-choice"><input type="checkbox" data-pack-check="${escape(pack.packId)}" aria-label="${escape(pack.name)}" ${current ? 'checked' : ''}>
        <span>${current ? '已勾选' : '勾选'}</span></label>
      ${units.length ? `<label class="unit"><span class="meta">新词范围</span><select data-pack-unit="${escape(pack.packId)}" aria-label="${escape(pack.name)}新词范围" ${current ? '' : 'disabled'}>
        <option value="">全部单元</option>${options}</select></label>` : ''}
    </li>`;
  }).join('');
  return `<div class="heading"><div><h1>词包</h1><p>可以同时勾选多套。到期复习照常出题。</p></div>
    <div class="actions">${button('试用示例', 'demo', 'ghost')}${button('导入 JSON', 'import', 'primary')}</div></div>
    <div class="panel pack-order">
      <div><p id="pack-order-label">新词顺序</p><div class="pack-order-hint meta">
        <span ${reserve(state.selection.order === 'sequence')}>按勾选先后及词包内原顺序</span>
        <span ${reserve(state.selection.order === 'random')}>从所有已勾选的范围抽词</span>
      </div></div>
      <div class="order-options" role="group" aria-labelledby="pack-order-label">
        <label><input type="radio" name="pack-order" value="random" ${state.selection.order === 'random' ? 'checked' : ''}> 随机</label>
        <label><input type="radio" name="pack-order" value="sequence" ${state.selection.order === 'sequence' ? 'checked' : ''}> 顺序</label>
      </div>
    </div>
    ${items ? `<ul class="pack-list">${items}</ul>` : '<div class="panel empty"><h2>还没有词包</h2><p class="subtle">可以导入自己整理的英汉词包。</p></div>'}`;
}

function journalRows() {
  const rows = [];
  const includedNotes = new Set();
  for (const record of state.guesses.values()) {
    const card = state.index.all.get(record.key);
    if (!card) continue;
    const note = state.notes.get(card.wordId);
    rows.push({
      key: card.key,
      detail: note ? `猜测 ${record.entries.length} 条 · 有笔记` : `猜测 ${record.entries.length} 条`,
      updatedAt: Math.max(record.updatedAt, note?.updatedAt ?? 0)
    });
    includedNotes.add(card.wordId);
  }
  const remaining = new Map([...state.notes].filter(([wordId]) => !includedNotes.has(wordId)));
  for (const card of state.index.all.values()) {
    if (!remaining.size) break;
    const note = remaining.get(card.wordId);
    if (!note) continue;
    rows.push({ key: card.key, detail: '有笔记', updatedAt: note.updatedAt });
    remaining.delete(card.wordId);
  }
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

function savedRows() {
  if (state.tab === 'journal') return journalRows();
  const inList = [...state.progress.values()].filter(record => state.index.all.has(record.key) &&
    (state.tab === 'favorite' ? record.favorite : record.misses > 0));
  inList.sort((a, b) => state.tab === 'misses' ? b.misses - a.misses || (b.lastDay ?? 0) - (a.lastDay ?? 0)
    : (b.lastDay ?? 0) - (a.lastDay ?? 0));
  return inList.map(record => ({
    key: record.key, detail: state.tab === 'misses' ? `忘过 ${record.misses} 次` : '打开 ›'
  }));
}

function savedView() {
  const inList = savedRows();
  const rows = inList.slice(0, state.savedLimit).map(record => {
    const card = state.index.all.get(record.key);
    return `<li><button type="button" class="panel saved-row" data-action="open-card" ${dataValue(card.key)}>
      <span><strong lang="en">${escape(card.word)}</strong><span class="meta">${escape(card.sense.meaning)}</span></span>
      <span class="meta">${record.detail}</span></button></li>`;
  }).join('');
  const [title, hint] = {
    misses: ['还没有错词', '点过「忘了」的词会出现在这里。'],
    favorite: ['还没有收藏', '可以在学习时收藏想单独复习的词。'],
    journal: ['还没有记录', '写过的猜测和笔记可以从这里打开。']
  }[state.tab];
  return `<div class="heading"><div><h1>生词本</h1></div></div>
    <div class="saved-tabs" aria-label="生词本分类">
      ${button('错词', 'saved-tab', '', `data-value="misses" aria-pressed="${state.tab === 'misses'}"`)}
      ${button('收藏', 'saved-tab', '', `data-value="favorite" aria-pressed="${state.tab === 'favorite'}"`)}
      ${button('记录', 'saved-tab', '', `data-value="journal" aria-pressed="${state.tab === 'journal'}"`)}
    </div>
    ${rows ? `<ul class="saved-list">${rows}</ul>` : `<div class="panel empty"><h2>${title}</h2><p class="subtle">${hint}</p></div>`}
    ${inList.length > state.savedLimit ? `<div class="saved-footer">${button('显示更多', 'more-saved')}</div>` : ''}`;
}

function exampleFor(card) {
  const examples = card.sense.examples?.length ? card.sense.examples : card.wordExamples;
  if (!examples.length) return undefined;
  return examples[(state.progress.get(card.key)?.reviews ?? 0) % examples.length];
}

function studyCardTop(card) {
  const pack = state.packs.find(item => item.packId === card.packId);
  const favorite = Boolean(state.progress.get(card.key)?.favorite);
  return `<div class="word-top">
    <div class="word-source">
      <p class="word-source-name">${escape(pack?.name)}</p>
      ${card.unit ? `<p class="meta">${escape(card.unit)}</p>` : ''}
    </div>
    ${button(favorite ? '已收藏' : '收藏', 'favorite', '', `aria-pressed="${favorite}"`)}
  </div>`;
}

function importanceStars(importance) {
  if (!importance) return '';
  const stars = '★'.repeat(importance) + '☆'.repeat(3 - importance);
  return `<span class="word-importance" role="img" aria-label="重要程度 ${importance} 星，共 3 星">${stars}</span>`;
}

function wordMeanings(card) {
  const groups = new Map();
  for (const item of state.index.byWord.get(card.wordId) ?? [card]) {
    const sense = item.key === card.key ? card.sense : item.sense;
    const { partOfSpeech: part, phrase, meaning } = sense;
    const label = [partNames[part] ?? part, phrase].filter(Boolean).join(' · ') || '其他释义';
    if (!groups.has(label)) groups.set(label, new Map());
    const meanings = groups.get(label);
    const spelling = meaning.replace(/[，、]/g, ',').replace(/；/g, ';').replace(/\s+/g, '');
    if (!meanings.has(spelling)) meanings.set(spelling, meaning);
  }
  return `<dl class="meaning-groups">${[...groups].sort(([a], [b]) =>
    Number(a === '其他释义') - Number(b === '其他释义')).map(([label, meanings]) =>
    `<div><dt>${escape(label)}</dt>${[...meanings.values()].map(meaning =>
      `<dd class="meaning">${escape(meaning)}</dd>`).join('')}</div>`).join('')}</dl>`;
}

function displayAnswer(card, example, contextual = false) {
  const { partOfSpeech: part, phrase, meaning } = card.sense;
  const label = [partNames[part] ?? part, phrase].filter(Boolean).join(' · ');
  const content = contextual ? `<p class="meaning">${escape(meaning)}</p>
    ${label ? `<p class="meta">${escape(label)}</p>` : ''}` : wordMeanings(card);
  const showTranslation = state.revealed || (contextual && state.clozeHint);
  return `<div class="answer" id="answer">
    <div class="answer-meaning" ${reserve(state.revealed)}>${content}</div>
    ${example?.translation ? `<p class="subtle answer-translation" ${reserve(showTranslation)}>${escape(example.translation)}</p>` : ''}</div>`;
}

function gradeButtons() {
  const disabled = state.revealed ? '' : 'disabled';
  return `<div class="answer-buttons" aria-label="记忆反馈">
    ${button('忘了', 'grade', 'danger', `data-value="again" ${disabled}`)}
    ${button('模糊', 'grade', '', `data-value="hard" ${disabled}`)}
    ${button('认识', 'grade', 'primary', `data-value="good" ${disabled}`)}
  </div>`;
}

function cardNotes(card, visible = true) {
  const entries = state.guesses.get(card.key)?.entries ?? [];
  return `<section class="card-notes" aria-label="词卡记录" ${reserve(visible)}>
    <form id="note-form" class="note-form">
      <label for="note-input">我的笔记</label>
      <textarea id="note-input" rows="2" maxlength="3000" placeholder="词根、易混词，或你自己的联想">${escape(state.noteDraft)}</textarea>
      <button type="submit" class="button" data-ripple>保存笔记</button>
    </form>
    ${entries.length ? `<details id="guess-history" class="guess-history" ${state.historyOpen ? 'open' : ''}>
      <summary>猜测记录 <span class="meta">${number.format(entries.length)} 条</span></summary>
      <ol>${entries.slice().reverse().map(entry => `<li><p>${escape(entry.text)}</p>
        <time class="meta" datetime="${new Date(entry.createdAt).toISOString()}">${timestamp.format(entry.createdAt)}</time></li>`).join('')}</ol>
    </details>` : ''}
  </section>`;
}

function choiceButtons() {
  const correct = normalizeAnswer(state.cloze.answer);
  const controls = state.clozeChoices.map((text, index) => {
    const isAnswer = state.clozeResult && normalizeAnswer(text) === correct;
    const wrongChoice = state.clozeResult === 'again' && index === state.clozeChoice;
    const label = isAnswer ? '正确答案' : wrongChoice ? '你选的' : '';
    return `<button type="button" class="button cloze-option${isAnswer ? ' correct' : ''}${wrongChoice ? ' incorrect' : ''}"
      data-action="cloze-choice" data-value="${index}" ${state.clozeResult ? 'disabled' : ''}>
      <span lang="en">${escape(text)}</span><span class="meta" ${reserve(Boolean(label))}>${label || '正确答案'}</span>
    </button>`;
  }).join('');
  return `<div class="cloze-options" role="group" aria-label="填词选项">${controls}</div>`;
}

function studyView() {
  const card = state.card;
  const mode = state.mode;
  const top = `<div class="study-top">${button(mode === 'single' ? '‹ 生词本' : '‹ 学习', 'back', 'ghost')}<span class="meta">${modeNames[mode]}</span></div>`;
  if (!card) {
    const [title, subtitle] = {
      cloze: ['这个范围暂时没有可练的填空题', '填空取自有例句的新词和到期词。可以切换单元，或试用示例词包。'],
      quick: ['当前范围已筛完', '留着学的词会继续出现在日常学习里。'],
      review: ['暂时没有到期词卡', '你可以继续学新词，已有词卡会按记忆情况再出现。'],
      mixed: ['当前范围暂时没有词卡', '可以切换单元、换个词包，或等已有词卡到期。']
    }[mode] ?? ['词卡已不可用', '可以返回生词本。'];
    return `${top}<section class="panel empty"><h2>${title}</h2><p class="subtle">${subtitle}</p><div class="actions">
      ${button('返回学习', 'home')}${mode === 'cloze' ? button('试用示例', 'demo', 'primary') : button('查看词包', 'library')}
    </div></section>`;
  }
  const stars = importanceStars(card.importance);
  if (mode === 'cloze') {
    const cloze = state.cloze;
    if (!cloze) return top;
    const answered = Boolean(state.clozeResult);
    return `${top}<article class="panel study">
      ${studyCardTop(card)}
      <div class="word-heading">
        <h1 class="exercise-title">选出缺少的词</h1>
        ${stars ? `<div class="word-details">${stars}</div>` : ''}
      </div>
      <div class="sentence"><p class="english" lang="en">${escape(cloze.before)}<mark class="cloze-gap${answered ? '' : ' cloze-blank'}"
        ${answered ? '' : 'aria-label="空格"'}><span ${reserve(answered)}>${escape(cloze.answer)}</span></mark>${escape(cloze.after)}</p>
      ${button('听整句', 'speak', 'ghost', `data-ripple data-value="sentence" ${answered ? '' : 'disabled'}`)}</div>
      ${choiceButtons()}
      <div class="cloze-controls">${button('中文提示', 'cloze-hint', 'ghost',
        `aria-controls="answer" aria-expanded="${Boolean(answered || state.clozeHint)}" ${answered ? 'disabled' : ''}`)}
        <div class="cloze-feedback" role="status">
          <p ${reserve(state.clozeResult === 'good')}>答对了</p>
          <p ${reserve(state.clozeResult === 'again')}>答案是 <strong lang="en">${escape(cloze.answer)}</strong></p>
        </div>
      </div>
      ${displayAnswer(card, cloze.example, true)}
      <div class="actions">${button('下一张 →', 'grade', 'primary',
        `${dataValue(state.clozeResult ?? '')} ${answered ? '' : 'disabled'}`)}</div>
      ${cardNotes(card, answered)}
    </article>`;
  }
  const example = exampleFor(card);
  const phonetics = Object.values(card.sense.phonetics ?? {});
  return `${top}<article class="panel study">
    ${studyCardTop(card)}
    <div class="word-heading">
      <h1 lang="en" class="word-title">${escape(card.word)}</h1>
      ${phonetics.length || stars ? `<div class="word-details">
        ${phonetics.length ? `<p class="ipa">${[...new Set(phonetics)].map(escape).join('　')}</p>` : ''}${stars}
      </div>` : ''}
    </div>
    <div class="word-tools">
      ${button('听单词', 'speak', 'ghost', 'data-ripple data-value="word"')}
      ${button(state.preferences.slow ? '慢速开' : '慢速', 'slow', 'ghost', `aria-pressed="${state.preferences.slow}"`)}
    </div>
    ${example ? `<div class="sentence" ${reserve(mode !== 'quick' || state.revealed)}><p class="meta">练习例句</p><p class="english" lang="en">${escape(example.text)}</p>
      ${button('听整句', 'speak', 'ghost', 'data-ripple data-value="sentence"')}</div>` : ''}
    <label class="guess-field" for="guess-input">
      <span class="meta">我猜是……</span>
      <input id="guess-input" type="text" maxlength="240" autocomplete="off"
        placeholder="${state.revealed ? '' : '可选，揭晓词义时保存'}"
        value="${escape(state.revealed ? state.revealedGuess : state.guessDraft)}" ${state.revealed ? 'readonly' : ''}>
    </label>
    ${button(state.revealed ? '收起词义' : '揭晓词义', 'reveal', 'reveal',
      `aria-controls="answer" aria-expanded="${state.revealed}"`)}
    ${displayAnswer(card, example)}
    ${mode === 'quick' ? `<div class="answer-buttons quick">${button('留着学', 'skip')}${button('熟悉', 'grade', 'primary', 'data-value="easy"')}</div>`
      : gradeButtons()}
    ${cardNotes(card)}
  </article>`;
}

function render() {
  const stats = state.view === 'calendar' || state.view === 'daily';
  root.classList.toggle('study-width', state.view === 'study' || stats);
  const tab = state.view === 'study' && state.mode === 'single' ? 'saved'
    : state.view === 'study' || stats ? 'home' : state.view;
  for (const control of navigation) {
    if (control.dataset.action === tab) control.setAttribute('aria-current', 'page');
    else control.removeAttribute('aria-current');
  }
  root.innerHTML = stats ? statsView({
    kind: state.view, month: state.statsMonth, selectedDay: state.statsDay, today: localDay(),
    progress: state.progress, checkedDays: state.days
  }) : { home: homeView, library: libraryView, saved: savedView, study: studyView }[state.view]();
  root.setAttribute('aria-busy', 'false');
}

function route(view) {
  stopAudio();
  state.view = view;
  render();
  window.scrollTo(0, 0);
}

function openStats(view) {
  state.statsDay = localDay();
  state.statsMonth = monthForDay(state.statsDay);
  route(view);
}

function changeStatsMonth(delta) {
  const today = localDay();
  const next = state.statsMonth + Number(delta);
  if (next < 1970 * 12 || next > monthForDay(today)) return;
  const { days } = calendarMonth(next);
  state.statsMonth = next;
  state.statsDay = Math.min(today, days[days.length - 1]);
  render();
  root.querySelector(`[data-action="stats-month"][data-value="${Number(delta)}"]:not(:disabled)`)?.focus({ preventScroll: true });
}

function setCard(card, historyOpen = false) {
  stopAudio();
  state.card = card;
  state.revealed = false;
  state.clozeResult = undefined;
  state.clozeChoice = undefined;
  state.clozeHint = false;
  state.cloze = card && state.mode === 'cloze' ? makeCloze(card, state.session.turn) : undefined;
  state.clozeChoices = state.cloze ? clozeOptions(card, state.cloze, state.index.all.values()) : [];
  state.guessDraft = '';
  state.revealedGuess = '';
  state.noteDraft = state.notes.get(card?.wordId)?.text ?? '';
  state.historyOpen = historyOpen;
  render();
  window.scrollTo(0, 0);
}

function nextCard() {
  setCard(pickCard({ ...state, day: localDay() }));
}

function begin(mode) {
  state.view = 'study';
  state.mode = mode;
  state.skipped = new Set();
  nextCard();
}

async function add(pack) {
  const result = await importPack(db, pack);
  state.packs = [...state.packs.filter(item => item.packId !== result.pack.packId), result.pack];
  state.selection = result.selection;
  state.index = indexPacks(state.packs, bookAnnotations);
  route('library');
  const labels = { existing: '已切换到', updated: '已更新', imported: '已导入' };
  message(`${labels[result.status]}「${result.pack.name}」`);
}

async function setSelection(update) {
  const selection = { ...state.selection, ...update };
  try {
    await saveSelection(db, selection);
    state.selection = selection;
  } finally {
    render();
  }
}

function togglePack(packId, checked) {
  const packs = state.selection.packs.filter(item => item.packId !== packId);
  if (checked) packs.push({ packId, unit: '' });
  return setSelection({ packs });
}

async function loadBundledPack(packId) {
  const response = await fetch(`./packs/${packId}.json`);
  if (!response.ok) throw new Error('无法打开内置词包。');
  const bytes = await response.arrayBuffer();
  const pack = readPack(new TextDecoder().decode(bytes), bytes.byteLength);
  if (pack.packId !== packId) throw new Error('内置词包 ID 不一致。');
  return pack;
}

async function rate(rating) {
  await rememberGuess();
  const day = localDay();
  const { record, session } = await saveRating(db, state.card, rating, day);
  state.progress.set(record.key, record);
  state.days.add(day);
  state.session = session;
  if (state.mode === 'single') route('saved');
  else nextCard();
}

async function rememberGuess() {
  const draft = state.guessDraft;
  const text = draft.trim();
  if (!text) return;
  const record = await addGuess(db, state.card.key, text);
  state.guesses.set(record.key, record);
  state.revealedGuess = text;
  if (state.guessDraft === draft) state.guessDraft = '';
}

async function saveCurrentNote() {
  const wordId = state.card.wordId;
  const note = await saveNote(db, wordId, state.noteDraft.trim());
  if (note) state.notes.set(wordId, note);
  else state.notes.delete(wordId);
  message(note ? '已保存笔记' : '已清空笔记');
}

async function favorite() {
  const record = await markFavorite(db, state.card);
  state.progress.set(record.key, record);
  render();
  root.querySelector('[data-action="favorite"]')?.focus({ preventScroll: true });
}

function stopAudio() {
  if (window.PocketAudio) window.PocketAudio.stop();
  else window.speechSynthesis?.cancel();
}

function speak(kind) {
  const { card } = state;
  const example = state.mode === 'cloze' ? state.cloze?.example : exampleFor(card);
  const value = kind === 'word' ? card.word : example?.text;
  if (!value) return;
  const speed = state.preferences.slow ? 0.72 : 1;
  if (window.PocketAudio) {
    const result = window.PocketAudio.speak(value, speed);
    if (result !== 'ok') message(result === 'loading' ? '手机语音正在初始化，请稍后再试。' : '请在手机设置里安装一个离线英语语音包。', true);
    return;
  }
  const speech = window.speechSynthesis;
  const voices = speech?.getVoices() ?? [];
  const voice = voices.find(item => item.localService && item.lang.toLowerCase() === 'en-us') ??
    voices.find(item => item.localService && /^en(?:[-_]|$)/i.test(item.lang));
  if (!voice || typeof SpeechSynthesisUtterance !== 'function') {
    message('浏览器没有可用的本地英语语音。', true);
    return;
  }
  const utterance = new SpeechSynthesisUtterance(value);
  utterance.lang = voice.lang;
  utterance.voice = voice;
  utterance.rate = speed;
  utterance.onerror = event => {
    if (!['interrupted', 'canceled'].includes(event.error)) message('朗读暂时无法播放。', true);
  };
  speech.cancel();
  speech.speak(utterance);
}

async function run(action) {
  if (!db || state.busy) return;
  state.busy = true;
  try {
    await action();
  } catch (error) {
    message(error.message || '操作没有完成，请再试一次。', true);
  } finally {
    state.busy = false;
  }
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function showRipple(button, event) {
  if (reducedMotion.matches) return;
  const { left, top } = button.getBoundingClientRect();
  const { clientWidth: width, clientHeight: height, clientLeft, clientTop } = button;
  if (!width || !height) return;
  const x = event.detail ? Math.max(0, Math.min(width, event.clientX - left - clientLeft)) : width / 2;
  const y = event.detail ? Math.max(0, Math.min(height, event.clientY - top - clientTop)) : height / 2;
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const wave = document.createElement('span');
  wave.className = 'ripple-wave';
  wave.setAttribute('aria-hidden', 'true');
  Object.assign(wave.style, {
    left: `${x - radius}px`, top: `${y - radius}px`, width: `${radius * 2}px`, height: `${radius * 2}px`
  });
  button.append(wave);
  setTimeout(() => wave.remove(), 600);
}

const actions = {
  home: () => route('home'),
  library: () => route('library'),
  saved: () => route('saved'),
  study: begin,
  stats: openStats,
  'stats-month': changeStatsMonth,
  'stats-day': day => {
    state.statsDay = Number(day);
    render();
    root.querySelector('[data-action="stats-day"][aria-pressed="true"]')?.focus({ preventScroll: true });
  },
  back: () => route(state.mode === 'single' ? 'saved' : 'home'),
  import: () => fileInput.click(),
  demo: () => add(demoPack),
  'saved-tab': tab => { state.tab = tab; state.savedLimit = 40; render(); },
  'more-saved': () => { state.savedLimit += 40; render(); },
  'open-card': key => { state.mode = 'single'; state.view = 'study'; setCard(state.index.all.get(key), state.tab === 'journal'); },
  reveal: async () => {
    if (!state.revealed) await rememberGuess();
    state.revealed = !state.revealed;
    render();
    root.querySelector('[data-action="reveal"]')?.focus({ preventScroll: true });
  },
  skip: async () => {
    await rememberGuess();
    state.skipped.add(state.card.key);
    nextCard();
  },
  grade: rate,
  'cloze-hint': () => {
    state.clozeHint = !state.clozeHint;
    render();
    root.querySelector('[data-action="cloze-hint"]')?.focus({ preventScroll: true });
  },
  'cloze-choice': value => {
    const answer = state.clozeChoices[Number(value)];
    if (state.clozeResult || !answer) return;
    state.clozeChoice = Number(value);
    state.clozeResult = normalizeAnswer(answer) === normalizeAnswer(state.cloze.answer) ? 'good' : 'again';
    state.revealed = true;
    render();
    root.querySelector('[data-action="grade"]')?.focus({ preventScroll: true });
  },
  favorite,
  speak,
  slow: () => {
    state.preferences.slow = !state.preferences.slow;
    render();
    root.querySelector('[data-action="slow"]')?.focus({ preventScroll: true });
  }
};

document.addEventListener('click', event => {
  const control = event.target.closest('button');
  if (!control || control.disabled) return;
  if (control.hasAttribute('data-ripple')) showRipple(control, event);
  const action = actions[control.dataset.action];
  if (action) void run(() => action(control.dataset.value));
});

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (file) void run(async () => {
    if (file.size > 32 * 1024 * 1024) throw new Error('词包超过 32 MB，请分成两个文件后再导入。');
    await add(readPack(await file.text(), file.size));
  });
});

root.addEventListener('change', event => {
  const { dataset, name, value, checked } = event.target;
  if (dataset.packCheck) {
    void run(() => togglePack(dataset.packCheck, checked));
  } else if (dataset.packUnit) {
    void run(() => setSelection({ packs: state.selection.packs.map(item =>
      item.packId === dataset.packUnit ? { ...item, unit: value } : item) }));
  } else if (name === 'pack-order' && checked) {
    void run(() => setSelection({ order: value }));
  }
});

root.addEventListener('input', event => {
  if (event.target.id === 'guess-input') state.guessDraft = event.target.value;
  else if (event.target.id === 'note-input') state.noteDraft = event.target.value;
});

root.addEventListener('toggle', event => {
  if (event.target.id === 'guess-history' && event.target.isConnected) state.historyOpen = event.target.open;
}, true);

root.addEventListener('submit', event => {
  if (event.target.id !== 'note-form') return;
  event.preventDefault();
  void run(saveCurrentNote);
});

window.PocketGoBack = () => {
  if (!db || state.view === 'home') return false;
  route(state.view === 'study' && state.mode === 'single' ? 'saved' : 'home');
  return true;
};
window.PocketAudioError = () => message('手机朗读暂时无法播放。', true);

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.view === 'home') {
    void run(async () => {
      Object.assign(state, await loadStorage(db));
      state.index = indexPacks(state.packs, bookAnnotations);
      render();
    });
  }
});

try {
  db = await openStorage();
  Object.assign(state, await loadStorage(db));
  const missing = bundledPackIds.filter(packId => !state.packs.some(pack => pack.packId === packId));
  const openDemo = !state.packs.length && new URL(location.href).searchParams.get('demo') === '1';
  if (missing.length || openDemo) {
    try {
      const packs = await Promise.all(missing.map(loadBundledPack));
      if (openDemo) packs.push(demoPack);
      await installBundledPacks(db, packs, openDemo ? [demoPack.packId] : bundledPackIds);
      Object.assign(state, await loadStorage(db));
    } catch {
      message('内置词包没有加载成功，可以先用「导入 JSON」添加自己的词包。', true);
    }
  }
  state.index = indexPacks(state.packs, bookAnnotations);
  render();
} catch (error) {
  root.setAttribute('aria-busy', 'false');
  root.innerHTML = `<section class="panel empty"><h1>暂时无法打开词卡</h1><p>${escape(error.message)}</p></section>`;
}
