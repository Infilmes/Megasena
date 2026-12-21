// Conta: Entrar com Apple (expo-apple-authentication). Os dados ficam só neste aparelho,
// em Documentos/pdfanimado-conta.json; o PDF Animado não tem servidor de contas.
import {Platform} from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import {File, Paths} from 'expo-file-system';
import {sessaoDaApple, validarSessao, type Sessao} from './contaPlanos';

const arquivo = () => new File(Paths.document, 'pdfanimado-conta.json');

export function sessaoAtual(): Sessao | null {
  try { const f = arquivo(); return f.exists ? validarSessao(JSON.parse(f.textSync())) : null; } catch { return null; }
}

export async function appleDisponivel() {
  if (Platform.OS !== 'ios') return false;
  try { return await AppleAuthentication.isAvailableAsync(); } catch { return false; }
}

/** Abre o "Entrar com Apple". Devolve null se a pessoa cancelar. */
export async function entrarComApple(): Promise<Sessao | null> {
  try {
    const cred = await AppleAuthentication.signInAsync({requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL]});
    const s = sessaoDaApple(cred, sessaoAtual());
    const f = arquivo();
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify(s));
    if (sessaoAtual()?.id !== s.id) throw Error('Conta não confirmada no aparelho.');
    return s;
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
}

/** Sai da conta neste aparelho (a Apple não tem "sair" pelo app; o acesso pode ser revogado em Ajustes > Apple ID). */
export function sair() {
  const f = arquivo();
  if (f.exists) f.delete();
}

/** Se a pessoa revogou o acesso em Ajustes > Apple ID, sai daqui também. */
export async function conferirApple(s: Sessao) {
  if (Platform.OS !== 'ios') return true;
  try {
    const estado = await AppleAuthentication.getCredentialStateAsync(s.id);
    if (estado === AppleAuthentication.AppleAuthenticationCredentialState.REVOKED || estado === AppleAuthentication.AppleAuthenticationCredentialState.NOT_FOUND) { sair(); return false; }
  } catch { /* sem resposta (ex.: simulador): mantém a sessão local */ }
  return true;
}
