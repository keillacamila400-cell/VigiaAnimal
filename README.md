# VigiaAnimal — Sistema de Monitoramento de Animais Soltos (São João da Serra - PI)

Sistema **web e mobile (PWA)** desenvolvido no âmbito do curso de **Tecnologia em Sistemas para Internet**, destinado ao registro, geolocalização e monitoramento em tempo real de animais soltos nas vias urbanas, estradas vicinais e rodovias de **São João da Serra (PI)**.

---

## Objetivos

- Permitir que cidadãos, motoristas e agentes municipais registrem avistamentos com **foto, GPS, localidade, data, horário, descrição e nível de risco**.
- Exibir ocorrências em **mapa interativo com agrupamento por clusters** e detecção automática de **pontos críticos** (raio de 550 m).
- Disponibilizar histórico filtrável por localidade, tipo de animal, período, zona e risco.
- Oferecer painel administrativo para acompanhamento de status, ações preventivas, gestão de usuários, relatórios estatísticos e exportação digital (**CSV, JSON e PDF**).

---

## Requisitos Funcionais Implementados

| Código | Requisito | Prioridade | Status |
| :--- | :--- | :---: | :---: |
| RF01 | Cadastro de usuários (inclusão, alteração e exclusão) | Alta | Concluído |
| RF02 | Autenticação por login/senha e Conta Google | Alta | Concluído |
| RF03 | Registro de ocorrências (animal, localização, data, horário, descrição) | Alta | Concluído |
| RF04 | Envio de imagem associada à ocorrência | Média | Concluído |
| RF05 | Mapa interativo com geolocalização e clusters | Alta | Concluído |
| RF06 | Consulta por localidade, tipo de animal e período | Média | Concluído |
| RF07 | Visualização do histórico de ocorrências | Média | Concluído |
| RF08 | Classificação de ocorrências por nível de risco | Média | Concluído |
| RF09 | Relatórios estatísticos restritos ao perfil administrativo | Média | Concluído |
| RF10 | Exportação de relatórios em formato digital (CSV, JSON e PDF) | Baixa | Concluído |

---

## Tecnologias Utilizadas

- **Frontend / PWA:** React 19, TypeScript, Vite, Tailwind CSS v4, `vite-plugin-pwa`, Lucide React
- **Mapas e Geolocalização:** Google Maps Platform (`@vis.gl/react-google-maps`, `@googlemaps/markerclusterer`, `AdvancedMarkerElement`)
- **Backend / Persistência / Autenticação:** Firebase Authentication e Cloud Firestore (com `firestore.rules` validadas)

---

## Como Executar Localmente

1. **Instalar dependências:**
   ```bash
   npm install
   ```

2. **Configurar variáveis de ambiente:**
   - Crie um arquivo `.env` a partir de `.env.example` e defina sua chave `VITE_GOOGLE_MAPS_API_KEY`.
   - Verifique as configurações do projeto Firebase em `firebase-applet-config.json`.
   - No Console do Firebase, habilite os provedores **Google** e **E-mail/senha** em *Authentication → Sign-in method*.

3. **Iniciar o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```

4. **Validar tipagem e gerar build de produção:**
   ```bash
   npm run lint
   npm run build
   ```
