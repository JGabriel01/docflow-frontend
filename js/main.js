/**
 * DocFlow PWA — Utilitários de Interface Cliente (Máscaras, Tema, Modais, Toasts e Service Worker)
 */

function escaparHtmlDocFlow(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function definirTemaDocFlow(proximoTema) {
  const raiz = document.documentElement;
  const tema = proximoTema === 'dark' ? 'dark' : 'light';

  raiz.classList.add('transicao-tema');
  raiz.setAttribute('data-theme', tema);
  raiz.setAttribute('data-bs-theme', tema);
  raiz.style.colorScheme = tema;
  localStorage.setItem('docflow_theme', tema);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', tema === 'dark' ? '#0a0e17' : '#0066ff');
  }

  setTimeout(() => {
    raiz.classList.remove('transicao-tema');
  }, 300);
}

function alternarTemaDocFlow() {
  const raiz = document.documentElement;
  const temaAtual = raiz.getAttribute('data-theme') || raiz.getAttribute('data-bs-theme') || 'dark';
  const proximoTema = temaAtual === 'dark' ? 'light' : 'dark';
  definirTemaDocFlow(proximoTema);
}

/**
 * Alterna a visibilidade de um campo de senha (type="password" <-> "text")
 */
function alternarVisibilidadeSenha(inputId) {
  const input = document.getElementById(inputId);
  if (!input) return;

  const visivel = input.type === 'text';
  input.type = visivel ? 'password' : 'text';

  const wrapper = input.closest('.df-input-password-wrap');
  const botao = wrapper ? wrapper.querySelector('.df-password-toggle') : null;
  if (botao) {
    botao.setAttribute('aria-pressed', String(!visivel));
    botao.style.opacity = visivel ? '' : '1';
  }
}

/**
 * Exibe feedback visual padronizado em toast flutuante
 * @param {'success'|'danger'|'warning'|'info'} tipo
 * @param {string} mensagem
 * @param {number} [duracao=4200]
 */
function exibirToastDocFlow(tipo, mensagem, duracao = 4200) {
  const container = document.getElementById('df-toast-root');
  if (!container || !mensagem) return;

  const icones = {
    success: 'bi-check-circle-fill',
    danger: 'bi-exclamation-octagon-fill',
    warning: 'bi-exclamation-triangle-fill',
    info: 'bi-info-circle-fill'
  };
  const tipoNorm = icones[tipo] ? tipo : 'info';

  const toast = document.createElement('div');
  toast.className = `df-toast is-${tipoNorm}`;
  toast.setAttribute('role', 'alert');
  toast.innerHTML = `
    <div class="df-toast-body">
      <i class="bi ${icones[tipoNorm]} df-toast-icon"></i>
      <span>${escaparHtmlDocFlow(mensagem)}</span>
    </div>
    <button type="button" class="df-alert-close" aria-label="Fechar aviso">
      <img src="/assets/icons/close-light.svg" alt="" width="12" height="12" class="df-icon-light" />
      <img src="/assets/icons/close-dark.svg" alt="" width="12" height="12" class="df-icon-dark" />
    </button>
  `;

  const fechar = () => {
    if (toast.classList.contains('is-closing')) return;
    toast.classList.add('is-closing');
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 180);
  };

  const btnClose = toast.querySelector('.df-alert-close');
  if (btnClose) btnClose.addEventListener('click', fechar);

  container.appendChild(toast);

  if (duracao > 0) {
    setTimeout(fechar, duracao);
  }
}

/**
 * Abre diálogo visual de confirmação (para exclusões e ações destrutivas)
 */
let _confirmResolver = null;

