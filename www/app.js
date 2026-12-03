const byId = id => document.getElementById(id);
const element = (tag, label, className) => {
  const node = document.createElement(tag);
  if (label !== undefined) node.textContent = label;
  if (className) node.className = className;
  return node;
};
const tabs = [...document.querySelectorAll('[data-kind]')];
const boardSelect = byId('board-select');
const query = byId('stock-query');
const feedback = byId('search-feedback');
const details = byId('stock-detail');
const number = new Intl.NumberFormat('zh-CN');
const pageSize = 20;
let snapshot, activeBoard, positions, resultLimit = pageSize;

function setScope(kind) {
  const boards = snapshot.boards.filter(board => board.kind === kind);
  if (!boards.length) return;
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.kind === kind));
  byId('board-select-row').hidden = kind === 'market';
  byId('board-select-label').textContent = kind === 'industry' ? '选择行业' : '选择指数';
  boardSelect.replaceChildren(...boards.map(board => new Option(board.label, board.key)));
  activeBoard = boards[0];
  if (kind === 'index' && boards.some(board => board.key === 'index:932000.CSI')) {
    activeBoard = boards.find(board => board.key === 'index:932000.CSI');
  }
  boardSelect.value = activeBoard.key;
  resultLimit = pageSize;
  showBoard();
}

function showBoard() {
  const { label, ranked, snapshot_date, kind } = activeBoard;
  byId('board-meta').textContent = `${label} · ${number.format(ranked.length)} 只参与排名${snapshot_date ? ` · 成分 ${snapshot_date}` : ''}`;
  byId('rank-table').hidden = !ranked.length;
  byId('board-footer').hidden = !ranked.length;
  for (const col of byId('rank-table').querySelectorAll('.industry-col')) col.hidden = kind === 'industry';
  const rows = ranked.slice(0, resultLimit).map((code, index) => {
    const stock = snapshot.stocks[code];
    const link = element('button', stock.name || code, 'stock-link');
    link.type = 'button';
    if (stock.name) link.append(element('small', code));
    link.setAttribute('aria-label', `查询 ${stock.name || ''} ${code}`);
    link.addEventListener('click', () => {
      query.value = code;
      showStock(code);
      byId('search-title').scrollIntoView({ block: 'start' });
    });
    const stockCell = element('td');
    stockCell.append(link);
    const industry = element('td', stock.industry || '—', 'industry-col');
    industry.hidden = kind === 'industry';
    const row = element('tr');
    row.append(element('td', String(index + 1)), stockCell, industry,
      element('td', `${number.format(index + 1)} / ${number.format(ranked.length)}`));
    return row;
  });
  byId('ranking').replaceChildren(...rows);
  byId('row-count').textContent = `已显示 ${rows.length} / ${number.format(ranked.length)} 只`;
  byId('show-more').hidden = rows.length === ranked.length;
}

function showStock(code) {
  feedback.textContent = '';
  const stock = snapshot.stocks[code];
  const title = element('h3', stock.name || code, 'detail-title');
  if (stock.name) title.append(element('span', `  ${code}`));
  const matchingBoards = snapshot.boards.filter(board => board.kind !== 'industry' ||
    board.key === `industry:${stock.industry}`);
  const cards = matchingBoards.map(board => {
    const rank = positions.get(board.key).get(code);
    const card = element('div', undefined, 'rank-card');
    const absent = board.kind === 'index' && !board.members.includes(code) ? '非成分股' : '当日无排名';
    card.append(element('span', board.label), element('strong', rank ?
      `${number.format(rank)} / ${number.format(board.ranked.length)}` : absent));
    if (board.snapshot_date) card.append(element('small', `成分 ${board.snapshot_date}`));
    return card;
  });
  const cardGrid = element('div', undefined, 'cards');
  cardGrid.append(...cards);
  details.replaceChildren(title,cardGrid);
  details.hidden = false;
}

function search() {
  const value = query.value.trim().toUpperCase().replace(/\.(SH|SZ|BJ)$/, '');
  if (Object.hasOwn(snapshot.stocks, value)) return showStock(value);
  const exact = Object.entries(snapshot.stocks).filter(([, stock]) => stock.name?.toUpperCase() === value);
  const matches = exact.length ? exact : Object.entries(snapshot.stocks).filter(([code, stock]) =>
    code.startsWith(value) || stock.name?.toUpperCase().includes(value));
  if (matches.length === 1) return showStock(matches[0][0]);
  details.hidden = true;
  feedback.textContent = matches.length ? `找到 ${matches.length} 只，请从建议中选择或输入完整代码。` : '当天排名数据中未找到这只股票。';
}

async function initialize() {
  const response = await fetch('./latest.json');
  if (!response.ok) throw new Error(`snapshot ${response.status}`);
  snapshot = await response.json();
  byId('signal-date').textContent = snapshot.date;
  positions = new Map(snapshot.boards.map(board => [board.key, new Map(board.ranked.map((code, position) => [code, position + 1]))]));
  query.disabled = false;
  byId('stock-search').querySelector('[type=submit]').disabled = false;
  for (const tab of tabs) {
    tab.disabled = !snapshot.boards.some(board => board.kind === tab.dataset.kind);
    tab.addEventListener('click', () => setScope(tab.dataset.kind));
  }
  boardSelect.addEventListener('change', () => {
    activeBoard = snapshot.boards.find(board => board.key === boardSelect.value);
    resultLimit = pageSize;
    showBoard();
  });
  query.addEventListener('input', () => {
    const value = query.value.trim().toUpperCase();
    const choices = value ? Object.entries(snapshot.stocks).filter(([code, stock]) => code.startsWith(value) || stock.name?.toUpperCase().includes(value)).slice(0,36) : [];
    byId('stock-suggestions').replaceChildren(...choices.map(([code, stock]) => new Option(stock.name || code,code)));
  });
  byId('stock-search').addEventListener('submit', event => {event.preventDefault(); search();});
  byId('show-more').addEventListener('click', () => {resultLimit += pageSize; showBoard();});
  setScope('market');
}

initialize().catch(() => {byId('board-meta').textContent = '暂未取得排名，待收盘数据同步后刷新。';});
