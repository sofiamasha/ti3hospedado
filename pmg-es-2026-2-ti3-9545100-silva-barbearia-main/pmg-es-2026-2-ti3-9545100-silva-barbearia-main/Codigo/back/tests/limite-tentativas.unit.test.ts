// Testes de unidade do limitador de tentativas em memória.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LimiteTentativas } from '../src/lib/limiteTentativas'

const MINUTO = 60_000
const T0 = 1_000_000_000_000

function criar() {
  // 3 falhas em até 10 minutos bloqueiam por 5 minutos.
  return new LimiteTentativas(3, 10 * MINUTO, 5 * MINUTO)
}

test('libera a chave enquanto as falhas estão abaixo do máximo', () => {
  const limite = criar()
  assert.equal(limite.bloqueio('ana@teste.local', T0), 0)
  limite.registrarFalha('ana@teste.local', T0)
  limite.registrarFalha('ana@teste.local', T0 + 1_000)
  assert.equal(limite.bloqueio('ana@teste.local', T0 + 2_000), 0)
})

test('bloqueia ao atingir o máximo e devolve os segundos restantes', () => {
  const limite = criar()
  for (let i = 0; i < 3; i++) limite.registrarFalha('ana@teste.local', T0)
  assert.equal(limite.bloqueio('ana@teste.local', T0), 300)
  assert.equal(limite.bloqueio('ana@teste.local', T0 + 60_500), 240)
  assert.equal(limite.bloqueio('ana@teste.local', T0 + 5 * MINUTO), 0)
})

test('mantém contagens independentes por chave', () => {
  const limite = criar()
  for (let i = 0; i < 3; i++) limite.registrarFalha('ana@teste.local', T0)
  limite.registrarFalha('bia@teste.local', T0)
  assert.ok(limite.bloqueio('ana@teste.local', T0) > 0)
  assert.equal(limite.bloqueio('bia@teste.local', T0), 0)
})

test('recomeça a contagem quando a janela expira', () => {
  const limite = criar()
  limite.registrarFalha('ana@teste.local', T0)
  limite.registrarFalha('ana@teste.local', T0 + MINUTO)
  // Fora da janela de 10 minutos: a próxima falha é a primeira de uma nova contagem.
  limite.registrarFalha('ana@teste.local', T0 + 11 * MINUTO)
  assert.equal(limite.bloqueio('ana@teste.local', T0 + 11 * MINUTO), 0)
  limite.registrarFalha('ana@teste.local', T0 + 12 * MINUTO)
  limite.registrarFalha('ana@teste.local', T0 + 13 * MINUTO)
  assert.equal(limite.bloqueio('ana@teste.local', T0 + 13 * MINUTO), 300)
})

test('limpar remove uma chave e limparTudo remove todas', () => {
  const limite = criar()
  for (const chave of ['ana@teste.local', 'bia@teste.local', 'caio@teste.local']) {
    for (let i = 0; i < 3; i++) limite.registrarFalha(chave, T0)
  }
  limite.limpar('ana@teste.local')
  assert.equal(limite.bloqueio('ana@teste.local', T0), 0)
  assert.ok(limite.bloqueio('bia@teste.local', T0) > 0)
  limite.limparTudo()
  assert.equal(limite.bloqueio('bia@teste.local', T0), 0)
  assert.equal(limite.bloqueio('caio@teste.local', T0), 0)
})
