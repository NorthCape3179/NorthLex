import { calendarMonth, dateForDay, monthForDay, studiedWordsByDay } from './model.mjs';

const number = new Intl.NumberFormat('zh-CN');
const monthLabel = new Intl.DateTimeFormat('zh-CN', { timeZone: 'UTC', year: 'numeric', month: 'long' });
const dayLabel = new Intl.DateTimeFormat('zh-CN', { timeZone: 'UTC', month: 'long', day: 'numeric' });
const fullDayLabel = new Intl.DateTimeFormat('zh-CN', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });

function calendarGrid(days, leading, today, selectedDay, checkedDays, counts) {
  const weekday = [...'一二三四五六日'].map(label => `<span class="week-day" aria-hidden="true">${label}</span>`).join('');
  const empty = '<span class="calendar-empty" aria-hidden="true"></span>';
  const dates = days.map(day => {
    const date = dateForDay(day);
    const studied = checkedDays.has(day);
    const future = day > today;
    const status = future ? '日期未到' : studied ? '已学习' : '无学习记录';
    return `<button type="button" class="calendar-day${studied ? ' studied' : ''}" data-action="stats-day" data-value="${day}"
      aria-label="${fullDayLabel.format(date)}，${status}" aria-pressed="${day === selectedDay}"
      ${day === today ? 'aria-current="date"' : ''} ${future ? 'disabled' : ''}>${date.getUTCDate()}</button>`;
  }).join('');
  return `<div class="calendar-grid" role="group" aria-label="本月每天的打卡状态">
      ${weekday}${empty.repeat(leading)}${dates}${empty.repeat(42 - leading - days.length)}
    </div>
    <div class="calendar-key meta"><span><i aria-hidden="true"></i>已学习</span><span><i aria-hidden="true"></i>无学习记录</span></div>
    <div class="calendar-detail" role="status">
      <strong>${dayLabel.format(dateForDay(selectedDay))}</strong>
      <span class="meta">${checkedDays.has(selectedDay) ? '已打卡' : '无学习记录'} · 新学 ${number.format(counts.get(selectedDay) ?? 0)} 个单词</span>
    </div>`;
}

function dailyList(days, today, checkedDays, counts) {
  const past = days.filter(day => day <= today).reverse();
  const total = past.reduce((sum, day) => sum + (counts.get(day) ?? 0), 0);
  const max = Math.max(1, ...past.map(day => counts.get(day) ?? 0));
  const rows = past.map(day => {
    const count = counts.get(day) ?? 0;
    return `<li class="daily-row" data-day="${day}">
      <span>${dayLabel.format(dateForDay(day))}${count === 0 && checkedDays.has(day) ? '<small class="meta">有学习记录</small>' : ''}</span>
      <progress class="daily-bar" value="${count}" max="${max}" aria-hidden="true"></progress>
      <strong>${number.format(count)} 词</strong>
    </li>`;
  }).join('');
  return `<p class="monthly-total">本月新学 <strong>${number.format(total)}</strong> 个单词</p>
    <ul class="daily-list" aria-label="每天新学的单词数">${rows}</ul>`;
}

export function statsView({ kind, month, selectedDay, today, progress, checkedDays }) {
  const calendar = kind === 'calendar';
  const { firstDay, leading, days } = calendarMonth(month);
  const counts = studiedWordsByDay(progress).byDay;
  return `<div class="study-top"><button type="button" class="button ghost" data-action="home">‹ 学习</button></div>
    <div class="heading"><div><h1>${calendar ? '打卡日历' : '每日学习记录'}</h1>
      <p>${calendar ? '学新词或复习过，当天就会点亮。' : '按第一次学这个词的日期统计，同一个词只计一次。'}</p></div></div>
    <section class="panel stats-panel">
      <div class="month-toolbar">
        <button type="button" class="button ghost month-arrow" data-action="stats-month" data-value="-1" aria-label="上个月"
          ${month <= 1970 * 12 ? 'disabled' : ''}>‹</button>
        <h2 aria-live="polite">${monthLabel.format(dateForDay(firstDay))}</h2>
        <button type="button" class="button ghost month-arrow" data-action="stats-month" data-value="1" aria-label="下个月"
          ${month >= monthForDay(today) ? 'disabled' : ''}>›</button>
      </div>
      ${calendar ? calendarGrid(days, leading, today, selectedDay, checkedDays, counts)
        : dailyList(days, today, checkedDays, counts)}
    </section>`;
}
