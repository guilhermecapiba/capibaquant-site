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
  var elAge = document.getElementById('kpi-age');
  var elRegime = document.getElementById('kpi-regime');
  var elRegimeNote = document.getElementById('kpi-regime-note');
  var elExposure = document.getElementById('kpi-exposure');
  var elExposureNote = document.getElementById('kpi-exposure-note');
  var elStretch = document.getElementById('kpi-stretch');
  var elStretchBar = document.getElementById('stretch-bar');
  var elStretchNote = document.getElementById('kpi-stretch-note');
  var elModelsPos = document.getElementById('kpi-models-pos');
  var elModelsCash = document.getElementById('kpi-models-cash');
  var elSummary = document.getElementById('daily-summary');
  var elFeedSha = document.getElementById('feed-sha');
  var elAssetMatrixBody = document.getElementById('asset-matrix-body');
  var elDetailTitle = document.getElementById('detail-asset-title');
  var elDetailThreeState = document.getElementById('detail-three-state');
  var elDetailUsdCount = document.getElementById('detail-usd-count');
  var elDetailBtcCount = document.getElementById('detail-btc-count');
  var elDetailModelsBody = document.getElementById('detail-models-body');
  var elDetailFootnote = document.getElementById('detail-footnote');
  var elLensNumeroText = document.getElementById('lens-numero-text');
  var elHistoryBody = document.getElementById('history-table-body');
  var elBtnCopyHash = document.getElementById('btn-copy-hash');
  var elBtnDownloadCard = document.getElementById('btn-download-card');

  var elScorecardSection = document.getElementById('placar-previsoes');
  var elScorecardUnavailable = document.getElementById('scorecard-unavailable-box');
  var elScorecardStamp = document.getElementById('scorecard-verified-stamp');
  var elScorecardHitRate = document.getElementById('scorecard-hit-rate');
  var elScorecardSampleMeta = document.getElementById('scorecard-sample-meta');
  var elScorecardHits = document.getElementById('scorecard-hits');
  var elScorecardHitsShare = document.getElementById('scorecard-hits-share');
  var elScorecardMisses = document.getElementById('scorecard-misses');
  var elScorecardMissesShare = document.getElementById('scorecard-misses-share');
  var elScorecardBarHits = document.getElementById('scorecard-bar-hits');
  var elScorecardBarMisses = document.getElementById('scorecard-bar-misses');
  var elScorecardLegendHits = document.getElementById('scorecard-legend-hits');
  var elScorecardLegendMisses = document.getElementById('scorecard-legend-misses');
  var elScorecardSettled = document.getElementById('scorecard-settled');
  var elScorecardPeriod = document.getElementById('scorecard-period');
  var elScorecardNeutral = document.getElementById('scorecard-neutral');
  var elScorecardOpen = document.getElementById('scorecard-open');
  var elScorecardNeutralNote = document.getElementById('scorecard-neutral-note');
  var elScorecardMethodNote = document.getElementById('scorecard-method-note');
  var elScorecardRecentWrap = document.getElementById('scorecard-recent-wrap');
  var elScorecardRecentBody = document.getElementById('scorecard-recent-body');

  var currentValidData = null;
  var currentHashOnly = '';
  var selectedAsset = 'BTC';
  var selectedPair = 'USD';
  var groupedByAsset = {};
  var assetOrder = [];

  function isValidSchema(data) {
    if (!data || typeof data !== 'object') return false;
    if (typeof data.date_utc !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.date_utc)) return false;
    if (typeof data.exposure_index !== 'number' || !isFinite(data.exposure_index)) return false;
    if (typeof data.stretch_0_100 !== 'number' || !isFinite(data.stretch_0_100)) return false;
    if (!Array.isArray(data.oos_strategies)) return false;
    if (typeof data.daily_summary !== 'string' || !data.daily_summary.trim()) return false;
    return true;
  }

  function isValidActiveTrackRecord(tr) {
    if (!tr || typeof tr !== 'object') return false;
    if (tr.status !== 'ATIVO') return false;
    if (typeof tr.settled_calls !== 'number' || !isFinite(tr.settled_calls) || tr.settled_calls <= 0) return false;
    if (typeof tr.hits !== 'number' || !isFinite(tr.hits) || tr.hits < 0) return false;
    if (typeof tr.misses !== 'number' || !isFinite(tr.misses) || tr.misses < 0) return false;
    if (typeof tr.hit_rate_pct !== 'number' || !isFinite(tr.hit_rate_pct)) return false;
    if (typeof tr.sample_start_utc !== 'string' || typeof tr.sample_end_utc !== 'string') return false;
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

  function formatReadingAge(dateStr) {
    var hours = hoursSinceUtcDate(dateStr);
    if (!isFinite(hours)) return '--';
    if (hours <= 0) return '0h (fechamento UTC atual)';
    var wholeHours = Math.floor(hours);
    return wholeHours + 'h após fechamento UTC';
  }

  function classifyRegime(exposure) {
    if (exposure <= 0) return { label: 'Defensivo', note: 'Consenso agregado em caixa' };
    if (exposure < 50) return { label: 'Misto', note: 'Exposição tática parcial' };
    return { label: 'Favorável', note: 'Consenso tático comprador' };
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

  function formatIntBr(val) {
    if (typeof val !== 'number' || !isFinite(val)) return '--';
    return Math.round(val).toLocaleString('pt-BR');
  }

  function formatPctBr(val, decimals) {
    if (typeof val !== 'number' || !isFinite(val)) return '--';
    var d = typeof decimals === 'number' ? decimals : 2;
    return val.toFixed(d).replace('.', ',') + '%';
  }

  function pad2(num) {
    return num < 10 ? '0' + num : String(num);
  }

  function neutralPublicId(item, idx) {
    var rawId = item && item.id ? String(item.id) : '';
    if (/^CQ-[A-Z0-9]{2,10}-[A-Z0-9]{2,10}-\d{2}$/.test(rawId)) return rawId;
    var rawAsset = item && item.asset ? String(item.asset).trim().toUpperCase() : '';
    var parts = rawAsset.split('/');
    var base = parts[0] || 'OUTRO';
    var quote = parts.length > 1 ? parts[1] : getStrategyPair(item);
    return 'CQ-' + base + '-' + quote + '-' + pad2(idx + 1);
  }

  function getStrategyPair(item) {
    var raw = item && (item.pair || item.par) ? String(item.pair || item.par).trim().toUpperCase() : 'USD';
    return raw === 'BTC' ? 'BTC' : 'USD';
  }

  function groupStrategies(strategies) {
    groupedByAsset = {};
    assetOrder = [];
    strategies.forEach(function (item) {
      var assetKey = String(item.asset || 'OUTRO').trim().toUpperCase();
      if (!groupedByAsset[assetKey]) {
        groupedByAsset[assetKey] = { USD: [], BTC: [] };
        if (assetKey !== 'HYPE' && assetKey !== 'ZEC') assetOrder.push(assetKey);
      }
      var pair = getStrategyPair(item);
      groupedByAsset[assetKey][pair].push(item);
    });
  }

  function computeThreeState(assetKey, btcUsdPosCount) {
    var group = groupedByAsset[assetKey];
    if (!group) return { label: 'Sem confluência', cls: 'state-caixa' };

    var usdList = group.USD;
    var btcList = group.BTC;
    var usdPos = usdList.filter(function (s) { return s.state === 'posicionado'; }).length;
    var btcPos = btcList.filter(function (s) { return s.state === 'posicionado'; }).length;

    if (assetKey === 'BTC') {
      if (usdList.length > 0 && usdPos * 2 > usdList.length) return { label: 'Confluência BTC (' + usdPos + '/' + usdList.length + ')', cls: 'state-altcoin' };
      return { label: 'Sem confluência', cls: 'state-caixa' };
    }

    if (usdList.length > 0 && usdPos * 2 > usdList.length && btcList.length > 0 && btcPos * 2 > btcList.length) {
      return { label: 'Confluência', cls: 'state-altcoin' };
    }
    if (btcUsdPosCount > 0 && (btcList.length === 0 || btcPos * 2 <= btcList.length)) {
      return { label: 'Confluência BTC', cls: 'state-altcoin' };
    }
    return { label: 'Sem confluência', cls: 'state-caixa' };
  }

  function formatPairRatio(list) {
    if (!list || list.length === 0) return 'Sem modelo';
    var pos = list.filter(function (s) { return s.state === 'posicionado'; }).length;
    return pos + '/' + list.length + (pos === 1 ? ' posicionado' : ' posicionados');
  }

  function renderDetailPanel() {
    if (!elDetailTitle || !elDetailModelsBody) return;

    var group = groupedByAsset[selectedAsset];
    if (!group) {
      elDetailTitle.textContent = 'Nenhum ativo';
      elDetailThreeState.textContent = '--';
      elDetailThreeState.className = 'state-pill state-caixa';
      elDetailUsdCount.textContent = '--';
      elDetailBtcCount.textContent = '--';
      elDetailModelsBody.innerHTML = '<tr><td colspan="5" class="empty-cell">Nenhum modelo carregado.</td></tr>';
      return;
    }

    var btcGroup = groupedByAsset.BTC ? groupedByAsset.BTC.USD : [];
    var btcUsdPosRaw = btcGroup.filter(function (s) { return s.state === 'posicionado'; }).length;
    var btcUsdPosCount = (btcGroup.length > 0 && btcUsdPosRaw * 2 > btcGroup.length) ? btcUsdPosRaw : 0;
    var threeState = computeThreeState(selectedAsset, btcUsdPosCount);

    elDetailTitle.textContent = selectedAsset + ' (' + selectedPair + ')';
    elDetailThreeState.textContent = threeState.label;
    elDetailThreeState.className = 'state-pill ' + threeState.cls;
    elDetailUsdCount.textContent = formatPairRatio(group.USD);
    elDetailBtcCount.textContent = selectedAsset === 'BTC' ? 'Referência (/USD)' : formatPairRatio(group.BTC);

    var list = selectedPair === 'BTC' ? group.BTC : group.USD;
    elDetailModelsBody.innerHTML = '';

    if (!list || list.length === 0) {
      var msg = selectedAsset === 'BTC' && selectedPair === 'BTC'
        ? 'BTC é a moeda de referência para os pares /BTC.'
        : 'Nenhum modelo ' + selectedAsset + '/' + selectedPair + ' validado no feed atual.';
      elDetailModelsBody.innerHTML = '<tr><td colspan="5" class="empty-cell">' + msg + '</td></tr>';
      return;
    }

    list.forEach(function (item, idx) {
      var tr = document.createElement('tr');
      var isPos = item.state === 'posicionado';

      var tdModel = document.createElement('td');
      tdModel.className = 'asset-cell';
      tdModel.textContent = neutralPublicId(item, idx) + ' · Modelo Direcional 1D';
      tr.appendChild(tdModel);

      var tdSharpe = document.createElement('td');
      tdSharpe.className = 'num';
      tdSharpe.textContent = typeof item.sharpe_oos === 'number' ? item.sharpe_oos.toFixed(2) : '--';
      tr.appendChild(tdSharpe);

      var tdDd = document.createElement('td');
      tdDd.className = 'num';
      tdDd.textContent = (typeof item.max_dd_oos_pct === 'number' && item.max_dd_oos_pct >= 0 && item.max_dd_oos_pct <= 100) ? item.max_dd_oos_pct.toFixed(1) + '%' : 'em revisão';
      tr.appendChild(tdDd);

      var tdState = document.createElement('td');
      var pill = document.createElement('span');
      pill.className = 'state-pill ' + (isPos ? 'state-posicionado' : 'state-caixa');
      pill.textContent = isPos ? 'Posicionado' : 'Caixa';
      tdState.appendChild(pill);
      tr.appendChild(tdState);

      var tdFric = document.createElement('td');
      tdFric.className = 'num';
      tdFric.textContent = typeof item.friction_per_side_pct === 'number' ? item.friction_per_side_pct.toFixed(3) + '%' : '0.125%';
      tr.appendChild(tdFric);

      elDetailModelsBody.appendChild(tr);
    });

    if (elDetailFootnote) {
      elDetailFootnote.textContent =
        'Amostra ativa: ' + list.length + (list.length === 1 ? ' modelo' : ' modelos') +
        ' em ' + selectedAsset + '/' + selectedPair + '. Execução em Open[t+1] com fricção de 0,125% por lado.';
    }
  }

  function renderAssetMatrix(strategies) {
    if (!elAssetMatrixBody) return;
    elAssetMatrixBody.innerHTML = '';

    if (!Array.isArray(strategies) || strategies.length === 0) {
      elAssetMatrixBody.innerHTML = '<tr><td colspan="4" class="empty-cell">Nenhum modelo OOS elegível registrado nesta leitura.</td></tr>';
      groupStrategies([]);
      renderDetailPanel();
      return;
    }

    groupStrategies(strategies);
    if (!groupedByAsset[selectedAsset]) {
      selectedAsset = assetOrder[0] || 'BTC';
    }

    var btcGroup = groupedByAsset.BTC ? groupedByAsset.BTC.USD : [];
    var btcUsdPosRaw = btcGroup.filter(function (s) { return s.state === 'posicionado'; }).length;
    var btcUsdPosCount = (btcGroup.length > 0 && btcUsdPosRaw * 2 > btcGroup.length) ? btcUsdPosRaw : 0;

    assetOrder.forEach(function (assetKey) {
      var group = groupedByAsset[assetKey];
      var tr = document.createElement('tr');
      if (assetKey === selectedAsset) tr.classList.add('is-selected');

      var tdAsset = document.createElement('td');
      tdAsset.className = 'asset-cell';
      tdAsset.textContent = assetKey;
      tr.appendChild(tdAsset);

      var tdUsd = document.createElement('td');
      tdUsd.className = 'mono';
      tdUsd.textContent = formatPairRatio(group.USD);
      tr.appendChild(tdUsd);

      var tdBtc = document.createElement('td');
      tdBtc.className = 'mono';
      tdBtc.textContent = assetKey === 'BTC' ? 'Referência' : formatPairRatio(group.BTC);
      tr.appendChild(tdBtc);

      var threeState = computeThreeState(assetKey, btcUsdPosCount);
      var tdThree = document.createElement('td');
      var pill = document.createElement('span');
      pill.className = 'state-pill ' + threeState.cls;
      pill.textContent = threeState.label;
      tdThree.appendChild(pill);
      tr.appendChild(tdThree);

      tr.addEventListener('click', function () {
        selectedAsset = assetKey;
        var rows = elAssetMatrixBody.querySelectorAll('tr');
        rows.forEach(function (r) { r.classList.remove('is-selected'); });
        tr.classList.add('is-selected');
        renderDetailPanel();
      });

      elAssetMatrixBody.appendChild(tr);
    });

    renderDetailPanel();
  }

  function hideScorecard() {
    if (elScorecardSection) elScorecardSection.classList.add('hidden');
    if (elScorecardUnavailable) elScorecardUnavailable.classList.remove('hidden');
    if (elScorecardStamp) elScorecardStamp.textContent = 'Verificado em: indisponível';
    if (elScorecardHitRate) elScorecardHitRate.textContent = '--';
    if (elScorecardSampleMeta) elScorecardSampleMeta.textContent = 'Indisponível no momento';
    if (elScorecardHits) elScorecardHits.textContent = '--';
    if (elScorecardHitsShare) elScorecardHitsShare.textContent = '--';
    if (elScorecardMisses) elScorecardMisses.textContent = '--';
    if (elScorecardMissesShare) elScorecardMissesShare.textContent = '--';
    if (elScorecardBarHits) elScorecardBarHits.style.width = '0%';
    if (elScorecardBarMisses) elScorecardBarMisses.style.width = '0%';
    if (elScorecardLegendHits) elScorecardLegendHits.textContent = 'Acertos: --';
    if (elScorecardLegendMisses) elScorecardLegendMisses.textContent = 'Erros: --';
    if (elScorecardSettled) elScorecardSettled.textContent = '--';
    if (elScorecardPeriod) elScorecardPeriod.textContent = '--';
    if (elScorecardNeutral) elScorecardNeutral.textContent = '--';
    if (elScorecardOpen) elScorecardOpen.textContent = '--';
    if (elScorecardRecentWrap) elScorecardRecentWrap.classList.add('hidden');
  }

  function renderScorecard(data) {
    var tr = data && data.prediction_track_record ? data.prediction_track_record : null;
    if (!isValidActiveTrackRecord(tr)) {
      hideScorecard();
      return;
    }

    var brDate = formatDateBr(data.date_utc);
    var hitsSharePct = (tr.hits / tr.settled_calls) * 100;
    var missesSharePct = (tr.misses / tr.settled_calls) * 100;
    var periodBr = formatDateBr(tr.sample_start_utc) + ' a ' + formatDateBr(tr.sample_end_utc);
    var neutralCount = typeof tr.neutral_days === 'number' && isFinite(tr.neutral_days) ? tr.neutral_days : 0;
    var openCount = typeof tr.open_calls === 'number' && isFinite(tr.open_calls) ? tr.open_calls : 0;
    var horizon = typeof tr.horizon_days === 'number' && isFinite(tr.horizon_days) ? tr.horizon_days : 7;
    var threshold = typeof tr.directional_threshold_pct === 'number' && isFinite(tr.directional_threshold_pct) ? tr.directional_threshold_pct : 50;
    var costPct = typeof tr.round_trip_cost_pct === 'number' && isFinite(tr.round_trip_cost_pct) ? tr.round_trip_cost_pct : 0.25;
    var entryRule = tr.entry_rule ? String(tr.entry_rule) : 'Open[t+1]';
    var exitRule = tr.exit_rule ? String(tr.exit_rule) : 'Close[t+7]';

    if (elScorecardStamp) elScorecardStamp.textContent = 'Verificado em: ' + brDate;
    if (elScorecardHitRate) elScorecardHitRate.textContent = formatPctBr(tr.hit_rate_pct, 2);
    if (elScorecardSampleMeta) elScorecardSampleMeta.textContent = formatIntBr(tr.settled_calls) + ' chamadas liquidadas | ' + periodBr;
    if (elScorecardHits) elScorecardHits.textContent = formatIntBr(tr.hits);
    if (elScorecardHitsShare) elScorecardHitsShare.textContent = formatPctBr(hitsSharePct, 2) + ' das chamadas liquidadas';
    if (elScorecardMisses) elScorecardMisses.textContent = formatIntBr(tr.misses);
    if (elScorecardMissesShare) elScorecardMissesShare.textContent = formatPctBr(missesSharePct, 2) + ' das chamadas liquidadas';
    if (elScorecardBarHits) elScorecardBarHits.style.width = hitsSharePct.toFixed(2) + '%';
    if (elScorecardBarMisses) elScorecardBarMisses.style.width = missesSharePct.toFixed(2) + '%';
    if (elScorecardLegendHits) elScorecardLegendHits.textContent = 'Acertos: ' + formatIntBr(tr.hits) + ' (' + formatPctBr(hitsSharePct, 2) + ')';
    if (elScorecardLegendMisses) elScorecardLegendMisses.textContent = 'Erros: ' + formatIntBr(tr.misses) + ' (' + formatPctBr(missesSharePct, 2) + ')';
    if (elScorecardSettled) elScorecardSettled.textContent = formatIntBr(tr.settled_calls);
    if (elScorecardPeriod) elScorecardPeriod.textContent = periodBr;
    if (elScorecardNeutral) elScorecardNeutral.textContent = formatIntBr(neutralCount);
    if (elScorecardOpen) elScorecardOpen.textContent = formatIntBr(openCount);

    if (elScorecardNeutralNote) {
      elScorecardNeutralNote.textContent =
        'Nota metodológica: os ' + formatIntBr(neutralCount) + ' dias neutros (exposição abaixo de ' +
        formatIntBr(threshold) + '%) não entram no numerador nem no denominador da taxa de acerto.';
    }
    if (elScorecardMethodNote) {
      elScorecardMethodNote.textContent =
        'Horizonte de ' + formatIntBr(horizon) + ' dias corridos · Entrada em ' + entryRule +
        ' · Saída em ' + exitRule + ' · Custo de ' + formatPctBr(costPct, 2) +
        ' por operação completa · Chamada direcional com exposição >= ' + formatIntBr(threshold) + '%.';
    }

    if (elScorecardRecentWrap && elScorecardRecentBody) {
      var recent = Array.isArray(tr.recent_records) ? tr.recent_records.slice(0, 12) : [];
      if (recent.length > 0) {
        elScorecardRecentBody.innerHTML = '';
        recent.forEach(function (rec) {
          var row = document.createElement('tr');
          var st = String(rec.status || '').toUpperCase();

          var tdDate = document.createElement('td');
          tdDate.className = 'mono asset-cell';
          tdDate.textContent = String(rec.date_utc || '--');
          row.appendChild(tdDate);

          var tdExp = document.createElement('td');
          tdExp.className = 'num';
          tdExp.textContent = typeof rec.exposure_index === 'number' ? formatPctBr(rec.exposure_index, 0) : '--';
          row.appendChild(tdExp);

          var tdCall = document.createElement('td');
          tdCall.textContent = rec.call === 'ALTA' ? 'ALTA (>= ' + threshold + '%)' : 'NEUTRO';
          row.appendChild(tdCall);

          var tdRet = document.createElement('td');
          tdRet.className = 'num';
          if (typeof rec.net_return_pct === 'number' && isFinite(rec.net_return_pct)) {
            var sign = rec.net_return_pct > 0 ? '+' : '';
            tdRet.textContent = sign + formatPctBr(rec.net_return_pct, 2);
            if (rec.net_return_pct > 0) tdRet.classList.add('pos');
            else if (rec.net_return_pct < 0) tdRet.classList.add('neg');
          } else {
            tdRet.textContent = 'N/A';
          }
          row.appendChild(tdRet);

          var tdStatus = document.createElement('td');
          var pill = document.createElement('span');
          if (st === 'ACERTO') pill.className = 'state-pill state-acerto';
          else if (st === 'ERRO') pill.className = 'state-pill state-erro';
          else if (st === 'EM_ABERTO') pill.className = 'state-pill state-aberto';
          else pill.className = 'state-pill state-caixa';
          pill.textContent = st || 'NEUTRO';
          tdStatus.appendChild(pill);
          row.appendChild(tdStatus);

          elScorecardRecentBody.appendChild(row);
        });
        elScorecardRecentWrap.classList.remove('hidden');
      } else {
        elScorecardRecentWrap.classList.add('hidden');
      }
    }

    if (elScorecardSection) elScorecardSection.classList.remove('hidden');
    if (elScorecardUnavailable) elScorecardUnavailable.classList.add('hidden');
  }

  function appendLiveReadingToHistory(data) {
    if (!data || !data.meta || !data.meta.sha256 || !elHistoryBody) return;
    var clampedStretch = Math.max(0, Math.min(100, data.stretch_0_100));
    var rows = elHistoryBody.querySelectorAll('tr');
    for (var i = 0; i < rows.length; i++) {
      var firstCell = rows[i].querySelector('td');
      if (firstCell && firstCell.textContent.trim() === data.date_utc) return;
    }

    var tr = document.createElement('tr');
    var posCount = data.oos_strategies.filter(function (s) { return s.state === 'posicionado'; }).length;
    var totalCount = data.oos_strategies.length;
    var stratSummary = posCount + '/' + totalCount + ' posicionados (' + (totalCount - posCount) + ' em caixa)';

    var tdDate = document.createElement('td');
    tdDate.className = 'mono asset-cell';
    tdDate.textContent = data.date_utc;
    tr.appendChild(tdDate);

    var tdExp = document.createElement('td');
    tdExp.textContent = data.exposure_index + '% Favorável';
    tr.appendChild(tdExp);

    var tdStr = document.createElement('td');
    tdStr.className = 'num';
    tdStr.textContent = clampedStretch + ' / 100';
    tr.appendChild(tdStr);

    var tdStrat = document.createElement('td');
    tdStrat.textContent = stratSummary;
    tr.appendChild(tdStrat);

    var tdHash = document.createElement('td');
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
    var regimeInfo = classifyRegime(data.exposure_index);
    var brDate = formatDateBr(data.date_utc);
    var totalModels = data.oos_strategies.length;
    var posModels = data.oos_strategies.filter(function (s) { return s.state === 'posicionado'; }).length;
    var cashModels = totalModels - posModels;

    currentValidData = data;
    currentHashOnly = data.meta && data.meta.sha256 ? data.meta.sha256 : '';

    if (elDiaryStamp) elDiaryStamp.textContent = brDate;
    if (elOosStamp) elOosStamp.textContent = 'Verificado em: ' + brDate;

    elDate.textContent = data.date_utc;
    if (elAge) elAge.textContent = formatReadingAge(data.date_utc);

    if (elRegime) elRegime.textContent = regimeInfo.label;
    if (elRegimeNote) elRegimeNote.textContent = regimeInfo.note;

    elExposure.textContent = data.exposure_index + '% Favorável';
    elExposureNote.textContent = data.exposure_index === 0
      ? 'Leitura 100% defensiva no consenso agregado'
      : 'Leitura tática agregada do consenso';

    elStretch.textContent = clampedStretch + ' / 100';
    elStretchBar.style.width = clampedStretch + '%';
    elStretchBar.className = 'stretch-bar ' + stretchInfo.cls;
    elStretchNote.textContent = stretchInfo.label;

    if (elModelsPos) elModelsPos.textContent = (100 - data.exposure_index) + '% em caixa';
    if (elModelsCash) elModelsCash.textContent = data.exposure_index + '% em BTC. Modelos em estado posicionado: ' + posModels + ' de ' + totalModels + ', sem confluência isso não é posição.';

    if (elLensNumeroText) {
      elLensNumeroText.textContent =
        'Leitura de ' + data.date_utc + ': esticamento em ' + clampedStretch + '/100 (' + stretchInfo.label + ').';
    }

    elSummary.textContent = data.daily_summary;

    var sha = currentHashOnly || 'não informado';
    var gateStatus = data.meta && data.meta.gatekeeper_status ? data.meta.gatekeeper_status : 'VALIDADO';
    elFeedSha.textContent = sha + ' (' + gateStatus + ')';

    if (elBtnCopyHash) elBtnCopyHash.disabled = !currentHashOnly;
    if (elBtnDownloadCard) elBtnDownloadCard.disabled = false;

    if (sourceMode === 'live') {
      elStatusText.textContent = 'Feed atualizado';
      elBadge.className = 'badge badge-ok';
      elWarning.classList.add('hidden');
      elWarning.textContent = '';
      appendLiveReadingToHistory(data);
    } else {
      elStatusText.textContent = 'Snapshot em cache';
      elBadge.className = 'badge badge-neutral';
      elWarning.textContent = 'Aviso: não foi possível consultar o feed remoto neste momento. Exibindo o snapshot válido mais recente (dentro de 24h) salvo localmente.';
      elWarning.classList.remove('hidden');
    }

    renderScorecard(data);
    renderAssetMatrix(data.oos_strategies);
  }

  function renderNeutralUnavailable(customMessage) {
    currentValidData = null;
    currentHashOnly = '';

    if (elDiaryStamp) elDiaryStamp.textContent = 'indisponível';
    if (elOosStamp) elOosStamp.textContent = 'Verificado em: indisponível';

    elStatusText.textContent = 'Feed indisponível';
    elBadge.className = 'badge badge-neutral';
    elWarning.textContent = customMessage || 'Leitura diária temporariamente indisponível. Nenhum dado defasado acima de 24 horas é exibido.';
    elWarning.classList.remove('hidden');

    elDate.textContent = '--';
    if (elAge) elAge.textContent = '--';
    if (elRegime) elRegime.textContent = '--';
    if (elRegimeNote) elRegimeNote.textContent = 'Indisponível no momento';
    elExposure.textContent = '--';
    elExposureNote.textContent = 'Indisponível no momento';
    elStretch.textContent = '--';
    elStretchBar.style.width = '0%';
    elStretchBar.className = 'stretch-bar';
    elStretchNote.textContent = 'Indisponível no momento';
    if (elModelsPos) elModelsPos.textContent = '--';
    if (elModelsCash) elModelsCash.textContent = 'Indisponível no momento';

    if (elLensNumeroText) {
      elLensNumeroText.textContent = 'Leitura indisponível no momento. Nenhum número defasado acima de 24 horas é exibido.';
    }

    elSummary.textContent = 'O terminal exibirá os dados assim que uma leitura dentro da janela de 24 horas estiver disponível.';
    elFeedSha.textContent = '--';
    if (elBtnCopyHash) elBtnCopyHash.disabled = true;
    if (elBtnDownloadCard) elBtnDownloadCard.disabled = true;

    if (elAssetMatrixBody) {
      elAssetMatrixBody.innerHTML = '<tr><td colspan="4" class="empty-cell">Leitura indisponível no momento.</td></tr>';
    }
    if (elHistoryBody) {
      elHistoryBody.innerHTML = '<tr><td colspan="5" class="empty-cell">Histórico indisponível no momento. Nenhuma leitura defasada acima de 24 horas é exibida.</td></tr>';
    }
    groupStrategies([]);
    renderDetailPanel();
    hideScorecard();
  }

  function setupViewNavigation() {
    var tabs = document.querySelectorAll('.nav-tab');
    var views = {
      leitura: document.getElementById('view-leitura'),
      placar: document.getElementById('view-placar'),
      metodologia: document.getElementById('view-metodologia'),
      acesso: document.getElementById('view-acesso')
    };

    function activateView(viewKey) {
      tabs.forEach(function (t) {
        var active = t.getAttribute('data-view') === viewKey;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      Object.keys(views).forEach(function (key) {
        if (views[key]) views[key].classList.toggle('hidden', key !== viewKey);
      });
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        activateView(tab.getAttribute('data-view'));
      });
    });

    var brandTrigger = document.querySelector('[data-view-trigger="leitura"]');
    if (brandTrigger) {
      brandTrigger.addEventListener('click', function (e) {
        e.preventDefault();
        activateView('leitura');
      });
    }
  }

  function setupPairTabs() {
    var buttons = document.querySelectorAll('.pair-tab');
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedPair = btn.getAttribute('data-pair') === 'BTC' ? 'BTC' : 'USD';
        buttons.forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        renderDetailPanel();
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

      var posCount = currentValidData.oos_strategies.filter(function (s) { return s.state === 'posicionado'; }).length;
      var cards = [
        { label: 'EXPOSICAO TATICA', val: currentValidData.exposure_index + '% Favoravel', x: 72 },
        { label: 'ESTICAMENTO (0 A 100)', val: Math.max(0, Math.min(100, currentValidData.stretch_0_100)) + ' / 100', x: 432 },
        { label: 'MODELOS POSICIONADOS', val: posCount + ' / ' + currentValidData.oos_strategies.length, x: 792 }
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

  function hydratePlanLinksWithUtm() {
    try {
      var pageParams = new URLSearchParams(window.location.search);
      var utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
      var links = document.querySelectorAll('a[href*="tally.so"]');
      links.forEach(function (link) {
        var url = new URL(link.href);
        utmKeys.forEach(function (key) {
          var value = pageParams.get(key);
          if (value && !url.searchParams.get(key)) {
            url.searchParams.set(key, value);
          }
        });
        link.href = url.toString();
      });
    } catch (e) {
      // Sem UTM na URL ou link inválido: mantém os botões como estão
    }
  }

  setupViewNavigation();
  setupPairTabs();
  setupCopyHash();
  setupDownloadCard();
  hydratePlanLinksWithUtm();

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
})();if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}
