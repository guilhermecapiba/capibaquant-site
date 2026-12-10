(function () {
  'use strict';

  var FEED_URL = 'https://raw.githubusercontent.com/guilhermecapiba/capibaquant-data/main/capibaquant_feed.json';
  var CACHE_KEY = 'capibaquant_last_valid_feed_v2';
  var MAX_STALE_HOURS = 24;

  var elBadge = document.getElementById('status-badge');
  var elStatusText = document.getElementById('status-text');
  var elWarning = document.getElementById('stale-warning');
  var elDiaryStamp = document.getElementById('diary-verified-stamp');
  var elOosStamp = document.getElementById('oos-verified-stamp');
  var elDate = document.getElementById('kpi-date');
  var elDateNote = document.getElementById('kpi-date-note');
  var elExposure = document.getElementById('kpi-exposure');
  var elExposureNote = document.getElementById('kpi-exposure-note');
  var elStretch = document.getElementById('kpi-stretch');
  var elStretchBar = document.getElementById('stretch-bar');
  var elStretchNote = document.getElementById('kpi-stretch-note');
  var elSummary = document.getElementById('daily-summary');
  var elFeedSha = document.getElementById('feed-sha');
  var elTableBody = document.getElementById('oos-table-body');
  var elHistoryBody = document.getElementById('history-table-body');
  var elLensHistoryBody = document.getElementById('lens-history-body');
  var elLensNumeroText = document.getElementById('lens-numero-text');
  var elBtnCopyHash = document.getElementById('btn-copy-hash');
  var elBtnDownloadCard = document.getElementById('btn-download-card');
  var elDownloadHint = document.getElementById('download-hint');

  var currentValidData = null;
  var currentHashOnly = '';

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
    var hours = hoursSinceUtcDate(dateStr);
    return hours <= MAX_STALE_HOURS;
  }

  function classifyStretch(val) {
    if (val < 30) return { label: 'Zona descontada (< 30)', cls: 'is-discounted' };
    if (val > 70) return { label: 'Zona esticada (> 70)', cls: 'is-stretched' };
    return { label: 'Zona intermediária (30 a 70)', cls: 'is-neutral' };
  }

  function formatDateBr(dateStr) {
    var p = String(dateStr || '').split('-');
    if (p.length !== 3) return dateStr;
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function appendLiveReadingToHistory(data) {
    if (!data || !data.meta || !data.meta.sha256) return;
    var clampedStretch = Math.max(0, Math.min(100, data.stretch_0_100));

    if (elHistoryBody) {
      var rows = elHistoryBody.querySelectorAll('tr');
      var exists = false;
      for (var i = 0; i < rows.length; i++) {
        var firstCell = rows[i].querySelector('td');
        if (firstCell && firstCell.textContent.trim() === data.date_utc) {
          exists = true;
          break;
        }
      }
      if (!exists) {
        var tr = document.createElement('tr');
        var posCount = data.oos_strategies.filter(function (s) { return s.state === 'posicionado'; }).length;
        var totalCount = data.oos_strategies.length;
        var stratSummary = posCount === 0
          ? totalCount + ' modelos (100% caixa)'
          : totalCount + ' modelos (' + posCount + ' posicionado' + (posCount > 1 ? 's' : '') + ')';

        var tdDate = document.createElement('td');
        tdDate.setAttribute('data-label', 'Data (UTC)');
        tdDate.className = 'mono asset-cell';
        tdDate.textContent = data.date_utc;
        tr.appendChild(tdDate);

        var tdExp = document.createElement('td');
        tdExp.setAttribute('data-label', 'Exposição');
        tdExp.textContent = data.exposure_index + '% Favorável';
        tr.appendChild(tdExp);

        var tdStr = document.createElement('td');
        tdStr.setAttribute('data-label', 'Esticamento');
        tdStr.className = 'num';
        tdStr.textContent = clampedStretch + ' / 100';
        tr.appendChild(tdStr);

        var tdStrat = document.createElement('td');
        tdStrat.setAttribute('data-label', 'Estratégias OOS');
        tdStrat.textContent = stratSummary;
        tr.appendChild(tdStrat);

        var tdHash = document.createElement('td');
        tdHash.setAttribute('data-label', 'SHA-256');
        tdHash.className = 'hash-cell';
        var code = document.createElement('code');
        code.textContent = data.meta.sha256;
        tdHash.appendChild(code);
        tr.appendChild(tdHash);

        elHistoryBody.insertBefore(tr, elHistoryBody.firstChild);
      }
    }

    if (elLensHistoryBody) {
      var lRows = elLensHistoryBody.querySelectorAll('tr');
      var lExists = false;
      for (var j = 0; j < lRows.length; j++) {
        var lCell = lRows[j].querySelector('td');
        if (lCell && lCell.textContent.trim() === data.date_utc) {
          lExists = true;
          break;
        }
      }
      if (!lExists) {
        var ltr = document.createElement('tr');
        var ltdDate = document.createElement('td');
        ltdDate.setAttribute('data-label', 'Data (UTC)');
        ltdDate.className = 'mono';
        ltdDate.textContent = data.date_utc;
        ltr.appendChild(ltdDate);

        var ltdStr = document.createElement('td');
        ltdStr.setAttribute('data-label', 'Esticamento');
        ltdStr.className = 'num';
        ltdStr.textContent = clampedStretch + ' / 100';
        ltr.appendChild(ltdStr);

        var ltdExp = document.createElement('td');
        ltdExp.setAttribute('data-label', 'Exposição');
        ltdExp.textContent = data.exposure_index + '% Favorável';
        ltr.appendChild(ltdExp);

        elLensHistoryBody.insertBefore(ltr, elLensHistoryBody.firstChild);
      }
    }
  }

  function renderData(data, sourceMode) {
    var clampedStretch = Math.max(0, Math.min(100, data.stretch_0_100));
    var stretchInfo = classifyStretch(clampedStretch);
    var brDate = formatDateBr(data.date_utc);

    currentValidData = data;
    currentHashOnly = data.meta && data.meta.sha256 ? data.meta.sha256 : '';

    if (elDiaryStamp) elDiaryStamp.textContent = 'Verificado em: ' + brDate;
    if (elOosStamp) elOosStamp.textContent = 'Verificado em: ' + brDate;

    elDate.textContent = data.date_utc;
    elDateNote.textContent = 'Fechamento 1D UTC dentro da janela de 24h';

    elExposure.textContent = data.exposure_index + '% Favorável';
    elExposureNote.textContent = data.exposure_index === 0
      ? 'Leitura 100% defensiva no consenso agregado'
      : 'Leitura tática agregada do consenso';

    elStretch.textContent = clampedStretch + ' / 100';
    elStretchBar.style.width = clampedStretch + '%';
    elStretchBar.className = 'stretch-bar ' + stretchInfo.cls;
    elStretchNote.textContent = stretchInfo.label;

    if (elLensNumeroText) {
      elLensNumeroText.textContent =
        'Leitura de ' + data.date_utc + ': esticamento em ' + clampedStretch + '/100 (' + stretchInfo.label + '). ' +
        'O indicador compara o preço atual com os últimos 4 anos dentro do mesmo regime (abaixo ou acima da SMA200), sem indicar direção de curto prazo.';
    }

    elSummary.textContent = data.daily_summary;

    var sha = currentHashOnly || 'não informado';
    var gateStatus = data.meta && data.meta.gatekeeper_status ? data.meta.gatekeeper_status : 'VALIDADO';
    elFeedSha.textContent = sha + ' | Gatekeeper: ' + gateStatus;

    if (elBtnCopyHash) elBtnCopyHash.disabled = !currentHashOnly;
    if (elBtnDownloadCard) elBtnDownloadCard.disabled = false;
    if (elDownloadHint) elDownloadHint.textContent = 'Gera PNG com data, leitura do dia, hash e fonte embutida.';

    if (sourceMode === 'live') {
      elStatusText.textContent = 'Feed atualizado';
      elBadge.className = 'badge badge-ok';
      elWarning.classList.add('hidden');
      elWarning.textContent = '';
      appendLiveReadingToHistory(data);
    } else {
      elStatusText.textContent = 'Snapshot em cache local';
      elBadge.className = 'badge badge-neutral';
      elWarning.textContent = 'Aviso: não foi possível consultar o feed remoto neste momento. Exibindo o snapshot válido mais recente (dentro de 24h) salvo localmente.';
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
      var isPos = item.state === 'posicionado';

      var tdAsset = document.createElement('td');
      tdAsset.className = 'asset-cell';
      tdAsset.setAttribute('data-label', 'Ativo');
      tdAsset.textContent = String(item.asset || '--');
      tr.appendChild(tdAsset);

      var tdStrat = document.createElement('td');
      tdStrat.className = 'strategy-cell';
      tdStrat.setAttribute('data-label', 'Estratégia');
      tdStrat.textContent = String(item.strategy_id || '--');
      tr.appendChild(tdStrat);

      var tdSharpe = document.createElement('td');
      tdSharpe.className = 'num';
      tdSharpe.setAttribute('data-label', 'Sharpe OOS');
      tdSharpe.textContent = typeof item.sharpe_oos === 'number' ? item.sharpe_oos.toFixed(2) : '--';
      tr.appendChild(tdSharpe);

      var tdDd = document.createElement('td');
      tdDd.className = 'num';
      tdDd.setAttribute('data-label', 'MaxDD OOS (%)');
      tdDd.textContent = typeof item.max_dd_oos_pct === 'number' ? item.max_dd_oos_pct.toFixed(1) + '%' : '--';
      tr.appendChild(tdDd);

      var tdState = document.createElement('td');
      tdState.setAttribute('data-label', 'Estado Atual');
      var pill = document.createElement('span');
      pill.className = 'state-pill ' + (isPos ? 'state-posicionado' : 'state-caixa');
      pill.textContent = isPos ? 'Posicionado' : 'Caixa';
      tdState.appendChild(pill);
      tr.appendChild(tdState);

      var tdFric = document.createElement('td');
      tdFric.className = 'num';
      tdFric.setAttribute('data-label', 'Custo/Lado');
      tdFric.textContent = typeof item.friction_per_side_pct === 'number' ? item.friction_per_side_pct.toFixed(3) + '%' : '0.125%';
      tr.appendChild(tdFric);

      elTableBody.appendChild(tr);
    });
  }

  function renderNeutralUnavailable(customMessage) {
    currentValidData = null;
    currentHashOnly = '';

    if (elDiaryStamp) elDiaryStamp.textContent = 'Verificado em: indisponível';
    if (elOosStamp) elOosStamp.textContent = 'Verificado em: indisponível';

    elStatusText.textContent = 'Feed indisponível';
    elBadge.className = 'badge badge-neutral';
    elWarning.textContent = customMessage || 'Leitura diária temporariamente indisponível. Nenhum dado defasado é exibido; tente atualizar em alguns minutos.';
    elWarning.classList.remove('hidden');

    elDate.textContent = '--';
    elDateNote.textContent = 'Aguardando leitura válida';
    elExposure.textContent = '--';
    elExposureNote.textContent = 'Indisponível no momento';
    elStretch.textContent = '--';
    elStretchBar.style.width = '0%';
    elStretchBar.className = 'stretch-bar';
    elStretchNote.textContent = 'Indisponível no momento';

    if (elLensNumeroText) {
      elLensNumeroText.textContent = 'Leitura indisponível no momento. Nenhum número defasado acima de 24 horas é exibido.';
    }

    elSummary.textContent = 'O painel exibirá os dados assim que uma leitura dentro da janela de 24 horas estiver disponível.';
    elFeedSha.textContent = '--';
    if (elBtnCopyHash) elBtnCopyHash.disabled = true;
    if (elBtnDownloadCard) elBtnDownloadCard.disabled = true;
    if (elDownloadHint) elDownloadHint.textContent = 'Disponível quando a leitura estiver ativa dentro de 24h.';

    elTableBody.innerHTML = '<tr><td colspan="6" class="empty-cell">Leitura indisponível no momento.</td></tr>';
  }

  function setupLenses() {
    var buttons = document.querySelectorAll('.lens-btn');
    var panels = {
      numero: document.getElementById('lens-panel-numero'),
      faixas: document.getElementById('lens-panel-faixas'),
      historico: document.getElementById('lens-panel-historico')
    };

    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-lens');
        buttons.forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        Object.keys(panels).forEach(function (key) {
          if (panels[key]) {
            panels[key].classList.toggle('hidden', key !== target);
          }
        });
      });
    });
  }

  function setupCopyHash() {
    if (!elBtnCopyHash) return;
    elBtnCopyHash.addEventListener('click', function () {
      if (!currentHashOnly || !navigator.clipboard) return;
      navigator.clipboard.writeText(currentHashOnly).then(function () {
        var original = elBtnCopyHash.textContent;
        elBtnCopyHash.textContent = 'Hash copiado';
        setTimeout(function () {
          elBtnCopyHash.textContent = original;
        }, 1800);
      }).catch(function () {});
    });
  }

  function setupDownloadCard() {
    if (!elBtnDownloadCard) return;
    elBtnDownloadCard.addEventListener('click', function () {
      if (!currentValidData) return;
      var canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 630;
      var ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#0b1018';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('CAPIBAQUANT | OBSERVATORIO QUANTITATIVO 1D UTC', 72, 96);

      ctx.fillStyle = '#eef3fa';
      ctx.font = 'bold 42px sans-serif';
      ctx.fillText('Leitura do Dia: ' + currentValidData.date_utc, 72, 160);

      var cards = [
        { label: 'EXPOSICAO TATICA', val: currentValidData.exposure_index + '% Favoravel', x: 72 },
        { label: 'ESTICAMENTO (0 A 100)', val: Math.max(0, Math.min(100, currentValidData.stretch_0_100)) + ' / 100', x: 432 },
        { label: 'MODELOS OOS', val: currentValidData.oos_strategies.length + ' estrategias', x: 792 }
      ];

      cards.forEach(function (c) {
        ctx.fillStyle = '#151f2e';
        ctx.fillRect(c.x, 210, 336, 160);
        ctx.strokeStyle = '#26344a';
        ctx.lineWidth = 2;
        ctx.strokeRect(c.x, 210, 336, 160);

        ctx.fillStyle = '#a8b7cc';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText(c.label, c.x + 22, 252);

        ctx.fillStyle = '#eef3fa';
        ctx.font = 'bold 34px monospace';
        ctx.fillText(c.val, c.x + 22, 318);
      });

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '20px sans-serif';
      ctx.fillText('Corte 70%/30% OOS | Execucao Open[t+1] | Custo 0,125% por lado | Sem recomendacao', 72, 430);

      var hashStr = currentValidData.meta && currentValidData.meta.sha256 ? currentValidData.meta.sha256 : 'nao informado';
      ctx.fillStyle = '#a8b7cc';
      ctx.font = '18px monospace';
      ctx.fillText('SHA-256: ' + hashStr, 72, 485);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Fonte: capibaquant.netlify.app | Feed publico verificavel (regra 24h)', 72, 552);

      var link = document.createElement('a');
      link.download = 'capibaquant_' + currentValidData.date_utc + '.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
    });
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

  setupLenses();
  setupCopyHash();
  setupDownloadCard();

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
      renderData(data, 'live');
    })
    .catch(function () {
      var cached = loadFreshCachedSnapshot();
      if (cached) {
        renderData(cached, 'cache');
      } else {
        renderNeutralUnavailable();
      }
    });
})();