function confirmarAcaoDocFlow({
  titulo = 'Confirmar ação',
  mensagem = 'Deseja continuar com esta operação?',
  textoConfirmar = 'Confirmar',
  textoCancelar = 'Cancelar',
  perigo = true
} = {}) {
  const modal = document.getElementById('df-confirm-modal');
  if (!modal) {
    return Promise.resolve(window.confirm(mensagem));
  }

  const tituloEl = document.getElementById('df-confirm-title');
  const msgEl = document.getElementById('df-confirm-message');
  const iconBoxEl = document.getElementById('df-confirm-icon-box');
  const btnConfirm = document.getElementById('df-confirm-accept-btn');
  const btnCancel = document.getElementById('df-confirm-cancel-btn');

  if (tituloEl) tituloEl.textContent = titulo;
  if (msgEl) msgEl.textContent = mensagem;
  if (iconBoxEl) {
    iconBoxEl.className = perigo ? 'df-danger-icon-box mb-3' : 'df-side-icon-box is-brand mb-3';
    iconBoxEl.innerHTML = perigo
      ? '<i class="bi bi-exclamation-triangle"></i>'
      : '<i class="bi bi-question-circle"></i>';
  }
  if (btnConfirm) {
    btnConfirm.textContent = textoConfirmar;
    btnConfirm.className = perigo ? 'df-btn-danger-solid' : 'df-btn-side-primary';
  }
  if (btnCancel) {
    btnCancel.textContent = textoCancelar;
  }

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
  });

  return new Promise((resolve) => {
    _confirmResolver = resolve;
  });
}

function resolverConfirmacaoDocFlow(confirmado) {
  const modal = document.getElementById('df-confirm-modal');
  if (modal && !modal.hidden) {
    modal.classList.remove('is-open');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!modal.classList.contains('is-open')) {
        modal.hidden = true;
      }
    }, 200);
  }
  if (_confirmResolver) {
    const resolve = _confirmResolver;
    _confirmResolver = null;
    resolve(Boolean(confirmado));
  }
}

/**
 * Abre o modal genérico de criação/edição CRUD
 */
function abrirModalCrudDocFlow({ titulo = '', subtitulo = '', conteudoHtml = '', wide = false } = {}) {
  const modal = document.getElementById('df-crud-modal');
  const card = document.getElementById('df-crud-card');
  const tituloEl = document.getElementById('df-crud-title');
  const subEl = document.getElementById('df-crud-subtitle');
  const bodyEl = document.getElementById('df-crud-body');

  if (!modal || !bodyEl) return;

  if (card) {
    card.classList.toggle('is-wide', Boolean(wide));
  }
  if (tituloEl) tituloEl.textContent = titulo;
  if (subEl) {
    subEl.textContent = subtitulo;
    subEl.style.display = subtitulo ? '' : 'none';
  }
  bodyEl.innerHTML = conteudoHtml;

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
  });
}

function fecharModalCrudDocFlow() {
  const modal = document.getElementById('df-crud-modal');
  if (!modal || modal.hidden) return;
  modal.classList.remove('is-open');
  document.body.style.overflow = '';
  setTimeout(() => {
    if (!modal.classList.contains('is-open')) {
      modal.hidden = true;
      const bodyEl = document.getElementById('df-crud-body');
      if (bodyEl) bodyEl.innerHTML = '';
    }
  }, 200);
}

function formatarTelefoneWhatsappDocFlow(telefone, linkWhatsappFallback) {
  let digitos = String(telefone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!digitos && linkWhatsappFallback) {
    const matchWa = String(linkWhatsappFallback).match(/(?:wa\.me\/|phone=)(\d{8,15})/i);
    if (matchWa && matchWa[1]) {
      digitos = matchWa[1].replace(/\D/g, '').replace(/^0+/, '');
    }
  }
  if (!digitos || digitos.length < 8) return '';
  if (digitos.length === 10 || digitos.length === 11) {
    digitos = '55' + digitos;
  }
  return digitos;
}

