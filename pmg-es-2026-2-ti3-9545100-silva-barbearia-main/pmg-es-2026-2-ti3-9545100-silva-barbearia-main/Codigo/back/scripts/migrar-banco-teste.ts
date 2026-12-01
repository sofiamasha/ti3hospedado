// Aplica as migrações no banco de testes isolado antes dos testes de integração.
// Recusa qualquer URL que não aponte para o banco req6_test, para nunca migrar
// (nem sujar) o banco de desenvolvimento ou de produção por engano.
import { execSync } from 'node:child_process'

const url = process.env.TEST_DATABASE_URL

function bancoDeTeste(valor: string | undefined) {
  if (!valor) return false
  try {
    return new URL(valor).pathname.endsWith('/req6_test')
  } catch {
    return false
  }
}

if (!url || !bancoDeTeste(url)) {
  console.error('TEST_DATABASE_URL deve estar definida e apontar para o banco isolado req6_test.')
  process.exit(1)
}

console.log('Aplicando migrações no banco de testes req6_test...')
// execSync com shell funciona igual no Windows e no Linux (resolve o npx.cmd no Windows).
execSync('npx prisma migrate deploy', {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: url },
})
