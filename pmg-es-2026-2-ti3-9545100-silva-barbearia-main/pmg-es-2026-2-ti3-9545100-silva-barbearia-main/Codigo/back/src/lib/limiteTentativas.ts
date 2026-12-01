// Limitador de tentativas em memória, sem dependências externas.
// Suficiente para uma instância única da API; com várias instâncias, o estado
// precisaria ficar em um armazenamento compartilhado (ex.: Redis).

interface Registro {
  falhas: number
  inicio: number
  bloqueadoAte: number
}

export class LimiteTentativas {
  private registros = new Map<string, Registro>()

  constructor(
    private readonly maxFalhas: number,
    private readonly janelaMs: number,
    private readonly bloqueioMs: number,
  ) {}

  /** Segundos restantes de bloqueio para a chave, ou 0 se ela pode tentar. */
  bloqueio(chave: string, agora = Date.now()): number {
    const registro = this.registros.get(chave)
    if (!registro) return 0
    if (registro.bloqueadoAte > agora) return Math.ceil((registro.bloqueadoAte - agora) / 1000)
    if (agora - registro.inicio > this.janelaMs) this.registros.delete(chave)
    return 0
  }

  registrarFalha(chave: string, agora = Date.now()) {
    const atual = this.registros.get(chave)
    const registro = !atual || agora - atual.inicio > this.janelaMs
      ? { falhas: 0, inicio: agora, bloqueadoAte: 0 }
      : atual
    registro.falhas += 1
    if (registro.falhas >= this.maxFalhas) registro.bloqueadoAte = agora + this.bloqueioMs
    this.registros.set(chave, registro)
    this.limparExpirados(agora)
  }

  limpar(chave: string) {
    this.registros.delete(chave)
  }

  /** Usado pelos testes para começar de um estado limpo. */
  limparTudo() {
    this.registros.clear()
  }

  // Evita crescimento indefinido do mapa com chaves antigas.
  private limparExpirados(agora: number) {
    if (this.registros.size < 10_000) return
    for (const [chave, registro] of this.registros) {
      if (registro.bloqueadoAte <= agora && agora - registro.inicio > this.janelaMs) this.registros.delete(chave)
    }
  }
}

const QUINZE_MINUTOS = 15 * 60_000

// 5 senhas erradas para o mesmo e-mail bloqueiam esse e-mail por 15 minutos.
export const limiteLoginPorEmail = new LimiteTentativas(5, QUINZE_MINUTOS, QUINZE_MINUTOS)
// 20 falhas do mesmo IP (em qualquer conta) bloqueiam o IP por 15 minutos.
export const limiteLoginPorIp = new LimiteTentativas(20, QUINZE_MINUTOS, QUINZE_MINUTOS)
// Pedidos de código de alteração de senha por IP (evita disparo em massa de e-mails).
export const limiteCodigoPorIp = new LimiteTentativas(10, QUINZE_MINUTOS, QUINZE_MINUTOS)
