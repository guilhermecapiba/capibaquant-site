/* CapibaQuant Auth Client (Supabase GoTrue REST + Netlify /api/session) */
(function (global) {
  'use strict';

  var SESSION_KEY = 'capibaquant_auth_session_v1';
  var FEED_CACHE_KEY = 'capibaquant_last_valid_feed_v2';
  var cachedConfig = null;

  function loadConfig() {
    if (cachedConfig) return Promise.resolve(cachedConfig);
    return fetch('/api/config', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('Falha ao carregar configuração de autenticação.');
        return r.json();
      })
      .then(function (cfg) {
        if (!cfg || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
          throw new Error('Configuração de autenticação incompleta no servidor.');
        }
        cachedConfig = cfg;
        return cfg;
      });
  }

  function readStoredSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function saveSession(data) {
    var nowSec = Math.floor(Date.now() / 1000);
    var session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || (nowSec + (data.expires_in || 3600)),
      user_email: (data.user && data.user.email) || data.user_email || ''
    };
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (e) {}
    return session;
  }

  function clearAllClientState() {
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(FEED_CACHE_KEY);
    } catch (e) {}
  }

  function refreshSession(refreshToken) {
    return loadConfig().then(function (cfg) {
      return fetch(cfg.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.supabaseAnonKey
        },
        body: JSON.stringify({ refresh_token: refreshToken })
      }).then(function (r) {
        if (!r.ok) {
          clearAllClientState();
          throw new Error('Sessão expirada.');
        }
        return r.json();
      }).then(saveSession);
    });
  }

  function getValidSession() {
    var s = readStoredSession();
    if (!s || !s.access_token) return Promise.resolve(null);
    var nowSec = Math.floor(Date.now() / 1000);
    if (s.expires_at && s.expires_at > nowSec + 60) {
      return Promise.resolve(s);
    }
    if (!s.refresh_token) {
      clearAllClientState();
      return Promise.resolve(null);
    }
    return refreshSession(s.refresh_token).catch(function () { return null; });
  }

  function verifyServerStatus(session) {
    return fetch('/api/session', {
      method: 'GET',
      cache: 'no-store',
      headers: { 'Authorization': 'Bearer ' + session.access_token }
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        return { httpStatus: r.status, body: body };
      });
    });
  }

  function signIn(email, password) {
    return loadConfig().then(function (cfg) {
      return fetch(cfg.supabaseUrl + '/auth/v1/token?grant_type=password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.supabaseAnonKey
        },
        body: JSON.stringify({ email: email, password: password })
      });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok || !data.access_token) {
          throw new Error('E-mail ou senha inválidos.');
        }
        return saveSession(data);
      });
    }).then(function (session) {
      return verifyServerStatus(session).then(function (res) {
        if (res.httpStatus === 403) {
          clearAllClientState();
          throw new Error('Sua conta está suspensa no momento. Acesso bloqueado.');
        }
        if (res.httpStatus !== 200 || !res.body.ok) {
          clearAllClientState();
          throw new Error('Não foi possível validar o status da sua conta.');
        }
        return session;
      });
    });
  }

  function requestPasswordReset(email) {
    return loadConfig().then(function (cfg) {
      var redirectTo = window.location.origin + '/login/';
      return fetch(cfg.supabaseUrl + '/auth/v1/recover?redirect_to=' + encodeURIComponent(redirectTo), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.supabaseAnonKey
        },
        body: JSON.stringify({ email: email })
      });
    }).then(function (r) {
      if (!r.ok) {
        throw new Error('Não foi possível enviar o e-mail de recuperação. Tente novamente em instantes.');
      }
      return true;
    });
  }

  function updatePasswordWithRecoveryToken(accessToken, newPassword) {
    return loadConfig().then(function (cfg) {
      return fetch(cfg.supabaseUrl + '/auth/v1/user', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.supabaseAnonKey,
          'Authorization': 'Bearer ' + accessToken
        },
        body: JSON.stringify({ password: newPassword })
      });
    }).then(function (r) {
      if (!r.ok) {
        throw new Error('Link de recuperação inválido ou expirado.');
      }
      return true;
    });
  }

  function signOut() {
    var s = readStoredSession();
    clearAllClientState();
    if (!s || !s.access_token) {
      window.location.replace('/apresentacao/');
      return Promise.resolve();
    }
    return loadConfig().then(function (cfg) {
      return fetch(cfg.supabaseUrl + '/auth/v1/logout', {
        method: 'POST',
        headers: {
          'apikey': cfg.supabaseAnonKey,
          'Authorization': 'Bearer ' + s.access_token
        }
      });
    }).catch(function () {}).then(function () {
      window.location.replace('/apresentacao/');
    });
  }

  function checkExistingActiveSession() {
    return getValidSession().then(function (s) {
      if (!s) return false;
      return verifyServerStatus(s).then(function (res) {
        return res.httpStatus === 200 && res.body && res.body.ok === true;
      }).catch(function () { return false; });
    });
  }

  function requireActiveSession() {
    return getValidSession().then(function (session) {
      if (!session) {
        clearAllClientState();
        window.location.replace('/apresentacao/');
        return Promise.reject(new Error('sem_sessao'));
      }
      return verifyServerStatus(session).then(function (res) {
        if (res.httpStatus === 403) {
          clearAllClientState();
          window.location.replace('/login/?motivo=suspenso');
          return Promise.reject(new Error('conta_suspensa'));
        }
        if (res.httpStatus !== 200 || !res.body.ok) {
          clearAllClientState();
          window.location.replace('/apresentacao/');
          return Promise.reject(new Error('sessao_invalida'));
        }
        var emailEl = document.getElementById('auth-user-email');
        if (emailEl) emailEl.textContent = res.body.email || session.user_email || '';
        var btnOut = document.getElementById('btn-logout');
        if (btnOut && !btnOut.dataset.bound) {
          btnOut.dataset.bound = '1';
          btnOut.addEventListener('click', function () { signOut(); });
        }
        document.body.classList.remove('auth-pending');
        document.body.style.visibility = 'visible';
        return { session: session, profile: res.body };
      });
    });
  }

  global.CapibaAuth = {
    signIn: signIn,
    signOut: signOut,
    requestPasswordReset: requestPasswordReset,
    updatePasswordWithRecoveryToken: updatePasswordWithRecoveryToken,
    checkExistingActiveSession: checkExistingActiveSession,
    requireActiveSession: requireActiveSession,
    clearAllClientState: clearAllClientState
  };
})(window);
