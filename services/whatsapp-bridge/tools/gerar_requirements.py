# Gera o `requirements.txt` do serviço do WhatsApp: o neonize na versão pedida e toda a árvore dele, com os hashes do
# PyPI, só para macOS em Apple Silicon. Usar ao trocar a versão do neonize (passo a passo no README), dentro de
# `services/whatsapp-bridge/`:
#
#   python3 tools/gerar_requirements.py 0.15.0 > requirements.novo.txt && mv requirements.novo.txt requirements.txt
#
# Num arquivo temporário porque o redirecionamento direto zera a lista se o script falhar.
#
# Não instala nada: o `pip` só resolve (`--dry-run`), uma vez para cada Python. Se ele falhar em algum Python, ou se um
# pacote sair em versões diferentes entre Pythons, o motivo vai para stderr, nada sai no stdout e o código é 1.
import json
import re
import subprocess
import sys
from datetime import date

USO = 'uso: python3 tools/gerar_requirements.py x.y.z > requirements.novo.txt && mv requirements.novo.txt requirements.txt'
INDICE = 'https://pypi.org/simple/'
# 3.11.5 é o mínimo do neonize; o app pede 3.12 ou mais novo.
PYTHONS = ['3.11.5', '3.12', '3.13', '3.14', '3.15']
ARQUITETURAS = ['macosx_12_0_arm64']
# Um wheel para macOS mais antigo ou universal também serve ao Apple Silicon.
PLATAFORMAS = {
    'macosx_12_0_arm64': ['macosx_12_0_arm64', 'macosx_12_0_universal2', 'macosx_11_0_arm64', 'macosx_11_0_universal2'],
}

CABECALHO = '''\
# Dependências do serviço local do WhatsApp (contrato 24): o neonize em versão fixa e toda a árvore dele, com
# hashes (o app instala com `pip install --require-hashes`, só do PyPI). Resolvido em {data} a partir dos
# metadados do PyPI, só para macOS em Apple Silicon (arm64) e Python 3.12 a 3.15. Trocar a versão: refazer a lista
# inteira com `tools/gerar_requirements.py` (passo a passo no README).
# O neonize é Apache-2.0 e embute o whatsmeow (Go), MPL-2.0. O app não copia código de nenhum dos dois.
'''


def comando_pip(versao, python, arquitetura):
    comando = [sys.executable, '-m', 'pip', 'install', '--dry-run', '--ignore-installed', '--quiet', '--report', '-']
    comando += ['--isolated', '--no-input', '--disable-pip-version-check', '--only-binary=:all:', '--index-url', INDICE]
    comando += ['--python-version', python, '--implementation', 'cp', '--target', '/nao-usado']
    for plataforma in PLATAFORMAS[arquitetura]:
        comando += ['--platform', plataforma]
    return comando + [f'neonize=={versao}']


def resolver(versao):
    """`{nome: {versão: {'pythons': [...], 'hashes': {...}}}}` e os erros encontrados."""
    pacotes = {}
    erros = []
    for python in PYTHONS:
        for arquitetura in ARQUITETURAS:
            resultado = subprocess.run(comando_pip(versao, python, arquitetura), capture_output=True, text=True)
            if resultado.returncode != 0:
                erros.append(f'o pip falhou no Python {python} ({arquitetura}): {resultado.stderr.strip()[-400:]}')
                continue
            for item in json.loads(resultado.stdout)['install']:
                nome = re.sub(r'[-_.]+', '-', item['metadata']['name']).lower()
                achado = pacotes.setdefault(nome, {}).setdefault(item['metadata']['version'], {'pythons': [], 'hashes': set()})
                achado['pythons'].append(python)
                achado['hashes'].add(item['download_info']['archive_info']['hashes']['sha256'])
    for nome, versoes in sorted(pacotes.items()):
        if len(versoes) > 1:
            detalhe = '; '.join(f'{v} no Python {", ".join(achado["pythons"])}' for v, achado in sorted(versoes.items()))
            erros.append(f'{nome} saiu em versões diferentes: {detalhe}')
    return pacotes, erros


def main(argumentos):
    if len(argumentos) != 1 or not re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+', argumentos[0]):
        print(USO, file=sys.stderr)
        return 2
    pacotes, erros = resolver(argumentos[0])
    if erros:
        for erro in erros:
            print(erro, file=sys.stderr)
        return 1
    print(CABECALHO.format(data=date.today().strftime('%d/%m/%Y')))
    for nome in sorted(pacotes):
        for versao, achado in pacotes[nome].items():
            linhas = [f'{nome}=={versao}']
            linhas += [f'    --hash=sha256:{valor}' for valor in sorted(achado['hashes'])]
            print(' \\\n'.join(linhas))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