function abrirModalCompartilhar(dados) {
  const modal = document.getElementById('df-share-modal');
  if (!modal) return;

  const nomeEl = document.getElementById('df-share-proc-name');
  const metaEl = document.getElementById('df-share-proc-meta');
  const statusEl = document.getElementById('df-share-proc-status');
  const linkTextEl = document.getElementById('df-share-link-text');
  const linkInputEl = document.getElementById('df-share-link-input');
  const whatsappBtn = document.getElementById('df-share-whatsapp-btn');
  const emailBtn = document.getElementById('df-share-email-btn');

  // Garante que o link público aponte para a rota do próprio frontend PWA
  let linkPublico = dados.linkPublico || '';
  if (dados.tokenAcesso && window.location) {
    linkPublico = `${window.location.origin}/upload/${dados.tokenAcesso}`;
  }

  if (nomeEl) nomeEl.textContent = dados.nomeProcesso || 'Processo';
  if (metaEl) metaEl.textContent = `${dados.clienteNome || 'Cliente'}  ·  Processo #${dados.numeroExibicao || dados.id || ''}`;
  if (statusEl) statusEl.textContent = dados.status === 'CONCLUIDO' ? 'Link encerrado' : 'Link ativo';
  if (linkTextEl) linkTextEl.textContent = linkPublico;
  if (linkInputEl) linkInputEl.value = linkPublico;

  const foneWhatsapp = formatarTelefoneWhatsappDocFlow(dados.clienteTelefone, dados.linkWhatsapp);
  let emailDestino = String(dados.clienteEmail || '').trim();
  if (!emailDestino && dados.linkEmail) {
    const matchMail = String(dados.linkEmail).match(/^mailto:([^?]+)/i);
    if (matchMail && matchMail[1]) {
      try {
        emailDestino = decodeURIComponent(matchMail[1]).trim();
      } catch (e) {
        emailDestino = matchMail[1].trim();
      }
    }
  }

  if (whatsappBtn) {
    if (dados.linkWhatsapp && !dados.tokenAcesso && foneWhatsapp) {
      whatsappBtn.href = dados.linkWhatsapp;
      whatsappBtn.classList.remove('is-disabled');
    } else {
      const msg = encodeURIComponent(
        `Olá ${dados.clienteNome || ''}, envie seus documentos do processo "${dados.nomeProcesso || 'DocFlow'}" pelo link seguro: ${linkPublico}`
      );
      whatsappBtn.href = foneWhatsapp
        ? `https://wa.me/${foneWhatsapp}?text=${msg}`
        : `https://wa.me/?text=${msg}`;
      whatsappBtn.classList.remove('is-disabled');
    }
  }

  if (emailBtn) {
    if (dados.linkEmail && !dados.tokenAcesso) {
      emailBtn.href = dados.linkEmail;
    } else {
      const assunto = encodeURIComponent(`Envio de documentos — ${dados.nomeProcesso || 'DocFlow'}`);
      const corpo = encodeURIComponent(
        `Olá ${dados.clienteNome || ''},\n\nEnvie seus documentos pelo link seguro:\n${linkPublico}`
      );
      emailBtn.href = `mailto:${emailDestino}?subject=${assunto}&body=${corpo}`;
    }
  }

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
  });
}

function fecharModalCompartilhar() {
  const modal = document.getElementById('df-share-modal');
  if (!modal || modal.hidden) return;
  modal.classList.remove('is-open');
  document.body.style.overflow = '';
  setTimeout(() => {
    if (!modal.classList.contains('is-open')) {
      modal.hidden = true;
    }
  }, 200);
}

function copiarLinkModal(botao) {
  const input = document.getElementById('df-share-link-input');
  if (!input || !input.value) return;

  navigator.clipboard.writeText(input.value).then(() => {
    const label = botao.querySelector('span');
    const original = label ? label.textContent : 'Copiar';
    if (label) label.textContent = 'Copiado!';
    exibirToastDocFlow('success', 'Link copiado para a área de transferência.');
    setTimeout(() => {
      if (label) label.textContent = original;
    }, 2000);
  });
}

