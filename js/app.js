/**
 * DocFlow PWA — Aplicação SPA Desacoplada (Roteamento, Autenticação JWT & CRUD)
 */
(function (global) {
  'use strict';

  var PUBLIC_ROUTES = ['/', '/login', '/empresas/cadastro', '/cadastro', '/esqueci-senha', '/planos'];

  var state = {
    user: null,
    usoPlano: null,
    sessionChecked: false,
    currentPath: '/',
    lastRejectionNotice: null,
    flash: null
  };

  function setFlashMessage(tipo, texto) {
    state.flash = texto ? { tipo: tipo || 'success', texto: texto } : null;
  }

  function consumeFlashAlertHtml() {
    if (!state.flash) return '';
    var f = state.flash;
    state.flash = null;
    var map = {
      success: { cls: 'df-alert-success', icon: 'bi-check-circle-fill' },
      danger: { cls: 'df-alert-danger', icon: 'bi-exclamation-octagon-fill' },
      warning: { cls: 'df-alert-warning', icon: 'bi-exclamation-triangle-fill' }
    };
    var cfg = map[f.tipo] || map.success;
    return (
      '<div class="df-alert ' +
      cfg.cls +
      '" role="alert">' +
      '  <div class="df-alert-content">' +
      '    <i class="bi ' +
      cfg.icon +
      ' df-alert-icon"></i>' +
      '    <span class="df-alert-text">' +
      esc(f.texto) +
      '</span>' +
      '  </div>' +
      '  <button type="button" class="df-alert-close" onclick="var a=this.closest(\'.df-alert\'); a.classList.add(\'is-closing\'); setTimeout(function(){ a.remove(); }, 180);" aria-label="Fechar alerta">' +
      '    <img src="/assets/icons/close-light.svg" alt="" width="12" height="12" class="df-icon-light" />' +
      '    <img src="/assets/icons/close-dark.svg" alt="" width="12" height="12" class="df-icon-dark" />' +
      '  </button>' +
      '</div>'
    );
  }

  /* ========================================================================
     UTILITÁRIOS DE ESTADO, FORMATAÇÃO E NAVEGAÇÃO SPA
     ======================================================================== */

  function esc(valor) {
    return global.escaparHtmlDocFlow(valor);
  }

  function formatarDataBR(data) {
    if (!data) return '—';
    var dt = new Date(data);
    if (Number.isNaN(dt.getTime())) return '—';
    return (
      dt.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' às ' +
      dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    );
  }

  function formatarInputDatetimeLocal(data) {
    var dt = data ? new Date(data) : new Date();
    if (Number.isNaN(dt.getTime())) dt = new Date();
    var pad = function (n) {
      return String(n).padStart(2, '0');
    };
    return (
      dt.getFullYear() +
      '-' +
      pad(dt.getMonth() + 1) +
      '-' +
      pad(dt.getDate()) +
      'T' +
      pad(dt.getHours()) +
      ':' +
      pad(dt.getMinutes())
    );
  }

  function isAuthenticated() {
    return Boolean(global.docflowApi.getToken());
  }

  function getEmpresaAtual() {
    if (state.user) return state.user;
    return global.docflowApi.getStoredUser();
  }

  function getUsoPlanoAtual() {
    if (state.usoPlano) return state.usoPlano;
    return global.docflowApi.getStoredUsoPlano();
  }

  function syncStateFromAuthPayload(payload) {
    if (!payload) return;
    var empresa = payload.empresa || payload.user || null;
    if (empresa) {
      state.user = empresa;
    }
    if (payload.usoPlano !== undefined) {
      state.usoPlano = payload.usoPlano;
    }
    global.docflowApi.setSession(
      payload.token !== undefined ? payload.token : null,
      empresa || undefined,
      payload.usoPlano !== undefined ? payload.usoPlano : undefined
    );
  }

  function isPublicRoute(pathname) {
    if (PUBLIC_ROUTES.indexOf(pathname) !== -1) return true;
    if (/^\/redefinir-senha\/[^/]+$/.test(pathname)) return true;
    if (/^\/upload\/[^/]+$/.test(pathname)) return true;
    return false;
  }

  function isMinimalUploadRoute(pathname) {
    return /^\/upload\/[^/]+$/.test(pathname);
  }

  function navigateTo(url, replace) {
    if (!url) return;
    if (/^https?:\/\//i.test(url)) {
      global.location.href = url;
      return;
    }
    var target = url.charAt(0) === '/' ? url : '/' + url;
    var currentFull = global.location.pathname + global.location.search + global.location.hash;
    if (currentFull !== target) {
      if (replace) {
        global.history.replaceState({}, '', target);
      } else {
        global.history.pushState({}, '', target);
      }
    }
    renderCurrentRoute();
  }

  function fazerLogout() {
    global.docflowApi.clearSession();
    state.user = null;
    state.usoPlano = null;
    state.lastRejectionNotice = null;
    global.exibirToastDocFlow('info', 'Você saiu da sua conta.');
    navigateTo('/login', true);
  }

  global.onDocFlowSessionExpired = function () {
    state.user = null;
    state.usoPlano = null;
    navigateTo('/login', true);
  };

  function getAppRoot() {
    return document.getElementById('df-app-root');
  }

  function renderLoadingHtml(texto) {
    return (
      '<main class="df-painel-main">' +
      '  <div class="df-container">' +
      '    <div class="df-loading-state">' +
      '      <div class="df-spinner" role="status" aria-hidden="true"></div>' +
      '      <span>' +
      esc(texto || 'Carregando informações...') +
      '</span>' +
      '    </div>' +
      '  </div>' +
      '</main>'
    );
  }

  function aplicarErrosFormulario(form, erros) {
    if (!form) return;
    form.querySelectorAll('.is-invalid').forEach(function (el) {
      el.classList.remove('is-invalid');
    });
    form.querySelectorAll('.df-field-error[data-dynamic-error="1"]').forEach(function (el) {
      el.remove();
    });
    if (!erros || typeof erros !== 'object') return;

    Object.keys(erros).forEach(function (campo) {
      var input = form.querySelector('[name="' + campo + '"]');
      if (!input) return;
      input.classList.add('is-invalid');
      var errDiv = document.createElement('div');
      errDiv.className = 'df-field-error';
      errDiv.dataset.dynamicError = '1';
      errDiv.textContent = erros[campo];
      var parent = input.closest('.df-input-password-wrap') || input;
      parent.insertAdjacentElement('afterend', errDiv);
    });
  }

  function afterViewRender(title) {
    document.title = title ? title + ' — DocFlow' : 'DocFlow — Organizador de Documentos';
    var scrolledToHash = false;
    if (global.location.hash) {
      try {
        var target = document.querySelector(global.location.hash);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth' });
          scrolledToHash = true;
        }
      } catch (e) {
        scrolledToHash = false;
      }
    }
    if (!scrolledToHash) {
      global.scrollTo({ top: 0, behavior: 'instant' });
    }
    if (typeof global.iniciarEfeitosLiquidGlass === 'function') {
      global.iniciarEfeitosLiquidGlass();
    }
  }

  /* ========================================================================
     NAVBAR & NAVEGAÇÃO MULTI-ENTIDADE (PROCESSOS, CLIENTES, DOCUMENTOS, LEMBRETES, PLANOS)
     ======================================================================== */

  function renderNavbar() {
    var navRoot = document.getElementById('df-navbar-root');
    if (!navRoot) return;

    var pathname = global.location.pathname || '/';
    if (isMinimalUploadRoute(pathname)) {
      navRoot.innerHTML =
        '<header class="df-header">' +
        '  <div class="df-container df-header-inner">' +
        '    <a href="/" class="df-brand" data-spa-link>' +
        '      <div class="df-brand-mark"><img src="/assets/icons/folder.svg" alt="" width="22" height="22" /></div>' +
        '      <div class="df-brand-text"><span class="df-brand-title">DOC FLOW</span><span class="df-brand-subtitle">Organizador de documentos</span></div>' +
        '    </a>' +
        '    <div class="df-upload-header-right">' +
        '      <div class="df-upload-secure-badge">' +
        '        <img src="/assets/icons/lock-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
        '        <img src="/assets/icons/lock-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
        '        <span>Envio seguro</span>' +
        '      </div>' +
        '      <div class="df-actions-divider" aria-hidden="true"></div>' +
        '      <button type="button" onclick="alternarTemaDocFlow()" class="df-theme-btn" title="Alternar tema Claro / Escuro" aria-label="Alternar tema">' +
        '        <img src="/assets/icons/moon.svg" alt="" width="20" height="20" class="df-icon-light" />' +
        '        <img src="/assets/icons/sun.svg" alt="" width="20" height="20" class="df-icon-dark" />' +
        '      </button>' +
        '    </div>' +
        '  </div>' +
        '</header>';
      return;
    }

    var empresaAtual = isAuthenticated() ? getEmpresaAtual() : null;
    var centerNavHtml = '';

    if (empresaAtual) {
      var processosAtivo = pathname.indexOf('/processos') === 0 ? ' is-active' : '';
      var clientesAtivo = pathname.indexOf('/clientes') === 0 ? ' is-active' : '';
      var planosAtivo = pathname.indexOf('/planos') === 0 ? ' is-active' : '';
      var badgePlano =
        empresaAtual.plano === 'PRO'
          ? '<span class="df-nav-plan-badge is-pro">PRO</span>'
          : '<span class="df-nav-plan-badge is-free">UPGRADE</span>';

      centerNavHtml =
        '<nav class="df-nav" aria-label="Navegação principal">' +
        '  <a href="/processos" class="df-nav-link' +
        processosAtivo +
        '" data-spa-link>' +
        '    <img src="/assets/icons/doc-nav-light.svg" alt="" width="19" height="19" class="df-icon-light" />' +
        '    <img src="/assets/icons/doc-nav-dark.svg" alt="" width="19" height="19" class="df-icon-dark" />' +
        '    <span>Processos</span>' +
        '  </a>' +
        '  <a href="/clientes" class="df-nav-link' +
        clientesAtivo +
        '" data-spa-link>' +
        '    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>' +
        '      <circle cx="9" cy="7" r="4"></circle>' +
        '      <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>' +
        '      <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>' +
        '    </svg>' +
        '    <span>Clientes</span>' +
        '  </a>' +
        '  <a href="/planos" class="df-nav-link' +
        planosAtivo +
        '" data-spa-link>' +
        '    <i class="bi bi-stars" style="font-size: 16px;"></i>' +
        '    <span>Planos</span>' +
        badgePlano +
        '  </a>' +
        '</nav>';
    }

    var rightActionsHtml = '';
    if (!empresaAtual) {
      rightActionsHtml =
        '<div class="df-guest-nav-links">' +
        '  <a href="/#como-funciona" class="df-guest-nav-link" data-spa-link>Como funciona</a>' +
        '  <a href="/#seguranca" class="df-guest-nav-link" data-spa-link>Segurança</a>' +
        '  <a href="/planos" class="df-guest-nav-link" data-spa-link>Planos</a>' +
        '</div>' +
        '<button type="button" onclick="alternarTemaDocFlow()" class="df-theme-btn" title="Alternar tema Claro / Escuro" aria-label="Alternar tema">' +
        '  <img src="/assets/icons/moon.svg" alt="" width="20" height="20" class="df-icon-light" />' +
        '  <img src="/assets/icons/sun.svg" alt="" width="20" height="20" class="df-icon-dark" />' +
        '</button>' +
        '<div class="df-guest-actions">' +
        '  <a href="/login" class="df-btn-login-link" data-spa-link>Entrar</a>' +
        '  <a href="/empresas/cadastro" class="df-btn-primary-nav" data-spa-link>Cadastrar empresa</a>' +
        '</div>';
    } else {
      rightActionsHtml =
        '<button type="button" onclick="iniciarTutorialInterativo(true)" class="df-help-btn" title="Ajuda">' +
        '  <img src="/assets/icons/help-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
        '  <img src="/assets/icons/help-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
        '  <span class="df-help-label">Ajuda</span>' +
        '</button>' +
        '<div class="df-actions-divider" aria-hidden="true"></div>' +
        '<button type="button" onclick="alternarTemaDocFlow()" class="df-theme-btn" title="Alternar tema Claro / Escuro" aria-label="Alternar tema">' +
        '  <img src="/assets/icons/moon.svg" alt="" width="20" height="20" class="df-icon-light" />' +
        '  <img src="/assets/icons/sun.svg" alt="" width="20" height="20" class="df-icon-dark" />' +
        '</button>' +
        '<div class="dropdown df-org-dropdown">' +
        '  <button class="df-org-trigger" type="button" data-bs-toggle="dropdown" data-bs-display="static" aria-expanded="false">' +
        '    <img src="/assets/icons/building-light.svg" alt="" width="19" height="19" class="df-icon-light" />' +
        '    <img src="/assets/icons/building-dark.svg" alt="" width="19" height="19" class="df-icon-dark" />' +
        '    <span class="df-org-trigger-name">' +
        esc(empresaAtual.razaoSocial || 'Minha Empresa') +
        '</span>' +
        '    <img src="/assets/icons/chevron-light.svg" alt="" width="15" height="15" class="df-icon-light" />' +
        '    <img src="/assets/icons/chevron-dark.svg" alt="" width="15" height="15" class="df-icon-dark" />' +
        '  </button>' +
        '  <ul class="dropdown-menu dropdown-menu-end df-org-menu-figma mt-2">' +
        '    <li class="df-org-menu-head">' +
        '      <p class="df-org-menu-title">' +
        esc(empresaAtual.razaoSocial || 'Minha Empresa') +
        '</p>' +
        '      <p class="df-org-menu-sub">' +
        (empresaAtual.plano === 'PRO' ? 'Plano Pro Completo' : 'Plano Gratuito (limitado)') +
        '</p>' +
        '    </li>' +
        '    <li><div class="df-org-menu-divider"></div></li>' +
        '    <li class="df-org-menu-list">' +
        '      <a class="df-org-menu-item" href="/clientes" data-spa-link>' +
        '        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>' +
        '          <circle cx="9" cy="7" r="4"></circle>' +
        '          <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>' +
        '          <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>' +
        '        </svg>' +
        '        <span>Clientes</span>' +
        '      </a>' +
        '      <a class="df-org-menu-item" href="/empresa/dados" data-spa-link>' +
        '        <img src="/assets/icons/building-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
        '        <img src="/assets/icons/building-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
        '        <span>Dados da empresa</span>' +
        '      </a>' +
        '      <a class="df-org-menu-item" href="/planos" data-spa-link>' +
        '        <i class="bi bi-stars" style="font-size: 16px; width: 18px; text-align: center;"></i>' +
        '        <span>' +
        (empresaAtual.plano === 'PRO' ? 'Gerenciar Plano Pro' : 'Assinar Plano Pro (R$ 59,90)') +
        '</span>' +
        '      </a>' +
        '    </li>' +
        '    <li><div class="df-org-menu-divider"></div></li>' +
        '    <li class="df-org-menu-appearance">' +
        '      <p class="df-org-menu-appearance-label">Aparência</p>' +
        '      <div class="df-theme-segmented" role="group" aria-label="Selecionar tema">' +
        '        <button type="button" class="df-theme-seg-btn" data-seg="light" onclick="definirTemaDocFlow(\'light\'); event.stopPropagation();">' +
        '          <img src="/assets/icons/sun.svg" alt="" width="16" height="16" class="df-icon-dark" />' +
        '          <i class="bi bi-sun df-icon-light" style="font-size: 14px;"></i>' +
        '          <span>Claro</span>' +
        '        </button>' +
        '        <button type="button" class="df-theme-seg-btn" data-seg="dark" onclick="definirTemaDocFlow(\'dark\'); event.stopPropagation();">' +
        '          <img src="/assets/icons/moon.svg" alt="" width="16" height="16" class="df-icon-light" />' +
        '          <i class="bi bi-moon df-icon-dark" style="font-size: 14px;"></i>' +
        '          <span>Escuro</span>' +
        '        </button>' +
        '      </div>' +
        '    </li>' +
        '    <li><div class="df-org-menu-divider"></div></li>' +
        '    <li class="df-org-menu-list">' +
        '      <button type="button" class="df-org-menu-item" onclick="iniciarTutorialInterativo(true)">' +
        '        <img src="/assets/icons/help-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
        '        <img src="/assets/icons/help-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
        '        <span>Central de ajuda</span>' +
        '      </button>' +
        '      <button type="button" id="df-btn-logout" class="df-org-menu-item is-danger">' +
        '        <i class="bi bi-box-arrow-right" style="font-size: 16px; width: 18px; text-align: center;"></i>' +
        '        <span>Sair da conta</span>' +
        '      </button>' +
        '    </li>' +
        '  </ul>' +
        '</div>';
    }

    navRoot.innerHTML =
      '<header class="df-header">' +
      '  <div class="df-container df-header-inner">' +
      '    <a href="' +
      (empresaAtual ? '/processos' : '/') +
      '" class="df-brand" data-spa-link>' +
      '      <div class="df-brand-mark"><img src="/assets/icons/folder.svg" alt="" width="22" height="22" /></div>' +
      '      <div class="df-brand-text"><span class="df-brand-title">DOC FLOW</span><span class="df-brand-subtitle">Organizador de documentos</span></div>' +
      '    </a>' +
      centerNavHtml +
      '    <div class="df-header-actions">' +
      rightActionsHtml +
      '    </div>' +
      '  </div>' +
      '</header>';

    var btnLogout = document.getElementById('df-btn-logout');
    if (btnLogout) btnLogout.addEventListener('click', fazerLogout);
  }

  /* ========================================================================
     1. HOME (LANDING PAGE v2.0.8 — ANIMADA & INTERATIVA)
     ======================================================================== */

  function renderHomeView() {
    var empresaAtual = isAuthenticated() ? getEmpresaAtual() : null;
    var root = getAppRoot();

    if (global.__dfLpTimer) {
      clearInterval(global.__dfLpTimer);
      global.__dfLpTimer = null;
    }

    var heroCtas = !empresaAtual
      ? '<a href="/empresas/cadastro" class="df-hero-btn-primary df-lp-btn-glow" data-spa-link>' +
        '  <span>Cadastrar empresa</span>' +
        '  <img src="/assets/icons/arrow-white.svg" alt="" width="18" height="18" />' +
        '</a>' +
        '<a href="#como-funciona" class="df-hero-btn-secondary df-lp-btn-secondary">Como funciona</a>'
      : '<a href="/processos" class="df-hero-btn-primary df-lp-btn-glow" data-spa-link>' +
        '  <span>Acessar Painel</span>' +
        '  <img src="/assets/icons/arrow-white.svg" alt="" width="18" height="18" />' +
        '</a>' +
        '<a href="/processos/novo" class="df-hero-btn-secondary df-lp-btn-secondary" data-spa-link>Novo processo</a>';

    var docsDemo = [
      { nome: 'RG / CNH (Frente e Verso)', arquivo: 'cnh_gabriel_almeida.pdf' },
      { nome: 'Comprovante de Residência', arquivo: 'conta_energia_nov.pdf' },
      { nome: 'Holerite / Comprovante de Renda', arquivo: 'holerite_gabriel.pdf' }
    ];

    var previewItemsHtml = docsDemo
      .map(function (doc, idx) {
        return (
          '<div class="df-preview-item" data-lp-doc="' +
          idx +
          '" role="button" tabindex="0" aria-label="Alternar demonstração de ' +
          esc(doc.nome) +
          '">' +
          '  <div class="df-preview-item-left">' +
          '    <span class="df-lp-item-icon" data-lp-icon="' +
          idx +
          '">' +
          '      <img src="/assets/icons/doc-sm-light.svg" alt="" width="17" height="17" class="df-icon-light" />' +
          '      <img src="/assets/icons/doc-sm-dark.svg" alt="" width="17" height="17" class="df-icon-dark" />' +
          '    </span>' +
          '    <div>' +
          '      <span class="df-preview-item-name">' +
          esc(doc.nome) +
          '</span>' +
          '      <span class="df-lp-preview-file-tag" data-lp-file="' +
          idx +
          '">Aguardando envio</span>' +
          '    </div>' +
          '  </div>' +
          '  <span class="df-preview-item-status" data-lp-status="' +
          idx +
          '">Pendente</span>' +
          '</div>'
        );
      })
      .join('');

    root.innerHTML =
      '<main class="df-home-main">' +
      '  <div class="df-container">' +
      '    <section class="df-hero-grid">' +
      '      <div class="df-lp-hero-content">' +
      '        <div class="df-hero-pill df-lp-pill">' +
      '          <span class="df-lp-live-dot" aria-hidden="true"></span>' +
      '          <img src="/assets/icons/lock-pill-light.svg" alt="" width="15" height="15" class="df-icon-light" />' +
      '          <img src="/assets/icons/lock-pill-dark.svg" alt="" width="15" height="15" class="df-icon-dark" />' +
      '          <span>Coleta segura de documentos</span>' +
      '        </div>' +
      '        <h1 class="df-hero-title">Documentos em ordem.<br /><span class="df-lp-gradient-text">Processos em dia.</span></h1>' +
      '        <p class="df-hero-subtitle">Solicite, receba e acompanhe os documentos dos seus clientes em um único lugar. Sem perder tempo entre mensagens.</p>' +
      '        <div class="df-hero-ctas">' +
      heroCtas +
      '</div>' +
      '        <div class="df-hero-note">' +
      '          <img src="/assets/icons/check-green-light.svg" alt="" width="16" height="16" class="df-icon-light" />' +
      '          <img src="/assets/icons/check-green-dark.svg" alt="" width="16" height="16" class="df-icon-dark" />' +
      '          <span>O cliente envia os arquivos sem criar uma conta.</span>' +
      '        </div>' +
      '        <div class="df-lp-trust-strip" aria-label="Diferenciais DocFlow">' +
      '          <span class="df-lp-trust-item"><i class="bi bi-person-check"></i><span>Sem login para o cliente</span></span>' +
      '          <span class="df-lp-trust-item"><i class="bi bi-shield-lock"></i><span>Criptografia AES-256-GCM</span></span>' +
      '          <span class="df-lp-trust-item"><i class="bi bi-activity"></i><span>Acompanhamento em tempo real</span></span>' +
      '        </div>' +
      '      </div>' +
      '      <div class="df-lp-stage">' +
      '        <div class="df-lp-stage-glow" aria-hidden="true"></div>' +
      '        <div class="df-lp-float-badge is-top" aria-hidden="true">' +
      '          <i class="bi bi-shield-lock-fill"></i>' +
      '          <span>AES-256-GCM Ativo</span>' +
      '        </div>' +
      '        <div class="df-preview-card df-lp-preview-card">' +
      '          <div class="df-preview-topbar"><span class="df-preview-brand">DOC FLOW</span><span class="df-preview-tag">Visão ao vivo</span></div>' +
      '          <div class="df-preview-body">' +
      '            <div class="df-preview-head">' +
      '              <div><p class="df-preview-title">Processo Inicial</p><p class="df-preview-meta">Gabriel Almeida  ·  Processo #3</p></div>' +
      '              <span id="df-lp-status-pill" class="df-preview-pill">Em andamento</span>' +
      '            </div>' +
      '            <div class="df-preview-divider"></div>' +
      '            <p class="df-preview-section-label">CHECKLIST DE DOCUMENTOS</p>' +
      '            <div class="df-preview-list">' +
      previewItemsHtml +
      '</div>' +
      '            <div class="df-preview-progress">' +
      '              <span id="df-lp-progress-label" class="df-preview-progress-label">0 de 3 recebidos</span>' +
      '              <div class="df-preview-progress-track"><div id="df-lp-progress-fill" class="df-preview-progress-fill" style="width: 0%;"></div></div>' +
      '              <span id="df-lp-progress-pct" class="df-lp-progress-pct">0%</span>' +
      '            </div>' +
      '            <p class="df-lp-preview-hint"><span>Simulação interativa · Clique em um item para testar</span></p>' +
      '          </div>' +
      '        </div>' +
      '        <div id="df-lp-live-toast" class="df-lp-float-badge is-bottom" aria-live="polite">' +
      '          <i class="bi bi-cloud-check-fill" aria-hidden="true"></i>' +
      '          <span id="df-lp-live-toast-text">Aguardando envio do cliente...</span>' +
      '        </div>' +
      '      </div>' +
      '    </section>' +
      '    <section id="como-funciona" class="df-how-section df-lp-observe">' +
      '      <span class="df-lp-section-eyebrow">Fluxo inteligente</span>' +
      '      <h2 class="df-how-title">Do pedido ao recebimento, sem complicar.</h2>' +
      '      <p class="df-how-subtitle">Um fluxo simples para sua empresa e para seus clientes.</p>' +
      '      <div class="df-how-grid">' +
      '        <article class="df-how-card df-lp-step-card">' +
      '          <div><div class="df-how-card-top"><span class="df-how-num">01</span><span class="df-lp-step-icon-box"><img src="/assets/icons/doc-lg-light.svg" alt="" width="22" height="22" class="df-icon-light" /><img src="/assets/icons/doc-lg-dark.svg" alt="" width="22" height="22" class="df-icon-dark" /></span></div><h3 class="df-how-card-title">Monte seu checklist</h3><p class="df-how-card-desc">Escolha os documentos e identifique o cliente em um novo processo.</p></div>' +
      '          <span class="df-lp-step-tag"><i class="bi bi-lightning-charge"></i><span>30 seg para configurar</span></span>' +
      '        </article>' +
      '        <article class="df-how-card df-lp-step-card">' +
      '          <div><div class="df-how-card-top"><span class="df-how-num">02</span><span class="df-lp-step-icon-box"><img src="/assets/icons/link-lg-light.svg" alt="" width="22" height="22" class="df-icon-light" /><img src="/assets/icons/link-lg-dark.svg" alt="" width="22" height="22" class="df-icon-dark" /></span></div><h3 class="df-how-card-title">Compartilhe o link</h3><p class="df-how-card-desc">Envie por WhatsApp ou e-mail. Tudo parte de uma única solicitação.</p></div>' +
      '          <span class="df-lp-step-tag"><i class="bi bi-unlock"></i><span>Link único sem senha</span></span>' +
      '        </article>' +
      '        <article class="df-how-card df-lp-step-card">' +
      '          <div><div class="df-how-card-top"><span class="df-how-num">03</span><span class="df-lp-step-icon-box"><img src="/assets/icons/check-green-light.svg" alt="" width="22" height="22" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="22" height="22" class="df-icon-dark" /></span></div><h3 class="df-how-card-title">Acompanhe a coleta</h3><p class="df-how-card-desc">Saiba o que chegou e o que falta. Baixe os arquivos quando precisar.</p></div>' +
      '          <span class="df-lp-step-tag"><i class="bi bi-check2-all"></i><span>Progresso em tempo real</span></span>' +
      '        </article>' +
      '      </div>' +
      '    </section>' +
      '    <section id="planos" class="df-how-section df-home-planos df-lp-observe">' +
      '      <span class="df-lp-section-eyebrow">Planos transparentes</span>' +
      '      <h2 class="df-how-title">Comece grátis ou libere todo o potencial com o Pro.</h2>' +
      '      <p class="df-how-subtitle">Planos simples e transparentes, sem taxa de adesão.</p>' +
      '      <div class="df-planos-grid df-home-planos-grid">' +
      '        <article class="df-plan-card">' +
      '          <div class="df-plan-card-top"><span class="df-plan-pill is-free">GRATUITO</span></div>' +
      '          <h3 class="df-plan-name">Para testar</h3>' +
      '          <div class="df-plan-price-row"><span class="df-plan-price">R$ 0</span><span class="df-plan-period">/mês</span></div>' +
      '          <p class="df-plan-summary">Ideal para conhecer a experiência com volume limitado.</p>' +
      '          <ul class="df-plan-features">' +
      '            <li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Até 3 processos no total</span></li>' +
      '            <li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Máximo de 3 documentos sugeridos por processo</span></li>' +
      '            <li class="is-blocked"><i class="bi bi-lock-fill"></i><span>Documentos personalizados e download em lote</span></li>' +
      '          </ul>' +
      '          <div class="df-plan-card-cta">' +
      '            <a href="' +
      (empresaAtual ? '/planos' : '/empresas/cadastro') +
      '" class="df-btn-plan-secondary" data-spa-link>' +
      (empresaAtual ? 'Ver detalhes dos planos' : 'Criar conta gratuita') +
      '</a>' +
      '          </div>' +
      '        </article>' +
      '        <article class="df-plan-card is-pro df-lp-pro-card">' +
      '          <div class="df-plan-card-top"><span class="df-plan-pill is-pro"><i class="bi bi-stars"></i><span>PLANO PRO COMPLETO</span></span><span class="df-plan-rec-tag">Recomendado</span></div>' +
      '          <h3 class="df-plan-name">Operação sem limites</h3>' +
      '          <div class="df-plan-price-row"><span class="df-plan-price">R$ 59,90</span><span class="df-plan-period">/mês</span></div>' +
      '          <p class="df-plan-summary">Tudo liberado para contabilidades, imobiliárias, RHs e escritórios.</p>' +
      '          <ul class="df-plan-features">' +
      '            <li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Processos e checklists ilimitados</span></li>' +
      '            <li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Documentos personalizados e download em 1 clique</span></li>' +
      '            <li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Conferência, rejeição motivada e suporte prioritário</span></li>' +
      '          </ul>' +
      '          <div class="df-plan-card-cta">' +
      '            <a href="/planos#assinar-pro" class="df-btn-plan-primary df-lp-btn-glow" data-spa-link><span>Contratar Plano Pro · R$ 59,90/mês</span><i class="bi bi-arrow-right"></i></a>' +
      '          </div>' +
      '        </article>' +
      '      </div>' +
      '    </section>' +
      '    <section id="seguranca" class="df-security-banner df-lp-security-banner df-lp-observe">' +
      '      <div class="df-security-left">' +
      '        <img src="/assets/icons/lock-xl-light.svg" alt="" width="24" height="24" class="df-icon-light" />' +
      '        <img src="/assets/icons/lock-xl-dark.svg" alt="" width="24" height="24" class="df-icon-dark" />' +
      '        <div><h3 class="df-security-title">Seus documentos merecem cuidado.</h3><p class="df-security-desc">Coleta organizada em um ambiente criptografado de ponta a ponta.</p></div>' +
      '      </div>' +
      '      <div class="df-lp-security-tags">' +
      '        <span class="df-lp-sec-tag">Link exclusivo</span>' +
      '        <span class="df-lp-sec-tag">Zero fricção</span>' +
      '        <span class="df-security-badge">AES-256-GCM</span>' +
      '      </div>' +
      '    </section>' +
      '  </div>' +
      '</main>';

    // Animação interativa do card de prévia do Hero
    var recebidos = [false, false, false];
    var passoLoop = 0;
    var pausadoAte = 0;

    function atualizarPreviewHome(msgToast) {
      var statusPillEl = document.getElementById('df-lp-status-pill');
      var progressLabelEl = document.getElementById('df-lp-progress-label');
      var progressFillEl = document.getElementById('df-lp-progress-fill');
      var progressPctEl = document.getElementById('df-lp-progress-pct');
      var liveToastEl = document.getElementById('df-lp-live-toast-text');
      if (!statusPillEl) return;

      var totalRecebidos = 0;
      docsDemo.forEach(function (doc, idx) {
        var ativo = Boolean(recebidos[idx]);
        if (ativo) totalRecebidos++;

        var itemEl = root.querySelector('.df-preview-item[data-lp-doc="' + idx + '"]');
        var iconWrapEl = root.querySelector('.df-lp-item-icon[data-lp-icon="' + idx + '"]');
        var fileTagEl = root.querySelector('.df-lp-preview-file-tag[data-lp-file="' + idx + '"]');
        var statusEl = root.querySelector('.df-preview-item-status[data-lp-status="' + idx + '"]');

        if (itemEl) itemEl.classList.toggle('is-received', ativo);
        if (iconWrapEl) {
          iconWrapEl.innerHTML = ativo
            ? '<img src="/assets/icons/check-green-light.svg" alt="" width="17" height="17" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="17" height="17" class="df-icon-dark" />'
            : '<img src="/assets/icons/doc-sm-light.svg" alt="" width="17" height="17" class="df-icon-light" /><img src="/assets/icons/doc-sm-dark.svg" alt="" width="17" height="17" class="df-icon-dark" />';
        }
        if (fileTagEl) fileTagEl.textContent = ativo ? 'Arquivo: ' + doc.arquivo : 'Aguardando envio';
        if (statusEl) {
          statusEl.textContent = ativo ? 'Recebido' : 'Pendente';
          statusEl.classList.toggle('is-received', ativo);
        }
      });

      var pct = Math.round((totalRecebidos / docsDemo.length) * 100);
      if (progressLabelEl) progressLabelEl.textContent = totalRecebidos + ' de 3 recebidos';
      if (progressFillEl) progressFillEl.style.width = pct + '%';
      if (progressPctEl) progressPctEl.textContent = pct + '%';

      var concluido = totalRecebidos === docsDemo.length;
      statusPillEl.textContent = concluido ? 'Concluído' : 'Em andamento';
      statusPillEl.classList.toggle('is-done', concluido);

      if (liveToastEl) {
        if (msgToast) {
          liveToastEl.textContent = msgToast;
        } else if (concluido) {
          liveToastEl.textContent = 'Checklist 100% concluída!';
        } else if (totalRecebidos === 0) {
          liveToastEl.textContent = 'Aguardando envio do cliente...';
        } else {
          liveToastEl.textContent = totalRecebidos + ' de 3 documentos recebidos';
        }
      }
    }

    root.querySelectorAll('.df-preview-item[data-lp-doc]').forEach(function (row) {
      function handleToggleDoc() {
        var idx = Number(row.getAttribute('data-lp-doc'));
        recebidos[idx] = !recebidos[idx];
        pausadoAte = Date.now() + 6500;
        atualizarPreviewHome(
          recebidos[idx]
            ? 'Gabriel enviou ' + docsDemo[idx].nome.split(' ')[0]
            : 'Reenvio solicitado em ' + docsDemo[idx].nome.split(' ')[0]
        );
      }

      row.addEventListener('click', handleToggleDoc);
      row.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleToggleDoc();
        }
      });
    });

    global.__dfLpTimer = setInterval(function () {
      var pathnameAtual = (global.location.pathname || '/').replace(/\/+$/, '') || '/';
      if (pathnameAtual !== '/' || !document.getElementById('df-lp-status-pill')) {
        clearInterval(global.__dfLpTimer);
        global.__dfLpTimer = null;
        return;
      }
      if (Date.now() < pausadoAte) return;

      passoLoop = (passoLoop + 1) % 5;
      if (passoLoop === 0) {
        recebidos = [false, false, false];
        atualizarPreviewHome('Aguardando envio do cliente...');
      } else if (passoLoop === 1) {
        recebidos = [true, false, false];
        atualizarPreviewHome('Gabriel enviou RG / CNH');
      } else if (passoLoop === 2) {
        recebidos = [true, true, false];
        atualizarPreviewHome('Gabriel enviou Comprovante');
      } else if (passoLoop === 3) {
        recebidos = [true, true, true];
        atualizarPreviewHome('Checklist 100% concluída!');
      } else {
        recebidos = [true, true, true];
        atualizarPreviewHome('Todos os arquivos cifrados e prontos!');
      }
    }, 2200);

    // Revelação suave ao rolar pelas seções da página inicial
    var observeTargets = root.querySelectorAll('.df-lp-observe');
    if ('IntersectionObserver' in global && observeTargets.length > 0) {
      var lpObserver = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              lpObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1 }
      );
      observeTargets.forEach(function (el) {
        el.classList.add('df-lp-reveal');
        var rect = el.getBoundingClientRect();
        if (rect.top < global.innerHeight * 0.92) {
          el.classList.add('is-visible');
        } else {
          lpObserver.observe(el);
        }
      });
    }

    afterViewRender('DocFlow — Organizador de Documentos');
  }

  /* ========================================================================
     2. AUTENTICAÇÃO: LOGIN, CADASTRO EMPRESA, ESQUECI SENHA, REDEFINIR SENHA
     ======================================================================== */

  function renderLoginView() {
    if (isAuthenticated()) {
      navigateTo('/processos', true);
      return;
    }
    var root = getAppRoot();
    root.innerHTML =
      '<main class="df-login-main">' +
      '  <div class="df-container">' +
      '    <div class="df-login-grid">' +
      '      <div>' +
      '        <div class="df-hero-pill">' +
      '          <img src="/assets/icons/lock-pill-light.svg" alt="" width="14" height="14" class="df-icon-light" />' +
      '          <img src="/assets/icons/lock-pill-dark.svg" alt="" width="14" height="14" class="df-icon-dark" />' +
      '          <span>Área corporativa</span>' +
      '        </div>' +
      '        <h1 class="df-login-headline">Menos pendências.<br />Mais tranquilidade.</h1>' +
      '        <p class="df-login-subtitle">Entre para acompanhar seus processos e manter os documentos de cada cliente no lugar certo.</p>' +
      '        <div class="df-login-bullets">' +
      '          <div class="df-login-bullet"><img src="/assets/icons/check-green-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><span>Checklists organizados por cliente</span></div>' +
      '          <div class="df-login-bullet"><img src="/assets/icons/check-green-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><span>Compartilhamento por um único link</span></div>' +
      '          <div class="df-login-bullet"><img src="/assets/icons/check-green-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><span>Documentos reunidos em um painel</span></div>' +
      '        </div>' +
      '      </div>' +
      '      <div class="df-login-card">' +
      '        <h2 class="df-login-card-title">Bem-vindo de volta</h2>' +
      '        <p class="df-login-card-sub">Acesse o espaço da sua empresa.</p>' +
      '        <form id="df-form-login" novalidate>' +
      '          <div>' +
      '            <label for="login-email" class="df-label">E-mail</label>' +
      '            <input type="email" id="login-email" name="email" class="df-input" placeholder="seuemail@empresa.com" autocomplete="email" required />' +
      '          </div>' +
      '          <div class="df-field-group">' +
      '            <div class="df-login-label-row">' +
      '              <label for="login-senha" class="df-label">Senha</label>' +
      '              <a href="/esqueci-senha" class="df-forgot-link" data-spa-link>Esqueci minha senha</a>' +
      '            </div>' +
      '            <div class="df-input-password-wrap">' +
      '              <input type="password" id="login-senha" name="senha" class="df-input" placeholder="Digite sua senha" autocomplete="current-password" required />' +
      '              <button type="button" class="df-password-toggle" onclick="alternarVisibilidadeSenha(\'login-senha\')" aria-label="Mostrar ou ocultar senha">' +
      '                <img src="/assets/icons/eye-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
      '                <img src="/assets/icons/eye-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
      '              </button>' +
      '            </div>' +
      '          </div>' +
      '          <label class="df-remember-row" for="manterConectado">' +
      '            <input type="checkbox" id="manterConectado" name="manterConectado" class="df-doc-check-native" checked />' +
      '            <span class="df-doc-check-box" aria-hidden="true"><img src="/assets/icons/check-sm.svg" alt="" width="12" height="12" /></span>' +
      '            <span class="df-remember-text">Manter conectado</span>' +
      '          </label>' +
      '          <button type="submit" id="df-login-submit-btn" class="df-login-submit">' +
      '            <span>Entrar</span>' +
      '            <img src="/assets/icons/arrow-white.svg" alt="" width="18" height="18" />' +
      '          </button>' +
      '        </form>' +
      '        <div class="df-login-divider"></div>' +
      '        <div class="df-login-footer-row">' +
      '          <span class="df-login-no-account">Ainda não tem conta?</span>' +
      '          <a href="/empresas/cadastro" class="df-login-register-link" data-spa-link>Cadastre sua empresa</a>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</main>';

    var form = document.getElementById('df-form-login');
    var btn = document.getElementById('df-login-submit-btn');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var email = form.email.value.trim();
      var senha = form.senha.value;

      var erros = {};
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        erros.email = 'Informe um e-mail válido.';
      }
      if (!senha) {
        erros.senha = 'Informe a senha de acesso.';
      }
      aplicarErrosFormulario(form, erros);
      if (Object.keys(erros).length > 0) return;

      btn.disabled = true;
      var htmlOrig = btn.innerHTML;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span><span>Entrando...</span>';
      try {
        var res = await global.docflowApi.post(
          '/auth/login',
          { email: email, senha: senha },
          { isPublic: true, skipAuthRedirect: true }
        );
        syncStateFromAuthPayload(res);
        state.sessionChecked = true;
        setFlashMessage('success', res.message || 'Bem-vindo(a)!');
        navigateTo('/processos', true);
      } catch (err) {
        if (err.erros) aplicarErrosFormulario(form, err.erros);
      } finally {
        btn.disabled = false;
        btn.innerHTML = htmlOrig;
      }
    });

    afterViewRender('Login');
  }

  function renderCadastroEmpresaView() {
    if (isAuthenticated()) {
      navigateTo('/processos', true);
      return;
    }
    var root = getAppRoot();
    root.innerHTML =
      '<main class="df-login-main">' +
      '  <div class="df-container">' +
      '    <div class="df-login-grid">' +
      '      <div>' +
      '        <div class="df-hero-pill">' +
      '          <img src="/assets/icons/lock-pill-light.svg" alt="" width="14" height="14" class="df-icon-light" />' +
      '          <img src="/assets/icons/lock-pill-dark.svg" alt="" width="14" height="14" class="df-icon-dark" />' +
      '          <span>Cadastro corporativo</span>' +
      '        </div>' +
      '        <h1 class="df-login-headline">Crie o espaço<br />da sua empresa.</h1>' +
      '        <p class="df-login-subtitle">Centralize a coleta de documentos dos seus clientes com links exclusivos e criptografia de ponta a ponta.</p>' +
      '        <div class="df-login-bullets">' +
      '          <div class="df-login-bullet"><img src="/assets/icons/check-green-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><span>Ambiente isolado e criptografado com AES-256-GCM</span></div>' +
      '          <div class="df-login-bullet"><img src="/assets/icons/check-green-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><span>Links de envio sem cadastro para o cliente</span></div>' +
      '          <div class="df-login-bullet"><img src="/assets/icons/check-green-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><span>Comece gratuitamente em menos de um minuto</span></div>' +
      '        </div>' +
      '      </div>' +
      '      <div class="df-login-card">' +
      '        <h2 class="df-login-card-title">Cadastrar empresa</h2>' +
      '        <p class="df-login-card-sub">Crie sua conta corporativa para gerenciar processos.</p>' +
      '        <form id="df-form-register" novalidate>' +
      '          <div>' +
      '            <label for="reg-razaoSocial" class="df-label">Razão Social</label>' +
      '            <input type="text" id="reg-razaoSocial" name="razaoSocial" class="df-input" placeholder="Ex: Contabilidade Silva LTDA" required />' +
      '          </div>' +
      '          <div class="df-field-group">' +
      '            <label for="reg-cnpj" class="df-label">CNPJ</label>' +
      '            <input type="text" id="reg-cnpj" name="cnpj" maxlength="18" oninput="mascaraCNPJ(this)" class="df-input" placeholder="00.000.000/0001-00" required />' +
      '          </div>' +
      '          <div class="df-field-group">' +
      '            <label for="reg-email" class="df-label">E-mail corporativo</label>' +
      '            <input type="email" id="reg-email" name="email" class="df-input" placeholder="contato@suaempresa.com.br" required />' +
      '          </div>' +
      '          <div class="df-field-row df-field-group">' +
      '            <div>' +
      '              <label for="reg-senha" class="df-label">Senha</label>' +
      '              <div class="df-input-password-wrap">' +
      '                <input type="password" id="reg-senha" name="senha" class="df-input" placeholder="Mínimo 6 dígitos" minlength="6" required />' +
      '                <button type="button" class="df-password-toggle" onclick="alternarVisibilidadeSenha(\'reg-senha\')" aria-label="Mostrar ou ocultar senha">' +
      '                  <img src="/assets/icons/eye-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
      '                  <img src="/assets/icons/eye-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
      '                </button>' +
      '              </div>' +
      '            </div>' +
      '            <div>' +
      '              <label for="reg-telefone" class="df-label">Telefone <span style="opacity: 0.65; font-weight: 400;">(opcional)</span></label>' +
      '              <input type="text" id="reg-telefone" name="telefone" maxlength="15" oninput="mascaraTelefone(this)" class="df-input" placeholder="(11) 99999-0000" />' +
      '            </div>' +
      '          </div>' +
      '          <button type="submit" id="df-register-submit-btn" class="df-login-submit">' +
      '            <span>Finalizar cadastro</span>' +
      '            <img src="/assets/icons/arrow-white.svg" alt="" width="18" height="18" />' +
      '          </button>' +
      '        </form>' +
      '        <div class="df-login-divider"></div>' +
      '        <div class="df-login-footer-row">' +
      '          <span class="df-login-no-account">Já possui conta corporativa?</span>' +
      '          <a href="/login" class="df-login-register-link" data-spa-link>Fazer login</a>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</main>';

    var form = document.getElementById('df-form-register');
    var btn = document.getElementById('df-register-submit-btn');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var razaoSocial = form.razaoSocial.value.trim();
      var cnpj = form.cnpj.value.trim();
      var email = form.email.value.trim();
      var senha = form.senha.value;
      var telefone = form.telefone.value.trim();

      var erros = {};
      if (!razaoSocial) erros.razaoSocial = 'A Razão Social é obrigatória.';
      if (cnpj.replace(/\D/g, '').length !== 14) erros.cnpj = 'Informe um CNPJ válido com 14 dígitos.';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erros.email = 'Informe um e-mail corporativo válido.';
      if (!senha || senha.length < 6) erros.senha = 'A senha deve possuir no mínimo 6 caracteres.';

      aplicarErrosFormulario(form, erros);
      if (Object.keys(erros).length > 0) return;

      btn.disabled = true;
      var htmlOrig = btn.innerHTML;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span><span>Cadastrando...</span>';
      try {
        var res = await global.docflowApi.post(
          '/auth/register',
          { razaoSocial: razaoSocial, cnpj: cnpj, email: email, senha: senha, telefone: telefone || undefined },
          { isPublic: true, skipAuthRedirect: true }
        );
        syncStateFromAuthPayload(res);
        state.sessionChecked = true;
        setFlashMessage('success', res.message || 'Empresa cadastrada com sucesso!');
        navigateTo('/processos', true);
      } catch (err) {
        if (err.erros) aplicarErrosFormulario(form, err.erros);
      } finally {
        btn.disabled = false;
        btn.innerHTML = htmlOrig;
      }
    });

    afterViewRender('Cadastrar empresa');
  }

  function renderEsqueciSenhaView() {
    var root = getAppRoot();
    root.innerHTML =
      '<main class="df-login-main">' +
      '  <div class="df-container">' +
      '    <div class="df-login-grid">' +
      '      <div>' +
      '        <span class="df-eyebrow">RECUPERAÇÃO DE ACESSO</span>' +
      '        <h1 class="df-login-headline">Recupere o acesso à sua conta DocFlow</h1>' +
      '        <p class="df-login-subtitle">Informe o e-mail corporativo cadastrado para confirmarmos sua empresa e liberar a alteração de senha.</p>' +
      '        <div class="df-login-bullets">' +
      '          <div class="df-login-bullet"><img src="/assets/icons/check-green-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><span>Verificação direta da conta cadastrada no banco de dados</span></div>' +
      '          <div class="df-login-bullet"><img src="/assets/icons/check-green-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><span>Link temporário de uso único válido por 15 minutos</span></div>' +
      '          <div class="df-login-bullet"><img src="/assets/icons/check-green-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/check-green-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><span>Seus processos e documentos permanecem intactos e protegidos</span></div>' +
      '        </div>' +
      '      </div>' +
      '      <div class="df-login-card">' +
      '        <h2 class="df-login-card-title">Esqueci minha senha</h2>' +
      '        <p id="df-forgot-sub" class="df-login-card-sub">Digite o e-mail da sua empresa para confirmar o cadastro.</p>' +
      '        <div id="df-forgot-feedback"></div>' +
      '        <form id="df-form-forgot" novalidate>' +
      '          <div>' +
      '            <label for="forgot-email" class="df-label">E-mail corporativo</label>' +
      '            <input type="email" id="forgot-email" name="email" class="df-input" placeholder="seuemail@empresa.com" required />' +
      '          </div>' +
      '          <div class="df-field-group">' +
      '            <button type="submit" id="df-forgot-submit" class="df-login-submit">' +
      '              <span>Verificar e enviar link</span>' +
      '              <img src="/assets/icons/arrow-white.svg" alt="" width="16" height="16" />' +
      '            </button>' +
      '          </div>' +
      '        </form>' +
      '        <div class="df-login-divider"></div>' +
      '        <div class="df-login-footer">' +
      '          <span class="df-login-footer-text">Lembrou a senha?</span>' +
      '          <a href="/login" class="df-login-register-link" data-spa-link>Voltar ao login</a>' +
      '        </div>' +
      '      </div>' +
      '    </div>' +
      '  </div>' +
      '</main>';

    var form = document.getElementById('df-form-forgot');
    var btn = document.getElementById('df-forgot-submit');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var email = form.email.value.trim();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        aplicarErrosFormulario(form, { email: 'Informe um e-mail corporativo válido.' });
        return;
      }
      aplicarErrosFormulario(form, {});
      btn.disabled = true;
      try {
        var res = await global.docflowApi.post(
          '/auth/forgot-password',
          { email: email },
          { isPublic: true, skipAuthRedirect: true }
        );
        global.exibirToastDocFlow('success', res.message || 'Solicitação processada!');
        var feedback = document.getElementById('df-forgot-feedback');
        if (res.resetToken && feedback) {
          feedback.innerHTML =
            '<div class="df-alert df-alert-success">' +
            '  <div class="df-alert-content">' +
            '    <i class="bi bi-check-circle-fill df-alert-icon"></i>' +
            '    <span class="df-alert-text">Token gerado! <a href="/redefinir-senha/' +
            esc(res.resetToken) +
            '" data-spa-link style="font-weight:700;text-decoration:underline;">Clique aqui para redefinir agora</a>.</span>' +
            '  </div>' +
            '</div>';
        }
        var sub = document.getElementById('df-forgot-sub');
        if (sub && res.emailEnviado) {
          sub.innerHTML = 'Verifique a caixa de entrada de <strong>' + esc(email) + '</strong> para continuar.';
        }
      } catch (err) {
        // Toast exibido pelo cliente HTTP
      } finally {
        btn.disabled = false;
      }
    });

    afterViewRender('Recuperar senha');
  }

  async function renderRedefinirSenhaView(token) {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Validando link de redefinição...');
    try {
      var info = await global.docflowApi.get('/auth/reset-password/' + encodeURIComponent(token), {
        isPublic: true,
        skipAuthRedirect: true
      });
      root.innerHTML =
        '<main class="df-login-main">' +
        '  <div class="df-container">' +
        '    <div class="df-login-grid">' +
        '      <div>' +
        '        <span class="df-eyebrow">NOVA SENHA</span>' +
        '        <h1 class="df-login-headline">Defina uma nova senha de acesso</h1>' +
        '        <p class="df-login-subtitle">Conta confirmada para <strong>' +
        esc(info.email) +
        '</strong>. Escolha uma senha segura com no mínimo 6 caracteres.</p>' +
        '      </div>' +
        '      <div class="df-login-card">' +
        '        <h2 class="df-login-card-title">Redefinir senha</h2>' +
        '        <p class="df-login-card-sub">Digite e confirme sua nova senha abaixo.</p>' +
        '        <form id="df-form-reset" novalidate>' +
        '          <div>' +
        '            <label for="reset-novaSenha" class="df-label">Nova senha</label>' +
        '            <div class="df-input-password-wrap">' +
        '              <input type="password" id="reset-novaSenha" name="novaSenha" class="df-input" placeholder="Mínimo de 6 caracteres" minlength="6" required />' +
        '              <button type="button" class="df-password-toggle" onclick="alternarVisibilidadeSenha(\'reset-novaSenha\')" aria-label="Mostrar ou ocultar senha">' +
        '                <img src="/assets/icons/eye-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
        '                <img src="/assets/icons/eye-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
        '              </button>' +
        '            </div>' +
        '          </div>' +
        '          <div class="df-field-group">' +
        '            <label for="reset-confirmarSenha" class="df-label">Confirmar nova senha</label>' +
        '            <div class="df-input-password-wrap">' +
        '              <input type="password" id="reset-confirmarSenha" name="confirmarSenha" class="df-input" placeholder="Repita a nova senha" minlength="6" required />' +
        '              <button type="button" class="df-password-toggle" onclick="alternarVisibilidadeSenha(\'reset-confirmarSenha\')" aria-label="Mostrar ou ocultar senha">' +
        '                <img src="/assets/icons/eye-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
        '                <img src="/assets/icons/eye-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
        '              </button>' +
        '            </div>' +
        '          </div>' +
        '          <div class="df-field-group">' +
        '            <button type="submit" id="df-reset-submit" class="df-login-submit"><span>Salvar nova senha</span><img src="/assets/icons/arrow-white.svg" alt="" width="16" height="16" /></button>' +
        '          </div>' +
        '        </form>' +
        '        <div class="df-login-divider"></div>' +
        '        <div class="df-login-footer"><span class="df-login-footer-text">Deseja cancelar?</span><a href="/login" class="df-login-register-link" data-spa-link>Voltar ao login</a></div>' +
        '      </div>' +
        '    </div>' +
        '  </div>' +
        '</main>';

      var form = document.getElementById('df-form-reset');
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var novaSenha = form.novaSenha.value;
        var confirmarSenha = form.confirmarSenha.value;
        if (novaSenha.length < 6) {
          aplicarErrosFormulario(form, { novaSenha: 'Mínimo de 6 caracteres.' });
          return;
        }
        if (novaSenha !== confirmarSenha) {
          aplicarErrosFormulario(form, { confirmarSenha: 'As senhas não conferem.' });
          return;
        }
        try {
          var res = await global.docflowApi.post(
            '/auth/reset-password/' + encodeURIComponent(token),
            { novaSenha: novaSenha, confirmarSenha: confirmarSenha },
            { isPublic: true, skipAuthRedirect: true }
          );
          global.exibirToastDocFlow('success', res.message || 'Senha redefinida com sucesso!');
          navigateTo('/login', true);
        } catch (err) {
          // Toast exibido pela API
        }
      });
    } catch (err) {
      root.innerHTML =
        '<main class="df-login-main">' +
        '  <div class="df-container d-flex justify-content-center">' +
        '    <div class="df-login-card text-center">' +
        '      <div class="df-side-icon-box is-brand mx-auto mb-3"><i class="bi bi-key fs-4"></i></div>' +
        '      <h1 class="df-login-card-title">Link inválido ou expirado</h1>' +
        '      <p class="df-login-card-sub mb-4">' +
        esc(err.message || 'Solicite uma nova redefinição de senha.') +
        '</p>' +
        '      <a href="/esqueci-senha" class="df-hero-btn-primary d-inline-flex text-decoration-none" data-spa-link>Solicitar novo link</a>' +
        '    </div>' +
        '  </div>' +
        '</main>';
    }
    afterViewRender('Redefinir senha');
  }

  /* ========================================================================
     3. PAINEL DE PROCESSOS (LISTAR + FILTRAR + ORDENAR + EXCLUIR)
     ======================================================================== */

  async function renderPainelProcessosView() {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Carregando processos...');

    var urlParams = new URLSearchParams(global.location.search);
    var status = urlParams.get('status') || '';
    var busca = urlParams.get('busca') || '';
    var ordem = urlParams.get('ordem') || 'recentes';

    var query = [];
    if (status) query.push('status=' + encodeURIComponent(status));
    if (busca) query.push('busca=' + encodeURIComponent(busca));
    if (ordem && ordem !== 'recentes') query.push('ordem=' + encodeURIComponent(ordem));

    try {
      var data = await global.docflowApi.get('/processos' + (query.length ? '?' + query.join('&') : ''));
      if (data.usoPlano) {
        state.usoPlano = data.usoPlano;
        global.docflowApi.setSession(null, undefined, data.usoPlano);
      }

      var processos = data.processos || [];
      var contadores = data.contadores || { todos: 0, emAndamento: 0, concluidos: 0 };
      var usoPlano = data.usoPlano || getUsoPlanoAtual();

      var montarUrl = function (novoStatus, novaOrdem, novaBusca) {
        var p = [];
        var st = novoStatus !== undefined ? novoStatus : status;
        var ord = novaOrdem !== undefined ? novaOrdem : ordem;
        var bsc = novaBusca !== undefined ? novaBusca : busca;
        if (st) p.push('status=' + encodeURIComponent(st));
        if (bsc) p.push('busca=' + encodeURIComponent(bsc));
        if (ord && ord !== 'recentes') p.push('ordem=' + encodeURIComponent(ord));
        return '/processos' + (p.length ? '?' + p.join('&') : '');
      };

      var ctaTopo =
        usoPlano && usoPlano.limiteAtingido
          ? '<a href="/planos#assinar-pro" class="df-btn-novo-processo is-upgrade" data-spa-link><i class="bi bi-stars"></i><span>Liberar Plano Pro</span></a>'
          : '<a href="/processos/novo" class="df-btn-novo-processo" data-spa-link><img src="/assets/icons/plus.svg" alt="" width="20" height="20" /><span>Novo processo</span></a>';

      var bannerPlanoHtml = '';
      if (usoPlano && !usoPlano.isPro) {
        var pct = Math.min(100, Math.round((usoPlano.totalProcessos / (usoPlano.limiteProcessos || 3)) * 100));
        bannerPlanoHtml =
          '<section class="df-plan-usage-banner ' +
          (usoPlano.limiteAtingido ? 'is-limit' : '') +
          '" aria-label="Limite do Plano Gratuito">' +
          '  <div class="df-plan-usage-info">' +
          '    <div class="df-plan-usage-title-row"><span class="df-plan-pill is-free">PLANO GRATUITO</span><strong>' +
          usoPlano.totalProcessos +
          ' de ' +
          usoPlano.limiteProcessos +
          ' processos utilizados</strong></div>' +
          '    <p class="df-plan-usage-desc">' +
          (usoPlano.limiteAtingido
            ? 'Limite do plano gratuito atingido. Assine o Plano Pro por <strong>R$ 59,90/mês</strong> para processos e documentos ilimitados.'
            : 'No Plano Gratuito você pode criar até ' +
              usoPlano.limiteProcessos +
              ' processos e solicitar até ' +
              usoPlano.limiteDocumentosPorProcesso +
              ' documentos sugeridos por processo.') +
          '</p>' +
          '  </div>' +
          '  <div class="df-plan-usage-meter">' +
          '    <div class="df-progress-track"><div class="df-progress-fill" data-progress="' +
          pct +
          '"></div></div>' +
          '    <a href="/planos#assinar-pro" class="df-btn-plan-upgrade" data-spa-link><i class="bi bi-stars"></i><span>Assinar Pro · R$ 59,90/mês</span></a>' +
          '  </div>' +
          '</section>';
      }

      var tabelaOuVazioHtml = '';
      if (processos.length === 0) {
        tabelaOuVazioHtml =
          '<div class="df-empty-state">' +
          '  <h2 class="df-empty-title">Nenhum processo encontrado</h2>' +
          '  <p class="df-empty-text">' +
          (busca || status
            ? 'Não encontramos resultados para sua busca. Tente limpar os filtros.'
            : 'Você ainda não criou processos de coleta. Comece criando o primeiro processo para um cliente.') +
          '</p>' +
          '  <div class="d-flex justify-content-center gap-2">' +
          (busca || status ? '<a href="/processos" class="df-btn-ghost-nav" data-spa-link>Limpar filtros</a>' : '') +
          '    <a href="/processos/novo" class="df-btn-primary-nav" data-spa-link>Novo processo</a>' +
          '  </div>' +
          '</div>';
      } else {
        var linhasHtml = processos
          .map(function (proc) {
            var statusPill =
              proc.status === 'CONCLUIDO'
                ? '<span class="df-status-pill is-concluido"><img src="/assets/icons/check-light.svg" alt="" width="14" height="14" class="df-icon-light" /><img src="/assets/icons/check-dark.svg" alt="" width="14" height="14" class="df-icon-dark" /><span>Concluído</span></span>'
                : '<span class="df-status-pill is-andamento"><span class="df-status-dot" aria-hidden="true"></span><span>Em andamento</span></span>';

            var sharePayload = esc(
              JSON.stringify({
                id: proc.id,
                numeroExibicao: proc.numeroExibicao || proc.id,
                nomeProcesso: proc.nomeProcesso,
                clienteNome: proc.cliente ? proc.cliente.nome : 'Cliente',
                clienteTelefone: (proc.cliente && proc.cliente.telefone) || '',
                clienteEmail: (proc.cliente && proc.cliente.email) || '',
                tokenAcesso: proc.tokenAcesso,
                linkPublico: proc.linkPublico || '',
                linkWhatsapp: proc.linkWhatsapp || '',
                linkEmail: proc.linkEmail || '',
                status: proc.status
              })
            );

            return (
              '<div class="df-processo-row" data-processo-id="' +
              proc.id +
              '">' +
              '  <div class="df-processo-info">' +
              '    <div class="df-processo-icon-box"><img src="/assets/icons/doc-row-light.svg" alt="" width="22" height="22" class="df-icon-light" /><img src="/assets/icons/doc-row-dark.svg" alt="" width="22" height="22" class="df-icon-dark" /></div>' +
              '    <div class="df-processo-meta"><h2 class="df-processo-title" title="' +
              esc(proc.nomeProcesso) +
              '">' +
              esc(proc.nomeProcesso) +
              '</h2><span class="df-processo-id">#' +
              esc(proc.numeroExibicao || proc.id) +
              '</span></div>' +
              '  </div>' +
              '  <div class="df-processo-cliente" title="' +
              esc(proc.cliente ? proc.cliente.nome : 'Cliente') +
              '">' +
              esc(proc.cliente ? proc.cliente.nome : 'Cliente') +
              '</div>' +
              '  <div>' +
              statusPill +
              '</div>' +
              '  <div class="df-docs-cell"><span class="df-docs-count">' +
              (proc.documentosRecebidos || 0) +
              '/' +
              (proc.totalDocumentos || 0) +
              ' documentos</span><div class="df-progress-track"><div class="df-progress-fill" data-progress="' +
              (proc.progresso || 0) +
              '"></div></div></div>' +
              '  <div class="df-created-cell">' +
              esc(proc.dataCriacaoFormatada || formatarDataBR(proc.createdAt)) +
              '</div>' +
              '  <div class="df-actions-cell">' +
              '    <a href="/processos/' +
              proc.id +
              '" class="df-btn-abrir" data-spa-link><span>Abrir</span><img src="/assets/icons/arrow-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/arrow-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /></a>' +
              '    <button type="button" class="df-btn-share js-share-processo" title="Compartilhar processo" aria-label="Compartilhar processo" data-share="' +
              sharePayload +
              '"><img src="/assets/icons/share-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/share-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /></button>' +
              '    <button type="button" class="df-btn-delete js-delete-processo" data-id="' +
              proc.id +
              '" data-numero="' +
              esc(proc.numeroExibicao || proc.id) +
              '" title="Apagar processo" aria-label="Apagar processo"><i class="bi bi-trash3"></i></button>' +
              '  </div>' +
              '</div>'
            );
          })
          .join('');

        tabelaOuVazioHtml =
          '<div class="df-table-head" aria-hidden="true">' +
          '  <span class="df-table-col-label">PROCESSO</span>' +
          '  <span class="df-table-col-label">CLIENTE</span>' +
          '  <span class="df-table-col-label">STATUS</span>' +
          '  <span class="df-table-col-label">DOCUMENTOS</span>' +
          '  <span class="df-table-col-label">CRIADO EM</span>' +
          '  <span class="df-table-col-label">AÇÕES</span>' +
          '</div>' +
          '<div class="df-table-body">' +
          linhasHtml +
          '</div>';
      }

      var opcoesOrdem = [
        { valor: 'recentes', rotulo: 'Mais recentes' },
        { valor: 'antigos', rotulo: 'Mais antigos' },
        { valor: 'nome', rotulo: 'Nome (A–Z)' },
        { valor: 'cliente', rotulo: 'Cliente (A–Z)' }
      ];
      var rotuloOrdemAtual = (
        opcoesOrdem.find(function (o) {
          return o.valor === ordem;
        }) || opcoesOrdem[0]
      ).rotulo;

      root.innerHTML =
        '<main class="df-painel-main">' +
        '  <div class="df-container">' +
        consumeFlashAlertHtml() +
        '    <section class="df-painel-intro">' +
        '      <div>' +
        '        <p class="df-eyebrow">SEU ESPAÇO DE TRABALHO</p>' +
        '        <h1 class="df-page-title">Processos</h1>' +
        '        <p class="df-page-subtitle">Organize documentos e acompanhe as solicitações dos seus clientes.</p>' +
        '      </div>' +
        ctaTopo +
        '    </section>' +
        bannerPlanoHtml +
        '    <section class="df-processos-card" aria-label="Lista de processos">' +
        '      <div class="df-processos-toolbar">' +
        '        <div class="df-filter-tabs" role="tablist" aria-label="Filtros por status">' +
        '          <a href="' +
        montarUrl('', ordem, busca) +
        '" class="df-filter-tab ' +
        (!status ? 'is-active' : '') +
        '" data-spa-link><span>Todos</span><span class="df-filter-count">' +
        contadores.todos +
        '</span></a>' +
        '          <a href="' +
        montarUrl('EM_ANDAMENTO', ordem, busca) +
        '" class="df-filter-tab ' +
        (status === 'EM_ANDAMENTO' ? 'is-active' : '') +
        '" data-spa-link><span>Em andamento</span><span class="df-filter-count">' +
        contadores.emAndamento +
        '</span></a>' +
        '          <a href="' +
        montarUrl('CONCLUIDO', ordem, busca) +
        '" class="df-filter-tab ' +
        (status === 'CONCLUIDO' ? 'is-active' : '') +
        '" data-spa-link><span>Concluídos</span><span class="df-filter-count">' +
        contadores.concluidos +
        '</span></a>' +
        '        </div>' +
        '        <form id="df-processos-search-form" class="df-search-form">' +
        '          <img src="/assets/icons/search-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
        '          <img src="/assets/icons/search-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
        '          <input type="text" name="busca" class="df-search-input" placeholder="Buscar por cliente ou processo" value="' +
        esc(busca) +
        '" />' +
        (busca
          ? '<a href="' +
            montarUrl(status, ordem, '') +
            '" class="df-search-clear" title="Limpar busca" aria-label="Limpar busca" data-spa-link>&times;</a>'
          : '') +
        '        </form>' +
        '      </div>' +
        tabelaOuVazioHtml +
        '      <div class="df-processos-footer">' +
        '        <span class="df-processos-count-label">Exibindo ' +
        processos.length +
        ' de ' +
        contadores.todos +
        ' ' +
        (contadores.todos === 1 ? 'processo' : 'processos') +
        '</span>' +
        '        <div class="dropdown df-sort-dropdown">' +
        '          <button type="button" class="df-sort-label df-sort-trigger" data-bs-toggle="dropdown" data-bs-display="static" aria-expanded="false">' +
        '            <span>' +
        esc(rotuloOrdemAtual) +
        '</span>' +
        '            <img src="/assets/icons/down-light.svg" alt="" width="15" height="15" class="df-icon-light" />' +
        '            <img src="/assets/icons/down-dark.svg" alt="" width="15" height="15" class="df-icon-dark" />' +
        '          </button>' +
        '          <ul class="dropdown-menu dropdown-menu-end df-sort-menu">' +
        opcoesOrdem
          .map(function (op) {
            return (
              '<li><a class="df-sort-menu-item ' +
              (ordem === op.valor ? 'is-active' : '') +
              '" href="' +
              montarUrl(status, op.valor, busca) +
              '" data-spa-link><span>' +
              op.rotulo +
              '</span>' +
              (ordem === op.valor ? '<i class="bi bi-check2"></i>' : '') +
              '</a></li>'
            );
          })
          .join('') +
        '          </ul>' +
        '        </div>' +
        '      </div>' +
        '    </section>' +
        '  </div>' +
        '</main>';

      var searchForm = document.getElementById('df-processos-search-form');
      if (searchForm) {
        searchForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var termo = searchForm.busca.value.trim();
          navigateTo(montarUrl(status, ordem, termo));
        });
      }

      root.querySelectorAll('.js-share-processo').forEach(function (btn) {
        btn.addEventListener('click', function () {
          global.abrirModalCompartilhar(JSON.parse(btn.dataset.share));
        });
      });

      root.querySelectorAll('.js-delete-processo').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var ok = await global.confirmarAcaoDocFlow({
            titulo: 'Apagar processo #' + btn.dataset.numero,
            mensagem: 'Tem certeza que deseja apagar este processo? Todos os documentos e lembretes vinculados serão removidos.',
            textoConfirmar: 'Apagar processo',
            perigo: true
          });
          if (!ok) return;
          try {
            var res = await global.docflowApi.delete('/processos/' + btn.dataset.id);
            global.exibirToastDocFlow('success', res.message || 'Processo excluído com sucesso.');
            renderPainelProcessosView();
          } catch (err) {
            // Toast exibido pela API
          }
        });
      });

      var jaConcluido = global.localStorage.getItem('docflow_tutorial_concluido') === 'true';
      if (!jaConcluido) {
        setTimeout(function () {
          global.iniciarTutorialInterativo(false);
        }, 500);
      }
    } catch (err) {
      root.innerHTML =
        '<main class="df-painel-main"><div class="df-container"><div class="df-empty-state"><h2 class="df-empty-title">Erro ao carregar processos</h2><p class="df-empty-text">' +
        esc(err.message) +
        '</p><button type="button" class="df-btn-primary-nav" id="df-retry-processos">Tentar novamente</button></div></div></main>';
      var retry = document.getElementById('df-retry-processos');
      if (retry) retry.addEventListener('click', renderPainelProcessosView);
    }

    afterViewRender('Painel de Processos');
  }

  /* ========================================================================
     4. NOVO PROCESSO & EDITAR PROCESSO
     ======================================================================== */

  async function renderNovoProcessoView() {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Preparando formulário de processo...');

    var urlParams = new URLSearchParams(global.location.search);
    var clienteIdPreSelecionado = urlParams.get('clienteId') || '';

    try {
      var initResults = await Promise.all([
        global.docflowApi.get('/auth/planos'),
        global.docflowApi.get('/clientes').catch(function () {
          return { clientes: [] };
        })
      ]);
      var planosRes = initResults[0];
      var clientes = (initResults[1] && initResults[1].clientes) || [];
      var usoPlano = planosRes.usoPlano || getUsoPlanoAtual();
      if (usoPlano) {
        state.usoPlano = usoPlano;
        global.docflowApi.setSession(null, undefined, usoPlano);
      }

      var isPlanoPro = usoPlano ? usoPlano.isPro : true;
      var limiteDocsGratis = usoPlano && !usoPlano.isPro ? usoPlano.limiteDocumentosPorProcesso : 0;
      var documentosSugeridos = global.DOCFLOW_CONFIG.DOCUMENTOS_SUGERIDOS_PADRAO;

      var opcoesClientesHtml =
        '<option value="">— Cadastrar novo cliente (digitar abaixo) —</option>' +
        clientes
          .map(function (c) {
            var detalhe = c.telefone ? ' · ' + c.telefone : c.email ? ' · ' + c.email : '';
            return '<option value="' + c.id + '">' + esc(c.nome + detalhe) + '</option>';
          })
          .join('');

      var bannerHtml = '';
      if (usoPlano && !usoPlano.isPro) {
        bannerHtml =
          '<div class="df-plan-usage-banner ' +
          (usoPlano.limiteAtingido ? 'is-limit' : '') +
          '">' +
          '  <div class="df-plan-usage-info">' +
          '    <div class="df-plan-usage-title-row"><span class="df-plan-pill is-free">PLANO GRATUITO</span><strong>' +
          usoPlano.totalProcessos +
          ' de ' +
          usoPlano.limiteProcessos +
          ' processos usados</strong></div>' +
          '    <p class="df-plan-usage-desc">' +
          (usoPlano.limiteAtingido
            ? 'Você atingiu o limite máximo de ' +
              usoPlano.limiteProcessos +
              ' processos no Plano Gratuito. Faça upgrade para o Plano Pro (<strong>R$ 59,90/mês</strong>) para liberar novos processos.'
            : 'No Plano Gratuito cada processo aceita até <strong>' +
              usoPlano.limiteDocumentosPorProcesso +
              ' documentos sugeridos</strong> (sem documentos personalizados).') +
          '</p>' +
          '  </div>' +
          '  <a href="/planos#assinar-pro" class="df-btn-plan-upgrade" data-spa-link><i class="bi bi-stars"></i><span>Liberar Plano Pro · R$ 59,90/mês</span></a>' +
          '</div>';
      }

      var checklistHtml = documentosSugeridos
        .map(function (docNome, idx) {
          var checked = idx < 3 ? ' checked' : '';
          return (
            '<label class="df-doc-check-item" for="doc-item-' +
            idx +
            '">' +
            '  <input class="df-doc-check-native checkbox-documento" type="checkbox" name="documentos[]" value="' +
            esc(docNome) +
            '" id="doc-item-' +
            idx +
            '"' +
            checked +
            ' onchange="atualizarResumoChecklist(this)" />' +
            '  <span class="df-doc-check-box" aria-hidden="true"><img src="/assets/icons/check-sm.svg" alt="" width="12" height="12" /></span>' +
            '  <span class="df-doc-check-label">' +
            esc(docNome) +
            '</span>' +
            '</label>'
          );
        })
        .join('');

      var extraDocHtml = isPlanoPro
        ? '<div class="df-add-doc-row">' +
          '  <div class="df-add-doc-input-wrap">' +
          '    <img src="/assets/icons/plus-muted-light.svg" alt="" width="18" height="18" class="df-icon-light" />' +
          '    <img src="/assets/icons/plus-muted-dark.svg" alt="" width="18" height="18" class="df-icon-dark" />' +
          '    <input type="text" id="novo-documento-input" class="df-add-doc-input" placeholder="Adicionar outro documento" onkeydown="if(event.key===\'Enter\'){event.preventDefault();adicionarDocumentoExtra();}" />' +
          '  </div>' +
          '  <button type="button" class="df-btn-add-doc" onclick="adicionarDocumentoExtra()">Adicionar</button>' +
          '</div>'
        : '<div class="df-pro-lock-box"><div class="df-pro-lock-text"><i class="bi bi-lock-fill"></i><span>Quer adicionar documentos personalizados ou checklists ilimitadas?</span></div><a href="/planos#assinar-pro" class="df-pro-lock-link" data-spa-link>Desbloquear no Pro · R$ 59,90/mês</a></div>';

      root.innerHTML =
        '<main class="df-novo-main">' +
        '  <div class="df-container">' +
        '    <a href="/processos" class="df-back-link" data-spa-link><img src="/assets/icons/back-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/back-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /><span>Voltar aos processos</span></a>' +
        consumeFlashAlertHtml() +
        '    <header class="df-novo-header"><h1 class="df-novo-title">Novo processo</h1><p class="df-page-subtitle">Defina o cliente e os documentos. O link de envio é gerado ao finalizar.</p></header>' +
        bannerHtml +
        '    <div class="df-novo-grid">' +
        '      <div>' +
        '        <form id="df-form-novo-processo" novalidate>' +
        '          <div class="df-form-card">' +
        '            <div class="df-form-section-head"><div class="df-form-section-title-wrap"><span class="df-section-num">01</span><h2 class="df-section-title">Cliente e identificação</h2></div></div>' +
        '            <div class="df-client-select-box">' +
        '              <label for="select-cliente-existente" class="df-label">Selecionar cliente já cadastrado <span style="opacity:0.65;font-weight:400;">(opcional)</span></label>' +
        '              <select id="select-cliente-existente" name="clienteIdExistente" class="df-select">' +
        opcoesClientesHtml +
        '              </select>' +
        '              <div id="df-client-linked-pill" class="df-client-linked-pill d-none">' +
        '                <span class="df-client-linked-info"><i class="bi bi-check-circle-fill"></i><span id="df-client-linked-text">Cliente vinculado a este processo.</span></span>' +
        '                <button type="button" id="df-btn-desvincular-cliente" class="df-client-unlink-btn">Desvincular / Novo cliente</button>' +
        '              </div>' +
        '            </div>' +
        '            <div class="df-field-group">' +
        '              <label for="nomeCliente" class="df-label">Nome do cliente *</label>' +
        '              <input type="text" id="nomeCliente" name="nomeCliente" class="df-input" placeholder="Gabriel Almeida" required />' +
        '            </div>' +
        '            <div class="df-field-row">' +
        '              <div><label for="telefoneCliente" class="df-label">WhatsApp / telefone</label><input type="text" id="telefoneCliente" name="telefoneCliente" maxlength="15" oninput="mascaraTelefone(this)" class="df-input" placeholder="(82) 99316-2732" /></div>' +
        '              <div><label for="emailCliente" class="df-label">E-mail</label><input type="email" id="emailCliente" name="emailCliente" class="df-input" placeholder="cliente@email.com" /></div>' +
        '            </div>' +
        '            <p class="df-field-hint">Usados apenas para compartilhar a solicitação com o cliente.</p>' +
        '            <div id="df-client-match-alert" class="df-client-match-alert d-none" role="status">' +
        '              <div class="df-client-match-body">' +
        '                <i class="bi bi-person-check-fill df-client-match-icon" aria-hidden="true"></i>' +
        '                <div>' +
        '                  <p class="df-client-match-title">Cliente já cadastrado encontrado</p>' +
        '                  <p id="df-client-match-desc" class="df-client-match-sub"></p>' +
        '                </div>' +
        '              </div>' +
        '              <button type="button" id="df-btn-usar-cliente-encontrado" class="df-client-match-btn">Selecionar cliente e carregar dados</button>' +
        '            </div>' +
        '            <div class="df-field-group"><label for="nomeProcesso" class="df-label">Título do processo *</label><input type="text" id="nomeProcesso" name="nomeProcesso" class="df-input" placeholder="Processo Inicial" value="Processo Inicial" required /></div>' +
        '            <div class="df-form-divider"></div>' +
        '            <div class="df-form-section-head">' +
        '              <div class="df-form-section-title-wrap"><span class="df-section-num">02</span><h2 class="df-section-title">Documentos solicitados</h2></div>' +
        '              <span id="contador-docs-selecionados" class="df-docs-selected-count">3 selecionados' +
        (!isPlanoPro ? ' / máx. ' + limiteDocsGratis : '') +
        '</span>' +
        '            </div>' +
        '            <div id="lista-documentos-checklist" class="df-docs-checklist-grid" data-max-docs="' +
        (!isPlanoPro ? limiteDocsGratis : '') +
        '">' +
        checklistHtml +
        '</div>' +
        '            <div id="aviso-limite-docs-gratis" class="df-field-hint is-pro-hint d-none">O Plano Gratuito permite no máximo 3 documentos por processo. <a href="/planos#assinar-pro" data-spa-link>Assinar Plano Pro (R$ 59,90/mês)</a></div>' +
        extraDocHtml +
        '          </div>' +
        '          <div class="df-novo-actions">' +
        '            <a href="/processos" class="df-btn-cancelar" data-spa-link>Cancelar</a>' +
        (usoPlano && usoPlano.limiteAtingido
          ? '<a href="/planos#assinar-pro" class="df-btn-submit-processo" data-spa-link>Assinar Plano Pro para criar mais processos</a>'
          : '<button type="submit" id="df-submit-novo-processo" class="df-btn-submit-processo">Criar processo e gerar link</button>') +
        '          </div>' +
        '        </form>' +
        '      </div>' +
        '      <aside class="df-side-column">' +
        '        <div class="df-summary-card"><h2 class="df-summary-title">Pronto para organizar</h2><p class="df-summary-subtitle">Uma solicitação, um link, tudo no lugar.</p><div class="df-steps-list"><div class="df-step-item"><span class="df-step-badge">1</span><div><p class="df-step-title">Preencha os dados</p><p class="df-step-desc">Identifique o cliente e o processo.</p></div></div><div class="df-step-item"><span class="df-step-badge">2</span><div><p class="df-step-title">Monte o checklist</p><p class="df-step-desc">Escolha o que precisa receber.</p></div></div><div class="df-step-item"><span class="df-step-badge">3</span><div><p class="df-step-title">Compartilhe o link</p><p class="df-step-desc">O cliente envia sem precisar de conta.</p></div></div></div></div>' +
        '        <div class="df-privacy-card"><div class="df-privacy-head"><img src="/assets/icons/lock-card-light.svg" alt="" width="20" height="20" class="df-icon-light" /><img src="/assets/icons/lock-card-dark.svg" alt="" width="20" height="20" class="df-icon-dark" /><h3 class="df-privacy-title">Coleta segura</h3></div><p class="df-privacy-text">Somente quem receber o link poderá enviar os documentos desta solicitação.</p></div>' +
        '      </aside>' +
        '    </div>' +
        '  </div>' +
        '</main>';

      var form = document.getElementById('df-form-novo-processo');
      var selectClienteEl = document.getElementById('select-cliente-existente');
      var linkedPillEl = document.getElementById('df-client-linked-pill');
      var linkedTextEl = document.getElementById('df-client-linked-text');
      var desvincularBtn = document.getElementById('df-btn-desvincular-cliente');
      var matchAlertEl = document.getElementById('df-client-match-alert');
      var matchDescEl = document.getElementById('df-client-match-desc');
      var usarMatchBtn = document.getElementById('df-btn-usar-cliente-encontrado');
      var nomeInputEl = document.getElementById('nomeCliente');
      var telInputEl = document.getElementById('telefoneCliente');
      var emailInputEl = document.getElementById('emailCliente');

      var clienteVinculadoId = null;
      var clienteSugerido = null;

      function normalizarTextoCliente(txt) {
        return String(txt || '')
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ');
      }

      function limparAlertaMatch() {
        clienteSugerido = null;
        if (matchAlertEl) matchAlertEl.classList.add('d-none');
      }

      function vincularClienteExistente(cli) {
        if (!cli) return;
        clienteVinculadoId = String(cli.id);
        if (selectClienteEl) selectClienteEl.value = String(cli.id);
        if (nomeInputEl) nomeInputEl.value = cli.nome || '';
        if (telInputEl) {
          telInputEl.value = cli.telefone || '';
          if (telInputEl.value) global.mascaraTelefone(telInputEl);
        }
        if (emailInputEl) emailInputEl.value = cli.email || '';
        if (linkedTextEl) {
          linkedTextEl.innerHTML = 'Cliente selecionado: <strong>' + esc(cli.nome) + '</strong> · vinculado a este processo';
        }
        if (linkedPillEl) linkedPillEl.classList.remove('d-none');
        limparAlertaMatch();
        aplicarErrosFormulario(form, {});
      }

      function desvincularClienteExistente(limparCampos) {
        clienteVinculadoId = null;
        if (selectClienteEl) selectClienteEl.value = '';
        if (linkedPillEl) linkedPillEl.classList.add('d-none');
        if (limparCampos) {
          if (nomeInputEl) nomeInputEl.value = '';
          if (telInputEl) telInputEl.value = '';
          if (emailInputEl) emailInputEl.value = '';
        }
        limparAlertaMatch();
      }

      function verificarClienteDuplicado() {
        var nomeNorm = normalizarTextoCliente(nomeInputEl ? nomeInputEl.value : '');
        var telDigitos = (telInputEl ? telInputEl.value : '').replace(/\D/g, '');
        var emailNorm = (emailInputEl ? emailInputEl.value : '').trim().toLowerCase();

        var encontrado = null;
        var motivo = '';

        for (var i = 0; i < clientes.length; i++) {
          var cli = clientes[i];
          if (clienteVinculadoId && String(cli.id) === String(clienteVinculadoId)) {
            continue;
          }
          var cliNomeNorm = normalizarTextoCliente(cli.nome);
          var cliTelDigitos = String(cli.telefone || '').replace(/\D/g, '');
          var cliEmailNorm = String(cli.email || '')
            .trim()
            .toLowerCase();

          if (nomeNorm.length >= 3 && cliNomeNorm && cliNomeNorm === nomeNorm) {
            encontrado = cli;
            motivo = 'nome "' + cli.nome + '"';
            break;
          }
          if (
            telDigitos.length >= 8 &&
            cliTelDigitos.length >= 8 &&
            (cliTelDigitos === telDigitos ||
              cliTelDigitos.endsWith(telDigitos) ||
              telDigitos.endsWith(cliTelDigitos))
          ) {
            encontrado = cli;
            motivo = 'WhatsApp/telefone "' + (cli.telefone || telDigitos) + '"';
            break;
          }
          if (emailNorm.length >= 4 && cliEmailNorm && cliEmailNorm === emailNorm) {
            encontrado = cli;
            motivo = 'e-mail "' + cli.email + '"';
            break;
          }
        }

        if (encontrado) {
          clienteSugerido = encontrado;
          var resumoContato = [encontrado.telefone, encontrado.email].filter(Boolean).join(' · ');
          if (matchDescEl) {
            matchDescEl.innerHTML =
              'Já existe um cliente no banco com o mesmo ' +
              esc(motivo) +
              ': <strong>' +
              esc(encontrado.nome) +
              '</strong>' +
              (resumoContato ? ' (' + esc(resumoContato) + ')' : '') +
              '. Clique ao lado para selecioná-lo e carregar suas informações.';
          }
          if (matchAlertEl) matchAlertEl.classList.remove('d-none');
        } else {
          limparAlertaMatch();
        }
      }

      if (selectClienteEl) {
        selectClienteEl.addEventListener('change', function () {
          var idEscolhido = selectClienteEl.value;
          if (!idEscolhido) {
            desvincularClienteExistente(true);
            return;
          }
          var cli = clientes.find(function (c) {
            return String(c.id) === String(idEscolhido);
          });
          if (cli) vincularClienteExistente(cli);
        });
      }

      if (desvincularBtn) {
        desvincularBtn.addEventListener('click', function () {
          desvincularClienteExistente(true);
          if (nomeInputEl) nomeInputEl.focus();
        });
      }

      if (usarMatchBtn) {
        usarMatchBtn.addEventListener('click', function () {
          if (clienteSugerido) {
            vincularClienteExistente(clienteSugerido);
          }
        });
      }

      [nomeInputEl, telInputEl, emailInputEl].forEach(function (inp) {
        if (inp) {
          inp.addEventListener('input', verificarClienteDuplicado);
        }
      });

      if (clienteIdPreSelecionado) {
        var cliPre = clientes.find(function (c) {
          return String(c.id) === String(clienteIdPreSelecionado);
        });
        if (cliPre) vincularClienteExistente(cliPre);
      }

      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var nomeCliente = form.nomeCliente.value.trim();
        var telefoneCliente = form.telefoneCliente.value.trim();
        var emailCliente = form.emailCliente.value.trim();
        var nomeProcesso = form.nomeProcesso.value.trim();
        var docsSelecionados = Array.from(form.querySelectorAll('.checkbox-documento:checked')).map(function (el) {
          return el.value;
        });

        var erros = {};
        if (!nomeCliente) erros.nomeCliente = 'Informe o nome do cliente.';
        if (!nomeProcesso) erros.nomeProcesso = 'Informe o título do processo.';
        aplicarErrosFormulario(form, erros);
        if (Object.keys(erros).length > 0) return;

        if (docsSelecionados.length === 0) {
          global.exibirToastDocFlow('warning', 'Selecione ao menos um documento para a checklist.');
          return;
        }

        var submitBtn = document.getElementById('df-submit-novo-processo');
        if (submitBtn) submitBtn.disabled = true;
        try {
          var payload = {
            nomeCliente: nomeCliente,
            telefoneCliente: telefoneCliente || undefined,
            emailCliente: emailCliente || undefined,
            nomeProcesso: nomeProcesso,
            documentos: docsSelecionados
          };

          if (clienteVinculadoId) {
            payload.clienteId = Number(clienteVinculadoId);
            var cliAtual = clientes.find(function (c) {
              return String(c.id) === String(clienteVinculadoId);
            });
            if (
              cliAtual &&
              ((cliAtual.nome || '') !== nomeCliente ||
                (cliAtual.telefone || '') !== (telefoneCliente || '') ||
                (cliAtual.email || '') !== (emailCliente || ''))
            ) {
              await global.docflowApi.put('/clientes/' + Number(clienteVinculadoId), {
                nome: nomeCliente,
                telefone: telefoneCliente || null,
                email: emailCliente || null
              });
            }
          }

          var res = await global.docflowApi.post('/processos', payload);
          setFlashMessage('success', res.message || 'Processo criado com sucesso!');
          navigateTo('/processos/' + res.processo.id);
        } catch (err) {
          if (err.erros) aplicarErrosFormulario(form, err.erros);
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    } catch (err) {
      root.innerHTML = renderPainelProcessosErrorHtml(err.message);
    }

    afterViewRender('Novo processo');
  }

  function renderPainelProcessosErrorHtml(msg) {
    return (
      '<main class="df-painel-main"><div class="df-container"><div class="df-empty-state"><h2 class="df-empty-title">Não foi possível carregar os dados</h2><p class="df-empty-text">' +
      esc(msg) +
      '</p><a href="/processos" class="df-btn-primary-nav" data-spa-link>Voltar aos processos</a></div></div></main>'
    );
  }

  async function renderEditarProcessoView(processoId) {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Carregando dados do processo para edição...');

    try {
      var results = await Promise.all([
        global.docflowApi.get('/processos/' + processoId),
        global.docflowApi.get('/clientes')
      ]);
      var processo = results[0].processo;
      var usoPlano = results[0].usoPlano || getUsoPlanoAtual();
      var clientes = results[1].clientes || [];

      var isPlanoPro = usoPlano ? usoPlano.isPro : true;
      var limiteDocsGratis = usoPlano && !usoPlano.isPro ? usoPlano.limiteDocumentosPorProcesso : 0;
      var docsAtuais = processo.documentos || [];
      var nomesAtuais = docsAtuais.map(function (d) {
        return d.nomeDocumento;
      });
      var docsRecebidosNomes = new Set(
        docsAtuais
          .filter(function (d) {
            return d.status === 'RECEBIDO';
          })
          .map(function (d) {
            return d.nomeDocumento;
          })
      );

      var todasOpcoes = Array.from(
        new Set(global.DOCFLOW_CONFIG.DOCUMENTOS_SUGERIDOS_PADRAO.concat(nomesAtuais))
      );

      var opcoesClientesHtml = clientes
        .map(function (c) {
          var selected = Number(c.id) === Number(processo.clienteId) ? ' selected' : '';
          var detalhe = c.telefone ? ' · ' + c.telefone : c.email ? ' · ' + c.email : '';
          return '<option value="' + c.id + '"' + selected + '>' + esc(c.nome + detalhe) + '</option>';
        })
        .join('');

      var checklistHtml = todasOpcoes
        .map(function (docNome, idx) {
          var checked = nomesAtuais.indexOf(docNome) !== -1 ? ' checked' : '';
          var travado = docsRecebidosNomes.has(docNome);
          return (
            '<label class="df-doc-check-item" for="edit-doc-' +
            idx +
            '">' +
            '  <input class="df-doc-check-native checkbox-documento" type="checkbox" name="documentos[]" value="' +
            esc(docNome) +
            '" id="edit-doc-' +
            idx +
            '"' +
            checked +
            (travado ? ' disabled data-locked="1"' : '') +
            ' onchange="atualizarResumoChecklist(this)" />' +
            '  <span class="df-doc-check-box" aria-hidden="true"><img src="/assets/icons/check-sm.svg" alt="" width="12" height="12" /></span>' +
            '  <span class="df-doc-check-label">' +
            esc(docNome) +
            (travado ? ' <small class="text-success fw-semibold">(Recebido)</small>' : '') +
            '</span>' +
            '</label>'
          );
        })
        .join('');

      var extraDocHtml = isPlanoPro
        ? '<div class="df-add-doc-row"><div class="df-add-doc-input-wrap"><img src="/assets/icons/plus-muted-light.svg" alt="" width="18" height="18" class="df-icon-light" /><img src="/assets/icons/plus-muted-dark.svg" alt="" width="18" height="18" class="df-icon-dark" /><input type="text" id="novo-documento-input" class="df-add-doc-input" placeholder="Adicionar outro documento" onkeydown="if(event.key===\'Enter\'){event.preventDefault();adicionarDocumentoExtra();}" /></div><button type="button" class="df-btn-add-doc" onclick="adicionarDocumentoExtra()">Adicionar</button></div>'
        : '';

      root.innerHTML =
        '<main class="df-novo-main">' +
        '  <div class="df-container">' +
        '    <a href="/processos/' +
        processo.id +
        '" class="df-back-link" data-spa-link><img src="/assets/icons/back-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/back-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /><span>Voltar aos detalhes do processo</span></a>' +
        '    <header class="df-novo-header"><h1 class="df-novo-title">Editar processo #' +
        esc(processo.numeroExibicao || processo.id) +
        '</h1><p class="df-page-subtitle">Atualize o cliente vinculado, status ou checklist de documentos.</p></header>' +
        '    <div class="df-novo-grid">' +
        '      <div>' +
        '        <form id="df-form-editar-processo" novalidate>' +
        '          <div class="df-form-card">' +
        '            <div class="df-field-group is-first">' +
        '              <label for="edit-nomeProcesso" class="df-label">Título do processo *</label>' +
        '              <input type="text" id="edit-nomeProcesso" name="nomeProcesso" class="df-input" value="' +
        esc(processo.nomeProcesso) +
        '" required />' +
        '            </div>' +
        '            <div class="df-field-row df-field-group">' +
        '              <div>' +
        '                <label for="edit-clienteId" class="df-label">Cliente vinculado *</label>' +
        '                <select id="edit-clienteId" name="clienteId" class="df-select">' +
        opcoesClientesHtml +
        '</select>' +
        '              </div>' +
        '              <div>' +
        '                <label for="edit-status" class="df-label">Status do processo</label>' +
        '                <select id="edit-status" name="status" class="df-select">' +
        '                  <option value="EM_ANDAMENTO"' +
        (processo.status === 'EM_ANDAMENTO' ? ' selected' : '') +
        '>Em andamento</option>' +
        '                  <option value="CONCLUIDO"' +
        (processo.status === 'CONCLUIDO' ? ' selected' : '') +
        '>Concluído</option>' +
        '                </select>' +
        '              </div>' +
        '            </div>' +
        '            <label class="df-remember-row mt-3" for="edit-regenerarToken">' +
        '              <input type="checkbox" id="edit-regenerarToken" name="regenerarToken" class="df-doc-check-native" />' +
        '              <span class="df-doc-check-box" aria-hidden="true"><img src="/assets/icons/check-sm.svg" alt="" width="12" height="12" /></span>' +
        '              <span class="df-remember-text">Gerar novo link público de envio (invalida o anterior)</span>' +
        '            </label>' +
        '            <div class="df-form-divider"></div>' +
        '            <div class="df-form-section-head">' +
        '              <div class="df-form-section-title-wrap"><span class="df-section-num">02</span><h2 class="df-section-title">Checklist de documentos</h2></div>' +
        '              <span id="contador-docs-selecionados" class="df-docs-selected-count">' +
        nomesAtuais.length +
        ' selecionados</span>' +
        '            </div>' +
        '            <div id="lista-documentos-checklist" class="df-docs-checklist-grid" data-max-docs="' +
        (!isPlanoPro ? limiteDocsGratis : '') +
        '">' +
        checklistHtml +
        '</div>' +
        extraDocHtml +
        '          </div>' +
        '          <div class="df-novo-actions">' +
        '            <a href="/processos/' +
        processo.id +
        '" class="df-btn-cancelar" data-spa-link>Cancelar</a>' +
        '            <button type="submit" id="df-btn-salvar-edicao" class="df-btn-submit-processo">Salvar alterações</button>' +
        '          </div>' +
        '        </form>' +
        '      </div>' +
        '      <aside class="df-side-column">' +
        '        <div class="df-privacy-card"><div class="df-privacy-head"><img src="/assets/icons/lock-card-light.svg" alt="" width="20" height="20" class="df-icon-light" /><img src="/assets/icons/lock-card-dark.svg" alt="" width="20" height="20" class="df-icon-dark" /><h3 class="df-privacy-title">Edição segura</h3></div><p class="df-privacy-text">Documentos já recebidos permanecem preservados na checklist enquanto pendentes podem ser adicionados ou removidos.</p></div>' +
        '      </aside>' +
        '    </div>' +
        '  </div>' +
        '</main>';

      var form = document.getElementById('df-form-editar-processo');
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var nomeProcesso = form.nomeProcesso.value.trim();
        if (!nomeProcesso) {
          aplicarErrosFormulario(form, { nomeProcesso: 'O nome do processo é obrigatório.' });
          return;
        }
        var docs = Array.from(form.querySelectorAll('.checkbox-documento:checked')).map(function (el) {
          return el.value;
        });
        if (docs.length === 0) {
          global.exibirToastDocFlow('warning', 'Mantenha ao menos um documento na checklist.');
          return;
        }

        var btn = document.getElementById('df-btn-salvar-edicao');
        btn.disabled = true;
        try {
          var res = await global.docflowApi.put('/processos/' + processo.id, {
            nomeProcesso: nomeProcesso,
            clienteId: Number(form.clienteId.value),
            status: form.status.value,
            regenerarToken: form.regenerarToken.checked,
            documentos: docs
          });
          global.exibirToastDocFlow('success', res.message || 'Processo atualizado com sucesso.');
          navigateTo('/processos/' + processo.id);
        } catch (err) {
          // Toast exibido pela API
        } finally {
          btn.disabled = false;
        }
      });
    } catch (err) {
      root.innerHTML = renderPainelProcessosErrorHtml(err.message);
    }

    afterViewRender('Editar processo');
  }

  /* ========================================================================
     5. DETALHE DO PROCESSO (CHECKLIST, DOWNLOAD DECIFRADO, REJEIÇÃO, LEMBRETES)
     ======================================================================== */

  async function renderDetalheProcessoView(processoId) {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Carregando detalhes do processo...');

    try {
      var res = await global.docflowApi.get('/processos/' + processoId);
      var processo = res.processo;
      var usoPlano = res.usoPlano || getUsoPlanoAtual();
      var empresaAtual = getEmpresaAtual();
      var isPro = (usoPlano && usoPlano.isPro) || (empresaAtual && empresaAtual.plano === 'PRO');

      var notifyHtml = '';
      if (state.lastRejectionNotice && String(state.lastRejectionNotice.processoId) === String(processo.id)) {
        var nr = state.lastRejectionNotice;
        var linkPublicoReenvio =
          processo.tokenAcesso && global.location
            ? global.location.origin + '/upload/' + processo.tokenAcesso
            : processo.linkPublico || '';
        var foneReenvio = global.formatarTelefoneWhatsappDocFlow
          ? global.formatarTelefoneWhatsappDocFlow(
              (processo.cliente && processo.cliente.telefone) || nr.clienteTelefone,
              nr.linkWhatsapp
            )
          : '';
        var hrefWhatsappReenvio = '';
        if (foneReenvio) {
          var textoWhatsappReenvio = encodeURIComponent(
            'Olá ' +
              (nr.clienteNome || (processo.cliente && processo.cliente.nome) || '') +
              ', precisamos do reenvio do documento "' +
              (nr.documentoNome || '') +
              '" do processo "' +
              (processo.nomeProcesso || '') +
              '". Envie pelo link seguro: ' +
              linkPublicoReenvio
          );
          hrefWhatsappReenvio = 'https://wa.me/' + foneReenvio + '?text=' + textoWhatsappReenvio;
        } else if (nr.linkWhatsapp) {
          hrefWhatsappReenvio = nr.linkWhatsapp;
        }

        notifyHtml =
          '<div id="df-rejection-notify-bar" class="df-notify-bar">' +
          '  <div class="df-notify-bar-text"><strong>Reenvio solicitado para "' +
          esc(nr.documentoNome) +
          '":</strong> ' +
          (nr.emailEnviadoAutomaticamente
            ? 'E-mail enviado automaticamente para ' + esc(nr.clienteEmail) + '.'
            : hrefWhatsappReenvio || nr.linkEmail
            ? 'Avise ' + esc(nr.clienteNome) + ' pelos canais abaixo para enviar o documento correto.'
            : 'Este cliente não possui WhatsApp nem e-mail cadastrados. Copie o link do processo ao lado.') +
          '</div>' +
          (hrefWhatsappReenvio || nr.linkEmail
            ? '<div class="df-notify-bar-actions">' +
              (hrefWhatsappReenvio
                ? '<a href="' +
                  esc(hrefWhatsappReenvio) +
                  '" target="_blank" rel="noopener noreferrer" class="df-notify-btn js-dismiss-rejection-notify"><img src="/assets/icons/chat-light.svg" alt="" width="15" height="15" class="df-icon-light" /><img src="/assets/icons/chat-dark.svg" alt="" width="15" height="15" class="df-icon-dark" /><span>Notificar no WhatsApp</span></a>'
                : '') +
              (nr.linkEmail
                ? '<a href="' +
                  esc(nr.linkEmail) +
                  '" class="df-notify-btn js-dismiss-rejection-notify"><img src="/assets/icons/mail-light.svg" alt="" width="15" height="15" class="df-icon-light" /><img src="/assets/icons/mail-dark.svg" alt="" width="15" height="15" class="df-icon-dark" /><span>Notificar por E-mail</span></a>'
                : '') +
              '</div>'
            : '') +
          '</div>';
      }

      var statusPill =
        processo.status === 'CONCLUIDO'
          ? '<span class="df-detalhe-status-pill is-concluido"><img src="/assets/icons/check-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/check-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /><span>Concluído</span></span>'
          : '<span class="df-detalhe-status-pill is-andamento"><img src="/assets/icons/clock-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/clock-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /><span>Em andamento</span></span>';

      var docsRowsHtml = (processo.documentos || [])
        .map(function (doc) {
          var iconHtml =
            doc.status === 'RECEBIDO'
              ? '<img src="/assets/icons/doc-green-light.svg" alt="" width="19" height="19" class="df-icon-light" /><img src="/assets/icons/doc-green-dark.svg" alt="" width="19" height="19" class="df-icon-dark" />'
              : '<img src="/assets/icons/doc-nav-light.svg" alt="" width="19" height="19" class="df-icon-light" /><img src="/assets/icons/doc-nav-dark.svg" alt="" width="19" height="19" class="df-icon-dark" />';

          var badgeHtml =
            doc.status === 'RECEBIDO'
              ? '<span class="df-doc-badge is-recebido">Recebido</span>'
              : '<span class="df-doc-badge is-pendente">Pendente</span>';

          var fileHtml =
            doc.status === 'RECEBIDO' && doc.arquivoNome ? esc(doc.arquivoNome) : 'Aguardando o cliente';

          var acoesHtml = '';
          if (doc.status === 'RECEBIDO') {
            acoesHtml +=
              '<button type="button" class="df-btn-download-sm js-doc-download" data-doc-id="' +
              doc.id +
              '" data-filename="' +
              esc(doc.arquivoNome || doc.nomeDocumento) +
              '" title="Baixar documento" aria-label="Baixar ' +
              esc(doc.nomeDocumento) +
              '"><img src="/assets/icons/download-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/download-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /></button>' +
              '<button type="button" class="df-btn-reject-sm js-doc-reject" data-doc-id="' +
              doc.id +
              '" data-doc-nome="' +
              esc(doc.nomeDocumento) +
              '" title="Documento incorreto — solicitar reenvio"><i class="bi bi-arrow-counterclockwise"></i></button>';
          }

          return (
            '<div class="df-checklist-row">' +
            '  <div class="df-checklist-doc">' +
            iconHtml +
            '<span class="df-checklist-doc-name" title="' +
            esc(doc.nomeDocumento) +
            '">' +
            esc(doc.nomeDocumento) +
            '</span></div>' +
            '  <div>' +
            badgeHtml +
            '</div>' +
            '  <div class="df-checklist-file" title="' +
            esc(doc.arquivoNome || '') +
            '">' +
            fileHtml +
            '</div>' +
            '  <div class="df-checklist-action">' +
            acoesHtml +
            '</div>' +
            '</div>'
          );
        })
        .join('');

      var shareDataJson = esc(
        JSON.stringify({
          id: processo.id,
          numeroExibicao: processo.numeroExibicao || processo.id,
          nomeProcesso: processo.nomeProcesso,
          clienteNome: processo.cliente ? processo.cliente.nome : 'Cliente',
          clienteTelefone: (processo.cliente && processo.cliente.telefone) || '',
          clienteEmail: (processo.cliente && processo.cliente.email) || '',
          tokenAcesso: processo.tokenAcesso,
          linkPublico: processo.linkPublico || '',
          linkWhatsapp: processo.linkWhatsapp || '',
          linkEmail: processo.linkEmail || '',
          status: processo.status
        })
      );

      var sideCardHtml =
        processo.status === 'CONCLUIDO'
          ? '<div class="df-side-status-card">' +
            '  <div class="df-side-icon-box is-success"><img src="/assets/icons/check-lg-light.svg" alt="" width="20" height="20" class="df-icon-light" /><img src="/assets/icons/check-lg-dark.svg" alt="" width="20" height="20" class="df-icon-dark" /></div>' +
            '  <h2 class="df-side-status-title">Tudo recebido. Tudo organizado.</h2>' +
            '  <p class="df-side-status-desc">Os documentos já estão disponíveis para consulta e download.</p>' +
            '  <div class="df-side-info-box"><p class="df-side-info-title">Link de envio encerrado</p><p class="df-side-info-sub">Novos arquivos não podem ser enviados.</p></div>' +
            (isPro
              ? '<button type="button" id="df-btn-download-all" class="df-btn-side-primary"><img src="/assets/icons/download-white.svg" alt="" width="17" height="17" /><span>Baixar todos os documentos</span></button>'
              : '<a href="/planos#assinar-pro" class="df-btn-side-primary is-upgrade" data-spa-link><i class="bi bi-lock-fill"></i><span>Baixar todos em 1 clique (Pro)</span></a><p class="df-side-upgrade-note">No Plano Gratuito, faça o download individual na lista ao lado ou assine o <a href="/planos#assinar-pro" data-spa-link>Plano Pro (R$ 59,90/mês)</a>.</p>') +
            '</div>'
          : '<div class="df-side-status-card">' +
            '  <div class="df-side-icon-box is-brand"><img src="/assets/icons/link-light.svg" alt="" width="20" height="20" class="df-icon-light" /><img src="/assets/icons/link-dark.svg" alt="" width="20" height="20" class="df-icon-dark" /></div>' +
            '  <h2 class="df-side-status-title">Compartilhe a solicitação</h2>' +
            '  <p class="df-side-status-desc">Envie o link para ' +
            esc(processo.cliente ? processo.cliente.nome : 'seu cliente') +
            '.<br />Ele não precisa criar uma conta.</p>' +
            '  <div class="df-side-info-box"><p class="df-side-info-title">Link exclusivo deste processo</p><p class="df-side-info-sub">Ativo enquanto a coleta estiver aberta.</p></div>' +
            '  <button type="button" id="df-btn-share-detail" class="df-btn-side-primary" data-share="' +
            shareDataJson +
            '"><img src="/assets/icons/share-white.svg" alt="" width="17" height="17" /><span>Compartilhar processo</span></button>' +
            '</div>';

      root.innerHTML =
        '<main class="df-novo-main">' +
        '  <div class="df-container">' +
        '    <a href="/processos" class="df-back-link" data-spa-link><img src="/assets/icons/back-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/back-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /><span>Voltar aos processos</span></a>' +
        consumeFlashAlertHtml() +
        notifyHtml +
        '    <header class="df-detalhe-header">' +
        '      <div><h1 class="df-novo-title">' +
        esc(processo.nomeProcesso) +
        '</h1><p class="df-detalhe-meta">Processo #' +
        esc(processo.numeroExibicao || processo.id) +
        '  ·  Criado em ' +
        esc(processo.dataCriacaoFormatada || formatarDataBR(processo.createdAt)) +
        '</p></div>' +
        '      <div class="df-detalhe-header-actions">' +
        statusPill +
        '        <button type="button" id="df-btn-delete-detalhe" class="df-btn-delete-detalhe"><i class="bi bi-trash3"></i><span>Apagar processo</span></button>' +
        '      </div>' +
        '    </header>' +
        '    <section class="df-resumo-card" aria-label="Resumo do processo">' +
        '      <div class="df-resumo-grid">' +
        '        <div><span class="df-resumo-label">CLIENTE</span><p class="df-resumo-cliente">' +
        esc(processo.cliente ? processo.cliente.nome : 'Cliente') +
        '</p></div>' +
        '        <div><span class="df-resumo-label">WHATSAPP</span><p class="df-resumo-contato">' +
        esc((processo.cliente && processo.cliente.telefone) || '—') +
        '</p></div>' +
        '        <div><span class="df-resumo-label">E-MAIL</span><p class="df-resumo-contato">' +
        esc((processo.cliente && processo.cliente.email) || '—') +
        '</p></div>' +
        '      </div>' +
        '      <div class="df-resumo-progress-row">' +
        '        <span class="df-resumo-progress-label">' +
        (processo.documentosRecebidos || 0) +
        ' de ' +
        (processo.totalDocumentos || 0) +
        ' documentos recebidos</span>' +
        '        <div class="df-resumo-progress-track"><div class="df-resumo-progress-fill" data-progress="' +
        (processo.progresso || 0) +
        '"></div></div>' +
        '        <span class="df-resumo-progress-pct ' +
        (processo.status === 'CONCLUIDO' ? 'is-concluido' : '') +
        '">' +
        (processo.progresso || 0) +
        '%</span>' +
        '      </div>' +
        '    </section>' +
        '    <div class="df-detalhe-grid">' +
        '      <section class="df-checklist-card" aria-label="Checklist de documentos">' +
        '        <div class="df-checklist-head"><h2 class="df-section-title">Documentos solicitados</h2><span class="df-checklist-count">' +
        (processo.totalDocumentos || 0) +
        ' ' +
        (processo.totalDocumentos === 1 ? 'documento' : 'documentos') +
        '</span></div>' +
        '        <div class="df-checklist-thead" aria-hidden="true"><span class="df-table-col-label">DOCUMENTO</span><span class="df-table-col-label">STATUS</span><span class="df-table-col-label">' +
        (processo.status === 'CONCLUIDO' || processo.documentosRecebidos > 0 ? 'ARQUIVO RECEBIDO' : 'RECEBIMENTO') +
        '</span><span></span></div>' +
        '        <div class="df-checklist-body">' +
        docsRowsHtml +
        '</div>' +
        '      </section>' +
        '      <aside id="compartilhar">' +
        sideCardHtml +
        '      </aside>' +
        '    </div>' +
        '  </div>' +
        '</main>';

      var notifyBarEl = document.getElementById('df-rejection-notify-bar');
      root.querySelectorAll('.js-dismiss-rejection-notify').forEach(function (linkBtn) {
        linkBtn.addEventListener('click', function () {
          state.lastRejectionNotice = null;
          if (notifyBarEl && notifyBarEl.parentNode) {
            notifyBarEl.parentNode.removeChild(notifyBarEl);
          }
        });
      });

      var shareBtn = document.getElementById('df-btn-share-detail');
      if (shareBtn) {
        shareBtn.addEventListener('click', function () {
          global.abrirModalCompartilhar(JSON.parse(shareBtn.dataset.share));
        });
      }

      var delBtn = document.getElementById('df-btn-delete-detalhe');
      if (delBtn) {
        delBtn.addEventListener('click', async function () {
          var ok = await global.confirmarAcaoDocFlow({
            titulo: 'Apagar processo #' + (processo.numeroExibicao || processo.id),
            mensagem: 'Tem certeza que deseja apagar este processo? Todos os documentos vinculados serão removidos.',
            textoConfirmar: 'Apagar processo',
            perigo: true
          });
          if (!ok) return;
          try {
            var delRes = await global.docflowApi.delete('/processos/' + processo.id);
            global.exibirToastDocFlow('success', delRes.message || 'Processo excluído.');
            navigateTo('/processos');
          } catch (err) {}
        });
      }

      var btnDownloadAll = document.getElementById('df-btn-download-all');
      if (btnDownloadAll) {
        btnDownloadAll.addEventListener('click', async function () {
          var btns = Array.from(root.querySelectorAll('.js-doc-download'));
          for (var i = 0; i < btns.length; i++) {
            var docId = btns[i].dataset.docId;
            var nome = btns[i].dataset.filename;
            await global.docflowApi.download('/processos/' + processo.id + '/documentos/' + docId + '/download', nome);
          }
        });
      }

      root.querySelectorAll('.js-doc-download').forEach(function (btn) {
        btn.addEventListener('click', function () {
          global.docflowApi.download(
            '/processos/' + processo.id + '/documentos/' + btn.dataset.docId + '/download',
            btn.dataset.filename
          );
        });
      });

      root.querySelectorAll('.js-doc-reject').forEach(function (btn) {
        btn.addEventListener('click', function () {
          abrirModalRejeicaoDocumento(processo.id, btn.dataset.docId, btn.dataset.docNome, function () {
            renderDetalheProcessoView(processo.id);
          });
        });
      });
    } catch (err) {
      root.innerHTML = renderPainelProcessosErrorHtml(err.message);
    }

    afterViewRender('Detalhes do Processo');
  }

  function abrirModalRejeicaoDocumento(processoId, docId, docNome, onSuccess) {
    global.abrirModalCrudDocFlow({
      titulo: 'Solicitar reenvio do documento',
      subtitulo: 'O item "' + docNome + '" voltará para PENDENTE e o processo será reaberto.',
      conteudoHtml:
        '<form id="df-form-rejeitar-doc">' +
        '  <div class="df-field-group is-first">' +
        '    <label for="rej-motivo" class="df-label">Motivo da rejeição (opcional)</label>' +
        '    <input type="text" id="rej-motivo" name="motivo" class="df-input" placeholder="Ex.: Imagem ilegível ou documento vencido" />' +
        '  </div>' +
        '  <div class="df-modal-card-actions">' +
        '    <button type="button" class="df-btn-cancelar" onclick="fecharModalCrudDocFlow()">Cancelar</button>' +
        '    <button type="submit" class="df-btn-danger-solid">Solicitar reenvio</button>' +
        '  </div>' +
        '</form>'
    });

    var form = document.getElementById('df-form-rejeitar-doc');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        var endpoint = processoId
          ? '/processos/' + processoId + '/documentos/' + docId + '/rejeitar'
          : '/documentos/' + docId + '/rejeitar';
        var res = await global.docflowApi.post(endpoint, { motivo: form.motivo.value.trim() });
        state.lastRejectionNotice = res.notificacaoRejeicao || null;
        global.fecharModalCrudDocFlow();
        global.exibirToastDocFlow('warning', res.message || 'Reenvio solicitado ao cliente.');
        if (onSuccess) onSuccess(res);
      } catch (err) {}
    });
  }

  /* ========================================================================
     6. ENTIDADE CLIENTES — GESTÃO DINÂMICA STITCH (/clientes)
     ======================================================================== */

  function obterIniciaisCliente(nome) {
    var partes = String(nome || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (partes.length === 0) return 'CL';
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  }

  function formatarAtividadeStitch(isoDate) {
    if (!isoDate) return '—';
    var d = new Date(isoDate);
    if (isNaN(d.getTime())) return '—';

    var agora = new Date();
    var hojeInicio = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    var ontemInicio = new Date(hojeInicio.getTime() - 86400000);
    var horaStr = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');

    if (d >= hojeInicio) {
      return 'Hoje às ' + horaStr;
    }
    if (d >= ontemInicio) {
      return 'Ontem às ' + horaStr;
    }

    var meses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    var dia = String(d.getDate()).padStart(2, '0');
    return dia + ' de ' + meses[d.getMonth()] + ', ' + horaStr;
  }

  async function renderClientesView() {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Carregando clientes...');

    var urlParams = new URLSearchParams(global.location.search);
    var buscaInicial = urlParams.get('busca') || '';

    try {
      var results = await Promise.all([
        global.docflowApi.get('/clientes'),
        global.docflowApi.get('/processos').catch(function () {
          return { processos: [] };
        })
      ]);

      var clientesRaw = (results[0] && results[0].clientes) || [];
      var processosRaw = (results[1] && results[1].processos) || [];

      var processosPorId = {};
      var processosPorCliente = {};
      processosRaw.forEach(function (proc) {
        processosPorId[String(proc.id)] = proc;
        var cid = proc.clienteId != null ? String(proc.clienteId) : '';
        if (cid) {
          if (!processosPorCliente[cid]) processosPorCliente[cid] = [];
          processosPorCliente[cid].push(proc);
        }
      });

      var avatarVariantes = ['is-blue', 'is-violet', 'is-teal', 'is-amber', 'is-pink'];

      var clientesEnriquecidos = clientesRaw.map(function (cli, idx) {
        var cid = String(cli.id);
        var procsDiretos = Array.isArray(cli.processos) ? cli.processos : [];
        var procsMapa = processosPorCliente[cid] || [];

        var processosMesclados =
          procsMapa.length > 0
            ? procsMapa.map(function (p) {
                return p;
              })
            : procsDiretos.map(function (p) {
                var completo = processosPorId[String(p.id)];
                return completo ? completo : p;
              });

        // Garante que cada processo tenha campos padronizados mesmo se vier apenas de /clientes
        var processosNorm = processosMesclados.map(function (p) {
          var completo = processosPorId[String(p.id)] || {};
          var totalDocs = Number(
            p.totalDocumentos != null
              ? p.totalDocumentos
              : completo.totalDocumentos != null
              ? completo.totalDocumentos
              : 0
          );
          var recDocs = Number(
            p.documentosRecebidos != null
              ? p.documentosRecebidos
              : completo.documentosRecebidos != null
              ? completo.documentosRecebidos
              : 0
          );
          var pendDocs = Number(
            p.documentosPendentes != null
              ? p.documentosPendentes
              : completo.documentosPendentes != null
              ? completo.documentosPendentes
              : Math.max(0, totalDocs - recDocs)
          );
          return {
            id: p.id,
            numeroExibicao: p.numeroExibicao || completo.numeroExibicao || p.id,
            nomeProcesso: p.nomeProcesso || completo.nomeProcesso || 'Processo',
            status: p.status || completo.status || 'EM_ANDAMENTO',
            totalDocumentos: totalDocs,
            documentosRecebidos: recDocs,
            documentosPendentes: pendDocs,
            createdAt: p.createdAt || completo.createdAt || cli.createdAt,
            updatedAt: p.updatedAt || completo.updatedAt || p.createdAt || cli.updatedAt,
            dataConclusao: p.dataConclusao || completo.dataConclusao || null
          };
        });

        var processosAtivos = processosNorm.filter(function (p) {
          return p.status !== 'CONCLUIDO';
        });

        var ultimaDataMs = new Date(cli.updatedAt || cli.createdAt || 0).getTime() || 0;
        var ultimoSubtexto = 'Cadastro registrado';
        var ultimoProcRef = null;

        processosNorm.forEach(function (p) {
          var ts = new Date(p.updatedAt || p.createdAt || 0).getTime() || 0;
          if (ts >= ultimaDataMs) {
            ultimaDataMs = ts;
            ultimoProcRef = p;
          }
        });

        if (ultimoProcRef) {
          if (ultimoProcRef.status === 'CONCLUIDO') {
            ultimoSubtexto = 'Processo #' + ultimoProcRef.numeroExibicao + ' concluído';
          } else if (ultimoProcRef.documentosRecebidos > 0) {
            ultimoSubtexto =
              'Processo #' +
              ultimoProcRef.numeroExibicao +
              ' · ' +
              ultimoProcRef.documentosRecebidos +
              '/' +
              ultimoProcRef.totalDocumentos +
              ' docs';
          } else {
            ultimoSubtexto = 'Aguardando documentos · #' + ultimoProcRef.numeroExibicao;
          }
        } else if (cli.updatedAt && cli.createdAt && cli.updatedAt !== cli.createdAt) {
          ultimoSubtexto = 'Dados do cadastro atualizados';
        }

        return {
          id: cli.id,
          nome: cli.nome || '',
          cpf: cli.cpf || '',
          email: cli.email || '',
          telefone: cli.telefone || '',
          createdAt: cli.createdAt,
          updatedAt: cli.updatedAt,
          avatarClasse: avatarVariantes[(Number(cli.id) || idx) % avatarVariantes.length],
          iniciais: obterIniciaisCliente(cli.nome),
          processos: processosNorm,
          processosAtivosCount: processosAtivos.length,
          processosTotalCount: processosNorm.length,
          aguardandoCount: processosAtivos.filter(function (p) {
            return p.documentosRecebidos === 0;
          }).length,
          ultimaAtividadeMs: ultimaDataMs,
          ultimaAtividadeIso: ultimaDataMs ? new Date(ultimaDataMs).toISOString() : cli.createdAt,
          ultimaAtividadeSub: ultimoSubtexto
        };
      });

      // KPIs reais derivados dos processos e clientes carregados
      var agora = new Date();
      var mesAtual = agora.getMonth();
      var anoAtual = agora.getFullYear();

      var kpiTotalClientes = clientesEnriquecidos.length;
      var kpiProcessosAtivos = processosRaw.filter(function (p) {
        return p.status !== 'CONCLUIDO';
      }).length;
      var kpiAguardandoColeta = processosRaw.filter(function (p) {
        return p.status !== 'CONCLUIDO' && Number(p.documentosRecebidos || 0) < Number(p.totalDocumentos || 1);
      }).length;
      var kpiConcluidosMes = processosRaw.filter(function (p) {
        if (p.status !== 'CONCLUIDO') return false;
        var dt = new Date(p.dataConclusao || p.updatedAt || p.createdAt);
        return !isNaN(dt.getTime()) && dt.getMonth() === mesAtual && dt.getFullYear() === anoAtual;
      }).length;

      // Fallback caso /processos retorne vazio mas clientes tenham processos embutidos
      if (processosRaw.length === 0 && clientesEnriquecidos.length > 0) {
        kpiProcessosAtivos = clientesEnriquecidos.reduce(function (acc, c) {
          return acc + c.processosAtivosCount;
        }, 0);
        kpiAguardandoColeta = kpiProcessosAtivos;
      }

      var totalComAtivos = clientesEnriquecidos.filter(function (c) {
        return c.processosAtivosCount > 0;
      }).length;
      var totalSemProcessos = clientesEnriquecidos.filter(function (c) {
        return c.processosTotalCount === 0;
      }).length;

      var state = {
        busca: buscaInicial,
        filtro: 'all',
        ordem: 'recentes',
        modo: 'list',
        pagina: 1,
        porPagina: 5,
        expandidos: {}
      };

      root.innerHTML =
        '<main class="df-painel-main">' +
        '  <div class="df-container">' +
        consumeFlashAlertHtml() +
        '    <div class="df-stitch-clientes-page">' +
        '      <section class="df-stitch-header-row">' +
        '        <div>' +
        '          <div class="df-stitch-eyebrow-pill">' +
        '            <span class="df-stitch-pulse-dot" aria-hidden="true"></span>' +
        '            <span>Entidade Relacionada</span>' +
        '          </div>' +
        '          <h1 class="df-stitch-page-title">Clientes</h1>' +
        '          <p class="df-stitch-page-subtitle">Gerencie a base de clientes vinculados aos processos da sua empresa.</p>' +
        '        </div>' +
        '        <div class="df-stitch-auto-notice">' +
        '          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '            <circle cx="12" cy="12" r="10"></circle>' +
        '            <line x1="12" y1="16" x2="12" y2="12"></line>' +
        '            <line x1="12" y1="8" x2="12.01" y2="8"></line>' +
        '          </svg>' +
        '          <span>Clientes são vinculados e gerados automaticamente ao criar um novo processo.</span>' +
        '        </div>' +
        '      </section>' +
        '      <section class="df-stitch-kpi-grid" aria-label="Resumo da base de clientes">' +
        '        <article class="df-stitch-kpi-card">' +
        '          <div class="df-stitch-kpi-icon is-blue">' +
        '            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>' +
        '              <circle cx="9" cy="7" r="4"></circle>' +
        '              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>' +
        '              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>' +
        '            </svg>' +
        '          </div>' +
        '          <div>' +
        '            <p class="df-stitch-kpi-label">Total de Clientes</p>' +
        '            <p class="df-stitch-kpi-value">' +
        kpiTotalClientes +
        ' <span class="df-stitch-kpi-sub">' +
        (kpiTotalClientes === 1 ? 'cadastrado' : 'cadastrados') +
        '</span></p>' +
        '          </div>' +
        '        </article>' +
        '        <article class="df-stitch-kpi-card">' +
        '          <div class="df-stitch-kpi-icon is-emerald">' +
        '            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>' +
        '            </svg>' +
        '          </div>' +
        '          <div>' +
        '            <p class="df-stitch-kpi-label">Processos em Andamento</p>' +
        '            <p class="df-stitch-kpi-value">' +
        kpiProcessosAtivos +
        ' <span class="df-stitch-kpi-sub">' +
        (kpiProcessosAtivos === 1 ? 'ativo' : 'ativos') +
        '</span></p>' +
        '          </div>' +
        '        </article>' +
        '        <article class="df-stitch-kpi-card">' +
        '          <div class="df-stitch-kpi-icon is-amber">' +
        '            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '              <circle cx="12" cy="12" r="10"></circle>' +
        '              <polyline points="12 6 12 12 16 14"></polyline>' +
        '            </svg>' +
        '          </div>' +
        '          <div>' +
        '            <p class="df-stitch-kpi-label">Aguardando Coleta</p>' +
        '            <p class="df-stitch-kpi-value">' +
        kpiAguardandoColeta +
        ' <span class="df-stitch-kpi-sub">' +
        (kpiAguardandoColeta === 1 ? 'pendente' : 'pendentes') +
        '</span></p>' +
        '          </div>' +
        '        </article>' +
        '        <article class="df-stitch-kpi-card">' +
        '          <div class="df-stitch-kpi-icon is-purple">' +
        '            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '              <path d="M9 11l3 3L22 4"></path>' +
        '              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>' +
        '            </svg>' +
        '          </div>' +
        '          <div>' +
        '            <p class="df-stitch-kpi-label">Concluídos este mês</p>' +
        '            <p class="df-stitch-kpi-value">' +
        kpiConcluidosMes +
        ' <span class="df-stitch-kpi-sub">' +
        (kpiConcluidosMes === 1 ? 'finalizado' : 'finalizados') +
        '</span></p>' +
        '          </div>' +
        '        </article>' +
        '      </section>' +
        '      <section class="df-stitch-glass-panel df-stitch-toolbar" aria-label="Filtros e pesquisa de clientes">' +
        '        <div class="df-stitch-toolbar-left">' +
        '          <div class="df-stitch-search-wrap">' +
        '            <span class="df-stitch-search-icon">' +
        '              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '                <circle cx="11" cy="11" r="8"></circle>' +
        '                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>' +
        '              </svg>' +
        '            </span>' +
        '            <input type="text" id="client-search-input" class="df-stitch-search-input" placeholder="Buscar por nome, e-mail ou telefone..." value="' +
        esc(buscaInicial) +
        '" />' +
        '          </div>' +
        '          <div class="df-stitch-filter-pills" role="group" aria-label="Filtrar por situação">' +
        '            <button type="button" class="df-stitch-pill-btn is-active" data-filter="all">' +
        '              <span>Todos</span>' +
        '              <span class="df-stitch-pill-count">' +
        kpiTotalClientes +
        '</span>' +
        '            </button>' +
        '            <button type="button" class="df-stitch-pill-btn" data-filter="active">' +
        '              <span>Com processos ativos</span>' +
        '              <span class="df-stitch-pill-count">' +
        totalComAtivos +
        '</span>' +
        '            </button>' +
        '            <button type="button" class="df-stitch-pill-btn" data-filter="empty">' +
        '              <span>Sem processos</span>' +
        '              <span class="df-stitch-pill-count">' +
        totalSemProcessos +
        '</span>' +
        '            </button>' +
        '          </div>' +
        '        </div>' +
        '        <div class="df-stitch-toolbar-right">' +
        '          <select id="client-sort-select" class="df-stitch-sort-select" aria-label="Ordenar clientes">' +
        '            <option value="recentes">Ordenar por: Mais recentes</option>' +
        '            <option value="nome">Ordenar por: Nome (A-Z)</option>' +
        '            <option value="processos">Ordenar por: Mais processos</option>' +
        '          </select>' +
        '          <div class="df-stitch-toolbar-divider" aria-hidden="true"></div>' +
        '          <div class="df-stitch-view-toggle" role="group" aria-label="Modo de visualização">' +
        '            <button type="button" id="view-list-btn" class="df-stitch-view-btn is-active" data-mode="list" title="Visualização em Lista">' +
        '              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '                <line x1="8" y1="6" x2="21" y2="6"></line>' +
        '                <line x1="8" y1="12" x2="21" y2="12"></line>' +
        '                <line x1="8" y1="18" x2="21" y2="18"></line>' +
        '                <line x1="3" y1="6" x2="3.01" y2="6"></line>' +
        '                <line x1="3" y1="12" x2="3.01" y2="12"></line>' +
        '                <line x1="3" y1="18" x2="3.01" y2="18"></line>' +
        '              </svg>' +
        '            </button>' +
        '            <button type="button" id="view-grid-btn" class="df-stitch-view-btn" data-mode="grid" title="Visualização em Grade">' +
        '              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '                <rect x="3" y="3" width="7" height="7"></rect>' +
        '                <rect x="14" y="3" width="7" height="7"></rect>' +
        '                <rect x="14" y="14" width="7" height="7"></rect>' +
        '                <rect x="3" y="14" width="7" height="7"></rect>' +
        '              </svg>' +
        '            </button>' +
        '          </div>' +
        '        </div>' +
        '      </section>' +
        '      <section class="df-stitch-glass-panel df-stitch-table-card" id="df-stitch-clientes-container"></section>' +
        '    </div>' +
        '  </div>' +
        '</main>';

      var containerEl = document.getElementById('df-stitch-clientes-container');
      var searchInput = document.getElementById('client-search-input');
      var sortSelect = document.getElementById('client-sort-select');
      var filterBtns = root.querySelectorAll('.df-stitch-pill-btn[data-filter]');
      var viewBtns = root.querySelectorAll('.df-stitch-view-btn[data-mode]');

      function obterListaFiltrada() {
        var termo = state.busca.trim().toLowerCase();
        var lista = clientesEnriquecidos.filter(function (cli) {
          if (state.filtro === 'active' && cli.processosAtivosCount === 0) return false;
          if (state.filtro === 'empty' && cli.processosTotalCount > 0) return false;

          if (!termo) return true;
          var textoBusca = [cli.nome, cli.email, cli.telefone, cli.cpf].join(' ').toLowerCase();
          return textoBusca.indexOf(termo) !== -1;
        });

        lista.sort(function (a, b) {
          if (state.ordem === 'nome') {
            return a.nome.localeCompare(b.nome, 'pt-BR');
          }
          if (state.ordem === 'processos') {
            if (b.processosTotalCount !== a.processosTotalCount) {
              return b.processosTotalCount - a.processosTotalCount;
            }
            return b.ultimaAtividadeMs - a.ultimaAtividadeMs;
          }
          return b.ultimaAtividadeMs - a.ultimaAtividadeMs;
        });

        return lista;
      }

      function renderDrawerHtml(cli) {
        var cardsHtml = cli.processos
          .map(function (proc) {
            var isDone = proc.status === 'CONCLUIDO';
            var badgeClasse = isDone ? 'is-done' : 'is-pending';
            var badgeTexto = isDone
              ? 'Concluído'
              : proc.documentosRecebidos > 0
              ? 'Em andamento'
              : 'Aguardando';
            return (
              '<a href="/processos/' +
              proc.id +
              '" class="df-stitch-mini-card" data-spa-link>' +
              '  <div>' +
              '    <p class="df-stitch-mini-title">#' +
              esc(proc.numeroExibicao) +
              ' &bull; ' +
              esc(proc.nomeProcesso) +
              '</p>' +
              '    <p class="df-stitch-mini-sub">' +
              proc.documentosRecebidos +
              ' de ' +
              proc.totalDocumentos +
              ' documentos recebidos</p>' +
              '  </div>' +
              '  <span class="df-stitch-mini-badge ' +
              badgeClasse +
              '">' +
              badgeTexto +
              '</span>' +
              '</a>'
            );
          })
          .join('');

        return (
          '<div class="df-stitch-drawer-head">' +
          '  <span class="df-stitch-drawer-title">Processos vinculados a ' +
          esc(cli.nome) +
          ':</span>' +
          '  <a href="/processos?busca=' +
          encodeURIComponent(cli.nome) +
          '" class="df-stitch-drawer-link" data-spa-link>Ver no módulo de processos &rarr;</a>' +
          '</div>' +
          '<div class="df-stitch-drawer-grid">' +
          cardsHtml +
          '</div>'
        );
      }

      function renderProcessBadgeHtml(cli, expandido) {
        if (cli.processosTotalCount === 0) {
          return (
            '<span class="df-stitch-proc-empty">' +
            '  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '    <line x1="5" y1="12" x2="19" y2="12"></line>' +
            '  </svg>' +
            '  <span>Sem processo ativo</span>' +
            '</span>'
          );
        }

        var isAmber = cli.processosAtivosCount > 0 && cli.aguardandoCount === cli.processosAtivosCount;
        var labelProc = '';
        if (cli.processosAtivosCount > 0) {
          labelProc =
            cli.processosAtivosCount +
            ' ' +
            (cli.processosAtivosCount === 1 ? 'processo ativo' : 'processos ativos');
        } else {
          labelProc =
            cli.processosTotalCount +
            ' ' +
            (cli.processosTotalCount === 1 ? 'processo concluído' : 'processos concluídos');
        }

        return (
          '<button type="button" class="df-stitch-proc-btn' +
          (isAmber ? ' is-amber' : '') +
          (expandido ? ' is-expanded' : '') +
          ' js-toggle-drawer" data-client-id="' +
          cli.id +
          '">' +
          '  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>' +
          '  </svg>' +
          '  <span>' +
          labelProc +
          '</span>' +
          '  <svg class="df-stitch-proc-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '    <polyline points="9 18 15 12 9 6"></polyline>' +
          '  </svg>' +
          '</button>'
        );
      }

      function renderActionsHtml(cli) {
        return (
          '<div class="df-stitch-actions">' +
          '  <button type="button" class="df-stitch-action-btn is-edit js-edit-cliente" data-id="' +
          cli.id +
          '" title="Editar cliente" aria-label="Editar ' +
          esc(cli.nome) +
          '">' +
          '    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>' +
          '      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>' +
          '    </svg>' +
          '  </button>' +
          '  <button type="button" class="df-stitch-action-btn is-delete js-del-cliente" data-id="' +
          cli.id +
          '" data-nome="' +
          esc(cli.nome) +
          '" title="Excluir cliente" aria-label="Excluir ' +
          esc(cli.nome) +
          '">' +
          '    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '      <polyline points="3 6 5 6 21 6"></polyline>' +
          '      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>' +
          '      <line x1="10" y1="11" x2="10" y2="17"></line>' +
          '      <line x1="14" y1="11" x2="14" y2="17"></line>' +
          '    </svg>' +
          '  </button>' +
          '</div>'
        );
      }

      function renderContactLineHtml(cli) {
        var partes = [];
        if (cli.email) {
          partes.push('<span>' + esc(cli.email) + '</span>');
        }
        if (cli.telefone) {
          partes.push(
            '<span class="df-stitch-phone-inline">' +
              '  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
              '    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>' +
              '  </svg>' +
              '  <span>' +
              esc(cli.telefone) +
              '</span>' +
              '</span>'
          );
        }
        if (partes.length === 0) {
          partes.push('<span>' + esc(cli.cpf || 'Contato não informado') + '</span>');
        }
        return partes.join('<span class="df-stitch-contact-sep">&bull;</span>');
      }

      function renderTabelaECards() {
        var filtrados = obterListaFiltrada();
        var total = filtrados.length;
        var totalPaginas = Math.max(1, Math.ceil(total / state.porPagina));
        if (state.pagina > totalPaginas) state.pagina = totalPaginas;

        var inicioIdx = (state.pagina - 1) * state.porPagina;
        var fimIdx = Math.min(inicioIdx + state.porPagina, total);
        var paginaItens = filtrados.slice(inicioIdx, fimIdx);

        var bodyHtml = '';

        if (total === 0) {
          bodyHtml =
            '<div class="df-stitch-empty-state">' +
            '  <div class="df-stitch-empty-icon">' +
            '    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>' +
            '      <circle cx="9" cy="7" r="4"></circle>' +
            '      <line x1="23" y1="11" x2="17" y2="11"></line>' +
            '    </svg>' +
            '  </div>' +
            '  <h2 class="df-stitch-empty-title">Nenhum cliente encontrado</h2>' +
            '  <p class="df-stitch-empty-desc">' +
            (clientesEnriquecidos.length === 0
              ? 'Crie um novo processo e o cliente vinculado aparecerá automaticamente aqui.'
              : 'Nenhum cliente corresponde aos filtros ou termos de busca selecionados.') +
            '</p>' +
            '</div>';
        } else if (state.modo === 'grid') {
          var gridCardsHtml = paginaItens
            .map(function (cli) {
              var hasAtivo = cli.processosAtivosCount > 0;
              var expandido = Boolean(state.expandidos[cli.id]) && cli.processosTotalCount > 0;
              return (
                '<article class="df-stitch-grid-card">' +
                '  <div>' +
                '    <div class="df-stitch-grid-card-top">' +
                '      <div class="df-stitch-client-cell">' +
                '        <div class="df-stitch-avatar ' +
                cli.avatarClasse +
                '">' +
                esc(cli.iniciais) +
                '</div>' +
                '        <div>' +
                '          <div class="df-stitch-client-name-line">' +
                '            <span class="df-stitch-client-name">' +
                esc(cli.nome) +
                '</span>' +
                '            <span class="df-stitch-status-dot ' +
                (hasAtivo ? 'is-active' : 'is-idle') +
                '" title="' +
                (hasAtivo ? 'Com processo ativo' : 'Sem processo ativo') +
                '"></span>' +
                '          </div>' +
                '          <div class="df-stitch-contact-line">' +
                renderContactLineHtml(cli) +
                '</div>' +
                '        </div>' +
                '      </div>' +
                renderActionsHtml(cli) +
                '    </div>' +
                '  </div>' +
                '  <div class="df-stitch-grid-card-meta">' +
                '    <div>' +
                renderProcessBadgeHtml(cli, expandido) +
                '</div>' +
                '    <div>' +
                '      <div class="df-stitch-activity-date">' +
                esc(formatarAtividadeStitch(cli.ultimaAtividadeIso)) +
                '</div>' +
                '      <div class="df-stitch-activity-sub">' +
                esc(cli.ultimaAtividadeSub) +
                '</div>' +
                '    </div>' +
                (expandido ? '<div style="margin-top:6px;">' + renderDrawerHtml(cli) + '</div>' : '') +
                '  </div>' +
                '</article>'
              );
            })
            .join('');

          bodyHtml = '<div class="df-stitch-cards-grid">' + gridCardsHtml + '</div>';
        } else {
          var linhasHtml = paginaItens
            .map(function (cli) {
              var hasAtivo = cli.processosAtivosCount > 0;
              var expandido = Boolean(state.expandidos[cli.id]) && cli.processosTotalCount > 0;

              var rowHtml =
                '<tr class="df-stitch-row" data-client-id="' +
                cli.id +
                '">' +
                '  <td>' +
                '    <div class="df-stitch-client-cell">' +
                '      <div class="df-stitch-avatar ' +
                cli.avatarClasse +
                '">' +
                esc(cli.iniciais) +
                '</div>' +
                '      <div>' +
                '        <div class="df-stitch-client-name-line">' +
                '          <span class="df-stitch-client-name">' +
                esc(cli.nome) +
                '</span>' +
                '          <span class="df-stitch-status-dot ' +
                (hasAtivo ? 'is-active' : 'is-idle') +
                '" title="' +
                (hasAtivo ? 'Com processo ativo' : 'Sem processo ativo') +
                '"></span>' +
                '        </div>' +
                '        <div class="df-stitch-contact-line">' +
                renderContactLineHtml(cli) +
                '</div>' +
                '      </div>' +
                '    </div>' +
                '  </td>' +
                '  <td>' +
                renderProcessBadgeHtml(cli, expandido) +
                '</td>' +
                '  <td>' +
                '    <div class="df-stitch-activity-date">' +
                esc(formatarAtividadeStitch(cli.ultimaAtividadeIso)) +
                '</div>' +
                '    <div class="df-stitch-activity-sub">' +
                esc(cli.ultimaAtividadeSub) +
                '</div>' +
                '  </td>' +
                '  <td class="text-end">' +
                renderActionsHtml(cli) +
                '</td>' +
                '</tr>';

              if (cli.processosTotalCount > 0) {
                rowHtml +=
                  '<tr class="df-stitch-drawer-row' +
                  (expandido ? '' : ' is-hidden') +
                  '" id="client-details-' +
                  cli.id +
                  '">' +
                  '  <td colspan="4" class="df-stitch-drawer-cell">' +
                  renderDrawerHtml(cli) +
                  '  </td>' +
                  '</tr>';
              }

              return rowHtml;
            })
            .join('');

          bodyHtml =
            '<div class="df-stitch-table-scroll">' +
            '  <table class="df-stitch-table">' +
            '    <thead>' +
            '      <tr>' +
            '        <th>Cliente &amp; Contato</th>' +
            '        <th>Processos Vinculados</th>' +
            '        <th>Última Atividade</th>' +
            '        <th class="is-right">Ações</th>' +
            '      </tr>' +
            '    </thead>' +
            '    <tbody>' +
            linhasHtml +
            '</tbody>' +
            '  </table>' +
            '</div>';
        }

        var mostrandoDe = total === 0 ? 0 : inicioIdx + 1;
        var mostrandoAte = fimIdx;
        var pagBotoesHtml = '';
        for (var p = 1; p <= totalPaginas; p++) {
          pagBotoesHtml +=
            '<button type="button" class="df-stitch-page-num' +
            (p === state.pagina ? ' is-active' : '') +
            ' js-page-num" data-page="' +
            p +
            '">' +
            p +
            '</button>';
        }

        var footerHtml =
          '<div class="df-stitch-pagination">' +
          '  <div class="df-stitch-pagination-info">' +
          '    Mostrando <strong>' +
          mostrandoDe +
          '</strong> a <strong>' +
          mostrandoAte +
          '</strong> de <strong>' +
          total +
          '</strong> ' +
          (total === 1 ? 'cliente' : 'clientes') +
          '  </div>' +
          '  <div class="df-stitch-pagination-controls">' +
          '    <button type="button" class="df-stitch-page-btn js-page-prev"' +
          (state.pagina <= 1 ? ' disabled' : '') +
          '>Anterior</button>' +
          pagBotoesHtml +
          '    <button type="button" class="df-stitch-page-btn js-page-next"' +
          (state.pagina >= totalPaginas ? ' disabled' : '') +
          '>Próximo</button>' +
          '  </div>' +
          '</div>';

        containerEl.innerHTML = bodyHtml + footerHtml;

        // Bindings pós-renderização
        containerEl.querySelectorAll('.df-stitch-row').forEach(function (tr) {
          tr.addEventListener('click', function (e) {
            if (e.target.closest('.df-stitch-action-btn') || e.target.closest('a')) return;
            var cid = tr.getAttribute('data-client-id');
            var cli = clientesEnriquecidos.find(function (c) {
              return String(c.id) === String(cid);
            });
            if (!cli || cli.processosTotalCount === 0) return;
            state.expandidos[cid] = !state.expandidos[cid];
            renderTabelaECards();
          });
        });

        containerEl.querySelectorAll('.df-stitch-grid-card .js-toggle-drawer').forEach(function (btn) {
          btn.addEventListener('click', function (e) {
            e.stopPropagation();
            var cid = btn.getAttribute('data-client-id');
            state.expandidos[cid] = !state.expandidos[cid];
            renderTabelaECards();
          });
        });

        containerEl.querySelectorAll('.js-edit-cliente').forEach(function (btn) {
          btn.addEventListener('click', function (e) {
            e.stopPropagation();
            abrirModalEditarCliente(btn.dataset.id);
          });
        });

        containerEl.querySelectorAll('.js-del-cliente').forEach(function (btn) {
          btn.addEventListener('click', async function (e) {
            e.stopPropagation();
            var ok = await global.confirmarAcaoDocFlow({
              titulo: 'Excluir cliente',
              mensagem:
                'Tem certeza que deseja excluir "' +
                btn.dataset.nome +
                '"? Os processos vinculados a este cliente também serão removidos.',
              textoConfirmar: 'Excluir cliente',
              perigo: true
            });
            if (!ok) return;
            try {
              var delRes = await global.docflowApi.delete('/clientes/' + btn.dataset.id);
              global.exibirToastDocFlow('success', delRes.message || 'Cliente excluído com sucesso.');
              renderClientesView();
            } catch (err) {}
          });
        });

        containerEl.querySelectorAll('.js-page-num').forEach(function (btn) {
          btn.addEventListener('click', function () {
            state.pagina = Number(btn.getAttribute('data-page')) || 1;
            renderTabelaECards();
          });
        });

        var prevBtn = containerEl.querySelector('.js-page-prev');
        if (prevBtn) {
          prevBtn.addEventListener('click', function () {
            if (state.pagina > 1) {
              state.pagina--;
              renderTabelaECards();
            }
          });
        }

        var nextBtn = containerEl.querySelector('.js-page-next');
        if (nextBtn) {
          nextBtn.addEventListener('click', function () {
            if (state.pagina < totalPaginas) {
              state.pagina++;
              renderTabelaECards();
            }
          });
        }
      }

      if (searchInput) {
        searchInput.addEventListener('input', function () {
          state.busca = searchInput.value;
          state.pagina = 1;
          renderTabelaECards();
        });
      }

      if (sortSelect) {
        sortSelect.addEventListener('change', function () {
          state.ordem = sortSelect.value;
          state.pagina = 1;
          renderTabelaECards();
        });
      }

      filterBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          filterBtns.forEach(function (b) {
            b.classList.remove('is-active');
          });
          btn.classList.add('is-active');
          state.filtro = btn.getAttribute('data-filter') || 'all';
          state.pagina = 1;
          renderTabelaECards();
        });
      });

      viewBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          viewBtns.forEach(function (b) {
            b.classList.remove('is-active');
          });
          btn.classList.add('is-active');
          state.modo = btn.getAttribute('data-mode') || 'list';
          renderTabelaECards();
        });
      });

      renderTabelaECards();
    } catch (err) {
      root.innerHTML = renderPainelProcessosErrorHtml(err.message);
    }

    afterViewRender('Clientes');
  }

  async function abrirModalEditarCliente(clienteId) {
    try {
      var res = await global.docflowApi.get('/clientes/' + clienteId);
      var cli = res.cliente;
      global.abrirModalCrudDocFlow({
        titulo: 'Editar cliente',
        subtitulo: 'Atualize os dados cadastrais do titular.',
        conteudoHtml:
          '<form id="df-form-edit-cliente" novalidate>' +
          '  <div class="df-field-group is-first"><label for="edit-cli-nome" class="df-label">Nome completo *</label><input type="text" id="edit-cli-nome" name="nome" class="df-input" value="' +
          esc(cli.nome) +
          '" required /></div>' +
          '  <div class="df-field-group"><label for="edit-cli-telefone" class="df-label">WhatsApp / telefone</label><input type="text" id="edit-cli-telefone" name="telefone" maxlength="15" oninput="mascaraTelefone(this)" class="df-input" value="' +
          esc(cli.telefone || '') +
          '" placeholder="(82) 99316-2732" /></div>' +
          '  <div class="df-field-group"><label for="edit-cli-email" class="df-label">E-mail</label><input type="email" id="edit-cli-email" name="email" class="df-input" value="' +
          esc(cli.email || '') +
          '" placeholder="cliente@email.com" /></div>' +
          '  <div class="df-modal-card-actions"><button type="button" class="df-btn-cancelar" onclick="fecharModalCrudDocFlow()">Cancelar</button><button type="submit" class="df-btn-submit-processo">Salvar alterações</button></div>' +
          '</form>'
      });

      var form = document.getElementById('df-form-edit-cliente');
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var nome = form.nome.value.trim();
        if (!nome) {
          aplicarErrosFormulario(form, { nome: 'O nome é obrigatório.' });
          return;
        }
        try {
          var putRes = await global.docflowApi.put('/clientes/' + clienteId, {
            nome: nome,
            email: form.email.value.trim() || null,
            telefone: form.telefone.value.trim() || null
          });
          global.fecharModalCrudDocFlow();
          global.exibirToastDocFlow('success', putRes.message || 'Cliente atualizado com sucesso.');
          renderClientesView();
        } catch (err) {}
      });
    } catch (err) {}
  }

  /* ========================================================================
     7. ENTIDADE DOCUMENTOS DA CHECKLIST — CRUD COMPLETO (/documentos)
     ======================================================================== */

  async function renderDocumentosView() {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Carregando documentos das checklists...');

    var urlParams = new URLSearchParams(global.location.search);
    var processoIdFiltro = urlParams.get('processoId') || '';
    var statusFiltro = urlParams.get('status') || '';

    var q = [];
    if (processoIdFiltro) q.push('processoId=' + encodeURIComponent(processoIdFiltro));
    if (statusFiltro) q.push('status=' + encodeURIComponent(statusFiltro));

    try {
      var results = await Promise.all([
        global.docflowApi.get('/documentos' + (q.length ? '?' + q.join('&') : '')),
        global.docflowApi.get('/processos')
      ]);

      var documentos = results[0].documentos || [];
      var processos = results[1].processos || [];
      var usoPlano = results[1].usoPlano || getUsoPlanoAtual();
      var isPro = usoPlano ? usoPlano.isPro : true;

      var opcoesProcessos = processos
        .map(function (p) {
          var clienteNome = p.cliente ? p.cliente.nome : 'Cliente';
          return (
            '<option value="' +
            p.id +
            '">' +
            esc('#' + (p.numeroExibicao || p.id) + ' · ' + p.nomeProcesso + ' (' + clienteNome + ')') +
            '</option>'
          );
        })
        .join('');

      var opcoesFiltroProc =
        '<option value="">Todos os processos</option>' +
        processos
          .map(function (p) {
            var sel = String(p.id) === String(processoIdFiltro) ? ' selected' : '';
            return (
              '<option value="' +
              p.id +
              '"' +
              sel +
              '>' +
              esc('#' + (p.numeroExibicao || p.id) + ' · ' + p.nomeProcesso) +
              '</option>'
            );
          })
          .join('');

      var linhasHtml =
        documentos.length === 0
          ? '<tr><td colspan="5" class="text-center py-5 text-secondary">Nenhum documento encontrado para os filtros atuais.</td></tr>'
          : documentos
              .map(function (doc) {
                var proc = doc.processo || {};
                var cli = proc.cliente || {};
                var badge =
                  doc.status === 'RECEBIDO'
                    ? '<span class="df-doc-badge is-recebido">Recebido</span>'
                    : '<span class="df-doc-badge is-pendente">Pendente</span>';

                return (
                  '<tr>' +
                  '  <td><div class="fw-semibold" style="color:var(--df-text-heading);">' +
                  esc(doc.nomeDocumento) +
                  '</div><div class="small" style="color:var(--df-text-muted);">' +
                  esc(doc.arquivoNome || 'Aguardando envio do cliente') +
                  '</div></td>' +
                  '  <td><a href="/processos/' +
                  proc.id +
                  '" class="text-decoration-none fw-medium" data-spa-link>' +
                  esc(proc.nomeProcesso || 'Processo') +
                  '</a></td>' +
                  '  <td>' +
                  esc(cli.nome || 'Cliente') +
                  '</td>' +
                  '  <td>' +
                  badge +
                  '</td>' +
                  '  <td class="text-end">' +
                  '    <div class="d-inline-flex align-items-center gap-2">' +
                  (doc.status === 'RECEBIDO'
                    ? '<button type="button" class="df-btn-download-sm js-dl-doc" data-id="' +
                      doc.id +
                      '" data-filename="' +
                      esc(doc.arquivoNome || doc.nomeDocumento) +
                      '" title="Baixar documento"><img src="/assets/icons/download-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/download-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /></button>' +
                      '<button type="button" class="df-btn-reject-sm js-rej-doc" data-id="' +
                      doc.id +
                      '" data-nome="' +
                      esc(doc.nomeDocumento) +
                      '" title="Solicitar reenvio"><i class="bi bi-arrow-counterclockwise"></i></button>'
                    : '') +
                  '      <button type="button" class="df-btn-icon-action js-edit-doc" data-id="' +
                  doc.id +
                  '" title="Editar documento"><i class="bi bi-pencil"></i></button>' +
                  '      <button type="button" class="df-btn-icon-action is-danger js-del-doc" data-id="' +
                  doc.id +
                  '" data-nome="' +
                  esc(doc.nomeDocumento) +
                  '" title="Excluir documento"><i class="bi bi-trash3"></i></button>' +
                  '    </div>' +
                  '  </td>' +
                  '</tr>'
                );
              })
              .join('');

      var campoNomeDocHtml = isPro
        ? '<input type="text" id="doc-nomeDocumento" name="nomeDocumento" class="df-input" list="df-docs-sugeridos-list" placeholder="Ex: Contrato Social ou CNH" required />' +
          '<datalist id="df-docs-sugeridos-list">' +
          global.DOCFLOW_CONFIG.DOCUMENTOS_SUGERIDOS_PADRAO.map(function (d) {
            return '<option value="' + esc(d) + '"></option>';
          }).join('') +
          '</datalist>'
        : '<select id="doc-nomeDocumento" name="nomeDocumento" class="df-select" required>' +
          global.DOCFLOW_CONFIG.DOCUMENTOS_SUGERIDOS_PADRAO.map(function (d) {
            return '<option value="' + esc(d) + '">' + esc(d) + '</option>';
          }).join('') +
          '</select><p class="df-field-hint">No Plano Gratuito selecione um dos documentos sugeridos.</p>';

      root.innerHTML =
        '<main class="df-painel-main">' +
        '  <div class="df-container">' +
        consumeFlashAlertHtml() +
        '    <section class="df-painel-intro">' +
        '      <div><p class="df-eyebrow">ENTIDADE RELACIONADA</p><h1 class="df-page-title">Documentos</h1><p class="df-page-subtitle">Acompanhe, adicione, edite, baixe ou solicite reenvio de itens das checklists.</p></div>' +
        '    </section>' +
        '    <div class="df-entity-split">' +
        '      <section class="df-form-card">' +
        '        <h2 class="df-form-card-title">Adicionar à checklist</h2>' +
        '        <p class="df-form-card-desc">Vincule um novo documento obrigatório a um processo existente.</p>' +
        '        <form id="df-form-novo-documento" novalidate>' +
        '          <div class="df-field-group is-first">' +
        '            <label for="doc-processoId" class="df-label">Processo relacionado *</label>' +
        '            <select id="doc-processoId" name="processoId" class="df-select" required>' +
        '              <option value="">Selecione um processo...</option>' +
        opcoesProcessos +
        '            </select>' +
        '          </div>' +
        '          <div class="df-field-group">' +
        '            <label for="doc-nomeDocumento" class="df-label">Nome do documento *</label>' +
        campoNomeDocHtml +
        '          </div>' +
        '          <div class="df-empresa-actions">' +
        '            <button type="submit" class="df-btn-submit-processo w-100"' +
        (processos.length === 0 ? ' disabled' : '') +
        '>Adicionar documento</button>' +
        '          </div>' +
        '        </form>' +
        '      </section>' +
        '      <section class="df-processos-card">' +
        '        <div class="df-processos-toolbar">' +
        '          <h2 class="df-section-title m-0">Itens de checklist (' +
        documentos.length +
        ')</h2>' +
        '          <div class="df-toolbar-filters">' +
        '            <select id="df-filtro-doc-proc" class="df-toolbar-select" aria-label="Filtrar por processo">' +
        opcoesFiltroProc +
        '</select>' +
        '            <select id="df-filtro-doc-status" class="df-toolbar-select" aria-label="Filtrar por status">' +
        '              <option value="">Todos os status</option>' +
        '              <option value="PENDENTE"' +
        (statusFiltro === 'PENDENTE' ? ' selected' : '') +
        '>Pendentes</option>' +
        '              <option value="RECEBIDO"' +
        (statusFiltro === 'RECEBIDO' ? ' selected' : '') +
        '>Recebidos</option>' +
        '            </select>' +
        '          </div>' +
        '        </div>' +
        '        <div class="df-entity-table-wrap">' +
        '          <table class="df-entity-table">' +
        '            <thead><tr><th>Documento</th><th>Processo</th><th>Cliente</th><th>Status</th><th class="text-end">Ações</th></tr></thead>' +
        '            <tbody>' +
        linhasHtml +
        '</tbody>' +
        '          </table>' +
        '        </div>' +
        '      </section>' +
        '    </div>' +
        '  </div>' +
        '</main>';

      var aplicarFiltro = function () {
        var pVal = document.getElementById('df-filtro-doc-proc').value;
        var sVal = document.getElementById('df-filtro-doc-status').value;
        var params = [];
        if (pVal) params.push('processoId=' + encodeURIComponent(pVal));
        if (sVal) params.push('status=' + encodeURIComponent(sVal));
        navigateTo('/documentos' + (params.length ? '?' + params.join('&') : ''));
      };
      document.getElementById('df-filtro-doc-proc').addEventListener('change', aplicarFiltro);
      document.getElementById('df-filtro-doc-status').addEventListener('change', aplicarFiltro);

      var formNovo = document.getElementById('df-form-novo-documento');
      formNovo.addEventListener('submit', async function (e) {
        e.preventDefault();
        var processoId = formNovo.processoId.value;
        var nomeDocumento = formNovo.nomeDocumento.value.trim();
        var erros = {};
        if (!processoId) erros.processoId = 'Selecione o processo.';
        if (!nomeDocumento) erros.nomeDocumento = 'Informe o nome do documento.';
        aplicarErrosFormulario(formNovo, erros);
        if (Object.keys(erros).length > 0) return;

        try {
          var postRes = await global.docflowApi.post('/documentos', {
            processoId: Number(processoId),
            nomeDocumento: nomeDocumento
          });
          global.exibirToastDocFlow('success', postRes.message || 'Documento adicionado com sucesso!');
          renderDocumentosView();
        } catch (err) {}
      });

      root.querySelectorAll('.js-dl-doc').forEach(function (btn) {
        btn.addEventListener('click', function () {
          global.docflowApi.download('/documentos/' + btn.dataset.id + '/download', btn.dataset.filename);
        });
      });

      root.querySelectorAll('.js-rej-doc').forEach(function (btn) {
        btn.addEventListener('click', function () {
          abrirModalRejeicaoDocumento(null, btn.dataset.id, btn.dataset.nome, renderDocumentosView);
        });
      });

      root.querySelectorAll('.js-edit-doc').forEach(function (btn) {
        btn.addEventListener('click', function () {
          abrirModalEditarDocumento(btn.dataset.id, renderDocumentosView);
        });
      });

      root.querySelectorAll('.js-del-doc').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var ok = await global.confirmarAcaoDocFlow({
            titulo: 'Excluir documento',
            mensagem: 'Deseja remover "' + btn.dataset.nome + '" da checklist?',
            textoConfirmar: 'Excluir',
            perigo: true
          });
          if (!ok) return;
          try {
            var delRes = await global.docflowApi.delete('/documentos/' + btn.dataset.id);
            global.exibirToastDocFlow('success', delRes.message || 'Documento excluído.');
            renderDocumentosView();
          } catch (err) {}
        });
      });
    } catch (err) {
      root.innerHTML = renderPainelProcessosErrorHtml(err.message);
    }

    afterViewRender('Documentos');
  }

  async function abrirModalEditarDocumento(docId, onSuccess) {
    try {
      var res = await global.docflowApi.get('/documentos/' + docId);
      var doc = res.documento;
      global.abrirModalCrudDocFlow({
        titulo: 'Editar documento da checklist',
        subtitulo: doc.processo ? 'Processo: ' + doc.processo.nomeProcesso : '',
        conteudoHtml:
          '<form id="df-form-edit-doc" novalidate>' +
          '  <div class="df-field-group is-first"><label for="edit-doc-nome" class="df-label">Nome do documento *</label><input type="text" id="edit-doc-nome" name="nomeDocumento" class="df-input" value="' +
          esc(doc.nomeDocumento) +
          '" required /></div>' +
          '  <div class="df-field-group">' +
          '    <label for="edit-doc-status" class="df-label">Status</label>' +
          '    <select id="edit-doc-status" name="status" class="df-select">' +
          '      <option value="PENDENTE"' +
          (doc.status === 'PENDENTE' ? ' selected' : '') +
          '>Pendente</option>' +
          '      <option value="RECEBIDO"' +
          (doc.status === 'RECEBIDO' ? ' selected' : '') +
          '>Recebido</option>' +
          '    </select>' +
          '  </div>' +
          '  <div class="df-modal-card-actions"><button type="button" class="df-btn-cancelar" onclick="fecharModalCrudDocFlow()">Cancelar</button><button type="submit" class="df-btn-submit-processo">Salvar alterações</button></div>' +
          '</form>'
      });

      var form = document.getElementById('df-form-edit-doc');
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var nomeDocumento = form.nomeDocumento.value.trim();
        if (!nomeDocumento) {
          aplicarErrosFormulario(form, { nomeDocumento: 'Informe o nome do documento.' });
          return;
        }
        try {
          var putRes = await global.docflowApi.put('/documentos/' + docId, {
            nomeDocumento: nomeDocumento,
            status: form.status.value
          });
          global.fecharModalCrudDocFlow();
          global.exibirToastDocFlow('success', putRes.message || 'Documento atualizado.');
          if (onSuccess) onSuccess();
        } catch (err) {}
      });
    } catch (err) {}
  }

  /* ========================================================================
     8. ENTIDADE LEMBRETES — CRUD COMPLETO (/lembretes)
     ======================================================================== */

  async function renderLembretesView() {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Carregando histórico de lembretes...');

    var urlParams = new URLSearchParams(global.location.search);
    var processoIdFiltro = urlParams.get('processoId') || '';

    try {
      var results = await Promise.all([
        global.docflowApi.get('/lembretes' + (processoIdFiltro ? '?processoId=' + encodeURIComponent(processoIdFiltro) : '')),
        global.docflowApi.get('/processos')
      ]);

      var lembretes = results[0].lembretes || [];
      var processos = results[1].processos || [];
      var usoPlano = results[1].usoPlano || getUsoPlanoAtual();
      var isPro = usoPlano ? usoPlano.isPro : true;

      var processosEmAndamento = processos.filter(function (p) {
        return p.status === 'EM_ANDAMENTO';
      });

      var opcoesProc = processosEmAndamento
        .map(function (p) {
          return (
            '<option value="' +
            p.id +
            '">' +
            esc('#' + (p.numeroExibicao || p.id) + ' · ' + p.nomeProcesso + ' (' + (p.cliente ? p.cliente.nome : 'Cliente') + ')') +
            '</option>'
          );
        })
        .join('');

      var opcoesFiltroProc =
        '<option value="">Todos os processos</option>' +
        processos
          .map(function (p) {
            var sel = String(p.id) === String(processoIdFiltro) ? ' selected' : '';
            return (
              '<option value="' +
              p.id +
              '"' +
              sel +
              '>' +
              esc('#' + (p.numeroExibicao || p.id) + ' · ' + p.nomeProcesso) +
              '</option>'
            );
          })
          .join('');

      var linhasHtml =
        lembretes.length === 0
          ? '<tr><td colspan="4" class="text-center py-5 text-secondary">Nenhum lembrete registrado até o momento.</td></tr>'
          : lembretes
              .map(function (lem) {
                var proc = lem.processo || {};
                var cli = proc.cliente || {};
                return (
                  '<tr>' +
                  '  <td><a href="/processos/' +
                  proc.id +
                  '" class="text-decoration-none fw-semibold" data-spa-link>' +
                  esc(proc.nomeProcesso || 'Processo') +
                  '</a></td>' +
                  '  <td><div>' +
                  esc(cli.nome || 'Cliente') +
                  '</div><div class="small" style="color:var(--df-text-muted);">' +
                  esc(cli.email || cli.telefone || 'Sem contato') +
                  '</div></td>' +
                  '  <td>' +
                  esc(formatarDataBR(lem.dataHoraEnvio)) +
                  '</td>' +
                  '  <td class="text-end">' +
                  '    <div class="d-inline-flex align-items-center gap-2">' +
                  '      <button type="button" class="df-btn-icon-action js-edit-lembrete" data-id="' +
                  lem.id +
                  '" title="Editar data/hora"><i class="bi bi-pencil"></i></button>' +
                  '      <button type="button" class="df-btn-icon-action is-danger js-del-lembrete" data-id="' +
                  lem.id +
                  '" title="Excluir lembrete"><i class="bi bi-trash3"></i></button>' +
                  '    </div>' +
                  '  </td>' +
                  '</tr>'
                );
              })
              .join('');

      var proBanner = !isPro
        ? '<div class="df-plan-usage-banner is-limit mb-4"><div class="df-plan-usage-info"><div class="df-plan-usage-title-row"><span class="df-plan-pill is-pro"><i class="bi bi-stars"></i><span>RECURSO PRO</span></span><strong>Disparo e registro de lembretes</strong></div><p class="df-plan-usage-desc">O envio de lembretes para clientes com pendências é exclusivo do Plano Pro (R$ 59,90/mês).</p></div><a href="/planos#assinar-pro" class="df-btn-plan-upgrade" data-spa-link><i class="bi bi-stars"></i><span>Assinar Plano Pro</span></a></div>'
        : '';

      root.innerHTML =
        '<main class="df-painel-main">' +
        '  <div class="df-container">' +
        consumeFlashAlertHtml() +
        '    <section class="df-painel-intro">' +
        '      <div><p class="df-eyebrow">ENTIDADE RELACIONADA</p><h1 class="df-page-title">Lembretes</h1><p class="df-page-subtitle">Notifique clientes sobre documentos pendentes e gerencie o histórico de envios.</p></div>' +
        '    </section>' +
        proBanner +
        '    <div class="df-entity-split">' +
        '      <section class="df-form-card">' +
        '        <h2 class="df-form-card-title">Disparar lembrete</h2>' +
        '        <p class="df-form-card-desc">Selecione um processo em andamento para enviar o lembrete ao cliente.</p>' +
        '        <form id="df-form-novo-lembrete" novalidate>' +
        '          <div class="df-field-group is-first">' +
        '            <label for="lem-processoId" class="df-label">Processo pendente *</label>' +
        '            <select id="lem-processoId" name="processoId" class="df-select" required>' +
        '              <option value="">Selecione um processo...</option>' +
        opcoesProc +
        '            </select>' +
        '          </div>' +
        '          <div class="df-empresa-actions">' +
        '            <button type="submit" class="df-btn-submit-processo w-100"' +
        (processosEmAndamento.length === 0 ? ' disabled' : '') +
        '>Enviar e registrar lembrete</button>' +
        '          </div>' +
        '        </form>' +
        '        <div id="df-lembrete-canais" class="mt-3"></div>' +
        '      </section>' +
        '      <section class="df-processos-card">' +
        '        <div class="df-processos-toolbar">' +
        '          <h2 class="df-section-title m-0">Histórico (' +
        lembretes.length +
        ')</h2>' +
        '          <div class="df-toolbar-filters">' +
        '            <select id="df-filtro-lem-proc" class="df-toolbar-select" aria-label="Filtrar por processo">' +
        opcoesFiltroProc +
        '</select>' +
        '          </div>' +
        '        </div>' +
        '        <div class="df-entity-table-wrap">' +
        '          <table class="df-entity-table">' +
        '            <thead><tr><th>Processo</th><th>Cliente</th><th>Data / Hora</th><th class="text-end">Ações</th></tr></thead>' +
        '            <tbody>' +
        linhasHtml +
        '</tbody>' +
        '          </table>' +
        '        </div>' +
        '      </section>' +
        '    </div>' +
        '  </div>' +
        '</main>';

      document.getElementById('df-filtro-lem-proc').addEventListener('change', function (e) {
        var v = e.target.value;
        navigateTo('/lembretes' + (v ? '?processoId=' + encodeURIComponent(v) : ''));
      });

      var formNovo = document.getElementById('df-form-novo-lembrete');
      formNovo.addEventListener('submit', async function (e) {
        e.preventDefault();
        var processoId = formNovo.processoId.value;
        if (!processoId) {
          aplicarErrosFormulario(formNovo, { processoId: 'Selecione um processo em andamento.' });
          return;
        }
        try {
          var postRes = await global.docflowApi.post('/lembretes', { processoId: Number(processoId) });
          global.exibirToastDocFlow('success', postRes.message || 'Lembrete registrado com sucesso!');
          renderLembretesView();
        } catch (err) {}
      });

      root.querySelectorAll('.js-edit-lembrete').forEach(function (btn) {
        btn.addEventListener('click', function () {
          abrirModalEditarLembrete(btn.dataset.id);
        });
      });

      root.querySelectorAll('.js-del-lembrete').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var ok = await global.confirmarAcaoDocFlow({
            titulo: 'Excluir lembrete',
            mensagem: 'Tem certeza que deseja excluir este registro de lembrete?',
            textoConfirmar: 'Excluir',
            perigo: true
          });
          if (!ok) return;
          try {
            var delRes = await global.docflowApi.delete('/lembretes/' + btn.dataset.id);
            global.exibirToastDocFlow('success', delRes.message || 'Lembrete excluído.');
            renderLembretesView();
          } catch (err) {}
        });
      });
    } catch (err) {
      root.innerHTML = renderPainelProcessosErrorHtml(err.message);
    }

    afterViewRender('Lembretes');
  }

  async function abrirModalEditarLembrete(lembreteId) {
    try {
      var res = await global.docflowApi.get('/lembretes/' + lembreteId);
      var lem = res.lembrete;
      global.abrirModalCrudDocFlow({
        titulo: 'Editar lembrete',
        subtitulo: lem.processo ? 'Processo: ' + lem.processo.nomeProcesso : '',
        conteudoHtml:
          '<form id="df-form-edit-lembrete" novalidate>' +
          '  <div class="df-field-group is-first"><label for="edit-lem-data" class="df-label">Data e hora do envio *</label><input type="datetime-local" id="edit-lem-data" name="dataHoraEnvio" class="df-input" value="' +
          esc(formatarInputDatetimeLocal(lem.dataHoraEnvio)) +
          '" required /></div>' +
          '  <div class="df-modal-card-actions"><button type="button" class="df-btn-cancelar" onclick="fecharModalCrudDocFlow()">Cancelar</button><button type="submit" class="df-btn-submit-processo">Salvar alterações</button></div>' +
          '</form>'
      });

      var form = document.getElementById('df-form-edit-lembrete');
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!form.dataHoraEnvio.value) return;
        try {
          var putRes = await global.docflowApi.put('/lembretes/' + lembreteId, {
            dataHoraEnvio: new Date(form.dataHoraEnvio.value).toISOString()
          });
          global.fecharModalCrudDocFlow();
          global.exibirToastDocFlow('success', putRes.message || 'Lembrete atualizado com sucesso.');
          renderLembretesView();
        } catch (err) {}
      });
    } catch (err) {}
  }

  /* ========================================================================
     9. DADOS DA EMPRESA & PLANOS (/empresa/dados, /planos)
     ======================================================================== */

  async function renderDadosEmpresaView() {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Carregando dados da empresa...');

    try {
      var res = await global.docflowApi.get('/auth/me');
      syncStateFromAuthPayload(res);
      var empresa = res.empresa || res.user;

      root.innerHTML =
        '<main class="df-novo-main">' +
        '  <div class="df-container">' +
        '    <a href="/processos" class="df-back-link" data-spa-link><img src="/assets/icons/back-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/back-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /><span>Voltar aos processos</span></a>' +
        '    <header class="df-novo-header"><h1 class="df-novo-title">Dados da empresa</h1><p class="df-novo-subtitle">Gerencie as informações cadastrais, segurança de acesso e configurações da sua conta.</p></header>' +
        consumeFlashAlertHtml() +
        '    <div class="df-novo-grid">' +
        '      <div class="df-empresa-stack">' +
        '        <section class="df-form-card">' +
        '          <h2 class="df-form-card-title">Informações cadastrais</h2>' +
        '          <p class="df-form-card-desc">Esses dados identificam sua empresa nos links de envio e notificações.</p>' +
        '          <form id="df-form-empresa-dados" novalidate>' +
        '            <div class="df-field-group"><label for="emp-razaoSocial" class="df-label">Razão social / Nome da empresa</label><input type="text" id="emp-razaoSocial" name="razaoSocial" class="df-input" value="' +
        esc(empresa.razaoSocial) +
        '" required /></div>' +
        '            <div class="df-field-row">' +
        '              <div class="df-field-group"><label for="emp-cnpj" class="df-label">CNPJ</label><input type="text" id="emp-cnpj" class="df-input df-input-readonly" value="' +
        esc(empresa.cnpj) +
        '" readonly /></div>' +
        '              <div class="df-field-group"><label for="emp-telefone" class="df-label">Telefone / WhatsApp</label><input type="text" id="emp-telefone" name="telefone" class="df-input" placeholder="(11) 99999-9999" value="' +
        esc(empresa.telefone || '') +
        '" oninput="mascaraTelefone(this)" maxlength="15" /></div>' +
        '            </div>' +
        '            <div class="df-field-group"><label for="emp-email" class="df-label">E-mail corporativo (login)</label><input type="email" id="emp-email" name="email" class="df-input" value="' +
        esc(empresa.email) +
        '" required /></div>' +
        '            <div class="df-novo-actions df-empresa-actions"><button type="submit" class="df-btn-submit-processo"><span>Salvar alterações</span></button></div>' +
        '          </form>' +
        '        </section>' +
        '        <section class="df-form-card">' +
        '          <h2 class="df-form-card-title">Segurança e senha</h2>' +
        '          <p class="df-form-card-desc">Atualize sua senha de acesso periodicamente para manter o painel protegido.</p>' +
        '          <form id="df-form-empresa-senha" novalidate>' +
        '            <div class="df-field-group"><label for="emp-senhaAtual" class="df-label">Senha atual</label><input type="password" id="emp-senhaAtual" name="senhaAtual" class="df-input" placeholder="Digite sua senha atual" required /></div>' +
        '            <div class="df-field-row">' +
        '              <div class="df-field-group"><label for="emp-novaSenha" class="df-label">Nova senha</label><input type="password" id="emp-novaSenha" name="novaSenha" class="df-input" placeholder="Mínimo de 6 caracteres" minlength="6" required /></div>' +
        '              <div class="df-field-group"><label for="emp-confirmarSenha" class="df-label">Confirmar nova senha</label><input type="password" id="emp-confirmarSenha" name="confirmarSenha" class="df-input" placeholder="Repita a nova senha" minlength="6" required /></div>' +
        '            </div>' +
        '            <div class="df-novo-actions df-empresa-actions"><button type="submit" class="df-btn-submit-processo"><span>Atualizar senha</span></button></div>' +
        '          </form>' +
        '        </section>' +
        '      </div>' +
        '      <aside class="df-empresa-stack">' +
        '        <section class="df-side-status-card df-empresa-side-card">' +
        '          <div class="df-side-icon-box is-brand"><img src="/assets/icons/building-light.svg" alt="" width="20" height="20" class="df-icon-light" /><img src="/assets/icons/building-dark.svg" alt="" width="20" height="20" class="df-icon-dark" /></div>' +
        '          <h2 class="df-side-status-title">' +
        esc(empresa.razaoSocial) +
        '</h2>' +
        '          <p class="df-side-status-desc">Espaço de trabalho ativo e protegido com criptografia AES-256-GCM.</p>' +
        '          <div class="df-side-info-box df-empresa-kv-list">' +
        '            <div class="df-empresa-kv"><span>Plano</span><strong>' +
        (empresa.plano === 'PRO' ? 'Pro Completo (R$ 59,90/mês)' : 'Grátis (até 3 processos)') +
        '</strong></div>' +
        '            <div class="df-empresa-kv"><span>Status</span><strong>' +
        (empresa.ativa !== false ? 'Ativa' : 'Inativa') +
        '</strong></div>' +
        '            <div class="df-empresa-kv"><span>Cadastro</span><strong>' +
        new Date(empresa.createdAt).toLocaleDateString('pt-BR') +
        '</strong></div>' +
        '          </div>' +
        '          <a href="/planos' +
        (empresa.plano === 'PRO' ? '' : '#assinar-pro') +
        '" class="df-btn-side-primary ' +
        (empresa.plano === 'PRO' ? '' : 'is-upgrade') +
        ' mt-3" data-spa-link><i class="bi bi-stars"></i><span>' +
        (empresa.plano === 'PRO' ? 'Gerenciar assinatura Pro' : 'Fazer upgrade para Pro · R$ 59,90/mês') +
        '</span></a>' +
        '        </section>' +
        '        <section class="df-side-status-card df-danger-card">' +
        '          <div class="df-danger-icon-box"><i class="bi bi-exclamation-triangle"></i></div>' +
        '          <h2 class="df-side-status-title">Excluir conta</h2>' +
        '          <p class="df-side-status-desc">Ao excluir a conta, todos os processos, clientes e documentos armazenados serão removidos permanentemente e não poderão ser recuperados.</p>' +
        '          <form id="df-form-empresa-excluir" novalidate>' +
        '            <div class="df-field-group"><label for="emp-senhaConfirmacao" class="df-label">Confirme sua senha para excluir</label><input type="password" id="emp-senhaConfirmacao" name="senhaConfirmacao" class="df-input" placeholder="Digite sua senha atual" required /></div>' +
        '            <button type="submit" class="df-btn-danger-full"><i class="bi bi-trash3"></i><span>Excluir minha conta</span></button>' +
        '          </form>' +
        '        </section>' +
        '      </aside>' +
        '    </div>' +
        '  </div>' +
        '</main>';

      var formDados = document.getElementById('df-form-empresa-dados');
      formDados.addEventListener('submit', async function (e) {
        e.preventDefault();
        try {
          var putRes = await global.docflowApi.put('/auth/me', {
            razaoSocial: formDados.razaoSocial.value.trim(),
            telefone: formDados.telefone.value.trim(),
            email: formDados.email.value.trim()
          });
          syncStateFromAuthPayload(putRes);
          renderNavbar();
          global.exibirToastDocFlow('success', putRes.message || 'Dados atualizados!');
        } catch (err) {}
      });

      var formSenha = document.getElementById('df-form-empresa-senha');
      formSenha.addEventListener('submit', async function (e) {
        e.preventDefault();
        var senhaAtual = formSenha.senhaAtual.value;
        var novaSenha = formSenha.novaSenha.value;
        var confirmarSenha = formSenha.confirmarSenha.value;
        if (novaSenha !== confirmarSenha) {
          global.exibirToastDocFlow('warning', 'A confirmação da nova senha não confere.');
          return;
        }
        try {
          var passRes = await global.docflowApi.put('/auth/password', {
            senhaAtual: senhaAtual,
            novaSenha: novaSenha,
            confirmarSenha: confirmarSenha
          });
          formSenha.reset();
          global.exibirToastDocFlow('success', passRes.message || 'Senha alterada com sucesso!');
        } catch (err) {}
      });

      var formExcluir = document.getElementById('df-form-empresa-excluir');
      formExcluir.addEventListener('submit', async function (e) {
        e.preventDefault();
        var senhaConfirmacao = formExcluir.senhaConfirmacao.value;
        if (!senhaConfirmacao) {
          global.exibirToastDocFlow('warning', 'Informe sua senha para confirmar a exclusão.');
          return;
        }
        var ok = await global.confirmarAcaoDocFlow({
          titulo: 'Excluir conta permanentemente',
          mensagem: 'Tem certeza absoluta? Todos os processos, clientes e documentos serão apagados sem possibilidade de recuperação.',
          textoConfirmar: 'Excluir minha conta',
          perigo: true
        });
        if (!ok) return;
        try {
          var delRes = await global.docflowApi.delete('/auth/me', { senhaConfirmacao: senhaConfirmacao });
          global.exibirToastDocFlow('info', delRes.message || 'Conta excluída.');
          global.docflowApi.clearSession();
          state.user = null;
          state.usoPlano = null;
          navigateTo('/', true);
        } catch (err) {}
      });
    } catch (err) {
      root.innerHTML = renderPainelProcessosErrorHtml(err.message);
    }

    afterViewRender('Dados da empresa');
  }

  async function renderPlanosView() {
    var root = getAppRoot();
    var empresaAtual = isAuthenticated() ? getEmpresaAtual() : null;
    var usoPlano = getUsoPlanoAtual();

    if (empresaAtual) {
      root.innerHTML = renderLoadingHtml('Carregando informações do seu plano...');
      try {
        var res = await global.docflowApi.get('/auth/planos');
        syncStateFromAuthPayload(res);
        empresaAtual = res.empresa || res.user || empresaAtual;
        usoPlano = res.usoPlano || usoPlano;
      } catch (err) {
        // Segue com dados em cache se houver falha transitória
      }
    }

    var isPro = Boolean(usoPlano && usoPlano.isPro);
    var precoPlanoPro = 'R$ 59,90';
    var limiteProcessosGratis = 3;
    var limiteDocumentosGratis = 3;

    var bannerUsoHtml = '';
    if (empresaAtual && usoPlano && !usoPlano.isPro) {
      var pct = Math.min(100, Math.round((usoPlano.totalProcessos / usoPlano.limiteProcessos) * 100));
      bannerUsoHtml =
        '<section class="df-plan-usage-banner ' +
        (usoPlano.limiteAtingido ? 'is-limit' : '') +
        '" aria-label="Uso do Plano Gratuito">' +
        '  <div class="df-plan-usage-info">' +
        '    <div class="df-plan-usage-title-row"><span class="df-plan-pill is-free">PLANO GRATUITO</span><strong>' +
        usoPlano.totalProcessos +
        ' de ' +
        usoPlano.limiteProcessos +
        ' processos utilizados</strong></div>' +
        '    <p class="df-plan-usage-desc">' +
        (usoPlano.limiteAtingido
          ? 'Você atingiu o limite máximo de processos do Plano Gratuito. Ative o Plano Pro Completo abaixo para continuar criando solicitações.'
          : 'Restam <strong>' +
            usoPlano.processosRestantes +
            '</strong> ' +
            (usoPlano.processosRestantes === 1 ? 'processo' : 'processos') +
            ' no seu plano gratuito (máximo de ' +
            usoPlano.limiteDocumentosPorProcesso +
            ' documentos sugeridos por processo).') +
        '</p>' +
        '  </div>' +
        '  <div class="df-plan-usage-meter">' +
        '    <div class="df-progress-track"><div class="df-progress-fill" data-progress="' +
        pct +
        '"></div></div>' +
        '    <a href="#assinar-pro" class="df-btn-plan-upgrade"><i class="bi bi-stars"></i><span>Assinar Pro · ' +
        precoPlanoPro +
        '</span></a>' +
        '  </div>' +
        '</section>';
    }

    var checkoutHtml = '';
    if (!empresaAtual) {
      checkoutHtml =
        '<div class="df-checkout-guest">' +
        '  <div><span class="df-plan-pill is-pro"><i class="bi bi-shield-check"></i><span>ATIVAÇÃO IMEDIATA</span></span><h2 class="df-checkout-title">Pronto para liberar o DocFlow Pro Completo?</h2><p class="df-checkout-desc">Crie sua conta corporativa em menos de 1 minuto ou entre na sua conta atual para ativar o Plano Pro por <strong>' +
        precoPlanoPro +
        '/mês</strong>.</p></div>' +
        '  <div class="df-checkout-guest-actions"><a href="/empresas/cadastro" class="df-btn-plan-primary" data-spa-link>Cadastrar empresa</a><a href="/login" class="df-btn-plan-secondary" data-spa-link>Já tenho conta</a></div>' +
        '</div>';
    } else if (isPro) {
      checkoutHtml =
        '<div class="df-checkout-active">' +
        '  <div class="df-checkout-active-info"><div class="df-side-icon-box is-success"><img src="/assets/icons/check-lg-light.svg" alt="" width="20" height="20" class="df-icon-light" /><img src="/assets/icons/check-lg-dark.svg" alt="" width="20" height="20" class="df-icon-dark" /></div><div><h2 class="df-checkout-title">Plano Pro Completo ativo na conta ' +
        esc(empresaAtual.razaoSocial) +
        '</h2><p class="df-checkout-desc">Assinatura mensal de <strong>' +
        precoPlanoPro +
        '/mês</strong> · Processos e checklists ilimitados liberados.</p></div></div>' +
        '  <div class="df-checkout-active-actions"><a href="/processos" class="df-btn-plan-primary" data-spa-link>Ir para o painel</a><button type="button" id="df-btn-cancelar-pro" class="df-btn-plan-danger">Voltar ao Plano Gratuito</button></div>' +
        '</div>';
    } else {
      checkoutHtml =
        '<form id="df-form-assinar-pro" class="df-checkout-grid">' +
        '  <div>' +
        '    <span class="df-plan-pill is-pro"><i class="bi bi-credit-card-2-front"></i><span>CONTRATAR PLANO PRO</span></span>' +
        '    <h2 class="df-checkout-title">Ativar Plano Pro Completo para ' +
        esc(empresaAtual.razaoSocial) +
        '</h2>' +
        '    <p class="df-checkout-desc">Escolha a forma de pagamento para liberar imediatamente processos ilimitados, documentos personalizados e download em lote.</p>' +
        '    <div class="df-payment-methods" role="radiogroup" aria-label="Forma de pagamento">' +
        '      <label class="df-payment-option is-selected" id="opt-pix"><input type="radio" name="metodoPagamento" value="PIX" checked /><div class="df-payment-option-head"><i class="bi bi-qr-code-scan"></i><div><strong>PIX Instantâneo</strong><span>Liberação na hora</span></div></div></label>' +
        '      <label class="df-payment-option" id="opt-cartao"><input type="radio" name="metodoPagamento" value="CARTAO" /><div class="df-payment-option-head"><i class="bi bi-credit-card"></i><div><strong>Cartão de Crédito</strong><span>Renovação mensal automática</span></div></div></label>' +
        '    </div>' +
        '    <div id="painel-pix-pro" class="df-payment-details"><div class="df-pix-box"><div class="df-pix-qr" aria-hidden="true"><i class="bi bi-qr-code"></i></div><div><p class="df-pix-title">Pagamento mensal via PIX · ' +
        precoPlanoPro +
        '</p><p class="df-pix-sub">Ao confirmar ao lado, seu ambiente empresarial é atualizado na hora para o Plano Pro Completo.</p></div></div></div>' +
        '    <div id="painel-cartao-pro" class="df-payment-details d-none">' +
        '      <div class="df-field-group is-first"><label for="nomeTitularCartao" class="df-label">Nome impresso no cartão</label><input type="text" id="nomeTitularCartao" class="df-input" placeholder="Ex.: MARIA S OLIVEIRA" /></div>' +
        '      <div class="df-field-row"><div><label for="numeroCartaoPro" class="df-label">Número do cartão</label><input type="text" id="numeroCartaoPro" class="df-input" placeholder="0000 0000 0000 0000" maxlength="19" /></div><div class="df-card-mini-grid"><div><label for="validadeCartaoPro" class="df-label">Validade</label><input type="text" id="validadeCartaoPro" class="df-input" placeholder="MM/AA" maxlength="5" /></div><div><label for="cvvCartaoPro" class="df-label">CVV</label><input type="text" id="cvvCartaoPro" class="df-input" placeholder="123" maxlength="4" /></div></div></div>' +
        '    </div>' +
        '  </div>' +
        '  <aside class="df-checkout-summary">' +
        '    <h3 class="df-summary-title">Resumo da assinatura</h3><p class="df-summary-subtitle">Sem fidelidade. Cancele quando quiser.</p>' +
        '    <div class="df-checkout-lines"><div class="df-checkout-line"><span>Empresa</span><strong>' +
        esc(empresaAtual.razaoSocial) +
        '</strong></div><div class="df-checkout-line"><span>Plano selecionado</span><strong>DocFlow Pro Completo</strong></div><div class="df-checkout-line"><span>Processos e documentos</span><strong>Ilimitados</strong></div><div class="df-checkout-line is-total"><span>Total mensal</span><strong>' +
        precoPlanoPro +
        '/mês</strong></div></div>' +
        '    <button type="submit" class="df-btn-plan-primary w-100"><i class="bi bi-check2-circle"></i><span>Ativar Plano Pro · ' +
        precoPlanoPro +
        '/mês</span></button>' +
        '    <p class="df-checkout-secure-note"><i class="bi bi-shield-lock"></i><span>Ativação instantânea para sua conta corporativa</span></p>' +
        '  </aside>' +
        '</form>';
    }

    root.innerHTML =
      '<main class="df-novo-main">' +
      '  <div class="df-container">' +
      '    <a href="' +
      (empresaAtual ? '/processos' : '/') +
      '" class="df-back-link" data-spa-link><img src="/assets/icons/back-light.svg" alt="" width="16" height="16" class="df-icon-light" /><img src="/assets/icons/back-dark.svg" alt="" width="16" height="16" class="df-icon-dark" /><span>' +
      (empresaAtual ? 'Voltar aos processos' : 'Voltar ao início') +
      '</span></a>' +
      consumeFlashAlertHtml() +
      '    <header class="df-planos-header"><p class="df-eyebrow">PLANOS E ASSINATURA</p><h1 class="df-novo-title">Escolha o plano ideal para o seu escritório</h1><p class="df-page-subtitle">Teste gratuitamente com até ' +
      limiteProcessosGratis +
      ' processos ou assine o Plano Pro Completo por <strong>' +
      precoPlanoPro +
      '/mês</strong> sem limites.</p></header>' +
      bannerUsoHtml +
      '    <section class="df-planos-grid" aria-label="Comparativo de planos">' +
      '      <article class="df-plan-card ' +
      (empresaAtual && !isPro ? 'is-current' : '') +
      '">' +
      '        <div class="df-plan-card-top"><span class="df-plan-pill is-free">ESSENCIAL · LIMITADO</span>' +
      (empresaAtual && !isPro ? '<span class="df-plan-active-tag">Seu plano atual</span>' : '') +
      '</div>' +
      '        <h2 class="df-plan-name">Plano Gratuito</h2><div class="df-plan-price-row"><span class="df-plan-price">R$ 0</span><span class="df-plan-period">/mês</span></div><p class="df-plan-summary">Para experimentar a coleta segura com limites reduzidos de processos e checklists.</p>' +
      '        <ul class="df-plan-features"><li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Máximo de <strong>' +
      limiteProcessosGratis +
      ' processos</strong> na conta</span></li><li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Até <strong>' +
      limiteDocumentosGratis +
      ' documentos sugeridos</strong> por processo</span></li><li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Link exclusivo sem login para o cliente</span></li><li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Criptografia AES-256-GCM e download individual</span></li><li class="is-blocked"><i class="bi bi-lock-fill"></i><span>Processos e documentos ilimitados</span></li><li class="is-blocked"><i class="bi bi-lock-fill"></i><span>Adicionar documentos personalizados na checklist</span></li><li class="is-blocked"><i class="bi bi-lock-fill"></i><span>Baixar todos os documentos em 1 clique</span></li></ul>' +
      '        <div class="df-plan-card-cta">' +
      (!empresaAtual
        ? '<a href="/empresas/cadastro" class="df-btn-plan-secondary" data-spa-link>Começar grátis</a>'
        : '<span class="df-plan-current-note">' + (!isPro ? 'Plano gratuito ativo' : 'Plano básico de entrada') + '</span>') +
      '</div>' +
      '      </article>' +
      '      <article class="df-plan-card is-pro ' +
      (empresaAtual && isPro ? 'is-current' : '') +
      '">' +
      '        <div class="df-plan-card-top"><span class="df-plan-pill is-pro"><i class="bi bi-stars"></i><span>PLANO PRO COMPLETO</span></span>' +
      (empresaAtual && isPro
        ? '<span class="df-plan-active-tag is-pro">Ativo na sua conta</span>'
        : '<span class="df-plan-rec-tag">Mais escolhido</span>') +
      '</div>' +
      '        <h2 class="df-plan-name">Plano Pro</h2><div class="df-plan-price-row"><span class="df-plan-price">' +
      precoPlanoPro +
      '</span><span class="df-plan-period">/mês</span></div><p class="df-plan-summary">Tudo liberado, sem travas de volume e com produtividade máxima para equipes e escritórios.</p>' +
      '        <ul class="df-plan-features"><li class="is-included"><i class="bi bi-check-circle-fill"></i><span><strong>Processos ilimitados</strong> para todos os clientes</span></li><li class="is-included"><i class="bi bi-check-circle-fill"></i><span><strong>Documentos ilimitados</strong> por checklist</span></li><li class="is-included"><i class="bi bi-check-circle-fill"></i><span><strong>Documentos personalizados</strong> livres em qualquer processo</span></li><li class="is-included"><i class="bi bi-check-circle-fill"></i><span><strong>Download em lote (1 clique)</strong> de todos os arquivos recebidos</span></li><li class="is-included"><i class="bi bi-check-circle-fill"></i><span><strong>Conferência e rejeição motivada</strong> com reabertura instantânea</span></li><li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Compartilhamento direto via WhatsApp, E-mail e link seguro</span></li><li class="is-included"><i class="bi bi-check-circle-fill"></i><span>Criptografia AES-256-GCM e suporte prioritário</span></li></ul>' +
      '        <div class="df-plan-card-cta">' +
      (!empresaAtual
        ? '<a href="/empresas/cadastro" class="df-btn-plan-primary" data-spa-link><span>Cadastrar e assinar por ' +
          precoPlanoPro +
          '/mês</span><i class="bi bi-arrow-right"></i></a>'
        : !isPro
        ? '<a href="#assinar-pro" class="df-btn-plan-primary"><span>Contratar Plano Pro · ' +
          precoPlanoPro +
          '/mês</span><i class="bi bi-arrow-right"></i></a>'
        : '<a href="/processos/novo" class="df-btn-plan-primary" data-spa-link><span>Criar novo processo ilimitado</span><i class="bi bi-plus-lg"></i></a>') +
      '</div>' +
      '      </article>' +
      '    </section>' +
      '    <section id="assinar-pro" class="df-checkout-card" aria-label="Contratação do Plano Pro">' +
      checkoutHtml +
      '</section>' +
      '  </div>' +
      '</main>';

    var optPix = document.getElementById('opt-pix');
    var optCartao = document.getElementById('opt-cartao');
    var painelPix = document.getElementById('painel-pix-pro');
    var painelCartao = document.getElementById('painel-cartao-pro');

    if (optPix && optCartao) {
      optPix.addEventListener('click', function () {
        optCartao.classList.remove('is-selected');
        optPix.classList.add('is-selected');
        painelCartao.classList.add('d-none');
        painelPix.classList.remove('d-none');
      });
      optCartao.addEventListener('click', function () {
        optPix.classList.remove('is-selected');
        optCartao.classList.add('is-selected');
        painelPix.classList.add('d-none');
        painelCartao.classList.remove('d-none');
      });
    }

    var formAssinar = document.getElementById('df-form-assinar-pro');
    if (formAssinar) {
      formAssinar.addEventListener('submit', async function (e) {
        e.preventDefault();
        var metodo = formAssinar.metodoPagamento ? formAssinar.metodoPagamento.value : 'PIX';
        try {
          var subRes = await global.docflowApi.post('/auth/planos/assinar', { metodoPagamento: metodo });
          syncStateFromAuthPayload(subRes);
          renderNavbar();
          setFlashMessage('success', subRes.message || 'Plano Pro ativado com sucesso!');
          renderPlanosView();
        } catch (err) {}
      });
    }

    var btnCancelar = document.getElementById('df-btn-cancelar-pro');
    if (btnCancelar) {
      btnCancelar.addEventListener('click', async function () {
        var ok = await global.confirmarAcaoDocFlow({
          titulo: 'Voltar para o Plano Gratuito',
          mensagem: 'Processos já existentes serão mantidos, mas novos processos ficarão limitados a 3 no total e 3 documentos sugeridos.',
          textoConfirmar: 'Voltar ao Gratuito',
          perigo: true
        });
        if (!ok) return;
        try {
          var cancelRes = await global.docflowApi.post('/auth/planos/cancelar', {});
          syncStateFromAuthPayload(cancelRes);
          renderNavbar();
          setFlashMessage('warning', cancelRes.message || 'Conta retornou para o Plano Gratuito.');
          renderPlanosView();
        } catch (err) {}
      });
    }

    afterViewRender('Planos e Assinatura');
  }

  /* ========================================================================
     10. PORTAL PÚBLICO DE UPLOAD DO CLIENTE (/upload/:token)
     ======================================================================== */

  async function renderUploadPublicoView(token) {
    var root = getAppRoot();
    root.innerHTML = renderLoadingHtml('Carregando solicitação de documentos...');

    try {
      var res = await global.docflowApi.get('/upload/' + encodeURIComponent(token), {
        isPublic: true,
        skipAuthRedirect: true,
        silentError: true
      });
      var processo = res.processo;
      var empresaNome =
        processo.cliente && processo.cliente.empresa ? processo.cliente.empresa.razaoSocial.toUpperCase() : 'EMPRESA';

      var cardsHtml = (processo.documentos || [])
        .map(function (doc) {
          var iconHtml =
            doc.status === 'RECEBIDO'
              ? '<img src="/assets/icons/doc-green-light.svg" alt="" width="20" height="20" class="df-icon-light" /><img src="/assets/icons/doc-green-dark.svg" alt="" width="20" height="20" class="df-icon-dark" />'
              : '<img src="/assets/icons/doc-row-light.svg" alt="" width="20" height="20" class="df-icon-light" /><img src="/assets/icons/doc-row-dark.svg" alt="" width="20" height="20" class="df-icon-dark" />';

          var badgeHtml =
            doc.status === 'RECEBIDO'
              ? '<span class="df-doc-badge is-recebido">Recebido</span>'
              : '<span class="df-doc-badge is-pendente">Pendente</span>';

          var bodyHtml = '';
          if (doc.status === 'PENDENTE' && processo.status === 'EM_ANDAMENTO') {
            bodyHtml =
              '<form id="form-upload-' +
              doc.id +
              '" class="form-upload-item" data-doc-id="' +
              doc.id +
              '" data-doc-nome="' +
              esc(doc.nomeDocumento) +
              '">' +
              '  <input type="hidden" name="documentoId" value="' +
              doc.id +
              '" />' +
              '  <input type="file" id="input-file-' +
              doc.id +
              '" name="arquivo" accept=".pdf,.jpg,.jpeg,.png" class="df-upload-input-hidden input-arquivo-upload" data-doc-id="' +
              doc.id +
              '" />' +
              '  <div class="df-upload-dropzone" id="dropzone-' +
              doc.id +
              '" data-doc-id="' +
              doc.id +
              '">' +
              '    <div class="df-upload-dropzone-left">' +
              '      <span id="dropzone-icon-' +
              doc.id +
              '" class="df-upload-dropzone-icon">' +
              '        <img src="/assets/icons/upload-light.svg" alt="" width="22" height="22" class="df-icon-light" />' +
              '        <img src="/assets/icons/upload-dark.svg" alt="" width="22" height="22" class="df-icon-dark" />' +
              '      </span>' +
              '      <div class="df-upload-dropzone-text">' +
              '        <span class="df-upload-dropzone-primary" id="dropzone-label-' +
              doc.id +
              '">Arraste o arquivo aqui ou selecione</span>' +
              '        <span class="df-upload-dropzone-secondary" id="dropzone-sub-' +
              doc.id +
              '">PDF, JPG ou PNG &nbsp;·&nbsp; Máximo de 5 MB</span>' +
              '      </div>' +
              '    </div>' +
              '    <div class="df-upload-dropzone-actions">' +
              '      <button type="button" class="df-upload-preview-btn d-none" id="btn-preview-' +
              doc.id +
              '" data-doc-id="' +
              doc.id +
              '"><i class="bi bi-eye"></i><span>Abrir documento</span></button>' +
              '      <label for="input-file-' +
              doc.id +
              '" class="df-upload-select-btn" id="btn-select-' +
              doc.id +
              '">Selecionar arquivo</label>' +
              '      <button type="button" class="df-upload-remove-btn d-none" id="btn-remove-' +
              doc.id +
              '" data-doc-id="' +
              doc.id +
              '" title="Remover arquivo selecionado" aria-label="Remover arquivo selecionado"><i class="bi bi-trash3"></i></button>' +
              '    </div>' +
              '  </div>' +
              '  <div class="df-upload-doc-error d-none" id="erro-doc-' +
              doc.id +
              '" role="alert"></div>' +
              '</form>';
          } else if (doc.status === 'RECEBIDO') {
            bodyHtml =
              '<div class="df-upload-received-box"><img src="/assets/icons/lock-sm-light.svg" alt="" width="14" height="14" class="df-icon-light" /><img src="/assets/icons/lock-sm-dark.svg" alt="" width="14" height="14" class="df-icon-dark" /><span>Arquivo enviado e armazenado com segurança (<strong>' +
              esc(doc.arquivoNome) +
              '</strong>).</span></div>';
          }

          return (
            '<article class="df-upload-doc-card" id="card-documento-' +
            doc.id +
            '" data-doc-nome="' +
            esc(doc.nomeDocumento) +
            '">' +
            '  <div class="df-upload-doc-head">' +
            '    <div class="df-upload-doc-title-wrap" id="titulo-doc-' +
            doc.id +
            '"><span id="icone-doc-' +
            doc.id +
            '">' +
            iconHtml +
            '</span><span class="df-upload-doc-title">' +
            esc(doc.nomeDocumento) +
            '</span></div>' +
            '    <div id="badge-doc-' +
            doc.id +
            '">' +
            badgeHtml +
            '</div>' +
            '  </div>' +
            '  <div id="conteudo-acao-doc-' +
            doc.id +
            '">' +
            bodyHtml +
            '</div>' +
            '</article>'
          );
        })
        .join('');

      root.innerHTML =
        '<main class="df-upload-main">' +
        '  <div class="df-upload-container">' +
        '    <div id="alerta-feedback-container"></div>' +
        '    <section class="df-upload-hero">' +
        '      <div>' +
        '        <span class="df-eyebrow">SOLICITAÇÃO DE ' +
        esc(empresaNome) +
        '</span>' +
        '        <h1 class="df-upload-title">' +
        esc(processo.nomeProcesso) +
        '</h1>' +
        '        <p class="df-upload-subtitle">Olá, ' +
        esc(processo.cliente ? processo.cliente.nome : 'Cliente') +
        '. Envie abaixo os documentos solicitados pela sua empresa.</p>' +
        '      </div>' +
        '      <div id="badge-status-processo">' +
        (processo.status === 'CONCLUIDO'
          ? '<span class="df-upload-status-pill is-concluido">Processo concluído</span>'
          : '<span class="df-upload-status-pill is-andamento">Aguardando documentos</span>') +
        '</div>' +
        '    </section>' +
        '    <section class="df-upload-progress-card">' +
        '      <span id="texto-progresso-contagem" class="df-upload-progress-label">' +
        (processo.documentosRecebidos || 0) +
        ' de ' +
        (processo.totalDocumentos || 0) +
        ' documentos enviados</span>' +
        '      <div class="df-upload-progress-track"><div id="barra-progresso-preenchimento" class="df-upload-progress-fill" data-progress="' +
        (processo.progresso || 0) +
        '"></div></div>' +
        '      <span id="texto-progresso-porcentagem" class="df-upload-progress-pct ' +
        (processo.status === 'CONCLUIDO' ? 'is-concluido' : '') +
        '">' +
        (processo.progresso || 0) +
        '%</span>' +
        '    </section>' +
        '    <section class="df-upload-list" id="lista-cards-documentos">' +
        cardsHtml +
        '</section>' +
        (processo.status === 'EM_ANDAMENTO'
          ? '<div class="df-upload-footer-bar" id="rodape-envio-documentos"><div class="df-upload-security-note"><img src="/assets/icons/lock-light.svg" alt="" width="17" height="17" class="df-icon-light" /><img src="/assets/icons/lock-dark.svg" alt="" width="17" height="17" class="df-icon-dark" /><span>Seus arquivos serão enviados somente para esta solicitação.</span></div><div class="df-upload-submit-wrap"><button type="button" id="btn-enviar-todos" class="df-upload-submit-btn" disabled><span>Enviar documentos</span></button><p class="df-upload-helper" id="texto-helper-envio">Selecione os arquivos para habilitar o envio.</p></div></div>'
          : '') +
        '  </div>' +
        '</main>';

      bindUploadPublicoInteractions(token);
    } catch (err) {
      root.innerHTML =
        '<main class="df-login-main">' +
        '  <div class="df-container d-flex justify-content-center">' +
        '    <div class="df-login-card text-center">' +
        '      <div class="df-side-icon-box is-brand mx-auto mb-3"><i class="bi bi-link-45deg fs-3"></i></div>' +
        '      <h1 class="df-login-card-title">Link indisponível</h1>' +
        '      <p class="df-login-card-sub mb-4">' +
        esc(err.message || 'Este link não é mais válido. Solicite um novo link à empresa.') +
        '</p>' +
        '      <a href="/" class="df-hero-btn-secondary d-inline-flex text-decoration-none" data-spa-link>Ir para a página inicial</a>' +
        '    </div>' +
        '  </div>' +
        '</main>';
    }

    afterViewRender('Envio de Documentos');
  }

  function bindUploadPublicoInteractions(token) {
    var arquivosAnexadosMap = {};

    var formatarTamanhoArquivo = function (bytes) {
      if (!bytes || bytes < 1024) return (bytes || 0) + ' B';
      if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
      return (bytes / (1024 * 1024)).toFixed(2).replace('.', ',') + ' MB';
    };

    var iconePadraoDropzoneHtml = function () {
      return (
        '<img src="/assets/icons/upload-light.svg" alt="" width="22" height="22" class="df-icon-light" />' +
        '<img src="/assets/icons/upload-dark.svg" alt="" width="22" height="22" class="df-icon-dark" />'
      );
    };

    var limparErroDoc = function (docId) {
      var dropzone = document.getElementById('dropzone-' + docId);
      var erroEl = document.getElementById('erro-doc-' + docId);
      if (dropzone) dropzone.classList.remove('is-error');
      if (erroEl) {
        erroEl.classList.add('d-none');
        erroEl.innerHTML = '';
      }
    };

    var exibirErroDoc = function (docId, mensagem) {
      var dropzone = document.getElementById('dropzone-' + docId);
      var erroEl = document.getElementById('erro-doc-' + docId);
      if (dropzone) dropzone.classList.add('is-error');
      if (erroEl) {
        erroEl.innerHTML = '<i class="bi bi-exclamation-octagon-fill"></i><span>' + esc(mensagem) + '</span>';
        erroEl.classList.remove('d-none');
      }
    };

    var verificarSelecionados = function () {
      var inputs = document.querySelectorAll('.input-arquivo-upload');
      var total = 0;
      inputs.forEach(function (input) {
        if (input.files && input.files.length > 0) total++;
      });
      var btnEnviar = document.getElementById('btn-enviar-todos');
      var helper = document.getElementById('texto-helper-envio');
      if (btnEnviar) btnEnviar.disabled = total === 0;
      if (helper) {
        helper.textContent =
          total === 0
            ? 'Selecione os arquivos para habilitar o envio.'
            : total === 1
            ? '1 arquivo selecionado pronto para envio.'
            : total + ' arquivos selecionados prontos para envio.';
      }
    };

    var abrirPreviewArquivoAnexado = function (docId) {
      var item = arquivosAnexadosMap[String(docId)];
      if (!item || !item.objectUrl) return;

      var isPdf = item.file.type === 'application/pdf' || /\.pdf$/i.test(item.file.name);
      var mediaHtml = isPdf
        ? '<div class="df-upload-preview-frame"><iframe src="' +
          item.objectUrl +
          '" class="df-upload-preview-iframe" title="' +
          esc(item.file.name) +
          '"></iframe></div>'
        : '<div class="df-upload-preview-frame"><img src="' +
          item.objectUrl +
          '" alt="' +
          esc(item.file.name) +
          '" class="df-upload-preview-img" /></div>';

      global.abrirModalCrudDocFlow({
        wide: true,
        titulo: 'Conferir: ' + item.docNome,
        subtitulo: item.file.name + ' · ' + item.tamanhoStr,
        conteudoHtml:
          mediaHtml +
          '<div class="df-modal-card-actions">' +
          '  <a href="' +
          item.objectUrl +
          '" target="_blank" rel="noopener noreferrer" class="df-btn-cancelar text-decoration-none d-inline-flex align-items-center justify-content-center gap-2"><i class="bi bi-box-arrow-up-right"></i><span>Abrir em nova guia</span></a>' +
          '  <button type="button" class="df-btn-submit-processo" onclick="fecharModalCrudDocFlow()">Está correto (Fechar)</button>' +
          '</div>'
      });
    };

    var limparAnexoPreview = function (docId) {
      var key = String(docId);
      if (arquivosAnexadosMap[key] && arquivosAnexadosMap[key].objectUrl) {
        URL.revokeObjectURL(arquivosAnexadosMap[key].objectUrl);
      }
      delete arquivosAnexadosMap[key];
    };

    var restaurarVisualPendente = function (docId) {
      var card = document.getElementById('card-documento-' + docId);
      var badgeDoc = document.getElementById('badge-doc-' + docId);
      var dropzone = document.getElementById('dropzone-' + docId);
      var iconWrap = document.getElementById('dropzone-icon-' + docId);
      var label = document.getElementById('dropzone-label-' + docId);
      var sub = document.getElementById('dropzone-sub-' + docId);
      var btnPreview = document.getElementById('btn-preview-' + docId);
      var btnSelect = document.getElementById('btn-select-' + docId);
      var btnRemove = document.getElementById('btn-remove-' + docId);

      limparAnexoPreview(docId);
      if (card) card.classList.remove('is-attached');
      if (badgeDoc) badgeDoc.innerHTML = '<span class="df-doc-badge is-pendente">Pendente</span>';
      if (dropzone) dropzone.classList.remove('is-selected');
      if (iconWrap) iconWrap.innerHTML = iconePadraoDropzoneHtml();
      if (label) label.textContent = 'Arraste o arquivo aqui ou selecione';
      if (sub) sub.innerHTML = 'PDF, JPG ou PNG &nbsp;·&nbsp; Máximo de 5 MB';
      if (btnPreview) btnPreview.classList.add('d-none');
      if (btnSelect) btnSelect.textContent = 'Selecionar arquivo';
      if (btnRemove) btnRemove.classList.add('d-none');
    };

    var atualizarSelecionado = function (docId) {
      var input = document.getElementById('input-file-' + docId);
      var card = document.getElementById('card-documento-' + docId);
      var badgeDoc = document.getElementById('badge-doc-' + docId);
      var dropzone = document.getElementById('dropzone-' + docId);
      var iconWrap = document.getElementById('dropzone-icon-' + docId);
      var label = document.getElementById('dropzone-label-' + docId);
      var sub = document.getElementById('dropzone-sub-' + docId);
      var btnPreview = document.getElementById('btn-preview-' + docId);
      var btnSelect = document.getElementById('btn-select-' + docId);
      var btnRemove = document.getElementById('btn-remove-' + docId);
      limparErroDoc(docId);

      if (input && input.files && input.files.length > 0) {
        var arquivo = input.files[0];
        var extOk = /\.(pdf|jpe?g|png)$/i.test(arquivo.name);
        if (!extOk || arquivo.size > global.DOCFLOW_CONFIG.LIMITE_ARQUIVO_BYTES) {
          input.value = '';
          restaurarVisualPendente(docId);
          exibirErroDoc(docId, 'Selecione um arquivo válido (PDF, JPG ou PNG de até 5 MB).');
          verificarSelecionados();
          return;
        }

        limparAnexoPreview(docId);
        var tamanhoStr = formatarTamanhoArquivo(arquivo.size);
        var docNome = (card && card.getAttribute('data-doc-nome')) || 'Documento';
        arquivosAnexadosMap[String(docId)] = {
          file: arquivo,
          objectUrl: URL.createObjectURL(arquivo),
          docNome: docNome,
          tamanhoStr: tamanhoStr
        };

        if (card) card.classList.add('is-attached');
        if (badgeDoc) {
          badgeDoc.innerHTML =
            '<span class="df-doc-badge is-anexado"><i class="bi bi-paperclip"></i><span>Arquivo anexado</span></span>';
        }
        if (dropzone) dropzone.classList.add('is-selected');
        if (iconWrap) {
          iconWrap.innerHTML =
            '<span class="df-upload-attached-icon"><i class="bi bi-file-earmark-check-fill"></i></span>';
        }
        if (label) {
          label.innerHTML = esc(arquivo.name) + ' <span class="df-upload-ready-tag">Anexado</span>';
        }
        if (sub) {
          sub.textContent = 'Tamanho: ' + tamanhoStr + " · Clique em 'Abrir documento' para conferir se está correto";
        }
        if (btnPreview) btnPreview.classList.remove('d-none');
        if (btnSelect) btnSelect.textContent = 'Trocar arquivo';
        if (btnRemove) btnRemove.classList.remove('d-none');
      } else {
        restaurarVisualPendente(docId);
      }
      verificarSelecionados();
    };

    document.querySelectorAll('.input-arquivo-upload').forEach(function (input) {
      input.addEventListener('change', function () {
        atualizarSelecionado(input.dataset.docId);
      });
    });

    document.querySelectorAll('.df-upload-preview-btn[data-doc-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        abrirPreviewArquivoAnexado(btn.dataset.docId);
      });
    });

    document.querySelectorAll('.df-upload-remove-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = document.getElementById('input-file-' + btn.dataset.docId);
        if (input) input.value = '';
        atualizarSelecionado(btn.dataset.docId);
      });
    });

    document.querySelectorAll('.df-upload-dropzone').forEach(function (dz) {
      var docId = dz.dataset.docId;
      dz.addEventListener('dragover', function (e) {
        e.preventDefault();
        dz.classList.add('is-dragover');
      });
      dz.addEventListener('dragleave', function (e) {
        e.preventDefault();
        dz.classList.remove('is-dragover');
      });
      dz.addEventListener('drop', function (e) {
        e.preventDefault();
        dz.classList.remove('is-dragover');
        var input = document.getElementById('input-file-' + docId);
        if (input && e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          input.files = e.dataTransfer.files;
          atualizarSelecionado(docId);
        }
      });
    });

    var enviarUm = async function (docId) {
      var form = document.getElementById('form-upload-' + docId);
      var input = document.getElementById('input-file-' + docId);
      if (!form || !input || !input.files || input.files.length === 0) return false;

      limparErroDoc(docId);
      var formData = new FormData(form);
      input.disabled = true;

      try {
        var data = await global.docflowApi.upload('/upload/' + encodeURIComponent(token), formData, {
          silentError: true
        });

        var card = document.getElementById('card-documento-' + docId);
        if (card) card.classList.remove('is-attached');

        var badgeDoc = document.getElementById('badge-doc-' + docId);
        if (badgeDoc) badgeDoc.innerHTML = '<span class="df-doc-badge is-recebido">Recebido</span>';

        var iconeDoc = document.getElementById('icone-doc-' + docId);
        if (iconeDoc) {
          iconeDoc.innerHTML =
            '<img src="/assets/icons/doc-green-light.svg" alt="" width="20" height="20" class="df-icon-light" />' +
            '<img src="/assets/icons/doc-green-dark.svg" alt="" width="20" height="20" class="df-icon-dark" />';
        }

        var temPreviewLocal = Boolean(arquivosAnexadosMap[String(docId)]);
        var conteudo = document.getElementById('conteudo-acao-doc-' + docId);
        if (conteudo) {
          conteudo.innerHTML =
            '<div class="df-upload-received-box' +
            (temPreviewLocal ? ' has-preview' : '') +
            '">' +
            '  <div class="df-upload-received-info">' +
            '    <img src="/assets/icons/lock-sm-light.svg" alt="" width="14" height="14" class="df-icon-light" />' +
            '    <img src="/assets/icons/lock-sm-dark.svg" alt="" width="14" height="14" class="df-icon-dark" />' +
            '    <span>Arquivo enviado e armazenado com segurança (<strong>' +
            esc(data.arquivoNome) +
            '</strong>).</span>' +
            '  </div>' +
            (temPreviewLocal
              ? '<button type="button" class="df-upload-preview-btn is-compact js-preview-sent-doc" data-doc-id="' +
                docId +
                '"><i class="bi bi-eye"></i><span>Abrir documento</span></button>'
              : '') +
            '</div>';

          var sentPreviewBtn = conteudo.querySelector('.js-preview-sent-doc');
          if (sentPreviewBtn) {
            sentPreviewBtn.addEventListener('click', function () {
              abrirPreviewArquivoAnexado(docId);
            });
          }
        }

        var contagem = document.getElementById('texto-progresso-contagem');
        if (contagem) contagem.textContent = data.documentosRecebidos + ' de ' + data.totalDocumentos + ' documentos enviados';

        var pct = document.getElementById('texto-progresso-porcentagem');
        if (pct) {
          pct.textContent = data.progresso + '%';
          if (data.processoConcluido) pct.classList.add('is-concluido');
        }

        var barra = document.getElementById('barra-progresso-preenchimento');
        if (barra) barra.style.width = data.progresso + '%';

        if (data.processoConcluido) {
          var badgeProc = document.getElementById('badge-status-processo');
          if (badgeProc) badgeProc.innerHTML = '<span class="df-upload-status-pill is-concluido">Processo concluído</span>';
          var rodape = document.getElementById('rodape-envio-documentos');
          if (rodape) rodape.classList.add('d-none');
          global.exibirToastDocFlow('success', 'Todos os documentos foram recebidos e o processo foi concluído!');
        } else {
          global.exibirToastDocFlow('success', 'Documento recebido com criptografia AES-256-GCM.');
        }

        verificarSelecionados();
        return true;
      } catch (err) {
        input.disabled = false;
        exibirErroDoc(docId, err.message || 'Erro ao enviar documento.');
        return false;
      }
    };

    var btnTodos = document.getElementById('btn-enviar-todos');
    if (btnTodos) {
      btnTodos.addEventListener('click', async function () {
        var forms = document.querySelectorAll('.form-upload-item');
        var pendentes = [];
        forms.forEach(function (f) {
          var inp = f.querySelector('.input-arquivo-upload');
          if (inp && inp.files && inp.files.length > 0) pendentes.push(f.dataset.docId);
        });
        if (pendentes.length === 0) return;

        btnTodos.disabled = true;
        var orig = btnTodos.innerHTML;
        for (var i = 0; i < pendentes.length; i++) {
          btnTodos.innerHTML =
            '<span class="spinner-border spinner-border-sm"></span><span>Enviando (' + (i + 1) + '/' + pendentes.length + ')</span>';
          await enviarUm(pendentes[i]);
        }
        btnTodos.innerHTML = orig;
        verificarSelecionados();
      });
    }
  }

  /* ========================================================================
     11. PÁGINA 404 & ROTEADOR SPA
     ======================================================================== */

  function renderNotFoundView() {
    var root = getAppRoot();
    root.innerHTML =
      '<main class="df-login-main">' +
      '  <div class="df-container d-flex justify-content-center">' +
      '    <div class="df-login-card text-center">' +
      '      <div class="df-side-icon-box is-brand mx-auto mb-3"><i class="bi bi-folder-x fs-4"></i></div>' +
      '      <h1 class="df-login-card-title">Página não encontrada</h1>' +
      '      <p class="df-login-card-sub mb-4">O recurso solicitado não foi encontrado.</p>' +
      '      <a href="' +
      (isAuthenticated() ? '/processos' : '/') +
      '" class="df-hero-btn-primary d-inline-flex text-decoration-none" data-spa-link><span>Voltar ao início</span><img src="/assets/icons/arrow-white.svg" alt="" width="16" height="16" /></a>' +
      '    </div>' +
      '  </div>' +
      '</main>';
    afterViewRender('Página não encontrada');
  }

  async function renderCurrentRoute() {
    var pathname = (global.location.pathname || '/').replace(/\/+$/, '') || '/';
    state.currentPath = pathname;

    if (!isPublicRoute(pathname) && !isAuthenticated()) {
      global.exibirToastDocFlow('warning', 'Faça login para acessar esta área.');
      global.history.replaceState({}, '', '/login');
      pathname = '/login';
    }

    renderNavbar();

    if (pathname === '/') return renderHomeView();
    if (pathname === '/login') return renderLoginView();
    if (pathname === '/empresas/cadastro' || pathname === '/cadastro') return renderCadastroEmpresaView();
    if (pathname === '/esqueci-senha') return renderEsqueciSenhaView();

    var resetMatch = pathname.match(/^\/redefinir-senha\/([^/]+)$/);
    if (resetMatch) return renderRedefinirSenhaView(resetMatch[1]);

    var uploadMatch = pathname.match(/^\/upload\/([^/]+)$/);
    if (uploadMatch) return renderUploadPublicoView(uploadMatch[1]);

    if (pathname === '/planos') return renderPlanosView();
    if (pathname === '/processos') return renderPainelProcessosView();
    if (pathname === '/processos/novo') return renderNovoProcessoView();

    var editProcMatch = pathname.match(/^\/processos\/(\d+)\/editar$/);
    if (editProcMatch) return renderEditarProcessoView(editProcMatch[1]);

    var detailProcMatch = pathname.match(/^\/processos\/(\d+)$/);
    if (detailProcMatch) return renderDetalheProcessoView(detailProcMatch[1]);

    if (pathname === '/clientes') return renderClientesView();
    if (pathname === '/documentos') return renderDocumentosView();
    if (pathname === '/lembretes') return renderLembretesView();
    if (pathname === '/empresa/dados') return renderDadosEmpresaView();

    return renderNotFoundView();
  }

  async function initApp() {
    state.user = global.docflowApi.getStoredUser();
    state.usoPlano = global.docflowApi.getStoredUsoPlano();

    document.addEventListener('click', function (e) {
      var anchor = e.target.closest('a[data-spa-link]');
      if (!anchor) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || anchor.target === '_blank') return;
      var href = anchor.getAttribute('href');
      if (!href || /^https?:\/\//i.test(href) || href.indexOf('mailto:') === 0) return;
      e.preventDefault();
      navigateTo(href);
    });

    global.addEventListener('popstate', function () {
      renderCurrentRoute();
    });

    if (isAuthenticated() && !isMinimalUploadRoute(global.location.pathname || '/')) {
      try {
        var meRes = await global.docflowApi.get('/auth/me', { silentError: true });
        syncStateFromAuthPayload(meRes);
        state.sessionChecked = true;
      } catch (err) {
        // Caso o token esteja expirado (401), o interceptor em api.js já limpa o storage e redireciona para /login
        if (err && err.status === 401) {
          return;
        }
      }
    }

    renderCurrentRoute();
  }

  global.docflowRouter = {
    navigateTo: navigateTo,
    logout: fazerLogout
  };

  document.addEventListener('DOMContentLoaded', initApp);
})(window);
