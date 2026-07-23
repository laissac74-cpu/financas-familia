# Finanças da Família

Site único com duas abas:
- **Pote do Mês** — lançar gastos de alimentação/combustível, ajustar orçamento, começar novo mês. Dados salvos no servidor (arquivo `data/data.json`), então Laís e Enzo veem e lançam no mesmo lugar, de qualquer dispositivo.
- **Resumo** — projeção financeira Jul–Dez/2026 (só visualização).

Sem login — o site abre direto. A proteção é a URL/porta não ser pública/indexada; se um dia quiser reativar senha, é só pedir.

## Rodar localmente (teste)

```
npm install
node server.js
```

Abre em `http://localhost:3000`.

## Deploy na VPS (Docker / Portainer)

1. **Copie a pasta inteira** `Financas Familia Site` para a VPS (via `scp`, SFTP, ou `git`). Não precisa copiar `node_modules` nem `data/` — o Docker instala as dependências e cria os dados na primeira execução.

   Exemplo via scp (rodando no Windows, na pasta):
   ```
   scp -r "Financas Familia Site" usuario@SEU_IP_VPS:/opt/financas-familia
   ```

2. **Na VPS**, entre na pasta e suba com Docker Compose:
   ```
   cd /opt/financas-familia
   docker compose up -d --build
   ```
   Isso builda a imagem e sobe o container `financas-familia` na porta `3000`, com um volume Docker (`financas_data`) guardando o `data.json` — os dados sobrevivem a reinícios e updates do container.

3. **Confirme que subiu:**
   ```
   docker compose ps
   docker compose logs -f
   ```
   Deve aparecer `Finanças Família rodando na porta 3000`.

4. **Acesse:** `http://SEU_IP_VPS:3000`. Se quiser um domínio/subdomínio (ex: `financas.seudominio.com`) e HTTPS, configure um proxy reverso (Nginx, Caddy ou Traefik) apontando pra essa porta — se a VPS já tiver algum desses rodando pros outros projetos, é só adicionar mais um `server`/rota.

### Se preferir usar o Portainer

Como o container já é gerenciado por Docker, ele aparece automaticamente na lista de containers do Portainer depois do `docker compose up -d`, mesmo sem ter criado a stack por lá — dá pra ver logs, reiniciar, etc. direto na interface.

Se preferir criar a stack **pela interface do Portainer** (em vez do passo 2 por SSH):
- **Stacks → Add stack → Repository**, se o código estiver em um repositório git acessível pela VPS (aponte para este diretório, arquivo `docker-compose.yml`).
- Ou **Stacks → Add stack → Upload**, enviando o `docker-compose.yml` — mas nesse caso os arquivos do projeto (Dockerfile, server.js, public/) precisam já estar em algum caminho acessível pela VPS para o build funcionar (por isso o passo 1 de copiar a pasta primeiro).

### Atualizar depois de uma melhoria

```
cd /opt/financas-familia
# copie os arquivos alterados por cima (ou git pull)
docker compose up -d --build
```
O volume `financas_data` não é afetado — os lançamentos continuam lá.

### Backup

Os dados moram só no volume Docker `financas_data`. Pra copiar pra fora de vez em quando:
```
docker run --rm -v financas-familia_financas_data:/data -v $(pwd):/backup alpine cp /data/data.json /backup/data-backup.json
```