document.addEventListener('click', (e) => {
  const shareModal = document.getElementById('df-share-modal');
  if (shareModal && !shareModal.hidden && e.target === shareModal) {
    fecharModalCompartilhar();
  }
  const confirmModal = document.getElementById('df-confirm-modal');
  if (confirmModal && !confirmModal.hidden && e.target === confirmModal) {
    resolverConfirmacaoDocFlow(false);
  }
  const crudModal = document.getElementById('df-crud-modal');
  if (crudModal && !crudModal.hidden && e.target === crudModal) {
    fecharModalCrudDocFlow();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    fecharModalCompartilhar();
    resolverConfirmacaoDocFlow(false);
    fecharModalCrudDocFlow();
  }
});

/**
 * Máscara automática de CPF: 000.000.000-00
 */
function mascaraCPF(campo) {
  if (!campo) return;
  let valor = campo.value.replace(/\D/g, '').slice(0, 11);
  valor = valor.replace(/(\d{3})(\d)/, '$1.$2');
  valor = valor.replace(/(\d{3})(\d)/, '$1.$2');
  valor = valor.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  campo.value = valor;
}

/**
 * Máscara automática de CNPJ: 00.000.000/0001-00
 */
function mascaraCNPJ(campo) {
  if (!campo) return;
  let valor = campo.value.replace(/\D/g, '').slice(0, 14);
  valor = valor.replace(/^(\d{2})(\d)/, '$1.$2');
  valor = valor.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
  valor = valor.replace(/\.(\d{3})(\d)/, '.$1/$2');
  valor = valor.replace(/(\d{4})(\d)/, '$1-$2');
  campo.value = valor;
}

/**
 * Máscara automática de Telefone: (00) 00000-0000
 */
function mascaraTelefone(campo) {
  if (!campo) return;
  let valor = campo.value.replace(/\D/g, '').slice(0, 11);
  if (valor.length > 2) {
    valor = valor.replace(/^(\d{2})(\d)/g, '($1) $2');
  }
  if (valor.length > 9) {
    valor = valor.replace(/(\d{5})(\d{1,4})$/, '$1-$2');
  } else if (valor.length > 5) {
    valor = valor.replace(/(\d{4})(\d{1,4})$/, '$1-$2');
  }
  campo.value = valor;
}

/**
 * Copia o link público de upload para a área de transferência
 */
function copiarLinkUpload(idCampo, botao) {
  const campo = document.getElementById(idCampo);
  if (!campo) return;

  navigator.clipboard.writeText(campo.value).then(() => {
    const htmlOriginal = botao.innerHTML;
    botao.innerHTML = '<i class="bi bi-check2-circle me-1"></i> Copiado!';
    botao.classList.replace('botao-principal', 'btn-success');
    setTimeout(() => {
      botao.innerHTML = htmlOriginal;
      botao.classList.replace('btn-success', 'botao-principal');
    }, 2200);
  });
}

/**
 * Alterna entre selecionar cliente existente ou cadastrar novo cliente na tela de Criar Processo
 */
function alternarModoCliente(modo) {
  const blocoExistente = document.getElementById('bloco-cliente-existente');
  const blocoNovo = document.getElementById('bloco-cliente-novo');
  const inputModo = document.getElementById('input-modo-cliente');
  const btnExistente = document.getElementById('btn-modo-cliente-existente');
  const btnNovo = document.getElementById('btn-modo-cliente-novo');

  if (inputModo) {
    inputModo.value = modo;
  }

  if (modo === 'existente') {
    if (blocoExistente) blocoExistente.classList.remove('d-none');
    if (blocoNovo) blocoNovo.classList.add('d-none');
    if (btnExistente) btnExistente.classList.add('is-active');
    if (btnNovo) btnNovo.classList.remove('is-active');
  } else {
    if (blocoExistente) blocoExistente.classList.add('d-none');
    if (blocoNovo) blocoNovo.classList.remove('d-none');
    if (btnExistente) btnExistente.classList.remove('is-active');
    if (btnNovo) btnNovo.classList.add('is-active');
  }
}

