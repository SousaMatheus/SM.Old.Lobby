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
  onLogout?: () => Promise<void>;
  onPlayUiClick?: () => void;
}

export interface AuthModalOptions {
  container: HTMLElement;
  callbacks: AuthModalCallbacks;
}

/**
 * Classic Stone & Parchment Login / Register Modal backed by Cloudflare Workers + D1 SQLite,
 * with seamless Guest mode fallback.
 */
export class AuthModal {
  private readonly container: HTMLElement;
  private readonly callbacks: AuthModalCallbacks;

  private overlayEl: HTMLDivElement | null = null;
  private errorEl: HTMLDivElement | null = null;
  private submitBtnEl: HTMLButtonElement | null = null;
  private guestBtnEl: HTMLButtonElement | null = null;
  private logoutBtnEl: HTMLButtonElement | null = null;
  private usernameInputEl: HTMLInputElement | null = null;
  private passwordInputEl: HTMLInputElement | null = null;
  private mode: 'login' | 'register' = 'login';
  private openState = false;
  private authenticatedUser: string | null = null;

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
    this.clearError();
    this.syncModeUi();
    if (this.overlayEl) {
      this.overlayEl.hidden = false;
    }
    this.usernameInputEl?.focus();
  }

  public close(): void {
    this.openState = false;
    if (this.overlayEl) {
      this.overlayEl.hidden = true;
    }
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public destroy(): void {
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

        <button type="button" class="osrs-btn" style="width:100%;" data-auth-guest>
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
