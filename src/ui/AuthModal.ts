import type {
  GithubDevicePollResult,
  GithubDeviceStartResult,
} from '../persistence/CloudflarePlayerRepository';

export interface AuthModalCallbacks {
  onLogin: (
    username: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onRegister: (
    username: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onPlayAsGuest: () => void;
  onGithubStart?: () => Promise<GithubDeviceStartResult>;
  onGithubPoll?: (deviceCode: string) => Promise<GithubDevicePollResult>;
  onGithubSuccess?: (result: GithubDevicePollResult) => Promise<void> | void;
  onLogout?: () => Promise<void>;
  onPlayUiClick?: () => void;
}

export interface AuthModalOptions {
  container: HTMLElement;
  callbacks: AuthModalCallbacks;
}

/**
 * Classic Stone & Parchment Login / Register Modal backed by Cloudflare Workers + D1 SQLite,
 * with GitHub OAuth Device Flow support and seamless Guest mode fallback.
 */
export class AuthModal {
  private readonly container: HTMLElement;
  private readonly callbacks: AuthModalCallbacks;

  private overlayEl: HTMLDivElement | null = null;
  private errorEl: HTMLDivElement | null = null;
  private submitBtnEl: HTMLButtonElement | null = null;
  private guestBtnEl: HTMLButtonElement | null = null;
  private logoutBtnEl: HTMLButtonElement | null = null;
  private githubBtnEl: HTMLButtonElement | null = null;
  private githubPanelEl: HTMLDivElement | null = null;
  private githubCodeEl: HTMLElement | null = null;
  private githubLinkEl: HTMLAnchorElement | null = null;
  private githubStatusEl: HTMLDivElement | null = null;
  private githubCopyBtnEl: HTMLButtonElement | null = null;
  private githubCancelBtnEl: HTMLButtonElement | null = null;
  private usernameInputEl: HTMLInputElement | null = null;
  private passwordInputEl: HTMLInputElement | null = null;
  private mode: 'login' | 'register' = 'login';
  private openState = false;
  private authenticatedUser: string | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private activeDeviceCode: string | null = null;
  private pollIntervalMs = 5000;
  private pollExpiresAt = 0;

  public constructor(options: AuthModalOptions) {
    this.container = options.container;
    this.callbacks = options.callbacks;
    this.mount();
  }

  public open(
    mode: 'login' | 'register' = 'login',
    authenticatedUsername: string | null = null,
  ): void {
    this.mode = mode;
    this.authenticatedUser = authenticatedUsername;
    this.openState = true;
    this.stopGithubPolling();
    this.clearError();
    this.syncModeUi();
    if (this.overlayEl) {
      this.overlayEl.hidden = false;
    }
    this.usernameInputEl?.focus();
  }

  public close(): void {
    this.openState = false;
    this.stopGithubPolling();
    if (this.overlayEl) {
      this.overlayEl.hidden = true;
    }
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public destroy(): void {
    this.stopGithubPolling();
    if (this.overlayEl && this.overlayEl.parentElement) {
      this.overlayEl.parentElement.removeChild(this.overlayEl);
    }
    this.overlayEl = null;
  }

  private mount(): void {
    const overlay = document.createElement('div');
    overlay.className = 'osrs-auth-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Account Login');
    overlay.hidden = true;

    const showGithub = Boolean(
      this.callbacks.onGithubStart && this.callbacks.onGithubPoll,
    );

    overlay.innerHTML = `
      <div class="osrs-auth-panel">
        <h2 class="osrs-auth-title">SM.Old.Lobby — Adventurer Account</h2>
        <p class="osrs-auth-sub">Sign in or create an account to save your appearance, XP, and Noted items in Cloudflare D1.</p>

        <div class="osrs-auth-tabs" role="tablist">
          <button type="button" class="osrs-auth-tab is-active" data-auth-tab="login">Entrar (Login)</button>
          <button type="button" class="osrs-auth-tab" data-auth-tab="register">Criar Conta</button>
        </div>

        <form class="osrs-auth-form" data-auth-form>
          <label class="osrs-auth-field">
            <span>Adventurer Username</span>
            <input type="text" class="osrs-input" data-auth-user maxlength="20" minlength="3" required placeholder="e.g. ZezimaLobby" autocomplete="username" />
          </label>
          <label class="osrs-auth-field">
            <span>Password</span>
            <input type="password" class="osrs-input" data-auth-pass maxlength="128" minlength="6" required placeholder="At least 6 characters" autocomplete="current-password" />
          </label>
          <div class="osrs-auth-error" data-auth-error hidden></div>
          <button type="submit" class="osrs-btn osrs-btn-primary" data-auth-submit>Entrar</button>
        </form>

        <div class="osrs-auth-divider">or</div>

        ${
          showGithub
            ? `
        <button type="button" class="osrs-btn osrs-auth-github-btn" data-auth-github>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/>
          </svg>
          <span>Continuar com GitHub</span>
        </button>

        <div class="osrs-auth-github-panel" data-auth-github-panel hidden>
          <p class="osrs-auth-github-hint">
            Abra <a href="https://github.com/login/device" target="_blank" rel="noopener noreferrer" data-auth-github-link>github.com/login/device</a> e digite o código abaixo:
          </p>
          <div class="osrs-auth-github-code-row">
            <code class="osrs-auth-github-code" data-auth-github-code>----</code>
            <button type="button" class="osrs-btn" data-auth-github-copy>Copiar</button>
          </div>
          <div class="osrs-auth-github-status" data-auth-github-status>Aguardando autorização no GitHub...</div>
          <button type="button" class="osrs-btn" style="width:100%;margin-top:8px;" data-auth-github-cancel>Cancelar</button>
        </div>
        `
            : ''
        }

        <button type="button" class="osrs-btn" style="width:100%;margin-top:8px;" data-auth-guest>
          Jogar como Convidado (Local Save)
        </button>

        <button type="button" class="osrs-btn" style="width:100%;margin-top:8px;" data-auth-logout hidden>
          Sair da Conta (Logout)
        </button>
      </div>
    `;

    this.container.appendChild(overlay);
    this.overlayEl = overlay;
    this.errorEl = overlay.querySelector('[data-auth-error]');
    this.submitBtnEl = overlay.querySelector('[data-auth-submit]');
    this.guestBtnEl = overlay.querySelector('[data-auth-guest]');
    this.logoutBtnEl = overlay.querySelector('[data-auth-logout]');
    this.githubBtnEl = overlay.querySelector('[data-auth-github]');
    this.githubPanelEl = overlay.querySelector('[data-auth-github-panel]');
    this.githubCodeEl = overlay.querySelector('[data-auth-github-code]');
    this.githubLinkEl = overlay.querySelector('[data-auth-github-link]');
    this.githubStatusEl = overlay.querySelector('[data-auth-github-status]');
    this.githubCopyBtnEl = overlay.querySelector('[data-auth-github-copy]');
    this.githubCancelBtnEl = overlay.querySelector('[data-auth-github-cancel]');
    this.usernameInputEl = overlay.querySelector('[data-auth-user]');
    this.passwordInputEl = overlay.querySelector('[data-auth-pass]');

    overlay.querySelectorAll<HTMLButtonElement>('[data-auth-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.authTab as 'login' | 'register' | undefined;
        if (!nextMode) return;
        this.callbacks.onPlayUiClick?.();
        this.mode = nextMode;
        this.clearError();
        this.syncModeUi();
      });
    });