/**
 * Adiciona dinamicamente um documento extra na checklist de criação/edição de processo
 */
function adicionarDocumentoExtra() {
  const inputNovoDoc = document.getElementById('novo-documento-input');
  const container = document.getElementById('lista-documentos-checklist');
  if (!inputNovoDoc || !container) return;

  const nome = inputNovoDoc.value.trim();
  if (!nome) return;

  const existentes = Array.from(container.querySelectorAll('.checkbox-documento')).map((el) =>
    el.value.trim().toLowerCase()
  );
  if (existentes.includes(nome.toLowerCase())) {
    exibirToastDocFlow('warning', 'Este documento já está listado na checklist.');
    inputNovoDoc.value = '';
    return;
  }

  const idUnico = 'doc-extra-' + Date.now();
  const label = document.createElement('label');
  label.className = 'df-doc-check-item';
  label.setAttribute('for', idUnico);

  const checkbox = document.createElement('input');
  checkbox.className = 'df-doc-check-native checkbox-documento';
  checkbox.type = 'checkbox';
  checkbox.name = 'documentos[]';
  checkbox.value = nome;
  checkbox.id = idUnico;
  checkbox.checked = true;
  checkbox.addEventListener('change', () => atualizarResumoChecklist(checkbox));

  const box = document.createElement('span');
  box.className = 'df-doc-check-box';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<img src="/assets/icons/check-sm.svg" alt="" width="12" height="12" />';

  const text = document.createElement('span');
  text.className = 'df-doc-check-label';
  text.textContent = nome;

  label.appendChild(checkbox);
  label.appendChild(box);
  label.appendChild(text);

  container.appendChild(label);
  inputNovoDoc.value = '';
  atualizarResumoChecklist(checkbox);
}

/**
 * Atualiza o contador visual de documentos selecionados no formulário de Criar/Editar Processo
 */
function atualizarResumoChecklist(elementoAcionado) {
  const container = document.getElementById('lista-documentos-checklist');
  const maxDocs = container && container.dataset.maxDocs ? Number(container.dataset.maxDocs) : 0;
  const avisoLimite = document.getElementById('aviso-limite-docs-gratis');

  let selecionados = document.querySelectorAll('.checkbox-documento:checked');
  if (maxDocs > 0 && selecionados.length > maxDocs && elementoAcionado) {
    elementoAcionado.checked = false;
    selecionados = document.querySelectorAll('.checkbox-documento:checked');
    if (avisoLimite) {
      avisoLimite.classList.remove('d-none');
    }
  } else if (avisoLimite && maxDocs > 0 && selecionados.length < maxDocs) {
    avisoLimite.classList.add('d-none');
  }

  const contador = document.getElementById('contador-docs-selecionados');
  if (contador) {
    const sufixoLimite = maxDocs > 0 ? ` / máx. ${maxDocs}` : '';
    contador.textContent = `${selecionados.length} ${selecionados.length === 1 ? 'selecionado' : 'selecionados'}${sufixoLimite}`;
  }
}

/* ==========================================================================
   LÓGICA DO TUTORIAL DIRETO E CONCISO (ONBOARDING DOCFLOW)
   ========================================================================== */

function iniciarTutorialInterativo(forcar = false) {
  const modal = document.getElementById('modal-tutorial-interativo');
  if (!modal) return;

  if (!forcar) {
    const jaVisto = localStorage.getItem('docflow_tutorial_concluido');
    if (jaVisto === 'true') return;
  }

  localStorage.setItem('docflow_tutorial_concluido', 'true');

  modal.classList.remove('d-none');
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => {
    modal.classList.add('is-open');
  });

  document.addEventListener('keydown', lidarTecladoTutorial);
}

