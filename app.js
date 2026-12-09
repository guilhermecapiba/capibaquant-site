    (function () {
      'use strict';
    
      var FEED_URL = 'https://raw.githubusercontent.com/guilhermecapiba/capibaquant-data/main/capibaquant_feed.json';
      var CACHE_KEY = 'capibaquant_last_valid_feed_v2';
      var MAX_STALE_HOURS = 24;
    
      var elBadge = document.getElementById('status-badge');
      var elStatusText = document.getElementById('status-text');
      var elWarning = document.getElementById('stale-warning');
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
    
      function appendLiveReadingToHistory(data) {
        if (!elHistoryBody || !data || !data.meta || !data.meta.sha256) return;
        var rows = elHistoryBody.querySelectorAll('tr');
        for (var i = 0; i < rows.length; i++) {
          var firstCell = rows[i].querySelector('td');
          if (firstCell && firstCell.textContent.trim() === data.date_utc) {
            return;
          }
        }
    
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
        tdStr.className = 'mono';
        tdStr.textContent = Math.max(0, Math.min(100, data.stretch_0_100)) + ' / 100';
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
    
      function renderData(data, sourceMode) {
        var clampedStretch = Math.max(0, Math.min(100, data.stretch_0_100));
        var stretchInfo = classifyStretch(clampedStretch);
    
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
    
        elSummary.textContent = data.daily_summary;
    
        var sha = data.meta && data.meta.sha256 ? data.meta.sha256 : 'não informado';
        var gateStatus = data.meta && data.meta.gatekeeper_status ? data.meta.gatekeeper_status : 'VALIDADO';
        elFeedSha.textContent = sha + ' · Gatekeeper: ' + gateStatus;
    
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
          tdAsset.textContent = String(item.asset || '…');
          tr.appendChild(tdAsset);
    
          var tdStrat = document.createElement('td');
          tdStrat.className = 'strategy-cell';
          tdStrat.setAttribute('data-label', 'Estratégia');
          tdStrat.textContent = String(item.strategy_id || '…');
          tr.appendChild(tdStrat);
    
          var tdSharpe = document.createElement('td');
          tdSharpe.className = 'num';
          tdSharpe.setAttribute('data-label', 'Sharpe OOS');
          tdSharpe.textContent = typeof item.sharpe_oos === 'number' ? item.sharpe_oos.toFixed(2) : '…';
          tr.appendChild(tdSharpe);
    
          var tdDd = document.createElement('td');
          tdDd.className = 'num';
          tdDd.setAttribute('data-label', 'MaxDD OOS (%)');
          tdDd.textContent = typeof item.max_dd_oos_pct === 'number' ? item.max_dd_oos_pct.toFixed(1) + '%' : '…';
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
        elStatusText.textContent = 'Feed indisponível';
        elBadge.className = 'badge badge-neutral';
        elWarning.textContent = customMessage || 'Leitura diária temporariamente indisponível. Nenhum dado defasado é exibido; tente atualizar em alguns minutos.';
        elWarning.classList.remove('hidden');
    
        elDate.textContent = '…';
        elDateNote.textContent = 'Aguardando leitura válida';
        elExposure.textContent = '…';
        elExposureNote.textContent = 'Indisponível no momento';
        elStretch.textContent = '…';
        elStretchBar.style.width = '0%';
        elStretchBar.className = 'stretch-bar';
        elStretchNote.textContent = 'Indisponível no momento';
    
        elSummary.textContent = 'O painel exibirá os dados assim que uma leitura dentro da janela de 24 horas estiver disponível.';
        elFeedSha.textContent = '…';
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
    