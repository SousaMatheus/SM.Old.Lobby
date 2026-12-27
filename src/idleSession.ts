export const IDLE_LIMIT_MS = 35 * 60_000;
export const IDLE_WARNING_MS = 34 * 60_000;
export const IDLE_EXPIRED_MESSAGE =
  'Sua sessão foi encerrada após 35 minutos de inatividade. Entre novamente para continuar sua aventura.';

export class IdleSession {
  private key = '';
  private last = 0;
  private written = 0;

  public start(userId: string, now: number, restoring = false): void {
    this.key = 'sm-old-lobby:last-input:' + userId;
    this.last = now;
    if (restoring) {
      try {
        const saved = localStorage.getItem(this.key);
        if (saved !== null && Number.isFinite(+saved) && +saved <= now) {
          this.last = +saved;
        }
      } catch {
        /* armazenamento indisponível */
      }
    }
    this.persist();
  }

  public expired(now: number): boolean {
    return !!this.key && now - this.last >= IDLE_LIMIT_MS;
  }

  public warningDue(now: number): boolean {
    if (!this.key) return false;
    const elapsed = now - this.last;
    return elapsed >= IDLE_WARNING_MS && elapsed < IDLE_LIMIT_MS;
  }

  public touch(now: number): void {
    if (!this.key || this.expired(now)) return;
    this.last = now;
    if (now - this.written >= 1000) this.persist();
  }

  public stop(): void {
    this.key = '';
  }

  public persist(): void {
    if (!this.key) return;
    this.written = this.last;
    try {
      localStorage.setItem(this.key, String(this.last));
    } catch {
      /* mantém o relógio em memória */
    }
  }
}