function fecharTutorialInterativo() {
  const modal = document.getElementById('modal-tutorial-interativo');
  if (!modal) return;

  modal.classList.remove('is-open');
  document.body.style.overflow = '';
  localStorage.setItem('docflow_tutorial_concluido', 'true');
  document.removeEventListener('keydown', lidarTecladoTutorial);

  setTimeout(() => {
    if (!modal.classList.contains('is-open')) {
      modal.classList.add('d-none');
    }
  }, 200);
}

function fecharTutorialSeClicouFora(event) {
  if (event.target.id === 'modal-tutorial-interativo') {
    fecharTutorialInterativo();
  }
}

function lidarTecladoTutorial(event) {
  if (event.key === 'Escape') {
    fecharTutorialInterativo();
  }
}

/**
 * Atualiza barras de progresso que usam atributo data-progress
 */
function atualizarBarrasProgressoDocFlow() {
  document.querySelectorAll('[data-progress]').forEach((el) => {
    const pct = Number(el.getAttribute('data-progress'));
    if (!Number.isNaN(pct)) {
      el.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    }
  });
}

let _scrollHeaderBound = false;

/**
 * Inicializa animações de entrada (scroll reveal) e tilt 3D no card de prévia
 */
function iniciarEfeitosLiquidGlass() {
  atualizarBarrasProgressoDocFlow();

  const prefereMovimentoReduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const header = document.querySelector('.df-header');

  if (!_scrollHeaderBound) {
    _scrollHeaderBound = true;
    const atualizarHeaderScroll = () => {
      const h = document.querySelector('.df-header');
      if (!h) return;
      h.classList.toggle('is-scrolled', window.scrollY > 12);
    };
    atualizarHeaderScroll();
    window.addEventListener('scroll', atualizarHeaderScroll, { passive: true });
  } else if (header) {
    header.classList.toggle('is-scrolled', window.scrollY > 12);
  }

  const seletoresReveal = [
    '.df-hero-grid > div',
    '.df-preview-card',
    '.df-how-card',
    '.df-security-banner',
    '.df-login-grid > div',
    '.df-login-card',
    '.df-upload-hero',
    '.df-upload-progress-card',
    '.df-upload-doc-card',
    '.cartao-formulario'
  ];

  const elementosReveal = Array.from(document.querySelectorAll(seletoresReveal.join(', ')));
  if (!prefereMovimentoReduzido && 'IntersectionObserver' in window) {
    elementosReveal.forEach((el, idx) => {
      if (!el.classList.contains('df-reveal')) {
        el.classList.add('df-reveal');
        el.style.setProperty('--reveal-delay', `${(idx % 6) * 55}ms`);
      }
    });

    const observador = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('df-reveal-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.06, rootMargin: '0px 0px -20px 0px' }
    );

    elementosReveal.forEach((el) => observador.observe(el));
  }

  if (prefereMovimentoReduzido) return;

  const previewCard = document.querySelector('.df-preview-card');
  if (previewCard && !previewCard.dataset.tiltBound) {
    previewCard.dataset.tiltBound = '1';
    previewCard.addEventListener('mousemove', (e) => {
      const rect = previewCard.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const tiltY = (x / rect.width - 0.5) * 4.5;
      const tiltX = (y / rect.height - 0.5) * -4.5;
      previewCard.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
      previewCard.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
    });

    previewCard.addEventListener('mouseleave', () => {
      previewCard.style.setProperty('--tilt-x', '0deg');
      previewCard.style.setProperty('--tilt-y', '0deg');
    });
  }
}

/**
 * Registra o Service Worker para suporte completo a PWA
 */
function registrarServiceWorkerDocFlow() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/service-worker.js', { scope: '/' })
        .catch((err) => {
          console.warn('[DocFlow PWA] Falha ao registrar Service Worker:', err);
        });
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  iniciarEfeitosLiquidGlass();
  registrarServiceWorkerDocFlow();
});