    const form = overlay.querySelector<HTMLFormElement>('[data-auth-form]');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      this.callbacks.onPlayUiClick?.();
      const username = this.usernameInputEl?.value.trim() ?? '';
      const password = this.passwordInputEl?.value ?? '';
      if (!username || !password) return;

      this.setBusy(true);
      this.clearError();
      const result =
        this.mode === 'login'
          ? await this.callbacks.onLogin(username, password)
          : await this.callbacks.onRegister(username, password);
      this.setBusy(false);

      if (!result.ok) {
        this.showError(result.error ?? 'Authentication failed.');
      }
    });

    this.githubBtnEl?.addEventListener('click', async () => {
      if (!this.callbacks.onGithubStart || !this.callbacks.onGithubPoll) return;
      this.callbacks.onPlayUiClick?.();
      this.clearError();
      this.githubBtnEl!.disabled = true;

      const start = await this.callbacks.onGithubStart();
      this.githubBtnEl!.disabled = false;

      if (!start.ok || !start.deviceCode || !start.userCode) {
        this.showError(start.error ?? 'GitHub OAuth is not available right now.');
        return;
      }

      const verificationUri =
        start.verificationUri || 'https://github.com/login/device';
      this.activeDeviceCode = start.deviceCode;
      this.pollIntervalMs = Math.max(1000, (start.interval ?? 5) * 1000);
      this.pollExpiresAt = Date.now() + (start.expiresIn ?? 900) * 1000;

      if (this.githubCodeEl) {
        this.githubCodeEl.textContent = start.userCode;
      }
      if (this.githubLinkEl) {
        this.githubLinkEl.href = verificationUri;
        this.githubLinkEl.textContent = verificationUri.replace(/^https?:\/\//, '');
      }
      if (this.githubStatusEl) {
        this.githubStatusEl.textContent = 'Aguardando autorização no GitHub...';
      }
      if (this.githubPanelEl) {
        this.githubPanelEl.hidden = false;
      }
      if (this.githubBtnEl) {
        this.githubBtnEl.hidden = true;
      }

      this.scheduleGithubPoll();
    });

    this.githubCopyBtnEl?.addEventListener('click', async () => {
      const code = this.githubCodeEl?.textContent?.trim();
      if (!code || code === '----') return;
      try {
        await navigator.clipboard.writeText(code);
        if (this.githubCopyBtnEl) {
          this.githubCopyBtnEl.textContent = 'Copiado!';
          setTimeout(() => {
            if (this.githubCopyBtnEl) {
              this.githubCopyBtnEl.textContent = 'Copiar';
            }
          }, 1500);
        }
      } catch {
        // Ignore clipboard errors in non-HTTPS contexts
      }
    });

    this.githubCancelBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.stopGithubPolling();
    });

    this.guestBtnEl?.addEventListener('click', () => {
      this.callbacks.onPlayUiClick?.();
      this.close();
      this.callbacks.onPlayAsGuest();
    });

    this.logoutBtnEl?.addEventListener('click', async () => {
      this.callbacks.onPlayUiClick?.();
      if (this.callbacks.onLogout) {
        await this.callbacks.onLogout();
      }
      this.authenticatedUser = null;
      this.syncModeUi();
    });
  }

  private scheduleGithubPoll(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
    }
    this.pollTimer = setTimeout(() => {
      void this.runGithubPollTick();
    }, this.pollIntervalMs);
  }

  private async runGithubPollTick(): Promise<void> {
    this.pollTimer = null;
    const deviceCode = this.activeDeviceCode;
    if (!deviceCode || !this.openState || !this.callbacks.onGithubPoll) {
      return;
    }
    if (Date.now() >= this.pollExpiresAt) {
      this.stopGithubPolling();
      this.showError('GitHub device code expired. Please try again.');
      return;
    }

    const result = await this.callbacks.onGithubPoll(deviceCode);
    if (this.activeDeviceCode !== deviceCode || !this.openState) {
      return;
    }

    if (result.status === 'pending') {
      this.scheduleGithubPoll();
      return;
    }

    if (result.status === 'slow_down') {
      this.pollIntervalMs =
        typeof result.interval === 'number' && result.interval > 0
          ? result.interval * 1000
          : this.pollIntervalMs + 5000;
      this.scheduleGithubPoll();
      return;
    }

    if (result.status === 'ok' && result.ok) {
      this.stopGithubPolling();
      await this.callbacks.onGithubSuccess?.(result);
      return;
    }

    this.stopGithubPolling();
    this.showError(result.error ?? 'GitHub authentication failed.');
  }

  private stopGithubPolling(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.activeDeviceCode = null;
    if (this.githubPanelEl) {
      this.githubPanelEl.hidden = true;
    }
    if (this.githubBtnEl) {
      this.githubBtnEl.hidden = false;
      this.githubBtnEl.disabled = false;
    }
  }

  private syncModeUi(): void {
    if (!this.overlayEl) return;
    this.overlayEl
      .querySelectorAll<HTMLButtonElement>('[data-auth-tab]')
      .forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.authTab === this.mode);
      });
    if (this.submitBtnEl) {
      this.submitBtnEl.textContent =
        this.mode === 'login' ? 'Entrar na Conta' : 'Criar Conta & Salvar';
    }
    if (this.passwordInputEl) {
      this.passwordInputEl.autocomplete =
        this.mode === 'login' ? 'current-password' : 'new-password';
    }
    if (this.logoutBtnEl) {
      this.logoutBtnEl.hidden = !this.authenticatedUser;
      if (this.authenticatedUser) {
        this.logoutBtnEl.textContent = `Sair de ${this.authenticatedUser}`;
      }
    }
  }

  private setBusy(busy: boolean): void {
    if (this.submitBtnEl) {
      this.submitBtnEl.disabled = busy;
      this.submitBtnEl.textContent = busy
        ? 'Conectando...'
        : this.mode === 'login'
          ? 'Entrar na Conta'
          : 'Criar Conta & Salvar';
    }
  }

  private showError(msg: string): void {
    if (!this.errorEl) return;
    this.errorEl.textContent = msg;
    this.errorEl.hidden = false;
  }

  private clearError(): void {
    if (!this.errorEl) return;
    this.errorEl.textContent = '';
    this.errorEl.hidden = true;
  }
}
