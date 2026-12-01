import type { DiaSemana } from './types'

export const FUSO = 'America/Sao_Paulo'
export const moeda = (valor: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor)
export const dataHoraFormatada = (data: string) => new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO, dateStyle: 'short', timeStyle: 'short',
}).format(new Date(data))

export function hojeLocal() {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).map(p => [p.type, p.value]))
  return `${partes.year}-${partes.month}-${partes.day}`
}

const dias: DiaSemana[] = ['DOMINGO', 'SEGUNDA', 'TERCA', 'QUARTA', 'QUINTA', 'SEXTA', 'SABADO']
export const rotuloDia: Record<DiaSemana, string> = {
  DOMINGO: 'domingo', SEGUNDA: 'segunda-feira', TERCA: 'terça-feira', QUARTA: 'quarta-feira',
  QUINTA: 'quinta-feira', SEXTA: 'sexta-feira', SABADO: 'sábado',
}
export function diaDaSemana(data: string) { return dias[new Date(`${data}T12:00:00Z`).getUTCDay()] }
export function mensagemErro(erro: unknown) { return erro instanceof Error ? erro.message : 'Não foi possível concluir a operação.' }
