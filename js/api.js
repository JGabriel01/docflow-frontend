/**
 * DocFlow PWA — Serviço HTTP Centralizado (fetch + JWT + Interceptação 401 + Feedback Visual)
 */
(function (global) {
  'use strict';

  function getConfig() {
    return global.DOCFLOW_CONFIG;
  }

  function getStorageKeys() {
    return getConfig().STORAGE_KEYS;
  }

  function getToken() {
    try {
      return global.localStorage.getItem(getStorageKeys().TOKEN) || '';
    } catch (e) {
      return '';
    }
  }

  function setSession(token, user, usoPlano) {
    try {
      var keys = getStorageKeys();
      if (token !== undefined && token !== null) {
        global.localStorage.setItem(keys.TOKEN, token);
      }
      if (user !== undefined) {
        global.localStorage.setItem(keys.USER, JSON.stringify(user));
      }
      if (usoPlano !== undefined) {
        global.localStorage.setItem(keys.USO_PLANO, JSON.stringify(usoPlano));
      }
    } catch (e) {
      // Ignora erros de storage bloqueado
    }
  }

  function getStoredUser() {
    try {
      var raw = global.localStorage.getItem(getStorageKeys().USER);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function getStoredUsoPlano() {
    try {
      var raw = global.localStorage.getItem(getStorageKeys().USO_PLANO);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function clearSession() {
    try {
      var keys = getStorageKeys();
      global.localStorage.removeItem(keys.TOKEN);
      global.localStorage.removeItem(keys.USER);
      global.localStorage.removeItem(keys.USO_PLANO);
    } catch (e) {
      // Ignora erros de storage bloqueado
    }
  }

  function buildUrl(endpoint) {
    if (/^https?:\/\//i.test(endpoint)) {
      return endpoint;
    }
    var base = getConfig().API_BASE_URL;
    var path = endpoint.charAt(0) === '/' ? endpoint : '/' + endpoint;
    return base + path;
  }

  function notify(tipo, mensagem) {
    if (!mensagem) return;
    if (typeof global.exibirToastDocFlow === 'function') {
      global.exibirToastDocFlow(tipo, mensagem);
    }
  }

  function handleUnauthorized() {
    clearSession();
    if (typeof global.onDocFlowSessionExpired === 'function') {
      global.onDocFlowSessionExpired();
    } else if (global.location) {
      global.location.href = '/login';
    }
  }

  function extrairMensagemErro(payload, status) {
    if (payload && typeof payload === 'object') {
      if (payload.error) return String(payload.error);
      if (payload.erro) return String(payload.erro);
      if (payload.message) return String(payload.message);
      if (payload.mensagem) return String(payload.mensagem);
      if (payload.erros && typeof payload.erros === 'object') {
        var primeiro = Object.values(payload.erros)[0];
        if (primeiro) return String(primeiro);
      }
    }
    if (status === 401) return 'Sua sessão expirou. Faça login novamente.';
    if (status === 403) return 'Você não tem permissão ou atingiu o limite do seu plano.';
    if (status === 404) return 'O recurso solicitado não foi encontrado.';
    if (status >= 500) return 'Erro interno no servidor da API. Tente novamente em instantes.';
    return 'Não foi possível concluir a requisição.';
  }

  /**
   * Executa requisições HTTP JSON contra a `docflow-api`.
   * @param {string} endpoint
   * @param {Object} [options]
   */
  async function request(endpoint, options) {
    var opts = options || {};
    var method = (opts.method || 'GET').toUpperCase();
    var isPublic = Boolean(opts.isPublic);
    var skipAuthRedirect = Boolean(opts.skipAuthRedirect);
    var silentError = Boolean(opts.silentError);
    var showSuccessToast = Boolean(opts.showSuccessToast);

    var headers = Object.assign(
      {
        Accept: 'application/json'
      },
      opts.headers || {}
    );

    var body = opts.body;
    var isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    if (body !== undefined && body !== null && !isFormData && typeof body === 'object') {
      headers['Content-Type'] = headers['Content-Type'] || 'application/json';
      body = JSON.stringify(body);
    }

    if (!isPublic) {
      var token = getToken();
      if (token) {
        headers.Authorization = 'Bearer ' + token;
      }
    }

    var response;
    try {
      response = await fetch(buildUrl(endpoint), {
        method: method,
        headers: headers,
        body: body,
        mode: 'cors'
      });
    } catch (networkErr) {
      var msgRede =
        'Não foi possível conectar à API (' +
        getConfig().API_BASE_URL +
        '). Verifique sua conexão ou a URL configurada.';
      if (!silentError) {
        notify('danger', msgRede);
      }
      var errRede = new Error(msgRede);
      errRede.status = 0;
      errRede.isNetworkError = true;
      throw errRede;
    }

    var contentType = response.headers.get('content-type') || '';
    var payload = null;
    if (contentType.indexOf('application/json') !== -1) {
      try {
        payload = await response.json();
      } catch (parseErr) {
        payload = null;
      }
    } else {
      var texto = await response.text();
      payload = texto ? { message: texto } : null;
    }

    if (response.status === 401 && !skipAuthRedirect) {
      notify('warning', extrairMensagemErro(payload, 401));
      handleUnauthorized();
      var errAuth = new Error(extrairMensagemErro(payload, 401));
      errAuth.status = 401;
      errAuth.payload = payload;
      throw errAuth;
    }

    if (!response.ok || (payload && payload.sucesso === false)) {
      var msgErro = extrairMensagemErro(payload, response.status);
      if (!silentError) {
        notify('danger', msgErro);
      }
      var apiError = new Error(msgErro);
      apiError.status = response.status;
      apiError.payload = payload;
      apiError.erros = (payload && payload.erros) || null;
      apiError.campo = (payload && payload.campo) || null;
      apiError.codigo = (payload && payload.codigo) || null;
      throw apiError;
    }

    if (showSuccessToast && payload && (payload.message || payload.mensagem)) {
      notify('success', payload.message || payload.mensagem);
    }

    return payload || { sucesso: true };
  }

  /**
   * Realiza download binário autenticado (arquivos decifrados AES-256-GCM da API).
   * @param {string} endpoint
   * @param {string} [fallbackFilename]
   */
  async function download(endpoint, fallbackFilename) {
    var token = getToken();
    var headers = {};
    if (token) {
      headers.Authorization = 'Bearer ' + token;
    }

    var response;
    try {
      response = await fetch(buildUrl(endpoint), {
        method: 'GET',
        headers: headers,
        mode: 'cors'
      });
    } catch (networkErr) {
      var msgRede = 'Falha de conexão ao baixar o arquivo.';
      notify('danger', msgRede);
      throw new Error(msgRede);
    }

    if (response.status === 401) {
      notify('warning', 'Sua sessão expirou. Faça login novamente.');
      handleUnauthorized();
      throw new Error('Sessão expirada.');
    }

    if (!response.ok) {
      var erroPayload = null;
      try {
        erroPayload = await response.json();
      } catch (e) {
        erroPayload = null;
      }
      var msg = extrairMensagemErro(erroPayload, response.status);
      notify('danger', msg);
      throw new Error(msg);
    }

    var disposition = response.headers.get('content-disposition') || '';
    var filename = fallbackFilename || 'documento';
    var matchUtf = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    var matchSimple = disposition.match(/filename="?([^";]+)"?/i);
    if (matchUtf && matchUtf[1]) {
      try {
        filename = decodeURIComponent(matchUtf[1]);
      } catch (e) {
        filename = matchUtf[1];
      }
    } else if (matchSimple && matchSimple[1]) {
      try {
        filename = decodeURIComponent(matchSimple[1]);
      } catch (e) {
        filename = matchSimple[1];
      }
    }

    var blob = await response.blob();
    var blobUrl = global.URL.createObjectURL(blob);
    var link = global.document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    global.document.body.appendChild(link);
    link.click();
    global.document.body.removeChild(link);
    setTimeout(function () {
      global.URL.revokeObjectURL(blobUrl);
    }, 1500);

    notify('success', 'Download iniciado: ' + filename);
    return filename;
  }

  global.docflowApi = {
    buildUrl: buildUrl,
    getToken: getToken,
    setSession: setSession,
    getStoredUser: getStoredUser,
    getStoredUsoPlano: getStoredUsoPlano,
    clearSession: clearSession,
    request: request,
    download: download,
    get: function (endpoint, options) {
      return request(endpoint, Object.assign({}, options, { method: 'GET' }));
    },
    post: function (endpoint, body, options) {
      return request(endpoint, Object.assign({}, options, { method: 'POST', body: body }));
    },
    put: function (endpoint, body, options) {
      return request(endpoint, Object.assign({}, options, { method: 'PUT', body: body }));
    },
    patch: function (endpoint, body, options) {
      return request(endpoint, Object.assign({}, options, { method: 'PATCH', body: body }));
    },
    delete: function (endpoint, body, options) {
      return request(endpoint, Object.assign({}, options, { method: 'DELETE', body: body }));
    },
    upload: function (endpoint, formData, options) {
      return request(
        endpoint,
        Object.assign({}, options, {
          method: 'POST',
          body: formData,
          isPublic: options && options.isPublic !== undefined ? options.isPublic : true,
          skipAuthRedirect: true
        })
      );
    }
  };
})(window);
