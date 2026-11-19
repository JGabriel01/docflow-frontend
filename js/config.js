/**
 * DocFlow PWA — Configuração Centralizada da Aplicação e Integração com a API
 */
(function (global) {
  'use strict';

  // Substitua pela URL real do seu backend `docflow-api` hospedado na Vercel
  // (também suporta injeção via window.__ENV__.VITE_API_URL ou localStorage "docflow_api_url").
  var DEFAULT_PROD_API_URL = 'https://docflow-h3gu94vem-op-1be6.vercel.app/';
  var LOCAL_DEV_API_URL = 'http://localhost:3000';

  function resolverApiBaseUrl() {
    var envUrl =
      (global.__ENV__ && global.__ENV__.VITE_API_URL) ||
      (typeof global.VITE_API_URL === 'string' ? global.VITE_API_URL : '') ||
      '';

    var customStorageUrl = '';
    try {
      customStorageUrl = global.localStorage
        ? global.localStorage.getItem('docflow_api_url') || ''
        : '';
    } catch (e) {
      customStorageUrl = '';
    }

    var urlEscolhida = String(customStorageUrl || envUrl || DEFAULT_PROD_API_URL).trim();

    // Em desenvolvimento local, caso a URL de produção ainda esteja como placeholder, usa localhost:3000
    var hostname = global.location ? global.location.hostname : '';
    var isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
    if (isLocalhost && urlEscolhida.indexOf('SUA-API.vercel.app') !== -1) {
      urlEscolhida = LOCAL_DEV_API_URL;
    }

    return urlEscolhida.replace(/\/+$/, '');
  }

  global.DOCFLOW_CONFIG = {
    APP_NAME: 'DocFlow',
    APP_VERSION: '2.0.1',
    DEFAULT_PROD_API_URL: DEFAULT_PROD_API_URL,
    LOCAL_DEV_API_URL: LOCAL_DEV_API_URL,
    get API_BASE_URL() {
      return resolverApiBaseUrl();
    },
    STORAGE_KEYS: {
      TOKEN: 'docflow_token',
      USER: 'docflow_user',
      USO_PLANO: 'docflow_uso_plano',
      THEME: 'docflow_theme',
      TUTORIAL: 'docflow_tutorial_concluido',
      API_URL: 'docflow_api_url'
    },
    DOCUMENTOS_SUGERIDOS_PADRAO: [
      'RG / CNH (Frente e Verso)',
      'Comprovante de Residência',
      'Holerite / Comprovante de Renda',
      'Contrato Social ou Certidão'
    ],
    LIMITE_ARQUIVO_BYTES: 5 * 1024 * 1024
  };
})(window);
