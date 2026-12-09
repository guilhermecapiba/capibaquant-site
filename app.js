(function () {
  'use strict';

  // Usuario do repositorio capibaquant-data ja preenchido: guilhermecapiba
  var FEED_URL = 'https://raw.githubusercontent.com/guilhermecapiba/capibaquant-data/main/capibaquant_feed.json';
  var CACHE_KEY = 'capibaquant_last_valid_feed_v2';
  // Regra dura de 09/12/2026: nenhum dado com mais de 24h pode ser exibido.
  var MAX_STALE_HOURS = 24;

  var elBadge = document.getElementById('status-badge');
  var elWarning = document.getElementById('status-warning');
  var elDate = document.getElementById('kpi-date');
  var elExposure = document.getElementById('kpi-exposure');
  var elStretch = document.getElementById('kpi-stretch');
  var elSummary = document.getElementById('daily-summary');
  var elMeta = document.getElementById('feed-meta');
  var elTableBody = document.getElementById('oos-table-body');

  function isValidSchema(data) {
    if (!data || typeof data !== 'object') return false;
    if (typeof data.date_utc !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.date_utc)) return false;
    if (typeof data.exposure_index !== 'number' || !isFinite(data.exposure_index)) return false;
    if (typeof data.stretch_0_100 !== 'number' || !isFinite(data.stretch_0_100)) return false;
    if (!Array.isArray(data.oos_strategies)) return false;
    if (typeof data.daily_summary !== 'string' || !data.daily_summary.trim()) return false;
    return true;
  }

  function hoursSinceUtcDate(dateStr) {
    var parts = dateStr.split('-');
    var refUtc = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 23, 59, 59);
    return (Date.now() - refUtc) / (1000 * 60 * 60);
  }

  function isFreshWithin24h(dateStr) {
    return hoursSinceUtcDate(dateStr) <= MAX_STALE_HOURS;
  }

  function renderData(data, sourceMode, staleHours) {
    elDate.textContent = data.date_utc;
    elExposure.textContent = data.exposure_index + ' % Favorável';
    elStretch.textContent = data.stretch_0_100 + ' / 100';
    elSummary.textContent = data.daily_summary;

    var sha = data.meta && data.meta.sha256 ? data.meta.sha256 : 'não informado';
    elMeta.textContent = 'Integridade SHA-256: ' + sha;

    if (sourceMode === 'live') {
      elBadge.textContent = 'Feed atualizado';
      elBadge.className = 'badge badge-ok';
      elWarning.classList.add('hidden');
    } else {
      elBadge.textContent = 'Snapshot em cache local';
      elBadge.className = 'badge badge-neutral';
      elWarning.textContent = 'Aviso: não foi possível consultar o feed remoto neste momento. Exibindo o último snapshot válido salvo localmente, dentro da janela de 24 horas.';
      elWarning.classList.remove('hidden');
    }

    elTableBody.innerHTML = '';
    if (data.oos_strategies.length === 0) {
      var emptyRow = document.createElement('tr');
      var emptyCell = document.createElement('td');
      emptyCell.colSpan = 6;
      emptyCell.className = 'empty-cell';
      emptyCell.textContent = 'Nenhuma estratégia OOS elegível registrada nesta leitura.';
      emptyRow.appendChild(emptyCell);
      elTableBody.appendChild(emptyRow);
      return;
    }

    data.oos_strategies.forEach(function (item) {
      var tr = document.createElement('tr');
      var cells = [
        String(item.asset || '-'),
        String(item.strategy_id || '-'),
        typeof item.sharpe_oos === 'number' ? item.sharpe_oos.toFixed(2) : '-',
        typeof item.max_dd_oos_pct === 'number' ? item.max_dd_oos_pct.toFixed(1) + ' %' : '-',
        item.state === 'posicionado' ? 'Posicionado' : 'Caixa',
        typeof item.friction_per_side_pct === 'number' ? item.friction_per_side_pct.toFixed(3) + ' %' : '0,125%'
      ];
      cells.forEach(function (text) {
        var td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      });
      elTableBody.appendChild(tr);
    });
  }

  function renderNeutralUnavailable(customMessage) {
    elBadge.textContent = 'Feed indisponível';
    elBadge.className = 'badge badge-neutral';
    elWarning.textContent = customMessage || 'Leitura diária temporariamente indisponível. Nenhum dado defasado é exibido; tente atualizar em alguns minutos.';
    elWarning.classList.remove('hidden');
    elDate.textContent = 'Indisponível';
    elExposure.textContent = 'Indisponível';
    elStretch.textContent = 'Indisponível';
    elSummary.textContent = 'O painel exibirá os dados assim que uma leitura dentro da janela de 24 horas estiver disponível.';
    elMeta.textContent = '';
    elTableBody.innerHTML = '<tr><td colspan="6" class="empty-cell">Leitura indisponível no momento.</td></tr>';
  }

  function loadFreshCachedSnapshot() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!isValidSchema(parsed)) return null;
      if (!isFreshWithin24h(parsed.date_utc)) {
        localStorage.removeItem(CACHE_KEY);
        return null;
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveCachedSnapshot(data) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(data));
    } catch (e) {
      // Ignora erro de quota do navegador
    }
  }

  fetch(FEED_URL, { cache: 'no-store' })
    .then(function (resp) {
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      return resp.json();
    })
    .then(function (data) {
      if (!isValidSchema(data)) throw new Error('Schema inválido');
      if (!isFreshWithin24h(data.date_utc)) {
        try { localStorage.removeItem(CACHE_KEY); } catch (e) {}
        renderNeutralUnavailable('Leitura temporariamente indisponível: o último fechamento ultrapassou o limite máximo de 24 horas e foi ocultado.');
        return;
      }
      saveCachedSnapshot(data);
      renderData(data, 'live', hoursSinceUtcDate(data.date_utc));
    })
    .catch(function () {
      var cached = loadFreshCachedSnapshot();
      if (cached) {
        renderData(cached, 'cache', hoursSinceUtcDate(cached.date_utc));
      } else {
        renderNeutralUnavailable();
      }
    });
})();
