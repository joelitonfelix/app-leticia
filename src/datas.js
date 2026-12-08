// Datas sempre como texto 'AAAA-MM-DD', sem hora, para não sofrer com fuso horário.
const FUSO = process.env.FUSO || 'America/Fortaleza';

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;

function dataValida(s) {
  if (typeof s !== 'string' || !RE_DATA.test(s)) return false;
  const [a, m, d] = s.split('-').map(Number);
  if (a < 2000 || a > 2100) return false;
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function paraIso(dt) {
  return dt.toISOString().slice(0, 10);
}

function somarDias(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  return paraIso(new Date(Date.UTC(a, m - 1, d + n)));
}

function ultimoDiaDoMes(ano, mes /* 1-12 */) {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

// Soma meses mantendo o dia de origem; se o mês não tem esse dia (ex.: 31), usa o último dia do mês.
function somarMeses(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const total = a * 12 + (m - 1) + n;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const dia = Math.min(d, ultimoDiaDoMes(ano, mes));
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function agoraLocal(agora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(agora);
  const p = Object.fromEntries(partes.map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
}

function hoje() {
  return agoraLocal().data;
}

module.exports = { FUSO, dataValida, somarDias, somarMeses, ultimoDiaDoMes, agoraLocal, hoje };
